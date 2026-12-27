#!/usr/bin/env node
/**
 * Has the desk already published today?
 *
 *   node scripts/desk-due.mjs        # exit 0 = due, 3 = already published
 *
 * The scheduled job can fire more than once (launchd after a wake, a manual
 * retry, a cloud run). A clock-based guard skips late runs, which is how the
 * desk sat idle for a week. This checks the content instead: if a non-draft
 * story dated today already exists in America/Chicago, the run is done.
 *
 *   DAILY_RUN_FORCE=1                # ignore the check
 */
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const tz = "America/Chicago";
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: tz,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());

if (process.env.DAILY_RUN_FORCE === "1") {
  console.log(`desk-due: forced (today ${today})`);
  process.exit(0);
}

const dir = path.join(process.cwd(), "content", "posts");
let published = null;

for (const file of fs.readdirSync(dir)) {
  if (!file.endsWith(".mdx")) continue;
  const { data } = matter(fs.readFileSync(path.join(dir, file), "utf8"));
  if (data.draft) continue;
  const date = String(data.date ?? "").slice(0, 10);
  if (date === today) {
    published = file.replace(/\.mdx$/, "");
    break;
  }
}

if (published) {
  console.log(`desk-due: already published today (${published}); skipping`);
  process.exit(3);
}

console.log(`desk-due: due for ${today}`);
process.exit(0);
