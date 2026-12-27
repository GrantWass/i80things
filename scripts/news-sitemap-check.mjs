#!/usr/bin/env node
/**
 * Validate /news-sitemap.xml against Google's news sitemap spec.
 *
 *   npm run news:check
 *   node scripts/news-sitemap-check.mjs --url https://i80things.vercel.app/news-sitemap.xml
 *
 * No dependencies. Exits 1 if any rule is broken, 0 otherwise (warnings are
 * allowed and are printed with the fix). The empty-sitemap case is a warning,
 * not an error: Google documents that a news sitemap goes empty when nothing
 * was published in the last two days.
 *
 * Options:
 *   --url <url>     sitemap to fetch (default http://localhost:3000/news-sitemap.xml)
 *   --site <origin> expected canonical origin (default NEXT_PUBLIC_SITE_URL from
 *                   .env.local/.env, else https://i80things.vercel.app, the live host)
 *   --timeout <ms>  fetch timeout (default 20000)
 *   --help
 */

import { readFileSync } from "node:fs";
import path from "node:path";

const DEFAULT_URL = "http://localhost:3000/news-sitemap.xml";
const LIVE_ORIGIN = "https://i80things.vercel.app";

/** Google: at most 1,000 <news:news> entries per news sitemap. */
const MAX_NEWS_URLS = 1000;
/** Google: only articles created in the last two days. */
const MAX_AGE_HOURS = 48;
/** Tolerate small clock differences between the builder and this machine. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;
/** Tolerance so a story does not "expire" between generation and fetch. */
const AGE_GRACE_MS = 15 * 60 * 1000;

const NEWS_NS = "http://www.google.com/schemas/sitemap-news/0.9";
const IMAGE_NS = "http://www.google.com/schemas/sitemap-image/1.1";
const SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9";

const ISO_8601 =
  /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/;

// ---------------------------------------------------------------------------
// arguments
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const allowed = new Set(["url", "site", "timeout"]);
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      args.help = true;
      continue;
    }
    const match = /^--([a-z-]+)(?:=(.*))?$/.exec(arg);
    if (!match) {
      throw new Error(`Unknown argument: ${arg}`);
    }
    const [, key, inline] = match;
    if (!allowed.has(key)) {
      throw new Error(`Unknown argument: --${key}`);
    }
    const value = inline !== undefined ? inline : argv[++i];
    if (value === undefined || value === "") {
      throw new Error(`Missing value for --${key}`);
    }
    args[key] = value;
  }
  return args;
}

function help() {
  console.log(`News sitemap check — validates Google News sitemap rules.

Usage:
  npm run news:check
  node scripts/news-sitemap-check.mjs [--url <url>] [--site <origin>] [--timeout <ms>]

Defaults:
  --url      ${DEFAULT_URL}
  --site     NEXT_PUBLIC_SITE_URL from .env.local / .env, else ${LIVE_ORIGIN}

Checks:
  200 response, XML + sitemap/news/image namespaces, <= ${MAX_NEWS_URLS} URLs,
  absolute https <loc> on the expected origin, no duplicate <loc>,
  <news:name>, <news:language>, <news:title>, ISO 8601
  <news:publication_date> with timezone, publication dates within the last
  ${MAX_AGE_HOURS} hours and not in the future, absolute image <image:loc>.
  An empty sitemap is a warning, not an error.

Exit codes: 0 = pass (warnings allowed), 1 = errors.`);
}

