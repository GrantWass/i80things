/**
 * Posting guard for the Graph API publishers.
 *
 * Three controls, all checked before a publish and recorded afterwards:
 *
 *   - SOCIAL_PAUSED=1        stop every post, everywhere, immediately
 *   - SOCIAL_DAILY_CAP       posts per platform per day (default 3)
 *   - SOCIAL_MIN_GAP_SECONDS minimum gap between posts (default 60)
 *
 * Every attempt — posted, dry run or blocked — is appended to
 * `.cache/social-calls.jsonl`. That file is the answer to "what automation?"
 * if Meta asks: endpoint, asset, time and outcome, one line per call.
 *
 * Cap and gap are per platform: one story posted to Instagram and Facebook
 * back-to-back is normal, while eight stories in three minutes is not.
 */
import fs from "node:fs";
import path from "node:path";

const STATE_FILE = path.join(".cache", "social-state.json");
const LOG_FILE = path.join(".cache", "social-calls.jsonl");
const DEFAULT_CAP = 3;
const DEFAULT_GAP_SECONDS = 60;

/** YYYY-MM-DD in the newsroom's timezone, so "today" matches the desk. */
function centralDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { days: {}, lastPostAt: {} };
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`);
}

function appendLog(entry) {
  fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
  fs.appendFileSync(LOG_FILE, `${JSON.stringify(entry)}\n`);
}

const truthy = (value) => /^(1|true|yes|on)$/i.test(String(value || "").trim());

/**
 * @param {{ platform: "instagram" | "facebook", slug?: string | null, env?: Record<string, string | undefined> }} options
 */
export function socialGuard({ platform, slug = null, env = process.env }) {
  const paused = truthy(env.SOCIAL_PAUSED);
  const cap = Number(env.SOCIAL_DAILY_CAP || DEFAULT_CAP);
  const gapSeconds = Number(env.SOCIAL_MIN_GAP_SECONDS || DEFAULT_GAP_SECONDS);

  const base = { platform, slug };

  function log(status, detail = {}) {
    appendLog({ ...base, status, ...detail, at: new Date().toISOString() });
  }

  /** Throws with a plain-language reason instead of letting the post through. */
  function assertCanPost() {
    if (paused) {
      log("blocked", { reason: "SOCIAL_PAUSED is set" });
      throw new Error(
        "Posting is paused (SOCIAL_PAUSED). Unset it when the account is clear.",
      );
    }

    const state = readState();
    const day = centralDay();
    const used = state.days?.[day]?.[platform] ?? 0;
    if (used >= cap) {
      log("blocked", { reason: `daily cap reached (${used}/${cap})` });
      throw new Error(
        `${platform} already posted ${used} times today (cap ${cap}). Raise SOCIAL_DAILY_CAP or wait until tomorrow.`,
      );
    }

    const last = state.lastPostAt?.[platform];
    if (last) {
      const elapsed = (Date.now() - Date.parse(last)) / 1000;
      if (Number.isFinite(elapsed) && elapsed < gapSeconds) {
        log("blocked", {
          reason: `only ${Math.round(elapsed)}s since the last post (min ${gapSeconds}s)`,
        });
        throw new Error(
          `Last post was ${Math.round(elapsed)}s ago; wait ${Math.ceil(
            gapSeconds - elapsed,
          )}s or lower SOCIAL_MIN_GAP_SECONDS.`,
        );
      }
    }
  }

  /** Call after a successful publish. Dry runs and failures are logged only. */
  function record(status = "published", detail = {}) {
    if (status === "published") {
      const state = readState();
      const day = centralDay();
      state.days = { [day]: { ...(state.days?.[day] ?? {}) } };
      state.days[day][platform] = (state.days[day][platform] ?? 0) + 1;
      state.lastPostAt = {
        ...(state.lastPostAt ?? {}),
        [platform]: new Date().toISOString(),
      };
      writeState(state);
    }
    log(status, detail);
  }

  return { assertCanPost, record, log };
}
