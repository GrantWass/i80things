#!/usr/bin/env node
/**
 * Internal-link audit for I-80 Things.
 *
 *   node scripts/link-audit.mjs          human-readable tables
 *   node scripts/link-audit.mjs --json   machine-readable report
 *
 * What it does
 *  1. Discovers every page route under app/ (page.tsx). Dynamic routes are
 *     expanded from the same data the site renders: stories from
 *     content/posts/*.mdx, hubs from data/places.ts, topics/authors from their
 *     data files, and exits from data/i80-exits.json.
 *  2. Scans app/, components/, content/ and lib/ for internal hrefs:
 *       href="/x"   href={'/x'}   href={`/x/${...}`}   [label](/x)
 *     A dynamic href such as `/cities/${place.slug}` counts as an inbound
 *     link to every matching `/cities/<slug>` route. A link whose literal
 *     target is the page it lives on is ignored as a self-link.
 *  3. Reports the categories in the task: zero-inbound routes, stories
 *     without a direct body link to their town hub, towns without stories,
 *     exits without inbound links, and sitemap-only pages.
 *
 * Heuristics (deliberately simple, and therefore explicit)
 *  - Only page.tsx files are audited. Route handlers (feed.xml, sitemap,
 *    robots, API) are infrastructure, not pages, and are ignored.
 *  - Components in components/ and lib/ are treated as site-wide: a link in
 *    the header or footer is real inbound for every page it renders on.
 *  - Links inside content/posts/*.mdx belong to that story page only.
 *  - Category (b) looks at the story body, not the shared article template.
 *    The template (CorridorLinks plus breadcrumb/sidebar) guarantees a hub
 *    link for every place story; the body check is an editorial coverage
 *    metric, not an orphan signal.
 *  - The /admin subtree is auth-gated and carries robots noindex. It is
 *    reported but never fails the gate.
 *
 * Orphan gate (documented threshold)
 *  A public page is a real orphan when it has zero inbound internal links
 *  (the sitemap does not count — it is a file, not a link). The threshold is
 *  zero such pages: the process exits 1 if any exist. Coverage gaps (b, c)
 *  and skipped checks never fail the command; they are reporting only.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const jsonOutput = process.argv.includes("--json");

/** Page subtrees that are intentionally not linked from the public site. */
const NON_PUBLIC_PREFIXES = ["/admin"];

const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "public", "scripts"]);

function walk(dir, extensions, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, extensions, out);
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function toPosix(file) {
  return path.relative(root, file).split(path.sep).join("/");
}

function read(file) {
  return fs.readFileSync(file, "utf8");
}

function unique(values) {
  return [...new Set(values)];
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* ------------------------------------------------------------------ data */

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)\s*(?:\r?\n|$)/);
  if (!match) return { data: {}, body: raw };
  const data = {};
  for (const line of match[1].split(/\r?\n/)) {
    const field = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (!field) continue;
    let value = field[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    data[field[1]] = value;
  }
  return { data, body: raw.slice(match[0].length) };
}

function readStories() {
  const dir = path.join(root, "content", "posts");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => /\.mdx?$/.test(name) && !name.startsWith("."))
    .map((name) => {
      const raw = read(path.join(dir, name));
      const { data, body } = parseFrontmatter(raw);
      return {
        slug: name.replace(/\.mdx?$/, ""),
        city: (data.city || "statewide").trim(),
        draft: String(data.draft || "").toLowerCase() === "true",
        body,
      };
    });
}

function slugsFrom(file) {
  if (!fs.existsSync(file)) return [];
  return unique(
    [...read(file).matchAll(/^\s*slug:\s*["']([^"']+)["']/gm)].map(
      (match) => match[1],
    ),
  );
}

function readExits() {
  const file = path.join(root, "data", "i80-exits.json");
  if (!fs.existsSync(file)) return [];
  try {
    return JSON.parse(read(file)).exits ?? [];
  } catch {
    return [];
  }
}

