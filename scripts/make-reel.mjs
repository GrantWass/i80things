#!/usr/bin/env node
/**
 * Render a story as a 1080×1920 motion-graphics Reel.
 *
 *   npm run reel -- --slug <slug>
 *   npm run reel -- --plan              # post or reel, per recent story
 *   npm run reel -- --slug <slug> --at 6.2   # one overlay frame, for design work
 *
 * Two layers:
 *
 *   1. Base video — ffmpeg. Each story photo becomes a Ken Burns clip with
 *      a subpixel zoom. satori cannot do this smoothly: resvg rounds the
 *      image transform to whole pixels, which reads as stepping.
 *   2. Overlay — transparent PNG frames from the same satori/ImageResponse
 *      pipeline the OG cards use. Text, the map and the summary card live
 *      here. No raster images go into the overlay, which also dodges a
 *      satori bug (images shift or duplicate when a frame also contains a
 *      transform or a background-image).
 *
 * Scenes
 *   1. hook     photo + kicker + headline (the headline is the hook now, not
 *               a mile marker — most readers do not know what MM 312 means)
 *   2. map      where it is: state outline, I-80 drawn west → the town,
 *               neighbour distances, corridor ruler
 *   3. detail   a second photo under the dek
 *   4. summary  "the short version", three bullets, link-in-bio card
 *
 * The MP4 lands in `public/reels/<slug>.mp4`, which is gitignored: a daily
 * reel would bloat the repo and Vercel only serves committed files. For
 * automated publishing, upload it to Vercel Blob and hand Meta that URL.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import matter from "gray-matter";
import sharp from "sharp";
import React from "react";
// The package has no "exports" entry for the bare specifier in plain Node.
import { ImageResponse } from "next/og.js";
import { brandColors } from "../lib/brand.mjs";
import { CORRIDOR_TOWNS } from "../lib/corridor-towns.mjs";
import { reelVerdict, storyImages, REEL_MIN_SCORE } from "../lib/reel-score.mjs";
import * as geo from "../data/nebraska-geography.ts";

const W = 1080;
const H = 1920;
const FPS = 30;

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};
const has = (name) => args.includes(`--${name}`);

const slug = arg("slug");
const at = arg("at");
const outArg = arg("out");
const force = has("force");
const root = process.cwd();

const h = React.createElement;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** 0→1 progress of an animation that starts at `start` and runs `dur` frames. */
const enter = (frame, start, dur, ease = easeOut) =>
  ease(clamp01((frame - start) / dur));

function Box({ style, children }) {
  return h("div", { style: { display: "flex", ...style } }, children);
}

function truncate(text, max) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/* ------------------------------------------------------------- brand bits -- */

