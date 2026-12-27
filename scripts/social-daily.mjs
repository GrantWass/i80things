#!/usr/bin/env node
/**
 * Post the day's lead story to Instagram and the Facebook Page.
 *
 * Runs after the daily desk publishes, and is safe to rerun: publish-social.mjs
 * skips a story that is already up. Waits for the Vercel deploy so the social
 * image URL resolves.
 *
 *   npm run social:daily                        # dry run
 *   npm run social:daily -- --publish
 *   npm run social:daily -- --slug <slug> --publish
 *   npm run social:daily -- --date 2026-11-08 --publish
 *   npm run social:daily -- --all --publish     # every story dated that day
 *
 * A posting failure exits non-zero so the daily run reports it.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import matter from "gray-matter";

const args = process.argv.slice(2);
const has = (name) => args.includes(`--${name}`);
const value = (name) => {
  const index = args.indexOf(`--${name}`);
  if (index === -1) return null;
  const next = args[index + 1];
  return next && !next.startsWith("--") ? next : null;
};

const shouldPublish = has("publish");
const postAll = has("all");
const slugArg = value("slug");
const dateArg = value("date");
const waitSeconds = Number(value("wait") ?? 600);
const tz = "America/Chicago";

try {
  process.loadEnvFile?.(".env.local");
} catch {
  /* no local env file */
}

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/$/, "");

if (!siteUrl || !siteUrl.startsWith("https://")) {
  console.error("Set NEXT_PUBLIC_SITE_URL to the public HTTPS deployment.");
  process.exit(1);
}

const dateKey = (iso) => {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(date);
};

const today = dateKey(new Date().toISOString());
const targetDate = dateArg || today;

const dir = path.join(process.cwd(), "content", "posts");
const posts = fs
  .readdirSync(dir)
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => {
    const { data } = matter(fs.readFileSync(path.join(dir, file), "utf8"));
    return {
      slug: file.replace(/\.mdx$/, ""),
      title: String(data.title || "").trim(),
      draft: Boolean(data.draft),
      dateKey: dateKey(data.date),
      time: data.date ? new Date(data.date).getTime() : 0,
    };
  })
  .filter((post) => !post.draft && post.title);

let candidates;
if (slugArg) {
  const match = posts.find((post) => post.slug === slugArg);
  if (!match) {
    console.error(`No published post at content/posts/${slugArg}.mdx`);
    process.exit(1);
  }
  candidates = [match];
} else {
  candidates = posts
    .filter((post) => post.dateKey === targetDate)
    .sort((a, b) => b.time - a.time);
}

if (!candidates.length) {
  console.log(`No new story dated ${targetDate} (${tz}). Nothing to post.`);
  process.exit(0);
}

// Post oldest first so the newest story ends up at the top of both feeds.
const selected = postAll ? [...candidates].reverse() : candidates.slice(0, 1);
const count = selected.length;

const reachable = async (url) => {
  try {
    const res = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(10000),
    });
    return res.status === 200;
  } catch {
    return false;
  }
};

async function waitForDeploy(slug) {
  if (waitSeconds <= 0) return true;
  const article = `${siteUrl}/news/${slug}`;
  const image = `${siteUrl}/api/social/${slug}`;
  const deadline = Date.now() + waitSeconds * 1000;
  process.stdout.write(`Waiting for ${slug} to deploy`);
  while (Date.now() < deadline) {
    if ((await reachable(article)) && (await reachable(image))) {
      process.stdout.write(" — live.\n");
      return true;
    }
    process.stdout.write(".");
    await new Promise((resolve) => setTimeout(resolve, 15000));
  }
  process.stdout.write("\n");
  return false;
}

function post(platform, slug, extra) {
  const script = path.join("scripts", "publish-social.mjs");
  const res = spawnSync(process.execPath, [script, "--platform", platform, "--slug", slug, ...extra], {
    stdio: "inherit",
  });
  return res.status === 0;
}

let failures = 0;

for (const story of selected) {
  console.log(`\n=== ${story.title}`);
  console.log(`    ${siteUrl}/news/${story.slug}`);

  if (shouldPublish && !(await waitForDeploy(story.slug))) {
    console.error(`    Not live after ${waitSeconds}s; skipped to avoid a broken image URL.`);
    failures += 1;
    continue;
  }

  const extra = [...(count > 1 ? ["--direct-link"] : []), ...(shouldPublish ? ["--publish"] : [])];
  for (const platform of ["instagram", "facebook"]) {
    if (!post(platform, story.slug, extra)) failures += 1;
  }
}

if (failures) {
  console.error(`\n${failures} social action(s) failed.`);
  process.exit(1);
}
console.log("\nSocial step complete.");