const stories = readStories();
const publishedStories = stories.filter((story) => !story.draft);
const storySlugs = publishedStories.map((story) => story.slug);
const placeSlugs = slugsFrom(path.join(root, "data", "places.ts"));
const topicSlugs = slugsFrom(path.join(root, "data", "topics.ts"));
const authorSlugs = slugsFrom(path.join(root, "data", "authors.ts"));
const exitRecords = readExits();
const exitNumbers = exitRecords.map((record) => String(record.exit));

/* ----------------------------------------------------------------- routes */

function routeFromPageFile(relative) {
  const withoutPrefix = relative.replace(/^app/, "").replace(/\/?page\.tsx$/, "");
  const segments = withoutPrefix
    .split("/")
    .filter(Boolean)
    .filter((segment) => !/^\(.*\)$/.test(segment)); // route groups
  return `/${segments.join("/")}`;
}

const pageFiles = walk(path.join(root, "app"), ["/page.tsx", "page.tsx"]).filter(
  (file) => path.basename(file) === "page.tsx",
);

const routeTemplates = pageFiles
  .map((file) => ({
    file,
    template: routeFromPageFile(toPosix(file)),
  }))
  .sort((a, b) => a.template.localeCompare(b.template));

/** Expand one dynamic template against the site's data. Unknown → []. */
function expandRoute(template) {
  const params = [...template.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1]);
  if (params.length === 0) return [template];
  if (params.length > 1) return []; // not used in this app
  const param = params[0];
  if (param.startsWith("...")) return [];

  let values = [];
  if (template.startsWith("/news/")) values = storySlugs;
  else if (template.startsWith("/cities/")) values = placeSlugs;
  else if (template.startsWith("/topics/")) values = topicSlugs;
  else if (template.startsWith("/authors/")) values = authorSlugs;
  else if (template.startsWith("/exits/")) values = exitNumbers;
  else return [];

  return values.map((value) => template.replace(`[${param}]`, value));
}

const routes = [];
for (const entry of routeTemplates) {
  const concrete = expandRoute(entry.template);
  for (const route of concrete) {
    routes.push({ route, template: entry.template, file: entry.file });
  }
}
const routeSet = new Set(routes.map((entry) => entry.route));

const exitRouteTemplate = routeTemplates.find((entry) =>
  /^\/exits\/\[(?:exit|number|n)\]$/.test(entry.template),
);

/* ------------------------------------------------------------------ links */

const linkFiles = [
  ...walk(path.join(root, "app"), [".ts", ".tsx", ".md", ".mdx"]),
  ...walk(path.join(root, "components"), [".ts", ".tsx", ".md", ".mdx"]),
  ...walk(path.join(root, "content"), [".ts", ".tsx", ".md", ".mdx"]),
  ...walk(path.join(root, "lib"), [".ts", ".tsx", ".md", ".mdx"]),
];

