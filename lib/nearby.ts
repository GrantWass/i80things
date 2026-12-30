/**
 * "What's ahead of me on I-80?" — the arithmetic behind NearbyStops.
 *
 * Runs in the visitor's browser. Nothing here touches the network, so a
 * position passed in never leaves the device. Miles are Nebraska mile markers
 * (0 at the Wyoming line, 454 in Omaha): east is up, west is down.
 */

export type RoutePoint = {
  exit: number;
  mile: number;
  lat: number;
  lon: number;
  /** Town as the site names it: "Paxton, NE" or "near Sidney, NE". */
  town: string;
  /** Connecting road and sign towns, searched when no town name matches. */
  road: string;
};

export type Heading = "eastbound" | "westbound";

export type Stop = {
  id: string;
  mile: number;
  direction: Heading | "both";
  title: string;
  town: string;
  detail: string;
  href: string;
  /** Where the same row sits in the phone layout, when it has its own anchor. */
  phoneHref?: string;
  /** What to search for on a map, e.g. "gas stations in Sidney, NE". */
  mapQuery?: string;
};

/** Where the visitor is, as a stretch of road: one point, or a town's exits. */
export type Here = { from: number; to: number; label: string };

export type Located =
  | { kind: "on"; here: Here; offRoad: number }
  /** Past either end of Nebraska's I-80, but close enough to be about to enter it. */
  | { kind: "west" | "east"; here: Here; offRoad: number }
  | { kind: "far"; offRoad: number };

const EARTH = 3958.8;
const RAD = Math.PI / 180;
export const LAST_MILE = 455;

/** Within this many miles of I-80, "ahead" still means something. */
const NEAR_ROAD = 40;
/** Off either end: roughly on I-80's line, and no more than this far out. */
const APPROACH = 100;
const APPROACH_LATITUDE = 0.5;
/** Map position and mile markers agree to about this much between exits. */
export const SLACK = 0.5;

const bareTown = (town: string) => town.replace(/^near /, "").replace(/, [A-Z]{2}$/, "");

/** Turn a position into a mile marker by dropping it onto the line through the exits. */
export function locate(lat: number, lon: number, points: readonly RoutePoint[]): Located {
  const flat = (p: { lat: number; lon: number }) => ({
    x: (p.lon - lon) * RAD * Math.cos(((p.lat + lat) / 2) * RAD) * EARTH,
    y: (p.lat - lat) * RAD * EARTH,
  });

  let best = { away: Infinity, mile: 0, end: "" as "" | "west" | "east" };
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [flat(points[i - 1]), flat(points[i])];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const along = -(a.x * dx + a.y * dy) / (dx * dx + dy * dy || 1);
    const t = Math.min(1, Math.max(0, along));
    const away = Math.hypot(a.x + t * dx, a.y + t * dy);
    if (away >= best.away) continue;
    best = {
      away,
      mile: points[i - 1].mile + t * (points[i].mile - points[i - 1].mile),
      end: i === 1 && along < 0 ? "west" : i === points.length - 1 && along > 1 ? "east" : "",
    };
  }

  const { away, mile, end } = best;
  const here = { from: mile, to: mile, label: `near mile ${Math.round(mile)}, ${nearTown(mile, points)}` };
  if (end && away > 2) {
    const edge = end === "west" ? points[0] : points[points.length - 1];
    const approaching =
      away <= APPROACH &&
      Math.abs(lat - edge.lat) <= APPROACH_LATITUDE &&
      (end === "west" ? lon < edge.lon : lon > edge.lon);
    if (approaching) return { kind: end, here, offRoad: away };
  }
  return away <= NEAR_ROAD ? { kind: "on", here, offRoad: away } : { kind: "far", offRoad: away };
}

function nearTown(mile: number, points: readonly RoutePoint[]): string {
  const closest = points.reduce((a, b) => (Math.abs(b.mile - mile) < Math.abs(a.mile - mile) ? b : a));
  return `by Exit ${closest.exit} (${bareTown(closest.town)})`;
}

