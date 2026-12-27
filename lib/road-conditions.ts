/**
 * Nebraska 511 event reader for the public conditions page.
 *
 * The query, decode, filter, classification and sort live in
 * `lib/corridor-511.mjs` (shared with the desk's `scripts/check-511.mjs`).
 * This module keeps only what is site-specific: the 5-minute
 * cache/revalidate behaviour, the error surface, the 12-event page cap,
 * and the shape returned to pages.
 */
import { fetchCorridorEvents, isRampOnly, isRoadClosed } from "./corridor-511.mjs";
import { fresh } from "./fresh";

export type RoadConditionCategory =
  | "closure"
  | "incident"
  | "construction"
  | "conditions"
  | "other";

export type RoadConditionEvent = {
  id: string;
  title: string;
  category: RoadConditionCategory;
  description: string;
  priority: number | null;
  agency: string | null;
  agencyUrl: string | null;
  lastUpdated: string | null;
  beginTime: string | null;
  url: string;
  location: {
    primaryLinearReference?: string;
    secondaryLinearReference?: string;
  } | null;
};

export type RoadConditions = {
  events: RoadConditionEvent[];
  fetchedAt: string | null;
  totalStatewideEvents: number;
  error: boolean;
};

export async function getRoadConditions(): Promise<RoadConditions> {
  try {
    const { events, fetchedAt, totalStatewideEvents } =
      await fetchCorridorEvents({
        max: 12,
        fetchInit: { next: { revalidate: 300 } },
      });

    return {
      events: events as RoadConditionEvent[],
      fetchedAt,
      totalStatewideEvents,
      error: false,
    };
  } catch {
    return { events: [], fetchedAt: null, totalStatewideEvents: 0, error: true };
  }
}

/**
 * Road conditions for the "right now" pages. Those pages are cached for five
 * minutes (ISR) and this fetch uses the same five-minute cache, so the page
 * and its data expire together. A response with no events at all means the
 * reader broke, not that every road is clear; say so.
 */
export const getLiveRoads = fresh(async (): Promise<RoadConditions> => {
  try {
    const live = await fetchCorridorEvents({ timeoutMs: 8000, fetchInit: { next: { revalidate: 300 } } });
    // The state always has something listed. Nothing at all means the reader broke, not that every road is clear.
    if (!live.totalStatewideEvents) throw new Error("Nebraska 511 returned no events");
    return { ...live, events: live.events as RoadConditionEvent[], error: false };
  } catch {
    return { events: [], fetchedAt: null, totalStatewideEvents: 0, error: true };
  }
});

export type RoadStatus = {
  state: "closed" | "open" | "unknown";
  closures: RoadConditionEvent[];
  ramps: RoadConditionEvent[];
  events: RoadConditionEvent[];
};

/** Does the event touch this stretch? One without a mile marker might, so it counts. */
export function touches(event: RoadConditionEvent, from: number, to: number): boolean {
  const miles = [event.location?.primaryLinearReference, event.location?.secondaryLinearReference]
    .filter((mile) => mile !== null && mile !== undefined && mile !== "")
    .map(Number)
    .filter(Number.isFinite);
  return !miles.length || (Math.min(...miles) <= to && Math.max(...miles) >= from);
}

/** What 511 lists for all of I-80 in Nebraska, or for the miles given. */
export function roadStatus(roads: RoadConditions, from = 0, to = 456): RoadStatus {
  const events = roads.events.filter((event) => touches(event, from, to));
  const closures = events.filter(isRoadClosed);
  return {
    state: roads.error ? "unknown" : closures.length ? "closed" : "open",
    closures,
    ramps: events.filter((event) => event.category === "closure" && isRampOnly(event)),
    events,
  };
}
