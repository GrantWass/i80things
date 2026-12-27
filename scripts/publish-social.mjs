#!/usr/bin/env node
/**
 * Post one story to Instagram or the Facebook Page. Dry run unless --publish.
 *
 *   npm run social:instagram -- --slug <slug> [--publish] [--direct-link]
 *   npm run social:facebook  -- --slug <slug> [--publish]
 *
 * This writes the caption and picks the images; the shared `crosspost` command
 * (studio/posting) holds the Meta login and does the posting. It skips a story
 * whose title is already in the account's recent posts.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import matter from "gray-matter";
import { socialGuard } from "../lib/social-guard.mjs";

const args = process.argv.slice(2);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const platform = value("--platform");
const slug = value("--slug");
if (!["instagram", "facebook"].includes(platform) || !slug) {
  fail("Usage: npm run social:instagram|social:facebook -- --slug <slug> [--publish]");
}

// Local runs do not inherit Vercel env; pick up .env.local (gitignored).
try {
  process.loadEnvFile?.(".env.local");
} catch {
  /* no local env file */
}
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");
if (!siteUrl.startsWith("https://")) fail("Set NEXT_PUBLIC_SITE_URL to the public HTTPS deployment.");

const file = path.join("content", "posts", `${slug}.mdx`);
if (!fs.existsSync(file)) fail(`No post at ${file}`);
const { data } = matter(fs.readFileSync(file, "utf8"));
if (data.draft) fail("Refusing to post a draft.");

const gallery = (Array.isArray(data.images) ? data.images : []).filter(
  (image) => typeof image?.src === "string" && image.src.trim(),
);
const cityTag =
  data.city && data.city !== "statewide" ? `#${String(data.city).replace(/-/g, "")}` : null;
const hooks = {
  crashes: "Heads up, I-80 drivers.",
  "road-conditions":
    platform === "instagram" ? "Planning an I-80 drive? Start here." : "Before you drive I-80.",
  weather: "Before you drive I-80 today.",
  "state-patrol": "From the Nebraska State Patrol.",
  travel: "Nebraska I-80 road-trip note.",
  community: "Along the corridor.",
  business: "What's moving on I-80.",
  explainers: "I-80, explained.",
};
const hook = hooks[(data.topics ?? [])[0]] ?? "Nebraska I-80 news.";

function instagram() {
  const numbered = gallery.map((image, i) => ({ n: i + 1, use: image.instagram ?? i === 0 }));
  const flagged = numbered.filter((image) => image.use);
  let picks = (flagged.length ? flagged : numbered.slice(0, 1)).map((image) => image.n);
  if (!picks.length && data.image) picks = [1];
  if (picks.length > 10) console.error(`Only the first 10 of ${picks.length} images will be posted.`);
  // A burst of posts all say "link in bio", but the bio resolves to the newest
  // story, so several at once use the direct URL instead.
  const link = args.includes("--direct-link")
    ? `Full story: ${siteUrl}/news/${slug}`
    : "Full story → link in bio.";
  const tags = ["#Nebraska", "#I80", "#NebraskaNews", cityTag].filter(Boolean).join(" ");
  return {
    images: picks.length
      ? picks.slice(0, 10).map((n) => `${siteUrl}/api/social/${slug}?image=${n}`)
      : [`${siteUrl}/api/social/${slug}`],
    caption: (
      data.instagramCaption || [hook, "", data.title, "", data.dek, "", link, "", tags].join("\n")
    ).slice(0, 2200),
  };
}

function facebook() {
  // Facebook gets a 1.91:1 render that spans the post width. Without a gallery
  // the route draws a branded card, but only when `image` is left out.
  const first = gallery.findIndex((image) => image.instagram !== false);
  const pick = gallery.length ? `image=${Math.max(first, 0) + 1}&` : "";
  const summary = Array.isArray(data.summary) ? data.summary : String(data.summary || "").split("\n");
  const fact = summary.map((line) => String(line).replace(/\s+/g, " ").trim()).find(Boolean) ?? "";
  const link = `${siteUrl}/news/${slug}?utm_source=facebook&utm_medium=page&utm_campaign=daily`;
  const tags = ["#Nebraska", "#I80", cityTag].filter(Boolean).join(" ");
  return {
    images: [`${siteUrl}/api/social/${slug}?${pick}format=facebook`],
    caption: (
      data.facebookCaption ||
      [hook, "", data.title, "", data.dek, "", fact, "", `Full story: ${link}`, "", tags]
        .filter((part, i, all) => part !== "" || all[i - 1] !== "")
        .join("\n")
        .trim()
    ).slice(0, 63206),
  };
}

const { images, caption } = platform === "instagram" ? instagram() : facebook();

function crosspost(...extra) {
  const run = spawnSync(
    "crosspost",
    ["post", ...images, "--to", "i80things", "--only", platform, `--caption=${caption}`,
      `--unless-recent=${data.title}`, "--json", ...extra],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  if (run.error) fail(`Could not run crosspost (${run.error.message}). See studio/posting/README.md.`);
  if (!run.stdout.trim()) process.exit(run.status || 1);
  return JSON.parse(run.stdout)[platform];
}

if (crosspost("--dry-run").state === "skipped" || !args.includes("--publish")) process.exit(0);

const guard = socialGuard({ platform, slug });
try {
  guard.assertCanPost();
} catch (error) {
  fail(error.message);
}
const result = crosspost("--yes");
if (result.state === "posted") guard.record("published", { url: result.url });
else if (result.state !== "skipped") fail(`${platform}: ${result.note || result.state}`);
