import exitLocations from "@/data/exit-locations.json";
import restAreaData from "@/data/rest-areas.json";
import {
  exits,
  exitTown,
  nearestTownFor,
  servicesFor,
  type ExitRecord,
  type NearbyPlace,
  type ServiceKey,
} from "@/lib/exits";
import type { RoutePoint, Stop } from "@/lib/nearby";

/** What NearbyStops needs from the exit, service and rest-area data. Built on the server. */

const at = exitLocations.exits as unknown as Record<string, [number, number]>;

export const townOf = (row: ExitRecord) => exitTown(row, nearestTownFor(row.mile));

export const routePoints: RoutePoint[] = exits.map((row) => ({
  exit: row.exit,
  mile: row.mile,
  lat: at[row.exit][0],
  lon: at[row.exit][1],
  town: townOf(row),
  road: row.road,
}));

export const placesAt = (row: ExitRecord, keys: ServiceKey[]) =>
  keys.flatMap((key) => servicesFor(row.exit)[key].places).sort((a, b) => a.miles - b.miles);

export const totalAt = (row: ExitRecord, keys: ServiceKey[]) =>
  keys.reduce((sum, key) => sum + servicesFor(row.exit)[key].total, 0);

export const placeLabel = (place: NearbyPlace) =>
  `${place.name} (${place.miles} mi${place.allDay ? ", open 24 hours" : ""}${place.diesel ? ", diesel" : ""})`;

/**
 * "gas stations in Sidney, NE". Google finds a town every time; asked for an
 * exit number or coordinates it often shows somewhere else in the state.
 */
export const mapQueryFor = (row: ExitRecord, search: string) =>
  `${search} in ${townOf(row).replace(/^near /, "")}`;

/** Exits with any of these services, each naming its closest few. */
export function serviceStops(keys: ServiceKey[], search: string): Stop[] {
  return exits
    .filter((row) => totalAt(row, keys))
    .map((row) => {
      const places = placesAt(row, keys).slice(0, 3);
      const more = totalAt(row, keys) - places.length;
      return {
        id: String(row.exit),
        mile: row.mile,
        direction: /eastbound only/i.test(row.road) ? "eastbound" : "both",
        title: `Exit ${row.exit}`,
        town: townOf(row),
        detail: `${places.map(placeLabel).join(", ")}${more > 0 ? ` and ${more} more` : ""}`,
        href: `/exits/${row.exit}`,
        mapQuery: mapQueryFor(row, search),
      };
    });
}

/** Rest areas open to everyone; the trucks-only lots are on /truck-parking. */
export function restAreaStops(): Stop[] {
  return restAreaData.areas.flatMap((area) =>
    area.truckOnly || area.milepost === null
      ? []
      : [
          {
            id: area.id,
            mile: area.milepost,
            direction: area.direction as Stop["direction"],
            title: area.name,
            town: `Mile ${area.milepost.toFixed(1)}`,
            detail: area.locationNote,
            href: `/rest-areas#${area.id}`,
            phoneHref: `/rest-areas#${area.id}-m`,
          },
        ],
  );
}
