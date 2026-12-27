#!/usr/bin/env node
/**
 * Regenerate data/town-services.json from the repo's own datasets.
 *
 *   npm run town:services            # rewrite the file
 *   npm run town:services -- --check # exit 1 if the file has drifted
 *
 * Every value is a deterministic read of the files listed in meta.sources.
 * There is no network access and no invented data: fuel/food/lodging prose is
 * quoted verbatim from data/places.ts and anything unsupported is omitted.
 *
 * The `places` table below is a transcription of data/places.ts. The script
 * asserts county, mile marker and every exit against the other datasets, so a
 * mismatch fails loudly instead of shipping a wrong page.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
const read = (rel) => JSON.parse(readFileSync(join(root, rel), "utf8"));

const exitsFile = read("data/i80-exits.json");
const restFile = read("data/rest-areas.json");
const truckFile = read("data/truck-parking.json");
const distanceFile = read("data/hub-distances.json");
const demoFile = read("data/town-demographics.json");

const exitByNumber = new Map(exitsFile.exits.map((e) => [e.exit, e]));
const demoBySlug = new Map(demoFile.towns.map((t) => [t.slug, t]));
const hubBySlug = new Map(distanceFile.hubs.map((h) => [h.slug, h]));
const lastVerified = "2026-11-06";

// Transcribed from data/places.ts: slug, name, county, mile marker, exits and
// known-for tags. The script asserts each exit exists in data/i80-exits.json
// and each county/town matches data/town-demographics.json.
const places = [
  { slug: "kimball", name: "Kimball", county: "Kimball County", mileMarker: "20–29", exits: [20, 22, 29], knownFor: ["Western gateway", "High-plains weather", "I-80 rest areas"] },
  { slug: "sidney", name: "Sidney", county: "Cheyenne County", mileMarker: "55–59", exits: [55, 59], knownFor: ["Cabela's", "Cheyenne County seat", "Last big stop westbound"] },
  { slug: "ogallala", name: "Ogallala", county: "Keith County", mileMarker: "126–133", exits: [126, 133], knownFor: ["Lake McConaughy", "I-76 junction", "Front Street"] },
  { slug: "north-platte", name: "North Platte", county: "Lincoln County", mileMarker: "177–190", exits: [177, 179, 190], knownFor: ["Bailey Yard", "Golden Spike Tower", "Buffalo Bill history"] },
  { slug: "lexington", name: "Lexington", county: "Dawson County", mileMarker: "237–247", exits: [237, 248], knownFor: ["Platte River valley", "Agriculture", "Dawson County"] },
  { slug: "kearney", name: "Kearney", county: "Buffalo County", mileMarker: "272–281", exits: [272, 275, 279], knownFor: ["University of Nebraska at Kearney", "The Archway", "Platte River"] },
  { slug: "hastings", name: "Hastings", county: "Adams County", mileMarker: "Spur via Exit 312", exits: [312], knownFor: ["Adams County seat", "Kool-Aid birthplace", "Ag manufacturing"] },
  { slug: "grand-island", name: "Grand Island", county: "Hall County", mileMarker: "305–318", exits: [305, 312, 314, 318], knownFor: ["Nebraska State Fair", "Hall County seat", "Rail and manufacturing"] },
  { slug: "york", name: "York", county: "York County", mileMarker: "348–353", exits: [348, 353], knownFor: ["US-81 junction", "York County seat", "Ag services"] },
  { slug: "seward", name: "Seward", county: "Seward County", mileMarker: "373–388", exits: [373, 379, 382, 388], knownFor: ["Concordia University", "Fourth of July celebration", "Ag country"] },
  { slug: "lincoln", name: "Lincoln", county: "Lancaster County", mileMarker: "395–401", exits: [395, 397, 399, 401], knownFor: ["State Capitol", "University of Nebraska–Lincoln", "Haymarket"] },
  { slug: "omaha", name: "Omaha", county: "Douglas County", mileMarker: "439–454", exits: [439, 445, 449, 452, 454], knownFor: ["Missouri River crossing", "Old Market", "CHI Health Center"] },
];

// Service statements reused verbatim from data/places.ts. Nothing here is new
// prose: `statement` and `caution` are exact sentences from the named field.
const serviceProse = {
  kimball: {
    categories: ["fuel", "food"],
    statement: "Fuel and food are available in Kimball, but do not assume every business is open late.",
    caution: "Check 511 and the forecast before the final stretch.",
    sourcePaths: ["localGuide.highlights[2].body"],
  },
  sidney: {
    categories: ["fuel", "food", "lodging"],
    statement: "The fuel, food and lodging cluster here is the last dense one before the Wyoming line.",
    caution: null,
    sourcePaths: ["localGuide.highlights[0].body"],
  },
  "north-platte": {
    categories: ["fuel", "lodging"],
    statement: "The truck stops and motels cluster near I-80; downtown is a short drive north.",
    caution: "Do not pass a full tank here if you are heading west late.",
    sourcePaths: ["localGuide.highlights[2].body", "localGuide.highlights[1].body"],
  },
  lexington: {
    categories: ["fuel", "food"],
    statement: "It anchors the stretch between Kearney and North Platte and is a common fuel-and-food stop on that run.",
    caution: "Choices are decent here but thin out quickly to the west.",
    sourcePaths: ["localGuide.intro", "localGuide.highlights[1].body"],
  },
  kearney: {
    categories: ["lodging"],
    statement: "It is the state’s central regional hub for health care, retail and the university, and the most likely overnight stop between Lincoln and North Platte.",
    caution: null,
    sourcePaths: ["localGuide.intro"],
  },
  york: {
    categories: ["fuel", "food"],
    statement: "York is a county seat and ag-services town at the US-81 junction, and a common fuel-and-food stop between Lincoln and Grand Island.",
    caution: null,
    sourcePaths: ["localGuide.intro"],
  },
  seward: {
    categories: ["fuel"],
    statement: "Services are spread across the county’s exits, so plan fuel before you leave the interstate. Do not assume every small exit has a full-service stop.",
    caution: "Do not assume every small exit has a full-service stop.",
    sourcePaths: ["localGuide.highlights[2].body"],
  },
};

const round1 = (n) => Math.round(n * 10) / 10;

// The Intersection 101 lot has no milepost in the rest-area guide; the
// truck-parking file records the same site at ~101.2 (mileApproximate).
const truckMileByRestKey = new Map(
  truckFile.sites.map((s) => [`${s.name}|${s.direction}|${s.nearestExit}`, s]),
);

const restSites = restFile.areas
  .filter((a) => !a.truckOnly)
  .map((a) => {
    let mile = a.milepost;
    let mileApproximate = false;
    if (mile == null) {
      const match = truckMileByRestKey.get(`${a.name}|${a.direction}|${a.nearestExit}`);
      if (match) {
        mile = match.mile;
        mileApproximate = Boolean(match.mileApproximate);
      }
    }
    return { ...a, mile, mileApproximate };
  });

const truckSites = truckFile.sites.filter((s) => s.status === "open" && s.mile != null);

function nearest(list, refMile, limit) {
  return [...list]
    .map((site) => ({
      site,
      distance: round1(Math.abs(site.mile - refMile)),
    }))
    .sort((a, b) => a.distance - b.distance || a.site.mile - b.site.mile)
    .slice(0, limit);
}

const nameToSlug = new Map(places.map((p) => [p.name, p.slug]));
const legByFrom = new Map(distanceFile.legs.map((l) => [l.from, l]));
const legByTo = new Map(distanceFile.legs.map((l) => [l.to, l]));

function legPayload(leg, direction) {
  if (!leg) return null;
  const otherName = direction === "west" ? leg.from : leg.to;
  return {
    slug: nameToSlug.get(otherName),
    name: otherName,
    miles: leg.miles,
    minutesAt65: leg.minutesAt65,
    minutesAt70: leg.minutesAt70,
  };
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

const towns = places.map((place) => {
  const demo = demoBySlug.get(place.slug);
  if (!demo) throw new Error(`No demographics row for ${place.slug}`);
  const hub = hubBySlug.get(place.slug);
  const isSpur = place.slug === "hastings";
  if (!hub && !isSpur) throw new Error(`No hub-distances row for ${place.slug}`);
  assertEqual(demo.county, place.county, `${place.slug} county`);
  assertEqual(demo.mileMarker, place.mileMarker, `${place.slug} mile marker`);

  const exitValues = place.exits.map((number) => {
    const row = exitByNumber.get(number);
    if (!row) throw new Error(`Exit ${number} for ${place.slug} is not in data/i80-exits.json`);
    return { exit: row.exit, mile: row.mile, road: row.road, source: "data/i80-exits.json" };
  });

  const refMile = hub ? hub.referenceMile : distanceFile.spur.fromExit;

  const restNearest = nearest(restSites, refMile, 2).map(({ site, distance }) => ({
    id: site.id,
    name: site.name,
    direction: site.direction,
    mile: site.mile,
    mileApproximate: site.mileApproximate,
    nearestExit: site.nearestExit,
    distanceMiles: distance,
    truckSpaces: site.truckSpaces,
    carSpaces: site.carSpaces,
    pullThru: site.pullThru,
    amenities: site.amenities,
  }));

  const truckNearest = nearest(truckSites, refMile, 2).map(({ site, distance }) => ({
    id: site.id,
    name: site.name,
    direction: site.direction,
    mile: site.mile,
    mileApproximate: site.mileApproximate,
    nearestExit: site.nearestExit,
    distanceMiles: distance,
    truckSpaces: site.truckSpaces,
    carSpaces: site.carSpaces,
    status: site.status,
  }));

  const prose = serviceProse[place.slug];

  return {
    slug: place.slug,
    name: place.name,
    county: {
      value: place.county,
      source: "data/places.ts",
      sourceDate: null,
      crossCheck: "data/town-demographics.json",
    },
    mileMarker: {
      value: place.mileMarker,
      referenceMile: refMile,
      source: "data/places.ts (range); data/hub-distances.json (reference mile)",
      sourceDate: null,
    },
    population: {
      censusYear: 2020,
      value: demo.pop2020,
      previousCensusYear: 2010,
      previousValue: demo.pop2010,
      pctChange: demo.pctChange,
      countyValue: demo.countyPop2020,
      source: "data/town-demographics.json (U.S. Census Bureau)",
      sourceDate: "2020-04-01",
      lastVerified,
    },
    knownFor: {
      values: place.knownFor,
      source: "data/places.ts",
      sourceDate: null,
    },
    exits: {
      values: exitValues,
      source: "data/places.ts (exit list) cross-checked against data/i80-exits.json",
      sourceDate: null,
      note: isSpur
        ? "Hastings is not on I-80. Reach it via US-281 south from Exit 312 (data/places.ts; data/hub-distances.json spur)."
        : null,
    },
    connections: {
      source: "data/hub-distances.json",
      sourceDate: distanceFile.lastChecked,
      lastVerified: distanceFile.lastChecked,
      estimateNote: "ESTIMATES ONLY — not a live-traffic or official NDOT drive-time product.",
      previous: isSpur ? null : legPayload(legByTo.get(place.name), "west"),
      next: isSpur ? null : legPayload(legByFrom.get(place.name), "east"),
      spur: isSpur
        ? {
            fromExit: distanceFile.spur.fromExit,
            route: distanceFile.spur.route,
            roadMiles: distanceFile.spur.roadMiles,
            minutesAt65: distanceFile.spur.minutesAt65,
            minutesAt70: distanceFile.spur.minutesAt70,
            note: distanceFile.spur.note,
            source: `${distanceFile.spur.source} (via data/hub-distances.json)`,
            sourceUrl: distanceFile.spur.sourceUrl,
          }
        : null,
    },
    restAreas: {
      values: restNearest,
      source: "data/rest-areas.json",
      sourceDate: restFile.sourceDate,
      lastVerified: restFile.lastVerified,
      note: "Nearest by milepost distance from the town reference mile; not a road distance. The guide is dated Oct. 2015 and is not a live inventory.",
    },
    truckParking: {
      values: truckNearest,
      source: "data/truck-parking.json",
      sourceDate: truckFile.guide.includes("Oct. 2015") ? "2015-10" : null,
      lastVerified: truckFile.lastChecked,
      note: "Open sites only. Truck-space counts come from the Oct. 2015 NDOT guide; availability must be checked on 511.",
    },
    fuelFoodLodging: prose
      ? {
          categories: prose.categories,
          statement: prose.statement,
          caution: prose.caution,
          source: "data/places.ts",
          sourceDate: null,
          sourcePaths: prose.sourcePaths,
        }
      : null,
  };
});

const payload = {
  $comment:
    "Derived per-town practical services for /cities/[slug]. Every value is a deterministic read of the repo datasets named in meta.sources and in each entry's source fields. No external data, no invented businesses, no hours or phone numbers.",
  meta: {
    generated: "2026-11-12",
    method:
      "For each hub in data/places.ts: exits are the numbers in places.exit, joined to data/i80-exits.json; rest areas and truck-parking sites are the nearest two by absolute milepost distance from the hub reference mile in data/hub-distances.json; previous/next legs come from data/hub-distances.json; population is the 2020 Census count in data/town-demographics.json; fuel/food/lodging statements are quoted from data/places.ts.",
    caveat:
      "Rest-area and truck-parking counts come from NDOT's Oct. 2015 guide and are not live. Check Nebraska 511 for current open/closed status and availability. Distance legs are estimates, not official NDOT drive times.",
    sources: [
      { file: "data/places.ts", what: "county, mile-marker range, exit list, known-for tags and the quoted service statements", sourceDate: null, lastVerified: null },
      { file: "data/i80-exits.json", what: "exit numbers, decimal mileposts and cross streets", sourceDate: null, lastVerified: null },
      { file: "data/rest-areas.json", what: "rest-area mileposts, direction, parking counts and amenities", sourceDate: restFile.sourceDate, lastVerified: restFile.lastVerified },
      { file: "data/truck-parking.json", what: "truck-parking sites, truck counts and status", sourceDate: "2015-10", lastVerified: truckFile.lastChecked },
      { file: "data/hub-distances.json", what: "hub reference miles and adjacent-leg distances", sourceDate: distanceFile.lastChecked, lastVerified: distanceFile.lastChecked },
      { file: "data/town-demographics.json", what: "2020 and 2010 decennial Census counts", sourceDate: "2020-04-01", lastVerified: demoFile.meta.lastVerified },
    ],
  },
  towns,
};

const target = join(root, "data/town-services.json");
const serialized = `${JSON.stringify(payload, null, 2)}\n`;
const current = (() => {
  try {
    return readFileSync(target, "utf8");
  } catch {
    return null;
  }
})();

if (checkOnly) {
  if (current === serialized) {
    console.log(`town-services: up to date (${towns.length} towns)`);
    process.exit(0);
  }
  console.error(
    "town-services: data/town-services.json is stale. Run `npm run town:services`.",
  );
  process.exit(1);
}

if (current === serialized) {
  console.log(`town-services: unchanged (${towns.length} towns)`);
} else {
  writeFileSync(target, serialized);
  console.log(`town-services: wrote ${towns.length} towns`);
}
