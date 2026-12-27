#!/usr/bin/env node
/**
 * Rebuild data/i80-cameras.json: every I-80 camera on Nebraska 511 and the exit it is closest to.
 *
 *   npm run cameras
 *
 * Only names and links are kept; the pictures stay on 511.nebraska.gov.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { ENDPOINT, USER_AGENT } from "../lib/corridor-511.mjs";

const file = (name) => new URL(`../data/${name}`, import.meta.url);
const located = Object.entries(JSON.parse(readFileSync(file("exit-locations.json"), "utf8")).exits);

const response = await fetch(ENDPOINT, {
  method: "POST",
  headers: { "User-Agent": USER_AGENT, "Content-Type": "application/json", Referer: "https://511.nebraska.gov/" },
  body: JSON.stringify({
    query: `query($input: MapFeaturesArgs!) { mapFeaturesQuery(input: $input) {
      mapFeatures { bbox title uri __typename ... on Camera { active } } error { message } } }`,
    variables: {
      input: { north: 43, south: 40, east: -95.8, west: -104.1, zoom: 13, layerSlugs: ["normalCameras"], nonClusterableUris: ["dashboard"] },
    },
  }),
  signal: AbortSignal.timeout(30000),
});
if (!response.ok) throw new Error(`Nebraska 511 answered ${response.status}`);
const features = (await response.json()).data?.mapFeaturesQuery?.mapFeatures ?? [];

const squash = Math.cos((41 * Math.PI) / 180);
const cameras = features
  // Trailers move from one work zone to the next, so a saved position would soon be wrong.
  .filter((c) => c.__typename === "Camera" && c.active && /^I-80:/.test(c.title) && !/trailer/i.test(c.title))
  .map((c) => {
    const [lon, lat] = c.bbox;
    const away = ([, at]) => Math.hypot((at[1] - lon) * squash, at[0] - lat);
    const exit = Number(located.reduce((best, row) => (away(row) < away(best) ? row : best))[0]);
    const name = c.title.replace(/^I-80:\s*/, "").replace(/^I[- ]?80 at\s+/i, "").replace(/^(\d{3})$/, "Mile $1").replace(/^EB Rest Area$/, "Eastbound rest area");
    return { id: Number(c.uri.split("/")[1]), name, exit, lon };
  })
  .sort((a, b) => a.lon - b.lon)
  .map(({ id, name, exit }) => ({ id, name, exit }));
if (cameras.length < 60) throw new Error(`Only ${cameras.length} cameras came back; keeping the old file`);

writeFileSync(file("i80-cameras.json"), `${JSON.stringify({ source: "https://511.nebraska.gov/", asOf: new Date().toISOString().slice(0, 10), cameras }, null, 1)}\n`);
console.log(`${cameras.length} cameras`);