/** The INTERSTATE 80 badge, drawn with divs so no raster image enters a frame. */
function markBadge({ size = 46 } = {}) {
  return Box({
    style: {
      width: size,
      height: Math.round(size * 0.78),
      borderRadius: 4,
      background: brandColors.highway,
      border: `2px solid ${brandColors.paper}`,
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    children: [
      Box({
        style: {
          fontSize: Math.max(5, size * 0.13),
          lineHeight: 1,
          letterSpacing: 0.6,
          color: brandColors.paper,
          fontWeight: 700,
          textTransform: "uppercase",
        },
        children: "Interstate",
      }),
      Box({
        style: {
          fontSize: Math.round(size * 0.42),
          lineHeight: 1,
          marginTop: 1,
          color: brandColors.paper,
          fontWeight: 700,
        },
        children: "80",
      }),
    ],
  });
}

function lockup({ size = 46, labelSize = 22 } = {}) {
  return Box({
    style: { alignItems: "center", gap: 14 },
    children: [
      markBadge({ size }),
      Box({
        style: {
          fontSize: labelSize,
          fontWeight: 700,
          letterSpacing: 3,
          textTransform: "uppercase",
          color: brandColors.paper,
        },
        children: "I-80 Things",
      }),
    ],
  });
}

function chip(text, { background = brandColors.amber, color = brandColors.ink } = {}) {
  return Box({
    style: {
      background,
      color,
      padding: "12px 18px",
      borderRadius: 4,
      fontSize: 24,
      fontWeight: 700,
      letterSpacing: 4,
      textTransform: "uppercase",
    },
    children: text,
  });
}

/* ------------------------------------------------------------------- map -- */

const LON_MIN = -104.053;
const LON_MAX = -95.308;
const LAT_MIN = 39.99;
const LAT_MAX = 43.01;
const MID_LAT = (LAT_MIN + LAT_MAX) / 2;
const LON_SCALE = Math.cos((MID_LAT * Math.PI) / 180);
const SPAN_X = (LON_MAX - LON_MIN) * LON_SCALE;
const SPAN_Y = LAT_MAX - LAT_MIN;

// 912 wide = 1080 minus the 84px side padding, at the state's 2.17:1 aspect.
const MAP_W = 912;
const MAP_H = 421;
const MAP_PAD = 14;
const MAP_SCALE = Math.min(
  (MAP_W - MAP_PAD * 2) / SPAN_X,
  (MAP_H - MAP_PAD * 2) / SPAN_Y,
);
const MAP_OFF_X = (MAP_W - SPAN_X * MAP_SCALE) / 2;
const MAP_OFF_Y = (MAP_H - SPAN_Y * MAP_SCALE) / 2;

// Same projection constants as lib/corridor-map.ts.
function project(lon, lat) {
  return {
    x: MAP_OFF_X + (lon - LON_MIN) * LON_SCALE * MAP_SCALE,
    y: MAP_OFF_Y + (LAT_MAX - lat) * MAP_SCALE,
  };
}

function buildMap() {
  const statePoints = geo.NEBRASKA_OUTLINE.map(([lon, lat]) => project(lon, lat));
  const stateD = `M ${statePoints
    .map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" L ")} Z`;

  const anchors = geo.I80_PATH.map((anchor) => ({
    ...project(anchor.lon, anchor.lat),
    mile: anchor.mile,
  }));

  const segments = [];
  let routeD = `M ${anchors[0].x.toFixed(1)} ${anchors[0].y.toFixed(1)}`;
  for (let i = 0; i < anchors.length - 1; i += 1) {
    const p0 = anchors[i - 1] ?? anchors[i];
    const p1 = anchors[i];
    const p2 = anchors[i + 1];
    const p3 = anchors[i + 2] ?? anchors[i + 1];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    routeD += ` C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(
      1,
    )}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    segments.push({ p0: p1, c1, c2, p1: p2, m0: p1.mile, m1: p2.mile });
  }

  // Arc length by sampling, so the draw-on dash ends exactly at the town.
  let routeLength = 0;
  for (const seg of segments) {
    let previous = { x: seg.p0.x, y: seg.p0.y };
    for (let s = 1; s <= 24; s += 1) {
      const t = s / 24;
      const mt = 1 - t;
      const point = {
        x:
          mt ** 3 * seg.p0.x +
          3 * mt ** 2 * t * seg.c1.x +
          3 * mt * t ** 2 * seg.c2.x +
          t ** 3 * seg.p1.x,
        y:
          mt ** 3 * seg.p0.y +
          3 * mt ** 2 * t * seg.c1.y +
          3 * mt * t ** 2 * seg.c2.y +
          t ** 3 * seg.p1.y,
      };
      routeLength += Math.hypot(point.x - previous.x, point.y - previous.y);
      previous = point;
    }
  }

  function pointAtMile(mile) {
    const target = Math.max(
      segments[0].m0,
      Math.min(segments[segments.length - 1].m1, mile),
    );
    const seg =
      segments.find((candidate) => target <= candidate.m1) ??
      segments[segments.length - 1];
    const span = seg.m1 - seg.m0 || 1;
    const t = clamp01((target - seg.m0) / span);
    const mt = 1 - t;
    return {
      x:
        mt ** 3 * seg.p0.x +
        3 * mt ** 2 * t * seg.c1.x +
        3 * mt * t ** 2 * seg.c2.x +
        t ** 3 * seg.p1.x,
      y:
        mt ** 3 * seg.p0.y +
        3 * mt ** 2 * t * seg.c1.y +
        3 * mt * t ** 2 * seg.c2.y +
        t ** 3 * seg.p1.y,
    };
  }

  /** Fraction of the drawn route that sits before `mile`. */
  function lengthBefore(mile) {
    let length = 0;
    for (const seg of segments) {
      const span = seg.m1 - seg.m0 || 1;
      const t = clamp01((mile - seg.m0) / span);
      if (t <= 0) break;
      const steps = 16;
      let previous = { x: seg.p0.x, y: seg.p0.y };
      for (let s = 1; s <= steps; s += 1) {
        const u = (s / steps) * t;
        const mu = 1 - u;
        const point = {
          x:
            mu ** 3 * seg.p0.x +
            3 * mu ** 2 * u * seg.c1.x +
            3 * mu * u ** 2 * seg.c2.x +
            u ** 3 * seg.p1.x,
          y:
            mu ** 3 * seg.p0.y +
            3 * mu ** 2 * u * seg.c1.y +
            3 * mu * u ** 2 * seg.c2.y +
            u ** 3 * seg.p1.y,
        };
        length += Math.hypot(point.x - previous.x, point.y - previous.y);
        previous = point;
      }
      if (t < 1) break;
    }
    return length;
  }

  return { stateD, routeD, routeLength, pointAtMile, lengthBefore };
}

const MAP = buildMap();

/* ----------------------------------------------------------------- story -- */

async function readStory() {
  const file = path.join(root, "content", "posts", `${slug}.mdx`);
  const raw = await fs.readFile(file, "utf8");
  return matter(raw);
}

/**
 * The place to put on the map. For a statewide story the city is "statewide";
 * fall back to the location named in the headline ("…near Utica, exits…"),
 * which is what a reader would call the place anyway.
 */
function placeLabelFor(data) {
  if (data.city && data.city !== "statewide") return placeName(data.city);
  const near = /\b(?:near|at|in)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/.exec(
    String(data.title || ""),
  );
  return near ? near[1] : "Nebraska";
}

function placeName(citySlug) {
  if (!citySlug || citySlug === "statewide") return "Nebraska";
  return String(citySlug)
    .split("-")
    .map((word) => (word === "i" ? "I" : word[0].toUpperCase() + word.slice(1)))
    .join(" ");
}

/**
 * Mile marker, county and population for the story's place.
 * Frontmatter wins; the rest is a light parse of data/places.ts, which is a
 * plain object literal so a regex is enough here.
 */
async function placeInfoFor(data) {
  const info = { mile: null, county: "", population: null };

  if (data.mileMarker) {
    info.mile = Number(String(data.mileMarker).split(/[-–]/)[0]);
  } else {
    const mentioned = /\b(?:mile|exit)\s+(\d{1,3})\b/i.exec(
      `${data.title || ""} ${data.dek || ""}`,
    );
    if (mentioned) info.mile = Number(mentioned[1]);
  }

  try {
    const places = await fs.readFile(path.join(root, "data", "places.ts"), "utf8");
    const block = new RegExp(
      `slug: "${data.city}"[\\s\\S]{0,900}?localGuide`,
    ).exec(places)?.[0];
    if (block) {
      if (info.mile === null) {
        const marker = /mileMarker: "([^"]+)"/.exec(block);
        if (marker) info.mile = Number(marker[1].split(/[-–]/)[0]);
      }
      info.county = /county: "([^"]+)"/.exec(block)?.[1] ?? "";
      const population = /population: (\d+)/.exec(block)?.[1];
      if (population) info.population = Number(population);
    }
  } catch {
    /* places file is optional for the render */
  }

  return info;
}

async function preparePhotos(data) {
  const sources = storyImages(data).slice(0, 3);
  return Promise.all(
    sources.map(async (src) => {
      const rel = String(src).replace(/^\//, "").split("?")[0];
      const file = path.join(root, "public", rel);
      return { file };
    }),
  );
}

async function loadFonts() {
  const files = [
    ["CrimsonText-Regular.ttf", 400],
    ["CrimsonText-SemiBold.ttf", 600],
    ["CrimsonText-Bold.ttf", 700],
  ];
  return Promise.all(
    files.map(async ([file, weight]) => {
      const buffer = await fs.readFile(path.join(root, "assets", "fonts", file));
      return {
        name: "Crimson Text",
        data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
        weight,
        style: "normal",
      };
    }),
  );
}

function neighborsFor(mile) {
  if (!mile) return { west: null, east: null };
  const sorted = [...CORRIDOR_TOWNS].sort(
    (a, b) => Math.abs(a.mile - mile) - Math.abs(b.mile - mile),
  );
  const west = sorted.filter((town) => town.mile < mile - 6)[0] ?? null;
  const east = sorted.filter((town) => town.mile > mile + 6)[0] ?? null;
  return { west, east };
}

/* ---------------------------------------------------------------- scenes -- */

function sceneHook({ frame, story, kicker }) {
  const chipIn = enter(frame, 0, 9);
  const headIn = enter(frame, 5, 14);
  const rule = enter(frame, 15, 14);
  const footIn = enter(frame, 22, 12);

  return Box({
    style: {
      width: "100%",
      height: "100%",
      flexDirection: "column",
      padding: "104px 84px 118px",
      fontFamily: "Crimson Text",
      color: brandColors.paper,
    },
    children: [
      Box({
        key: "top",
        style: { justifyContent: "space-between", alignItems: "center", opacity: chipIn },
        children: [chip(kicker), markBadge({ size: 42 })],
      }),
      Box({ style: { flex: 1 } }),
      Box({
        key: "head",
        style: {
          flexDirection: "column",
          overflow: "hidden",
          paddingBottom: 8,
        },
        children: Box({
          style: {
            flexDirection: "column",
            transform: `translateY(${(1 - headIn) * 90}px)`,
          },
          children: [
            Box({
              style: {
                fontSize: story.data.title.length > 92 ? 70 : 82,
                fontWeight: 700,
                lineHeight: 1.07,
                textShadow: "0 3px 28px rgba(0,0,0,0.55)",
              },
              children: truncate(story.data.title, 118),
            }),
            h("div", {
              key: "rule",
              style: {
                width: 210 * rule,
                height: 9,
                background: brandColors.amber,
                marginTop: 30,
                display: "flex",
              },
            }),
          ],
        }),
      }),
      Box({
        key: "foot",
        style: {
          marginTop: 40,
          justifyContent: "space-between",
          alignItems: "center",
          opacity: footIn,
          fontSize: 24,
          letterSpacing: 4,
          textTransform: "uppercase",
          color: "rgba(247,244,236,0.78)",
        },
        children: [
          Box({ children: "www.i80things.com" }),
          Box({
            style: { color: brandColors.amber, fontWeight: 700 },
            children: "Full story → link in bio",
          }),
        ],
      }),
    ],
  });
}

function mileageLine(mile) {
  return mile ? `Exit ${mile} · Interstate 80` : "Interstate 80 · Nebraska";
}

function sceneMap({ frame, place, mile, neighbors, placeInfo }) {
  const panel = enter(frame, 0, 10);
  const routeDraw = enter(frame, 8, 46, easeInOut);
  const dotIn = enter(frame, 40, 12);
  const labelIn = enter(frame, 48, 10);
  const stripIn = enter(frame, 54, 14);

  const target = mile ? MAP.pointAtMile(mile) : null;
  const drawnLength = mile ? MAP.lengthBefore(mile) : 0;
  const drawFraction = MAP.routeLength ? drawnLength / MAP.routeLength : 0;
  const visible = MAP.routeLength * drawFraction * routeDraw;
  const pulse = (frame % 45) / 45;

  const majorTowns = CORRIDOR_TOWNS.filter((town) => !town.minor);
  const near = new Set(
    [neighbors?.west?.name, neighbors?.east?.name].filter(Boolean),
  );
  const isTown = CORRIDOR_TOWNS.some((town) => town.name === place);

  // A statewide story still needs a readable subhead: "Exit 427" alone means
  // nothing, so name the towns either side instead.
  let subhead = mileageLine(mile);
  if (!isTown) {
    const nearest = mile
      ? [...CORRIDOR_TOWNS].sort(
          (a, b) => Math.abs(a.mile - mile) - Math.abs(b.mile - mile),
        )[0]
      : null;
    if (nearest && Math.abs(nearest.mile - mile) <= 30) {
      subhead = `Near ${nearest.name} · Interstate 80`;
    } else if (neighbors?.west && neighbors?.east) {
      subhead = `Between ${neighbors.west.name} and ${neighbors.east.name}`;
    } else {
      subhead = "I-80 across Nebraska";
    }
  }

  return Box({
    style: {
      width: "100%",
      height: "100%",
      flexDirection: "column",
      background: brandColors.paper,
      fontFamily: "Crimson Text",
      color: brandColors.ink,
      padding: "96px 84px 96px",
      position: "relative",
    },
    children: [
      h("div", {
        key: "bar",
        style: {
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: 14,
          background: brandColors.amber,
          display: "flex",
        },
      }),
      // Ghosted route number in the top corner: fills the quiet area and
      // keeps the highway identity without another label.
      h(
        "div",
        {
          key: "ghost",
          style: {
            position: "absolute",
            top: -110,
            right: -70,
            fontSize: 620,
            lineHeight: 0.9,
            fontWeight: 700,
            color: "rgba(20,21,15,0.045)",
            display: "flex",
          },
        },
        "80",
      ),
      Box({
        key: "body",
        style: {
          flex: 1,
          flexDirection: "column",
          justifyContent: "center",
        },
        children: [
      Box({
        key: "top",
        style: {
          justifyContent: "space-between",
          alignItems: "center",
          opacity: panel,
          marginBottom: 40,
        },
        children: [
          chip("Where it is", { background: brandColors.highway, color: brandColors.paper }),
          Box({
            style: {
              fontSize: 22,
              letterSpacing: 4,
              textTransform: "uppercase",
              color: brandColors.slate,
            },
            children: "I-80 Nebraska",
          }),
        ],
      }),
      Box({
        key: "place",
        style: {
          flexDirection: "column",
          opacity: panel,
        },
        children: [
          Box({
            style: { fontSize: 96, fontWeight: 700, lineHeight: 1 },
            children: place,
          }),
          Box({
            style: {
              marginTop: 14,
              fontSize: 30,
              letterSpacing: 6,
              textTransform: "uppercase",
              color: brandColors.amberDark,
              fontWeight: 700,
            },
            children: subhead,
          }),
          placeInfo?.county || placeInfo?.population
            ? Box({
                style: {
                  marginTop: 12,
                  fontSize: 26,
                  letterSpacing: 2,
                  color: brandColors.slate,
                },
                children: [
                  placeInfo.county,
                  placeInfo.population
                    ? ` · ${placeInfo.population.toLocaleString("en-US")} people`
                    : "",
                ].join(""),
              })
            : null,
        ],
      }),
      // Map panel
      Box({
        key: "map",
        style: {
          marginTop: 44,
          width: MAP_W,
          height: MAP_H,
          position: "relative",
          borderRadius: 6,
          border: `2px solid ${brandColors.line}`,
          background: brandColors.cream,
          opacity: panel,
        },
        children: [
          h(
            "svg",
            {
              key: "svg",
              width: MAP_W,
              height: MAP_H,
              viewBox: `0 0 ${MAP_W} ${MAP_H}`,
            },
            [
              h("path", {
                key: "state",
                d: MAP.stateD,
                fill: "#f7f4ec",
                stroke: brandColors.line,
                strokeWidth: 3,
                strokeLinejoin: "round",
              }),
              // Whole corridor, faint.
              h("path", {
                key: "route-faint",
                d: MAP.routeD,
                fill: "none",
                stroke: brandColors.line,
                strokeWidth: 10,
                strokeLinecap: "round",
                strokeLinejoin: "round",
              }),
              // Highlighted run from the Wyoming line to the town.
              h("path", {
                key: "route-draw",
                d: MAP.routeD,
                fill: "none",
                stroke: brandColors.highway,
                strokeWidth: 10,
                strokeLinecap: "round",
                strokeLinejoin: "round",
                strokeDasharray: `${visible} ${MAP.routeLength + 10}`,
              }),
              ...majorTowns.map((town) => {
                const point = project(town.lon, town.lat);
                return h("circle", {
                  key: town.name,
                  cx: point.x,
                  cy: point.y,
                  r: 5,
                  fill: brandColors.slate,
                  opacity: 0.55,
                });
              }),
              target
                ? h("circle", {
                    key: "pulse",
                    cx: target.x,
                    cy: target.y,
                    r: 18 + pulse * 46,
                    fill: "none",
                    stroke: brandColors.amber,
                    strokeWidth: 3,
                    opacity: dotIn * (0.55 - pulse * 0.55),
                  })
                : null,
              target
                ? h("circle", {
                    key: "dot-ring",
                    cx: target.x,
                    cy: target.y,
                    r: 22,
                    fill: brandColors.paper,
                    stroke: brandColors.ink,
                    strokeWidth: 3,
                    opacity: dotIn,
                  })
                : null,
              target
                ? h("circle", {
                    key: "dot",
                    cx: target.x,
                    cy: target.y,
                    r: 13,
                    fill: brandColors.amber,
                    stroke: brandColors.ink,
                    strokeWidth: 3,
                    opacity: dotIn,
                  })
                : null,
            ],
          ),
          ...majorTowns
            .filter((town) => near.has(town.name))
            .map((town) => {
              const point = project(town.lon, town.lat);
              const isPlace = town.name === place;
              // The town's own label sits above the dot; neighbours sit
              // below it and lean away, so the two never collide.
              const nudge = isPlace
                ? 0
                : town.mile < (mile ?? 0)
                  ? -38
                  : 44;
              return Box({
                key: `label-${town.name}`,
                style: {
                  position: "absolute",
                  left: Math.max(6, Math.min(MAP_W - 186, point.x - 90 + nudge)),
                  top: isPlace ? point.y - 54 : point.y + 20,
                  width: 180,
                  justifyContent: "center",
                  fontSize: 19,
                  fontWeight: isPlace ? 700 : 600,
                  letterSpacing: 1.5,
                  textTransform: "uppercase",
                  color: isPlace ? brandColors.ink : brandColors.slate,
                  opacity: labelIn,
                },
                children: town.name,
              });
            }),
          target && !isTown && place !== "Nebraska"
            ? Box({
                key: `label-${place}`,
                style: {
                  position: "absolute",
                  left: Math.max(6, Math.min(MAP_W - 186, target.x - 90)),
                  top: target.y - 54,
                  width: 180,
                  justifyContent: "center",
                  fontSize: 19,
                  fontWeight: 700,
                  letterSpacing: 1.5,
                  textTransform: "uppercase",
                  color: brandColors.ink,
                  opacity: labelIn,
                },
                children: place,
              })
            : null,
          Box({
            key: "map-label",
            style: {
              position: "absolute",
              left: 26,
              bottom: 18,
              fontSize: 20,
              letterSpacing: 5,
              textTransform: "uppercase",
              color: brandColors.slate,
              opacity: 0.75,
            },
            children: "Nebraska",
          }),
          Box({
            key: "map-legend",
            style: {
              position: "absolute",
              right: 24,
              top: 14,
              fontSize: 20,
              letterSpacing: 3,
              textTransform: "uppercase",
              color: brandColors.highway,
              fontWeight: 700,
              opacity: 0.85,
            },
            children: "I-80",
          }),
        ],
      }),
      // Distance to the neighbours
      Box({
        key: "neighbors",
        style: {
          marginTop: 34,
          justifyContent: "space-between",
          gap: 24,
          opacity: stripIn,
        },
        children: [
          neighbors?.west
            ? Box({
                style: { flexDirection: "column", gap: 4 },
                children: [
                  Box({
                    style: {
                      fontSize: 20,
                      letterSpacing: 4,
                      textTransform: "uppercase",
                      color: brandColors.slate,
                    },
                    children: "← West",
                  }),
                  Box({
                    style: { fontSize: 40, fontWeight: 700 },
                    children: `${neighbors.west.mile < mile ? mile - neighbors.west.mile : ""} mi to ${neighbors.west.name}`,
                  }),
                ],
              })
            : Box({ children: "" }),
          neighbors?.east
            ? Box({
                style: { flexDirection: "column", gap: 4, alignItems: "flex-end" },
                children: [
                  Box({
                    style: {
                      fontSize: 20,
                      letterSpacing: 4,
                      textTransform: "uppercase",
                      color: brandColors.slate,
                    },
                    children: "East →",
                  }),
                  Box({
                    style: { fontSize: 40, fontWeight: 700 },
                    children: `${neighbors.east.mile - mile} mi to ${neighbors.east.name}`,
                  }),
                ],
              })
            : Box({ children: "" }),
        ],
      }),
        ],
      }),
      // Corridor ruler: the mile marker as context, not as the hero.
      Box({
        key: "ruler",
        style: { flexDirection: "column", opacity: stripIn },
        children: [
          Box({
            style: {
              position: "relative",
              height: 44,
              width: "100%",
              alignItems: "flex-end",
            },
            children: [
              h("div", {
                key: "line",
                style: {
                  position: "absolute",
                  bottom: 8,
                  left: 0,
                  width: "100%",
                  height: 2,
                  background: brandColors.line,
                  display: "flex",
                },
              }),
              h("div", {
                key: "fill",
                style: {
                  position: "absolute",
                  bottom: 8,
                  left: 0,
                  width: `${mile ? (mile / 454) * 100 : 0}%`,
                  height: 2,
                  background: brandColors.highway,
                  display: "flex",
                },
              }),
              ...majorTowns.map((town) =>
                h("div", {
                  key: `tick-${town.name}`,
                  style: {
                    position: "absolute",
                    bottom: 4,
                    left: `${(town.mile / 454) * 100}%`,
                    width: 2,
                    height: 12,
                    background: brandColors.slate,
                    opacity: 0.5,
                    display: "flex",
                  },
                }),
              ),
              mile
                ? h("div", {
                    key: "marker",
                    style: {
                      position: "absolute",
                      bottom: 0,
                      left: `${(mile / 454) * 100}%`,
                      width: 6,
                      height: 20,
                      marginLeft: -3,
                      borderRadius: 3,
                      background: brandColors.amber,
                      display: "flex",
                    },
                  })
                : null,
            ],
          }),
          Box({
            style: {
              justifyContent: "space-between",
              fontSize: 20,
              letterSpacing: 3,
              textTransform: "uppercase",
              color: brandColors.slate,
            },
            children: [
              Box({ children: "Wyoming line" }),
              Box({ children: mile ? `Mile ${mile} of 454` : "454 miles" }),
              Box({ children: "Omaha" }),
            ],
          }),
        ],
      }),
    ],
  });
}

function sceneDetail({ frame, story, credit, hasSecondPhoto }) {
  const textIn = enter(frame, 0, 14);
  const rule = enter(frame, 6, 16);
  const creditIn = enter(frame, 16, 12);
  const dek = truncate(story.data.dek, 190);

  // One photo would mean showing the same frame twice. Use a dark quote
  // card instead, so the reel still changes register between the map and
  // the summary.
  if (!hasSecondPhoto) {
    return Box({
      style: {
        width: "100%",
        height: "100%",
        flexDirection: "column",
        background: brandColors.highway,
        fontFamily: "Crimson Text",
        color: brandColors.paper,
        padding: "96px 84px 118px",
        position: "relative",
      },
      children: [
        h("div", {
          key: "bar",
          style: {
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: 14,
            background: brandColors.amber,
            display: "flex",
          },
        }),
        Box({
          key: "top",
          style: { justifyContent: "space-between", alignItems: "center" },
          children: [
            chip("The detail"),
            markBadge({ size: 42 }),
          ],
        }),
        Box({ style: { flex: 1 } }),
        h("div", {
          key: "rule",
          style: {
            width: 120 * rule,
            height: 8,
            background: brandColors.amber,
            marginBottom: 34,
            display: "flex",
          },
        }),
        Box({
          key: "dek",
          style: {
            fontSize: 56,
            lineHeight: 1.3,
            color: brandColors.paper,
            opacity: textIn,
          },
          children: dek,
        }),
        Box({ style: { flex: 1 } }),
        credit
          ? Box({
              key: "credit",
              style: {
                fontSize: 20,
                letterSpacing: 3,
                textTransform: "uppercase",
                color: "rgba(247,244,236,0.6)",
                opacity: creditIn,
              },
              children: truncate(credit, 90),
            })
          : null,
      ],
    });
  }

  return Box({
    style: {
      width: "100%",
      height: "100%",
      flexDirection: "column",
      justifyContent: "flex-end",
      padding: "0 84px 150px",
      fontFamily: "Crimson Text",
      color: brandColors.paper,
    },
    children: [
      Box({
        key: "text",
        style: {
          flexDirection: "column",
          overflow: "hidden",
          paddingBottom: 6,
        },
        children: Box({
          style: {
            flexDirection: "column",
            transform: `translateY(${(1 - textIn) * 70}px)`,
          },
          children: [
            h("div", {
              key: "rule",
              style: {
                width: 120 * rule,
                height: 8,
                background: brandColors.amber,
                marginBottom: 30,
                display: "flex",
              },
            }),
            Box({
              style: {
                fontSize: 52,
                lineHeight: 1.3,
                textShadow: "0 3px 24px rgba(0,0,0,0.55)",
              },
              children: dek,
            }),
          ],
        }),
      }),
      credit
        ? Box({
            key: "credit",
            style: {
              marginTop: 34,
              fontSize: 20,
              letterSpacing: 3,
              textTransform: "uppercase",
              color: "rgba(247,244,236,0.65)",
              opacity: creditIn,
            },
            children: truncate(credit, 90),
          })
        : null,
    ],
  });
}

function sceneSummary({ frame, bullets }) {
  const headerIn = enter(frame, 0, 10);
  const footerIn = enter(frame, 60, 16);

  return Box({
    style: {
      width: "100%",
      height: "100%",
      flexDirection: "column",
      background: brandColors.paper,
      fontFamily: "Crimson Text",
      color: brandColors.ink,
      padding: "0 0 92px",
      position: "relative",
    },
    children: [
      h("div", {
        key: "bar",
        style: {
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: 14,
          background: brandColors.amber,
          display: "flex",
        },
      }),
      Box({
        key: "header",
        style: {
          background: brandColors.highway,
          color: brandColors.paper,
          padding: "88px 84px 50px",
          justifyContent: "space-between",
          alignItems: "center",
          opacity: headerIn,
        },
        children: [
          lockup({ size: 48, labelSize: 22 }),
          Box({
            style: {
              fontSize: 24,
              letterSpacing: 6,
              textTransform: "uppercase",
              color: brandColors.amber,
            },
            children: "The short version",
          }),
        ],
      }),
      Box({
        key: "list",
        style: {
          flexDirection: "column",
          flex: 1,
          justifyContent: "center",
          padding: "0 84px",
          gap: 44,
        },
        children: bullets.map((text, i) => {
          const p = enter(frame, 10 + i * 15, 14);
          // Clip reveal, not opacity: an opacity layer makes satori repaint
          // the header badge somewhere else in the frame.
          return Box({
            key: i,
            style: { overflow: "hidden", width: "100%" },
            children: Box({
              style: {
                alignItems: "flex-start",
                gap: 26,
                width: "100%",
                transform: `translateY(${(1 - p) * 300}px)`,
              },
              children: [
                Box({
                  style: {
                    width: 62,
                    height: 62,
                    borderRadius: 31,
                    background: brandColors.amber,
                    color: brandColors.ink,
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 32,
                    fontWeight: 700,
                    flexShrink: 0,
                  },
                  children: String(i + 1),
                }),
                Box({
                  style: {
                    fontSize: 42,
                    lineHeight: 1.32,
                    color: brandColors.inkSoft,
                    width: W - 84 * 2 - 62 - 26,
                  },
                  children: text,
                }),
              ],
            }),
          });
        }),
      }),
      Box({
        key: "foot",
        style: {
          padding: "34px 84px 0",
          justifyContent: "space-between",
          alignItems: "center",
          opacity: footerIn,
          borderTop: `2px solid ${brandColors.line}`,
          marginTop: 20,
          fontSize: 26,
          letterSpacing: 3,
          color: brandColors.slate,
        },
        children: [
          Box({ children: "www.i80things.com" }),
          Box({
            style: { color: brandColors.amberDark, fontWeight: 700 },
            children: "LINK IN BIO →",
          }),
        ],
      }),
    ],
  });
}

/* --------------------------------------------------------------- ffmpeg --- */

function run(command, commandArgs) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArgs, { stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)),
    );
  });
}

/**
 * Ken Burns clips, one per photo.
 *
 * zoompan crops with whole-pixel coordinates, so a slow zoom tends to move
 * 0px on one frame and 1px on the next — the cadence, not the distance, is
 * what reads as stuttering. Two things fix that:
 *
 *   - Upscale the still to 3240px wide, so one source pixel is a third of an
 *     output pixel at 1080.
 *   - Pick the zoom rate so the crop advances *exactly* one source pixel per
 *     frame: Δz = 2·frames / sourceWidth. Even steps, no skipped frames.
 */
async function buildBase({ photos, durations, outFile }) {
  const inputs = [];
  const filters = [];
  const SOURCE_W = 3240;
  photos.forEach((photo, i) => {
    const seconds = durations[i] ?? 4;
    inputs.push("-loop", "1", "-framerate", String(FPS), "-t", seconds.toFixed(2), "-i", photo.file);
    const frames = Math.max(2, Math.round(seconds * FPS));
    const zoomDelta = Math.min(0.18, (2 * frames) / SOURCE_W);
    const zoomIn = i % 2 === 0;
    const z = zoomIn
      ? `1.03+${zoomDelta.toFixed(5)}*on/${frames}`
      : `${(1.03 + zoomDelta).toFixed(5)}-${zoomDelta.toFixed(5)}*on/${frames}`;
    filters.push(
      `[${i}:v]scale=${SOURCE_W}:${Math.round((SOURCE_W * 16) / 9)}:force_original_aspect_ratio=increase,` +
        `crop=${SOURCE_W}:${Math.round((SOURCE_W * 16) / 9)},` +
        `zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS},` +
        `setsar=1,format=yuv420p[v${i}]`,
    );
  });
  if (photos.length === 1) {
    filters.push(`[v0]trim=duration=${durations[0]},setpts=PTS-STARTPTS[vout]`);
  } else {
    filters.push(
      `${photos.map((_, i) => `[v${i}]`).join("")}concat=n=${photos.length}:v=1:a=0[vout]`,
    );
  }

  await run("ffmpeg", [
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    ...inputs,
    "-filter_complex", filters.join(";"),
    "-map", "[vout]",
    "-r", String(FPS),
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", "18",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    outFile,
  ]);
}

async function buildGradient(file) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0a140f" stop-opacity="0.74"/>
      <stop offset="0.26" stop-color="#0a140f" stop-opacity="0.10"/>
      <stop offset="0.55" stop-color="#0a140f" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#0a140f" stop-opacity="0.97"/>
    </linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(file);
}

/* ------------------------------------------------------------------ main -- */

async function plan() {
  const dir = path.join(root, "content", "posts");
  const files = (await fs.readdir(dir)).filter((file) => file.endsWith(".mdx"));
  const rows = [];
  for (const file of files) {
    const { data } = matter(await fs.readFile(path.join(dir, file), "utf8"));
    const verdict = reelVerdict(data);
    rows.push({
      slug: file.replace(/\.mdx$/, ""),
      date: data.date,
      mode: verdict.mode,
      score: verdict.score,
      reasons: verdict.reasons.filter((r) => !r.startsWith("+0 ") && r !== "0 one photo"),
    });
  }
  rows.sort((a, b) => new Date(b.date) - new Date(a.date));
  const limited = Number(arg("limit") || 20);
  for (const row of rows.slice(0, limited)) {
    const when = new Date(row.date).toISOString().slice(0, 10);
    console.log(
      `${row.mode === "reel" ? "REEL" : "POST"}  ${String(row.score).padStart(3)}  ${when}  ${row.slug}`,
    );
    console.log(`            ${row.reasons.join(" · ")}`);
  }
  console.log(
    `\n${rows.filter((r) => r.mode === "reel").length} reels, ${
      rows.filter((r) => r.mode === "post").length
    } posts of ${rows.length} (threshold ${REEL_MIN_SCORE})`,
  );
}

async function main() {
  if (!slug) {
    console.error(
      "Usage: npm run reel -- --slug <slug> [--force] [--at 6.2] [--out path.mp4]",
    );
    process.exit(1);
  }

  const story = await readStory();
  if (story.data.draft) {
    console.error("Refusing to render a draft.");
    process.exit(1);
  }

  const verdict = reelVerdict(story.data);
  if (verdict.mode === "post" && !force && !at) {
    console.error(
      `${slug} scores ${verdict.score} (${verdict.reasons.join("; ")}).`,
    );
    console.error(
      "This one reads better as a still post. Render anyway with --force.",
    );
    process.exit(1);
  }

  const [photos, fonts, placeInfo] = await Promise.all([
    preparePhotos(story.data),
    loadFonts(),
    placeInfoFor(story.data),
  ]);
  const mile = placeInfo.mile;
  if (!photos.length) {
    console.error("No photo on this story; a reel needs at least one image.");
    process.exit(1);
  }

  const place = placeLabelFor(story.data);
  const neighbors = neighborsFor(mile);
  const kicker = [
    place,
    story.data.city === "statewide" ? null : "I-80 Nebraska",
  ]
    .filter(Boolean)
    .join(" · ")
    .toUpperCase();

  const bullets = (Array.isArray(story.data.summary) ? story.data.summary : [])
    .map((item) => truncate(item, 150))
    .filter(Boolean)
    .slice(0, 3);

  const sceneFrames = {
    hook: Math.round(FPS * 2.6),
    map: Math.round(FPS * 3.2),
    detail: Math.round(FPS * 3.0),
    summary: Math.round(FPS * 2.8),
  };
  const sceneOrder = ["hook", "map", "detail", "summary"];
  const totalFrames = sceneOrder.reduce((sum, key) => sum + sceneFrames[key], 0);

  const workDir = path.join(root, ".cache", "reels", slug);
  await fs.rm(workDir, { recursive: true, force: true });
  await fs.mkdir(path.join(workDir, "overlay"), { recursive: true });

  const outFile = outArg || path.join("public", "reels", `${slug}.mp4`);
  await fs.mkdir(path.dirname(path.resolve(outFile)), { recursive: true });

  const renderFrame = async (scene, frame) => {
    const base = { frame, story, kicker, place, mile, neighbors, bullets };
    if (scene === "hook") return sceneHook(base);
    if (scene === "map") return sceneMap({ ...base, placeInfo });
    if (scene === "detail") {
      const first = Array.isArray(story.data.images) ? story.data.images[0] : null;
      return sceneDetail({
        ...base,
        credit: first?.credit || story.data.imageCredit || "",
        hasSecondPhoto: photos.length > 1,
      });
    }
    return sceneSummary(base);
  };

  // Design loop: `--at 6.2` writes one overlay frame and exits.
  if (at) {
    const seconds = Number(at);
    let start = 0;
    let target = { scene: "hook", frame: 0 };
    for (const scene of sceneOrder) {
      const frames = sceneFrames[scene];
      if (seconds * FPS < start + frames) {
        target = { scene, frame: Math.round(seconds * FPS - start) };
        break;
      }
      start += frames;
    }
    const element = await renderFrame(target.scene, target.frame);
    const image = new ImageResponse(element, { width: W, height: H, fonts });
    const file = `.cache/reelcheck/frame-${at}s.png`;
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, Buffer.from(await image.arrayBuffer()));
    console.log(`wrote ${file} (${target.scene} frame ${target.frame})`);
    return;
  }

  const started = Date.now();
  let drawn = 0;
  for (const scene of sceneOrder) {
    const frames = sceneFrames[scene];
    for (let i = 0; i < frames; i += 1) {
      const element = await renderFrame(scene, i);
      const image = new ImageResponse(element, { width: W, height: H, fonts });
      await fs.writeFile(
        path.join(workDir, "overlay", `${String(drawn).padStart(5, "0")}.png`),
        Buffer.from(await image.arrayBuffer()),
      );
      drawn += 1;
      process.stdout.write(`\rrendering overlay ${drawn}/${totalFrames} (${scene})`);
    }
  }
  process.stdout.write("\n");

  const photoA = photos[0];
  const photoB = photos[1] ?? photos[0];
  const baseDurationA =
    (sceneFrames.hook + sceneFrames.map) / FPS;
  const baseDurationB = (sceneFrames.detail + sceneFrames.summary) / FPS;

  const baseFile = path.join(workDir, "base.mp4");
  await buildBase({
    photos: [photoA, photoB],
    durations: [baseDurationA, baseDurationB],
    outFile: baseFile,
  });

  const gradientFile = path.join(workDir, "gradient.png");
  await buildGradient(gradientFile);

  await run("ffmpeg", [
    "-y",
    "-hide_banner",
    "-loglevel", "error",
    "-i", baseFile,
    "-i", gradientFile,
    "-framerate", String(FPS),
    "-i", path.join(workDir, "overlay", "%05d.png"),
    "-f", "lavfi",
    "-i", "anullsrc=r=44100:cl=stereo",
    "-filter_complex",
    [
      "[0:v][1:v]overlay=0:0[g]",
      "[g][2:v]overlay=0:0:format=auto,format=yuv420p[v]",
    ].join(";"),
    "-map", "[v]",
    "-map", "3:a",
    "-shortest",
    "-c:v", "libx264",
    "-preset", "slow",
    "-crf", "20",
    "-pix_fmt", "yuv420p",
    "-profile:v", "high",
    "-level", "4.1",
    "-movflags", "+faststart",
    "-c:a", "aac",
    "-b:a", "96k",
    outFile,
  ]);

  const { size } = await fs.stat(outFile);
  console.log(
    `\n${outFile}  ${(size / 1e6).toFixed(1)} MB  ${(
      (Date.now() - started) / 1000
    ).toFixed(1)}s to render`,
  );
  console.log(
    `  ${W}×${H} · ${FPS} fps · ${(totalFrames / FPS).toFixed(1)}s · score ${verdict.score}`,
  );
  console.log(`  frames kept in ${path.relative(root, workDir)} (delete any time)`);
}

(has("plan") ? plan() : main()).catch((error) => {
  console.error(error);
  process.exit(1);
});