/** Read "177", "mile 177.5", "exit 59" or "Kearney". Null when nothing on I-80 matches. */
export function parsePlace(text: string, points: readonly RoutePoint[]): Here | null {
  const typed = text
    .toLowerCase()
    .replace(/,?\s*\b(nebraska|ne)\b\.?\s*$/, "")
    .replace(/^near\s+/, "")
    .trim();
  if (!typed) return null;

  const number = /^(exit|mile(?: ?marker)?|mm)?\s*#?(\d{1,3}(?:\.\d+)?)$/.exec(typed);
  if (number) {
    const value = Number(number[2]);
    const exit = points.find((p) => p.exit === value);
    if (number[1] === "exit") {
      return exit ? { from: exit.mile, to: exit.mile, label: `at Exit ${exit.exit} (${bareTown(exit.town)})` } : null;
    }
    if (value > LAST_MILE) return null;
    // Exit 20 sits at mile 20.7, so a bare 20 could mean the sign or the exit. Cover both.
    return {
      from: Math.min(value, exit?.mile ?? value),
      to: Math.max(value, exit?.mile ?? value),
      label: `at mile ${value}, ${nearTown(value, points)}`,
    };
  }
  if (typed.length < 3) return null;

  const name = (p: RoutePoint) => bareTown(p.town).toLowerCase();
  const own = points.filter((p) => !p.town.startsWith("near "));
  let found = own.filter((p) => name(p) === typed);
  if (!found.length) {
    const first = own.find((p) => name(p).startsWith(typed));
    found = first ? own.filter((p) => p.town === first.town) : [];
  }
  let label = found.length ? `by ${bareTown(found[0].town)}` : "";
  if (!found.length) {
    // Towns that share an exit: "Hastings" is on the sign at Exit 312.
    const word = new RegExp(`(^|[^a-z])${typed.replace(/[^a-z0-9 ]/g, ".")}([^a-z]|$)`);
    found = points.filter((p) => word.test(p.road.toLowerCase()));
    label = found.length
      ? `by ${found.length === 1 ? "Exit" : "Exits"} ${found.map((p) => p.exit).join(", ")}`
      : "";
  }
  if (!found.length) return null;
  const miles = found.map((p) => p.mile);
  return { from: Math.min(...miles), to: Math.max(...miles), label };
}

/**
 * Which way to list first. A phone moving at road speed also reports where it
 * is pointed; without that, east then west, and always both.
 */
export function headingOrder(degrees: number | null, metersPerSecond: number | null): Heading[] {
  const west = degrees !== null && (metersPerSecond ?? 0) > 5 && degrees > 180 && degrees < 360;
  return west ? ["westbound", "eastbound"] : ["eastbound", "westbound"];
}

export type Ahead = {
  stop: Stop;
  /** Road miles from the edge of "here"; 0 when the stop is at it. */
  miles: number;
};

/** Stops reachable without turning around, closest first. */
export function stopsAhead(stops: readonly Stop[], here: Here, heading: Heading): Ahead[] {
  const east = heading === "eastbound";
  return stops
    .filter((s) => s.direction === "both" || s.direction === heading)
    .filter((s) => (east ? s.mile >= here.from - SLACK : s.mile <= here.to + SLACK))
    .map((stop) => {
      const gap = east ? stop.mile - here.to : here.from - stop.mile;
      return { stop, miles: gap <= SLACK ? 0 : gap };
    })
    .sort((a, b) => (east ? a.stop.mile - b.stop.mile : b.stop.mile - a.stop.mile));
}

/** Link text for a map search: "Gas stations in Sidney on Google Maps". */
export const mapLabel = (query: string) =>
  `${query[0].toUpperCase()}${query.slice(1).replace(/, [A-Z]{2}$/, "")} on Google Maps`;

/** Google's documented search link: https://developers.google.com/maps/documentation/urls/get-started */
export const mapUrl = (query: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
