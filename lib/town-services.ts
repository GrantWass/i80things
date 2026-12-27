import townServicesData from "@/data/town-services.json";

/**
 * Practical services for one corridor hub, read from `data/town-services.json`.
 * That file is a deterministic derivation of the repo's own datasets — see
 * `docs/TOWN-SERVICES.md` for the method and the gaps. This module only types
 * the file and looks towns up; it never adds facts of its own.
 */

export type ServiceDirection = "eastbound" | "westbound" | "both";

export type FuelFoodLodgingCategory = "fuel" | "food" | "lodging";

export type TownExit = {
  exit: number;
  mile: number;
  road: string;
  source: string;
};

export type TownLeg = {
  slug: string;
  name: string;
  miles: number;
  minutesAt65: number;
  minutesAt70: number;
};

export type TownSpur = {
  fromExit: number;
  route: string;
  roadMiles: number;
  minutesAt65: number;
  minutesAt70: number;
  note: string;
  source: string;
  sourceUrl: string;
};

export type RestAreaSite = {
  id: string;
  name: string;
  direction: ServiceDirection;
  mile: number;
  mileApproximate: boolean;
  nearestExit: number;
  distanceMiles: number;
  truckSpaces: number | null;
  carSpaces: number | null;
  pullThru: boolean;
  amenities: string[];
};

export type TruckSite = {
  id: string;
  name: string;
  direction: ServiceDirection;
  mile: number;
  mileApproximate: boolean;
  nearestExit: number;
  distanceMiles: number;
  truckSpaces: number | null;
  carSpaces: number | null;
  status: "open" | "planned";
};

export type FuelFoodLodging = {
  categories: FuelFoodLodgingCategory[];
  statement: string;
  caution: string | null;
  source: string;
  sourceDate: string | null;
  sourcePaths: string[];
};

export type TownServices = {
  slug: string;
  name: string;
  county: {
    value: string;
    source: string;
    sourceDate: string | null;
    crossCheck: string;
  };
  mileMarker: {
    value: string;
    referenceMile: number;
    source: string;
    sourceDate: string | null;
  };
  population: {
    censusYear: number;
    value: number;
    previousCensusYear: number;
    previousValue: number;
    pctChange: number;
    countyValue: number;
    source: string;
    sourceDate: string | null;
    lastVerified: string;
  };
  knownFor: {
    values: string[];
    source: string;
    sourceDate: string | null;
  };
  exits: {
    values: TownExit[];
    source: string;
    sourceDate: string | null;
    note: string | null;
  };
  connections: {
    source: string;
    sourceDate: string | null;
    lastVerified: string;
    estimateNote: string;
    previous: TownLeg | null;
    next: TownLeg | null;
    spur: TownSpur | null;
  };
  restAreas: {
    values: RestAreaSite[];
    source: string;
    sourceDate: string | null;
    lastVerified: string;
    note: string;
  };
  truckParking: {
    values: TruckSite[];
    source: string;
    sourceDate: string | null;
    lastVerified: string;
    note: string;
  };
  /** Present only when `data/places.ts` states something about fuel/food/lodging. */
  fuelFoodLodging: FuelFoodLodging | null;
};

const towns = townServicesData.towns as TownServices[];

const townsBySlug = new Map(towns.map((town) => [town.slug, town]));

/** Practical services for a hub slug, or undefined when the town has no row. */
export function getTownServices(slug: string): TownServices | undefined {
  return townsBySlug.get(slug);
}

/** Short form used in dense rows: "EB", "WB", "EB+WB". */
export function directionShort(direction: ServiceDirection): string {
  if (direction === "eastbound") return "EB";
  if (direction === "westbound") return "WB";
  return "EB+WB";
}