/** Normalise a raw href into a literal path or a dynamic prefix. */
function normaliseTarget(raw) {
  let value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  const hash = value.search(/[#?]/);
  if (hash !== -1) value = value.slice(0, hash);
  if (!value) return null;

  if (value.includes("${")) {
    const prefix = value.slice(0, value.indexOf("${"));
    if (!prefix || prefix === "/") return null;
    return { dynamic: true, prefix: prefix.endsWith("/") ? prefix : `${prefix}/` };
  }

  const literal = value.length > 1 ? value.replace(/\/+$/, "") : value;
  return { dynamic: false, path: literal || "/" };
}

function extractTargets(text) {
  const raw = [];
  const patterns = [
    /href\s*=\s*"([^"]*)"/g,
    /href\s*=\s*'([^']*)'/g,
    /href\s*=\s*\{\s*"([^"]*)"/g,
    /href\s*=\s*\{\s*'([^']*)'/g,
    /href\s*=\s*\{\s*`([^`]*)`/g,
    /`(\/[^`]*)`/g, // template literals, including ternaries
    /href:\s*["']([^"']+)["']/g, // nav/data registries rendered via href={item.href}
    /\]\(\s*(\/[^)\s]+)/g, // markdown links
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) raw.push(match[1]);
  }
  const targets = raw.map(normaliseTarget).filter(Boolean);
  const seen = new Set();
  return targets.filter((target) => {
    const key = target.dynamic ? `d:${target.prefix}` : `l:${target.path}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sourceRouteFor(file) {
  const relative = toPosix(file);
  if (relative.startsWith("content/posts/")) {
    return `/news/${path.basename(relative).replace(/\.mdx?$/, "")}`;
  }
  if (relative.startsWith("app/") && relative.endsWith("page.tsx")) {
    return routeFromPageFile(relative);
  }
  return null; // shared component/module: counts as site-wide inbound
}

function targetMatches(target, route) {
  if (target.dynamic) {
    if (!route.startsWith(target.prefix)) return false;
    const rest = route.slice(target.prefix.length);
    return rest.length > 0 && !rest.includes("/");
  }
  return route === target.path;
}

const inbound = new Map(routes.map((entry) => [entry.route, new Set()]));
let internalHrefCount = 0;

for (const file of linkFiles) {
  const text = read(file);
  const targets = extractTargets(text);
  if (!targets.length) continue;
  internalHrefCount += targets.length;
  const source = sourceRouteFor(file);

  for (const target of targets) {
    if (source && !target.dynamic && target.path === source) continue; // self-link
    for (const route of routeSet) {
      if (!targetMatches(target, route)) continue;
      inbound.get(route).add(toPosix(file));
    }
  }
}

function inboundCount(route) {
  return inbound.get(route)?.size ?? 0;
}

/* --------------------------------------------------------------- findings */

const sortedRoutes = routes.map((entry) => entry.route).sort();

const zeroInbound = sortedRoutes.filter((route) => inboundCount(route) === 0);

const isExitRoute = (route) =>
  Boolean(exitRouteTemplate) &&
  exitRouteTemplate.template.replace(/\[[^\]]+\]/, "") ===
    route.slice(0, route.lastIndexOf("/") + 1) &&
  /^\/exits\/\d+$/.test(route);

const zeroInboundNonExit = zeroInbound.filter((route) => !isExitRoute(route));
const zeroInboundExits = zeroInbound.filter(isExitRoute);

const placeSet = new Set(placeSlugs);
const storyHubMissing = publishedStories
  .filter((story) => placeSet.has(story.city))
  .filter((story) => {
    const href = `/cities/${story.city}`;
    const pattern = new RegExp(
      `\\]\\(\\s*${escapeRegExp(href)}(?:[)#?\\s]|$)|href\\s*=\\s*["'\`]${escapeRegExp(href)}(?:["'\`#?])`,
    );
    return !pattern.test(story.body);
  })
  .map((story) => ({ slug: story.slug, city: story.city }));

const storyCities = new Set(publishedStories.map((story) => story.city));
const townsWithoutStories = placeSlugs.filter((slug) => !storyCities.has(slug));

/* ---------------------------------------------------------------- sitemap */

const sitemapFile = path.join(root, "app", "sitemap.ts");
const sitemapText = fs.existsSync(sitemapFile) ? read(sitemapFile) : "";
const sitemapRoutes = new Set();
if (sitemapText) {
  if (/url:\s*site\.url\b/.test(sitemapText)) sitemapRoutes.add("/");
  for (const match of sitemapText.matchAll(/\$\{site\.url\}(\/[a-z0-9-]+)/gi)) {
    sitemapRoutes.add(match[1]);
  }
  // The dynamic families below are generated in code, so mark every concrete
  // route of a family the sitemap actually enumerates.
  if (/getAllPosts|posts\.map/.test(sitemapText)) storySlugs.forEach((slug) => sitemapRoutes.add(`/news/${slug}`));
  if (/places\.map/.test(sitemapText)) placeSlugs.forEach((slug) => sitemapRoutes.add(`/cities/${slug}`));
  if (/topics\.map/.test(sitemapText)) topicSlugs.forEach((slug) => sitemapRoutes.add(`/topics/${slug}`));
  if (/authors\.map/.test(sitemapText)) authorSlugs.forEach((slug) => sitemapRoutes.add(`/authors/${slug}`));
  if (/exits\.map/.test(sitemapText)) exitNumbers.forEach((exit) => sitemapRoutes.add(`/exits/${exit}`));
}

