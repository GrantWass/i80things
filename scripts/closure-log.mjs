#!/usr/bin/env node
/**
 * Note when I-80 closes and reopens, in data/closures.json.
 *
 *   npm run closures
 *
 * launchd runs this every 15 minutes (npm run closures:install). It asks our own site, which
 * already reads Nebraska 511 every five minutes, so 511 gets no extra traffic. The file changes only
 * when a closure starts, changes or ends; the daily desk commits it. Closures that start and end
 * while this Mac is asleep are missed.
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { isRoadClosed } from "../lib/corridor-511.mjs";
import { updateLog } from "../lib/closure-log.mjs";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const file = join(root, "data/closures.json");
const stateFile = join(root, ".cache/closure-log.json");
const FRESH_MS = 10 * 60 * 1000;

async function read() {
  const response = await fetch("https://www.i80things.com/api/conditions", { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`/api/conditions answered ${response.status}`);
  return response.json();
}

let live = await read();
// The first visit after a quiet spell gets the old copy and starts a new one.
for (let tries = 0; tries < 3 && Date.now() - Date.parse(live.updated) > FRESH_MS; tries += 1) {
  await new Promise((done) => setTimeout(done, 5000));
  live = await read();
}
if (live.roadEventsError || !live.totalStatewideEvents) throw new Error("Nebraska 511 could not be read");
if (Date.now() - Date.parse(live.updated) > FRESH_MS) throw new Error(`/api/conditions is stuck at ${live.updated}`);

const before = readFileSync(file, "utf8");
const record = JSON.parse(before);
let lastCheck = null;
try {
  lastCheck = JSON.parse(readFileSync(stateFile, "utf8")).lastCheck;
} catch {
  /* first run */
}
const closures = updateLog(record.closures, live.roadEvents.filter(isRoadClosed), live.updated, lastCheck);
const after = `${JSON.stringify({ ...record, closures }, null, 1)}\n`;
if (after !== before) {
  writeFileSync(`${file}.tmp`, after);
  renameSync(`${file}.tmp`, file);
}
mkdirSync(join(root, ".cache"), { recursive: true });
writeFileSync(stateFile, JSON.stringify({ lastCheck: live.updated }));
console.log(`${live.updated} ${closures.filter((entry) => !entry.to).length} closed now, ${closures.length} on record${after === before ? "" : " (updated)"}`);