function withScheme(value) {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`;
}

function normaliseOrigin(value) {
  return value.replace(/\/+$/, "");
}

/**
 * Minimal .env reader: we only need NEXT_PUBLIC_SITE_URL, and the repo does not
 * ship dotenv. Real environment variables always win.
 */
function readEnvOrigin(cwd) {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL;
  }
  for (const file of [".env.local", ".env"]) {
    let raw;
    try {
      raw = readFileSync(path.join(cwd, file), "utf8");
    } catch {
      continue;
    }
    for (const line of raw.split(/\r?\n/)) {
      const match = /^\s*(?:export\s+)?NEXT_PUBLIC_SITE_URL\s*=\s*(.*)\s*$/.exec(
        line,
      );
      if (match) {
        return match[1].replace(/^["']|["']$/g, "").trim();
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// issue collection
// ---------------------------------------------------------------------------

class Report {
  constructor() {
    this.errors = 0;
    this.warnings = 0;
    this.byKey = new Map();
  }

  add(level, check, message, options = {}) {
    if (level === "error") this.errors += 1;
    if (level === "warning") this.warnings += 1;
    const key = `${level}::${check}::${message}`;
    const existing = this.byKey.get(key);
    if (existing) {
      existing.count += 1;
      if (options.sample) existing.samples.push(options.sample);
      return;
    }
    this.byKey.set(key, {
      level,
      check,
      message,
      fix: options.fix,
      count: 1,
      samples: options.sample ? [options.sample] : [],
    });
  }

  error(check, message, options) {
    this.add("error", check, message, options);
  }

  warn(check, message, options) {
    this.add("warning", check, message, options);
  }

  get ok() {
    return this.errors === 0;
  }

  print() {
    const order = { error: 0, warning: 1 };
    const issues = [...this.byKey.values()].sort(
      (a, b) => order[a.level] - order[b.level],
    );
    if (!issues.length) {
      console.log("\nIssues\n  none");
      return;
    }
    console.log("\nIssues");
    for (const issue of issues) {
      const label = issue.level === "error" ? "ERROR" : "WARN ";
      console.log(`  ${label} ${issue.check}`);
      console.log(`        ${issue.message}${issue.count > 1 ? ` (${issue.count}×)` : ""}`);
      for (const sample of issue.samples.slice(0, 3)) {
        console.log(`        · ${sample}`);
      }
      if (issue.samples.length > 3) {
        console.log(`        · …and ${issue.samples.length - 3} more`);
      }
      if (issue.fix) console.log(`        fix: ${issue.fix}`);
    }
  }
}

// ---------------------------------------------------------------------------
// XML helpers (regex is enough for the flat shape of a sitemap)
// ---------------------------------------------------------------------------

function decodeXml(value) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) =>
      String.fromCharCode(parseInt(code, 16)),
    )
    .replace(/&amp;/g, "&");
}

function tag(block, name) {
  const match = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(block);
  return match ? decodeXml(match[1]).trim() : null;
}

function tags(block, name) {
  const found = [];
  const re = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g");
  let match;
  while ((match = re.exec(block)) !== null) {
    found.push(decodeXml(match[1]).trim());
  }
  return found;
}

function hoursAgo(date) {
  return (Date.now() - date.getTime()) / 3_600_000;
}

function ageLabel(date) {
  const hours = hoursAgo(date);
  return hours >= 0
    ? `${hours.toFixed(1)} h ago`
    : `in ${Math.abs(hours).toFixed(1)} h`;
}

function formatDate(date) {
  return date.toISOString().replace(".000Z", "Z");
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// ---------------------------------------------------------------------------
// checks
// ---------------------------------------------------------------------------

function checkNamespaces(xml, report) {
  const opening = /<urlset\b[^>]*>/.exec(xml);
  if (!opening) {
    report.error(
      "xml",
      "No <urlset> root element — this is not a sitemap.",
      { fix: "check app/news-sitemap.xml/route.ts returns <urlset …>.</urlset>" },
    );
    return;
  }
  const header = opening[0];
  const required = [
    ["sitemap", SITEMAP_NS],
    ["news", NEWS_NS],
  ];
  for (const [label, ns] of required) {
    if (!header.includes(ns)) {
      report.error(
        "namespaces",
        `Missing ${label} namespace ${ns}.`,
        { fix: `add xmlns:${label}="${ns}" to <urlset>` },
      );
    }
  }
  if (header.includes(IMAGE_NS) === false) {
    if (/<image:loc>/.test(xml)) {
      report.error(
        "namespaces",
        `Image tags present without the image namespace ${IMAGE_NS}.`,
        { fix: "add xmlns:image to <urlset>" },
      );
    } else {
      report.warn(
        "namespaces",
        "No image namespace declared — articles without a news image entry.",
        { fix: "declare xmlns:image and emit <image:image> per story" },
      );
    }
  }
  if (!/<\/urlset>\s*$/.test(xml)) {
    report.error("xml", "Missing closing </urlset> — the document is truncated.");
  }
}

function checkUrlCount(count, report) {
  if (count > MAX_NEWS_URLS) {
    report.error(
      "url-count",
      `${count} <url> entries — Google allows at most ${MAX_NEWS_URLS} per news sitemap.`,
      {
        fix: `cap the list at ${MAX_NEWS_URLS} and split older URLs into additional sitemaps`,
      },
    );
  }
}

function checkLoc(loc, expectedOrigin, report, seen) {
  if (!loc) {
    report.error("loc", "<url> has no <loc>.", {
      fix: "emit an absolute https <loc> for every url entry",
    });
    return;
  }
  if (loc.startsWith("http://")) {
    report.error("https", "Non-https <loc>.", {
      sample: loc,
      fix: "build URLs from the https origin; do not downgrade to http",
    });
  } else if (!/^https:\/\//i.test(loc)) {
    report.error("absolute-url", "<loc> is not an absolute URL.", {
      sample: loc,
      fix: "use absolute https URLs built from NEXT_PUBLIC_SITE_URL",
    });
  }

  let url;
  try {
    url = new URL(loc);
  } catch {
    report.error("absolute-url", "<loc> cannot be parsed as a URL.", {
      sample: loc,
    });
    return;
  }

  // The origin is only meaningful once the URL is absolute https; reporting it
  // for a relative or http:// URL would just duplicate the error above.
  const isHttps = /^https:\/\//i.test(loc);
  if (isHttps && expectedOrigin && url.origin !== expectedOrigin) {
    report.error(
      "origin",
      `<loc> is on ${url.origin} but the expected site origin is ${expectedOrigin}.`,
      {
        sample: loc,
        fix: "set NEXT_PUBLIC_SITE_URL to the live origin and redeploy",
      },
    );
  }

  if (seen.has(loc)) {
    report.error("duplicate-loc", "Duplicate <loc> in the sitemap.", {
      sample: loc,
    });
  }
  seen.add(loc);

  if (!url.pathname.startsWith("/news/")) {
    report.warn(
      "article-url",
      "URL is not an article path (/news/…).",
      { sample: loc, fix: "news sitemaps should list articles only" },
    );
  }
}

function checkNewsBlock(block, loc, report, stats) {
  const news = /<news:news>([\s\S]*?)<\/news:news>/.exec(block);
  if (!news) {
    report.error("news-news", "<url> has no <news:news> block.", {
      sample: loc,
      fix: "every entry needs <news:news> with publication, date and title",
    });
    return;
  }
  const newsBody = news[1];

  const publication = /<news:publication>([\s\S]*?)<\/news:publication>/.exec(
    newsBody,
  );
  if (!publication) {
    report.error("news-publication", "Missing <news:publication>.", {
      sample: loc,
      fix: "add <news:publication><news:name>…</news:name><news:language>en</news:language></news:publication>",
    });
  } else {
    const name = tag(publication[1], "news:name");
    const language = tag(publication[1], "news:language");
    if (!name) {
      report.error("news-name", "Missing or empty <news:name>.", {
        sample: loc,
        fix: "use the exact publication name registered in Publisher Center",
      });
    } else {
      stats.names.add(name);
    }
    if (!language) {
      report.error("news-language", "Missing or empty <news:language>.", {
        sample: loc,
        fix: "use a two- or three-letter ISO 639 code such as en",
      });
    } else if (!/^[a-z]{2,3}$/.test(language)) {
      report.error(
        "news-language",
        `<news:language> must be a two- or three-letter ISO 639 code, got "${language}".`,
        {
          sample: loc,
          fix: 'use "en", not "en-US"',
        },
      );
    } else {
      stats.languages.add(language);
    }
  }

  const title = tag(newsBody, "news:title");
  if (!title) {
    report.error("news-title", "Missing or empty <news:title>.", {
      sample: loc,
      fix: "emit the story headline in <news:title>",
    });
  }

  const rawDate = tag(newsBody, "news:publication_date");
  if (!rawDate) {
    report.error("news-publication-date", "Missing <news:publication_date>.", {
      sample: loc,
      fix: "emit the original publish time in ISO 8601",
    });
    return;
  }
  if (!ISO_8601.test(rawDate)) {
    report.error(
      "news-publication-date",
      `<news:publication_date> is not ISO 8601 with a timezone: "${rawDate}".`,
      {
        sample: loc,
        fix: "use YYYY-MM-DDThh:mm:ss+TZ, e.g. 2026-11-06T08:45:00-06:00",
      },
    );
    return;
  }
  if (!rawDate.includes("T")) {
    report.warn(
      "news-publication-date",
      "Date-only publication date — allowed, but the publication time is lost.",
      { sample: loc, fix: "include the time and timezone offset" },
    );
    return;
  }

  const published = new Date(rawDate);
  if (Number.isNaN(published.getTime())) {
    report.error(
      "news-publication-date",
      `<news:publication_date> cannot be parsed: "${rawDate}".`,
      { sample: loc },
    );
    return;
  }
  if (published.getTime() > Date.now() + CLOCK_SKEW_MS) {
    report.error(
      "future-date",
      `<news:publication_date> is in the future: ${rawDate}.`,
      {
        sample: loc,
        fix: "schedule the post instead of publishing a future date",
      },
    );
  }
  const age = hoursAgo(published);
  if (age > MAX_AGE_HOURS + AGE_GRACE_MS / 3_600_000) {
    report.error(
      "stale-entry",
      `Article is ${age.toFixed(1)} h old — news sitemaps may only list the last ${MAX_AGE_HOURS} h.`,
      {
        sample: `${loc} (${rawDate})`,
        fix: "filter entries by publish date; do not hand-edit the sitemap",
      },
    );
  }
  return published;
}

function checkImages(block, loc, report) {
  const images = tags(block, "image:loc");
  if (!images.length) {
    return 0;
  }
  for (const image of images) {
    if (!/^https:\/\//i.test(image)) {
      report.error("image-url", "Image <image:loc> is not absolute https.", {
        sample: `${loc} → ${image}`,
        fix: "run image paths through absoluteUrl()",
      });
      continue;
    }
    try {
      new URL(image);
    } catch {
      report.error("image-url", "Image <image:loc> cannot be parsed.", {
        sample: `${loc} → ${image}`,
      });
    }
  }
  return images.length;
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`news:check — ${error.message}`);
    console.error("Run with --help for usage.");
    process.exit(1);
  }
  if (args.help) {
    help();
    return;
  }

  const target = withScheme(args.url || DEFAULT_URL);
  const expectedOrigin = normaliseOrigin(
    args.site || readEnvOrigin(process.cwd()) || LIVE_ORIGIN,
  );
  const timeout = Number(args.timeout || 20_000);

  console.log("News sitemap check");
  console.log(`  url        ${target}`);
  console.log(`  expected   ${expectedOrigin}`);

  let response;
  let body;
  const started = Date.now();
  try {
    response = await fetch(target, {
      signal: AbortSignal.timeout(timeout),
      headers: { "user-agent": "i80things-news-check/1.0" },
      redirect: "follow",
    });
    body = await response.text();
  } catch (error) {
    console.log(`  status     unreachable (${error.message})`);
    console.error(
      "\nERROR  The sitemap could not be fetched.\n" +
        "        Is the site running? Start it with `npm run dev`, or check the\n" +
        "        production URL: --url https://i80things.vercel.app/news-sitemap.xml",
    );
    process.exit(1);
  }
  const elapsed = Date.now() - started;

  const contentType = response.headers.get("content-type") || "(none)";
  console.log(`  status     ${response.status} in ${elapsed} ms`);
  console.log(`  type       ${contentType}`);
  console.log(`  bytes      ${Buffer.byteLength(body, "utf8")}`);

  const report = new Report();

  if (!response.ok) {
    report.error(
      "http-status",
      `Expected HTTP 200, got ${response.status}.`,
      { fix: "check the route and the deployment" },
    );
  }
  if (!/xml/i.test(contentType)) {
    report.warn("content-type", `Unexpected content type: ${contentType}.`, {
      fix: 'return "application/xml; charset=utf-8"',
    });
  }
  if (!body.trim()) {
    report.error("empty-body", "The response body is empty.");
  }

  const xml = body.replace(/^\uFEFF/, "").trim();
  checkNamespaces(xml, report);

  const urlBlocks = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(
    (match) => match[1],
  );
  const openTags = (xml.match(/<url>/g) || []).length;
  const closeTags = (xml.match(/<\/url>/g) || []).length;
  if (openTags !== closeTags) {
    report.error(
      "xml",
      `Malformed XML: ${openTags} <url> vs ${closeTags} </url>.`,
      { fix: "re-check the template string in the route handler" },
    );
  }

  checkUrlCount(urlBlocks.length, report);

  const stats = {
    urls: urlBlocks.length,
    images: 0,
    names: new Set(),
    languages: new Set(),
    dates: [],
  };
  const seen = new Set();

  for (const block of urlBlocks) {
    const loc = tag(block, "loc");
    checkLoc(loc, expectedOrigin, report, seen);
    const published = checkNewsBlock(block, loc || "(no loc)", report, stats);
    if (published) stats.dates.push(published);
    stats.images += checkImages(block, loc || "(no loc)", report);
  }

  stats.dates.sort((a, b) => b - a);
  const newest = stats.dates[0];
  const oldest = stats.dates[stats.dates.length - 1];

  console.log("\nContent");
  console.log(`  urls       ${stats.urls}`);
  console.log(`  images     ${stats.images}`);
  console.log(
    `  publication ${[...stats.names].join(", ") || "—"}`,
  );
  console.log(`  language   ${[...stats.languages].join(", ") || "—"}`);
  if (newest) {
    console.log(`  newest     ${formatDate(newest)} (${ageLabel(newest)})`);
    console.log(`  oldest     ${formatDate(oldest)} (${ageLabel(oldest)})`);
  } else {
    console.log("  newest     —");
    console.log("  oldest     —");
  }

  if (stats.urls === 0) {
    report.warn(
      "empty-sitemap",
      "The sitemap has no <url> entries, so Google has nothing to crawl from it.",
      {
        fix: `publish a story — the news sitemap only lists articles from the last ${MAX_AGE_HOURS} hours`,
      },
    );
  }
  if (stats.names.size > 1) {
    report.error(
      "news-name",
      "More than one <news:name> value in the sitemap.",
      {
        sample: [...stats.names].join(" / "),
        fix: "use the single publication name registered in Publisher Center",
      },
    );
  }
  if (stats.urls > 0 && stats.images === 0) {
    report.warn(
      "image",
      "No image entries — News can use the sitemap without them, but images help Discover.",
      { fix: "emit <image:image><image:loc>" },
    );
  }

  report.print();

  const warningWord = plural(report.warnings, "warning");
  const errorWord = plural(report.errors, "error");
  console.log(
    `\nResult: ${
      report.ok
        ? report.warnings
          ? `PASS WITH WARNINGS (0 errors, ${warningWord})`
          : "PASS (0 errors, 0 warnings)"
        : `FAIL (${errorWord}, ${warningWord})`
    }`,
  );
  process.exit(report.ok ? 0 : 1);
}

main().catch((error) => {
  console.error(`news:check crashed: ${error.stack || error.message}`);
  process.exit(1);
});