const sitemapOnly = zeroInbound.filter((route) => sitemapRoutes.has(route));

/* ------------------------------------------------------------------ gate */

const isNonPublic = (route) =>
  NON_PUBLIC_PREFIXES.some(
    (prefix) => route === prefix || route.startsWith(`${prefix}/`),
  );
const publicOrphans = zeroInbound.filter((route) => !isNonPublic(route));

/* ---------------------------------------------------------------- report */

const report = {
  generatedAt: new Date().toISOString(),
  totals: {
    pages: sortedRoutes.length,
    stories: publishedStories.length,
    drafts: stories.length - publishedStories.length,
    towns: placeSlugs.length,
    exits: exitNumbers.length,
    internalHrefs: internalHrefCount,
  },
  zeroInboundRoutes: zeroInboundNonExit,
  sitemapOnlyRoutes: sitemapOnly,
  storiesMissingTownHubLink: storyHubMissing,
  townsWithoutStories,
  exits: exitRouteTemplate
    ? {
        checked: true,
        template: exitRouteTemplate.template,
        zeroInbound: zeroInboundExits,
      }
    : {
        checked: false,
        reason: "no app/exits/[exit] page route yet",
        zeroInbound: [],
      },
  orphanGate: {
    publicOrphans,
    failed: publicOrphans.length > 0,
  },
};

if (jsonOutput) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = report.orphanGate.failed ? 1 : 0;
} else {
  const lines = [];
  const list = (items, render, limit = 20) => {
    if (!items.length) {
      lines.push("    none");
      return;
    }
    items.slice(0, limit).forEach((item) => lines.push(`    ${render(item)}`));
    if (items.length > limit) lines.push(`    …and ${items.length - limit} more`);
  };

  lines.push("I-80 Things — internal link audit");
  lines.push(
    `${report.totals.stories} stories` +
      (report.totals.drafts ? ` (+${report.totals.drafts} draft)` : "") +
      ` · ${report.totals.towns} towns · ${report.totals.exits} exits · ` +
      `${report.totals.pages} page routes · ` +
      `${report.totals.internalHrefs} internal hrefs`,
  );
  lines.push("");

  lines.push(`(a) Non-exit pages with zero inbound links: ${zeroInboundNonExit.length}`);
  list(
    zeroInboundNonExit,
    (route) => `${route}${isNonPublic(route) ? "  (non-public, ignored by gate)" : ""}`,
  );
  lines.push("");

  lines.push(
    `(b) Stories with no direct body link to their town hub: ` +
      `${storyHubMissing.length} of ${publishedStories.filter((story) => placeSet.has(story.city)).length}`,
  );
  list(storyHubMissing, (story) => `${story.slug}  (${story.city})`);
  lines.push(
    "    note: the shared article template still links the hub; this counts" +
      " direct body links only.",
  );
  lines.push("");

  lines.push(`(c) Town hubs with zero stories: ${townsWithoutStories.length}`);
  list(townsWithoutStories, (slug) => `/cities/${slug}`);
  lines.push("");

  if (report.exits.checked) {
    lines.push(
      `(d) Exit pages with zero inbound links: ${zeroInboundExits.length} ` +
        `(template ${report.exits.template})`,
    );
    list(zeroInboundExits, (route) => route);
  } else {
    lines.push(
      "(d) Exit pages with zero inbound links: skipped — " +
        "no app/exits/[exit] page route yet",
    );
  }
  lines.push("");

  lines.push(`(e) Pages reachable only from the sitemap: ${sitemapOnly.length}`);
  list(sitemapOnly, (route) => route);
  lines.push("");

  lines.push(
    `Orphan gate: ${report.orphanGate.failed ? "FAIL" : "PASS"} — ` +
      `${publicOrphans.length} public page(s) with zero inbound links ` +
      "(threshold: 0)",
  );
  if (publicOrphans.length) {
    list(publicOrphans, (route) => route);
  }

  process.stdout.write(`${lines.join("\n")}\n`);
  process.exitCode = report.orphanGate.failed ? 1 : 0;
}
