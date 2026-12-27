import { mileRange, nearestHub } from "@/lib/corridor-position";
import type { Place } from "@/lib/types";
import exitData from "@/data/i80-exits.json";
import restAreaData from "@/data/rest-areas.json";
import truckParkingData from "@/data/truck-parking.json";
import exitNoteData from "@/data/exit-notes.json";

/**
 * One I-80 interchange. Exit numbers normally match the mile marker, but the
 * Omaha pair (445/446) does not run in numeric order by mile, so every
 * previous/next calculation here is by mile, never by exit number.
 */
export type ExitRecord = {
  exit: number;
  mile: number;
  road: string;
};

export const exits: ExitRecord[] = (exitData.exits as ExitRecord[])
  .slice()
  .sort((a, b) => a.mile - b.mile)
  .map((row) => ({ ...row, road: row.road || "Interchange" }));

/**
 * i80-exits.json carries no source date. The site's reference pages use
 * 2026-11-06 as their checked date, so exit pages and the sitemap do too.
 */
export const exitPagesLastModified = "2026-11-06";

const exitIndex = new Map(exits.map((row, index) => [row.exit, index]));

/** Resolve a URL segment such as "312". Rejects "312.0", "0312" and words. */
export function exitFromParam(raw: string): ExitRecord | undefined {
  if (!/^\d+$/.test(raw)) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value) || String(value) !== raw) return undefined;
  const index = exitIndex.get(value);
  return index === undefined ? undefined : exits[index];
}

export function milesBetween(a: ExitRecord, b: ExitRecord): number {
  return Number(Math.abs(b.mile - a.mile).toFixed(1));
}

export function milesLabel(miles: number): string {
  const rounded = Number(miles.toFixed(1));
  return `${rounded} ${rounded === 1 ? "mile" : "miles"}`;
}

export type TownDirection = "east" | "west" | "inside";

export type NearestTown = {
  place: Place;
  /** Zero when the exit mile falls inside the hub's published mile range. */
  distance: number;
  /** Direction from the exit to the town. */
  direction: TownDirection;
};

/**
 * The closest corridor hub. `nearestHub` is shared with /exits; a wider
 * window is used here because a couple of rural exits (85 and 95) sit more
 * than 25 miles from the nearest hub but still need a named town.
 */
export function nearestTownFor(mile: number): NearestTown | null {
  const place = nearestHub(mile, 100);
  if (!place) return null;
  const range = mileRange(place.mileMarker);
  if (!range) return null;

  const rawDistance =
    mile < range.min ? range.min - mile : mile > range.max ? mile - range.max : 0;

  return {
    place,
    distance: Number(rawDistance.toFixed(1)),
    direction:
      rawDistance === 0 ? "inside" : mile < range.min ? "east" : "west",
  };
}

export function townDistanceLabel(nearest: NearestTown): string {
  if (nearest.distance === 0) return "one of the town's interchanges";
  return `${milesLabel(nearest.distance)} ${nearest.direction}`;
}

export function neighborExits(exit: number): {
  previous: ExitRecord | null;
  next: ExitRecord | null;
} {
  const index = exitIndex.get(exit);
  if (index === undefined) return { previous: null, next: null };
  return {
    previous: exits[index - 1] ?? null,
    next: exits[index + 1] ?? null,
  };
}

/**
 * Two plain sentences built only from the exit row and the nearest hub: the
 * connecting route, then the town and how far away it is.
 */
export function orientationFor(
  row: ExitRecord,
  nearest: NearestTown | null,
): string {
  const first = `Exit ${row.exit} connects I-80 with ${row.road} at Nebraska mile ${row.mile.toFixed(1)}.`;

  if (!nearest) {
    return `${first} No corridor hub is close to this interchange.`;
  }

  if (nearest.direction === "inside") {
    return `${first} ${nearest.place.name} is the nearest corridor town; this exit sits inside the town's ${nearest.place.mileMarker} mile range.`;
  }

  return `${first} ${nearest.place.name} is the nearest corridor town, ${milesLabel(nearest.distance)} ${nearest.direction}.`;
}

export type ExitStop = {
  id: string;
  name: string;
  kind: "rest-area" | "truck-parking";
  mile: number | null;
  direction: string;
  nearestExit: number | null;
  truckSpaces: number | null;
  carSpaces: number | null;
  amenities: string[];
  notes: string | null;
};

const amenityLabels: Record<string, string> = {
  restrooms: "Restrooms",
  "family-restroom": "Family restroom",
  "picnic-shelters": "Picnic shelters",
  "picnic-tables": "Picnic tables",
  playground: "Playground",
  "tourist-info": "Tourist info",
  fishing: "Fishing lake",
  "observation-area": "Observation area",
  "historic-site": "Historic site",
};

const restStops: ExitStop[] = restAreaData.areas
  .filter((area) => !area.truckOnly)
  .map((area) => ({
    id: area.id,
    name: area.name,
    kind: "rest-area",
    mile: area.milepost,
    direction: area.direction,
    nearestExit: area.nearestExit,
    truckSpaces: area.truckSpaces,
    carSpaces: area.carSpaces,
    amenities: area.amenities.map((amenity) => amenityLabels[amenity] ?? amenity),
    notes: area.notes,
  }));

function stopKey(mile: number | null, direction: string): string | null {
  return mile === null ? null : `${mile.toFixed(2)}:${direction}`;
}

const restKeys = new Set(
  restStops.flatMap((stop) => {
    const key = stopKey(stop.mile, stop.direction);
    return key ? [key] : [];
  }),
);

/**
 * Truck-parking.json repeats the regular rest areas. Keep those in the rest
 * area list only, and add the truck-only lots that file inventories.
 */
const truckStops: ExitStop[] = truckParkingData.sites
  .filter((site) => site.status !== "planned" && site.mile !== null)
  .filter((site) => {
    const key = stopKey(site.mile, site.direction);
    return key === null || !restKeys.has(key);
  })
  .map((site) => ({
    id: site.id,
    name: site.name,
    kind: "truck-parking",
    mile: site.mile,
    direction: site.direction,
    nearestExit: site.nearestExit,
    truckSpaces: site.truckSpaces,
    carSpaces: site.carSpaces,
    amenities: [],
    notes: site.notes,
  }));

const allStops = [...restStops, ...truckStops];

/** A rest area within this many miles of the exit mile is shown on the page. */
export const stopRadiusMiles = 5;

export function stopsNearExit(
  row: ExitRecord,
  radius = stopRadiusMiles,
): ExitStop[] {
  return allStops
    .filter((stop) => {
      if (stop.nearestExit === row.exit) return true;
      return stop.mile !== null && Math.abs(stop.mile - row.mile) <= radius;
    })
    .sort((a, b) => (a.mile ?? Infinity) - (b.mile ?? Infinity));
}

export function directionLabel(direction: string): string {
  if (direction === "eastbound") return "Eastbound";
  if (direction === "westbound") return "Westbound";
  return "Both directions";
}

export const stopsCaveat = restAreaData.caveat;

/**
 * Optional context written by hand for the exits that carry the most traffic
 * and search demand. Every statement is sourced from a repo dataset; the
 * test in lib/exit-notes.test.ts keeps the keys and sources honest.
 */
export type ExitNote = { role: string; sources: string[] };

const exitNotes = (exitNoteData.notes ?? {}) as Record<string, ExitNote>;

export function noteFor(exit: number): ExitNote | undefined {
  return exitNotes[String(exit)];
}
