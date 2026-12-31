/**
 * The record of I-80 closures: 511 shows only what is closed now and forgets it afterwards.
 * `scripts/closure-log.mjs` feeds this every 15 minutes; pages read data/closures.json.
 */

/**
 * @typedef {object} Closure
 * @property {string} id 511's event id
 * @property {string} from when 511 says it began, or when we first saw it
 * @property {string | null} to the last check that still listed it; null while it is closed
 * @property {string} title
 * @property {string} description the latest wording from 511
 * @property {[number, number] | null} miles
 * @property {"weather" | "crash" | "roadwork" | "other"} cause
 */

/** 511 sometimes drops an event for a moment. Back within this long, it is the same closure. */
const SAME_CLOSURE_MS = 3 * 60 * 60 * 1000;

/**
 * @param {string} text
 * @returns {Closure["cause"]}
 */
export function causeOf(text) {
  if (/snow|\bice\b|icy|blizzard|wind|winter|visibility|flood|weather|storm/i.test(text)) return "weather";
  if (/crash|collision|accident|incident|overturned|jackknif/i.test(text)) return "crash";
  if (/construction|maintenance|road ?work|bridge work|utility/i.test(text)) return "roadwork";
  return "other";
}

/**
 * Compare what is closed now with the record.
 *
 * @param {Closure[]} log
 * @param {{ id: string, title: string, description: string, beginTime: string | null, location: { primaryLinearReference?: unknown, secondaryLinearReference?: unknown } | null }[]} closed
 * @param {string} now ISO time of this check
 * @param {string | null} lastCheck ISO time of the last check that worked
 * @returns {Closure[]} a new log, newest first
 */
export function updateLog(log, closed, now, lastCheck) {
  const next = log.map((entry) => ({ ...entry }));
  for (const event of closed) {
    if (event.beginTime && event.beginTime > now) continue; // announced, not closed yet
    const known = next.find(
      (entry) => entry.id === event.id && (!entry.to || Date.parse(now) - Date.parse(entry.to) < SAME_CLOSURE_MS),
    );
    const miles = [event.location?.primaryLinearReference, event.location?.secondaryLinearReference]
      .filter((mile) => mile !== null && mile !== undefined && mile !== "")
      .map((mile) => Number(Number(mile).toFixed(1)))
      .filter(Number.isFinite);
    const seen = {
      title: event.title,
      description: event.description,
      miles: /** @type {[number, number] | null} */ (miles.length ? [Math.min(...miles), Math.max(...miles)] : null),
      cause: causeOf(`${event.title} ${event.description}`),
    };
    if (known) Object.assign(known, seen, { to: null });
    else next.push({ id: event.id, from: event.beginTime ?? now, to: null, ...seen });
  }
  const open = new Set(closed.map((event) => event.id));
  for (const entry of next) {
    if (!entry.to && !open.has(entry.id)) entry.to = lastCheck && lastCheck > entry.from ? lastCheck : now;
  }
  return next.sort((a, b) => b.from.localeCompare(a.from));
}
