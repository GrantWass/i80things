#!/usr/bin/env node
/**
 * Verify the exit pages.
 *
 *   npm run exits:check                      # data + notes, no server
 *   npm run exits:check -- --url http://localhost:3000
 *
 * Without --url it checks the inputs: every note key is a real exit, every
 * source path exists, no placeholder text, and every exit has the fields a
 * page needs. With --url it fetches all 79 pages and checks the rendered
 * output: 200, H1, canonical, mile, road, previous/next by mile order,
 * parseable JSON-LD, sitemap coverage, and that internal links resolve.
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};

const root = process.cwd();
const exits = JSON.parse(
  fs.readFileSync(path.join(root, "data", "i80-exits.json"), "utf8"),
).exits
  .slice()
  .sort((a, b) => a.mile - b.mile);
const notes = JSON.parse(
  fs.readFileSync(path.join(root, "data", "exit-notes.json"), "utf8"),
).notes ?? {};
const services = JSON.parse(
  fs.readFileSync(path.join(root, "data", "exit-services.json"), "utf8"),
).exits;
function envSite() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  try {
    const line = fs
      .readFileSync(path.join(root, ".env.local"), "utf8")
      .split("\n")
      .find((entry) => entry.startsWith("NEXT_PUBLIC_SITE_URL="));
    if (line) return line.slice(line.indexOf("=") + 1).trim();
  } catch {
    /* no local env file */
  }
  return "https://www.i80things.com";
}

const site = envSite().replace(/\/$/, "");

const problems = [];
const fail = (kind, detail) => problems.push({ kind, detail });

/* ---------------------------------------------------------------- inputs -- */

const exitNumbers = new Set(exits.map((row) => row.exit));
for (const [key, note] of Object.entries(notes)) {
  const number = Number(key);
  if (!exitNumbers.has(number)) fail("note-key", `exit ${key} is not in data/i80-exits.json`);
  if (!Number.isInteger(number) || String(number) !== key) fail("note-key", `exit ${key} is not a canonical number`);
  if (typeof note.role !== "string") {
    fail("note-role", `exit ${key} has no role`);
  } else {
    if (note.role.length < 40 || note.role.length > 320) fail("note-role", `exit ${key}: role is ${note.role.length} chars`);
    if (!/[.!?]$/.test(note.role)) fail("note-role", `exit ${key}: role does not end with a sentence mark`);
    if (/\b(undefined|NaN|TBD|TODO)\b/.test(note.role)) fail("note-role", `exit ${key}: placeholder text`);
  }
  if (!Array.isArray(note.sources) || note.sources.length === 0) {
    fail("note-source", `exit ${key} has no sources`);
  } else {
    for (const source of note.sources) {
      if (!fs.existsSync(path.join(root, source))) {
        fail("note-source", `exit ${key}: ${source} does not exist`);
      }
    }
  }
}

for (const row of exits) {
  if (!Number.isInteger(row.exit)) fail("data", `bad exit number ${row.exit}`);
  if (!Number.isFinite(row.mile)) fail("data", `exit ${row.exit}: bad mile`);
  for (const key of ["truckStops", "fuel", "food", "lodging"]) {
    if (!Array.isArray(services[row.exit]?.[key]?.places)) fail("services", `exit ${row.exit}: no ${key} in data/exit-services.json`);
  }
  if (!row.road || row.road.trim().length < 3) fail("data", `exit ${row.exit}: missing road`);
}

/* ------------------------------------------------------------------ pages -- */

const base = arg("url");
if (base) {
  const origin = base.replace(/\/$/, "");
  const sitemap = await (await fetch(`${origin}/sitemap.xml`)).text();
  const sitemapUrls = new Set(
    [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]),
  );
  const linkCache = new Map();
  const status = async (href) => {
    if (!linkCache.has(href)) {
      const res = await fetch(`${origin}${href}`, { redirect: "manual" });
      linkCache.set(href, res.status);
    }
    return linkCache.get(href);
  };

  for (let i = 0; i < exits.length; i += 1) {
    const row = exits[i];
    const res = await fetch(`${origin}/exits/${row.exit}`);
    if (res.status !== 200) {
      fail("http", `exit ${row.exit}: status ${res.status}`);
      continue;
    }
    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ");

    if (!text.includes(`Exit ${row.exit}`)) fail("h1", `exit ${row.exit}: H1 missing`);
    if (
      !html.includes(`rel="canonical" href="${site}/exits/${row.exit}"`) &&
      !html.includes(`href="${site}/exits/${row.exit}" rel="canonical"`)
    ) {
      fail("canonical", `exit ${row.exit}: canonical is not ${site}/exits/${row.exit}`);
    }
    if (!text.includes(row.mile.toFixed(1))) fail("mile", `exit ${row.exit}: mile not rendered`);
    if (!text.includes(row.road.slice(0, 24))) fail("road", `exit ${row.exit}: road not rendered`);
    if (!text.includes("OpenStreetMap contributors")) fail("credit", `exit ${row.exit}: OpenStreetMap is not credited`);
    if (!sitemapUrls.has(`${site}/exits/${row.exit}`)) fail("sitemap", `exit ${row.exit}: missing from sitemap`);
    for (const bad of ["undefined", "NaN", "[object Object]"]) {
      if (text.includes(bad)) fail("placeholder", `exit ${row.exit}: found "${bad}"`);
    }

    const previous = exits[i - 1];
    const next = exits[i + 1];
    if (previous && !html.includes(`href="/exits/${previous.exit}"`)) {
      fail("prev", `exit ${row.exit}: no link to ${previous.exit}`);
    }
    if (next && !html.includes(`href="/exits/${next.exit}"`)) {
      fail("next", `exit ${row.exit}: no link to ${next.exit}`);
    }

    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    if (!blocks.length) fail("jsonld", `exit ${row.exit}: none`);
    for (const block of blocks) {
      try {
        if (!JSON.stringify(JSON.parse(block[1])).includes(`Exit ${row.exit}`)) {
          fail("jsonld", `exit ${row.exit}: does not mention the exit`);
        }
      } catch {
        fail("jsonld", `exit ${row.exit}: invalid JSON`);
      }
    }

    const hrefs = [...new Set([...html.matchAll(/href="(\/[^"#?]*)"/g)].map((match) => match[1]))];
    for (const href of hrefs) {
      if (!/^\/(exits|cities|news)\//.test(href)) continue;
      if ((await status(href)) !== 200) fail("link", `exit ${row.exit}: ${href} is not 200`);
    }
  }
}

/* ----------------------------------------------------------------- report -- */

const byKind = new Map();
for (const problem of problems) {
  byKind.set(problem.kind, (byKind.get(problem.kind) ?? 0) + 1);
}

console.log(
  `exits: ${exits.length} · notes: ${Object.keys(notes).length} · ` +
    (base ? `pages fetched from ${base}` : "inputs only (pass --url to check pages)"),
);
for (const [kind, count] of byKind) console.log(`  ${kind}: ${count}`);
for (const problem of problems.slice(0, 40)) console.log(`  [${problem.kind}] ${problem.detail}`);

console.log(problems.length ? `\nFAIL — ${problems.length} problem(s)` : "\nPASS");
process.exit(problems.length ? 1 : 0);
