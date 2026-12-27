#!/usr/bin/env node
/**
 * Rebuild data/exit-services.json (fuel, truck stops, food and lodging near each I-80 exit)
 * and data/exit-locations.json (where each interchange is).
 *
 *   npm run exits:services                    # ask OpenStreetMap, then write the file
 *   npm run exits:services -- --from osm.json # reuse a saved Overpass reply
 *
 * Source: OpenStreetMap (ODbL). Pages that show this data must credit
 * "© OpenStreetMap contributors". Nothing is invented: a place needs a name on
 * the map, except a fuel station that is the only one mapped near an exit.
 * Distances are straight lines from the middle of the interchange.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const from = process.argv.includes("--from") ? process.argv[process.argv.indexOf("--from") + 1] : null;
const NEAR = 1; // miles: listed whatever other exits are close
const FAR = 2.5; // miles: listed only at the exit nearest to it
const LISTED = 8; // nearest places kept per group; the file also has the full count

const query = `[out:json][timeout:170];
way["highway"="motorway"]["ref"~"(^|;) ?I 80($|;)"](40.4,-104.1,41.4,-95.85)->.r;
node(w.r)["highway"="motorway_junction"]->.j;
.j out body;
(
 nwr(around.r:4100)["amenity"~"^(fuel|fast_food|restaurant|cafe)$"];
 nwr(around.r:4100)["tourism"~"^(hotel|motel)$"];
 nwr(around.r:4100)["highway"="services"];
);
out center tags;`;

async function overpass() {
  const response = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "User-Agent": "exit-guide-build/1.0" },
    body: new URLSearchParams({ data: query }),
  });
  if (!response.ok) throw new Error(`Overpass answered ${response.status}; try again in a few minutes`);
  return response.json();
}

const reply = from ? JSON.parse(readFileSync(from, "utf8")) : await overpass();
if (reply.remark) throw new Error(`Overpass stopped early: ${reply.remark}`);
const things = reply.elements.map((e) => ({ tags: e.tags ?? {}, lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon }));

function miles(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 3958.8;
}

/* ------------------------------------------------- where each exit is -- */

const exits = JSON.parse(readFileSync(join(root, "data/i80-exits.json"), "utf8")).exits.slice().sort((a, b) => a.mile - b.mile);
const middle = (points) => ({
  lat: points.reduce((sum, p) => sum + p.lat, 0) / points.length,
  lon: points.reduce((sum, p) => sum + p.lon, 0) / points.length,
});
const junctions = things.filter((t) => t.tags.highway === "motorway_junction");
const located = new Map();
for (const { exit, mile } of exits) {
  const expected = -104.05 + mile * 0.01788; // I-80 runs west to east; this drops Iowa's exits with the same numbers
  const ramps = junctions.filter((j) =>
    Math.abs(j.lon - expected) < 0.4 &&
    (j.tags.ref ?? "").split(";").some((ref) => Number(/^\s*(\d+)[A-Z.]?\s*$/.exec(ref)?.[1]) === exit));
  if (ramps.length) located.set(exit, middle(ramps));
}
exits.forEach(({ exit }, i) => {
  if (located.has(exit)) return;
  const [before, after] = [located.get(exits[i - 1]?.exit), located.get(exits[i + 1]?.exit)];
  if (!before || !after) throw new Error(`Exit ${exit} is not on the map`);
  console.warn(`Exit ${exit} has no numbered ramp on the map; placed between its neighbours`);
  located.set(exit, middle([before, after]));
});

/* ------------------------------------------------------------- places -- */

const TRUCK_STOP = /\b(pilot|flying j|love'?s|petro stopping|travel ?centers? of america|^ta$|sapp bro|bosselman travel|one9|truck ?stop|travel (center|stop|plaza))\b/i;
const NOT_FOR_TRAVELERS = /private|aviation|propane|\bcng\b|truck fuel|alternative energy|repair|\btires?\b|hope lodge/i;
const isFuel = (t) => t.tags.amenity === "fuel";
const nameOf = (t) => [t.tags.name, t.tags.brand, t.tags.operator].find((name) => name?.trim().length > 1)?.replace(/’/g, "'").trim() ?? "";
const open = (t) => !["private", "no"].includes(t.tags.access) && !NOT_FOR_TRAVELERS.test(nameOf(t));
const trucksOnly = things.filter((t) => isFuel(t) && ["designated", "only"].includes(t.tags.hgv));

const places = [];
for (const t of things) {
  if (t.lat === undefined || t.tags.highway === "motorway_junction" || !open(t)) continue;
  const name = nameOf(t);
  const service = t.tags.highway === "services";
  if (service && !TRUCK_STOP.test(name)) continue;
  if (isFuel(t) || service) {
    if (!name && trucksOnly.includes(t)) continue; // the truck lanes of a station listed by name
    places.push({ ...t, group: TRUCK_STOP.test(name) ? "truckStops" : "fuel", name });
  } else if (name) {
    places.push({ ...t, group: t.tags.tourism ? "lodging" : "food", name });
  }
}

// One real place is often mapped several times: the site, its canopy and its truck lanes.
const words = (name) => name.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(" ")[0];
const unique = [];
for (const place of places.sort((a, b) => b.name.length - a.name.length)) {
  const pump = ["fuel", "truckStops"].includes(place.group);
  const same = unique.find((other) => {
    const apart = miles(place, other);
    if (pump !== ["fuel", "truckStops"].includes(other.group)) return false;
    return (words(place.name) === words(other.name) && apart < 0.2) || (pump && !place.name && apart < 0.2);
  });
  if (!same) unique.push(place);
  else if (place.group === "truckStops") same.group = "truckStops";
}

/* ------------------------------------------------------------- output -- */

const result = {};
for (const { exit } of exits) {
  const here = located.get(exit);
  const near = unique
    .map((place) => ({ ...place, miles: miles(here, place) }))
    .filter((place) => place.miles <= NEAR || (place.miles <= FAR && [...located.values()].every((other) => miles(other, place) >= place.miles)))
    .sort((a, b) => a.miles - b.miles);
  const group = (key) => {
    let found = near.filter((place) => place.group === key);
    if (key === "fuel") {
      const named = found.filter((place) => place.name);
      found = named.length || near.some((place) => place.group === "truckStops") ? named : found.slice(0, 1);
    }
    return {
      total: found.length,
      places: found.slice(0, LISTED).map((place) => ({
        name: place.name || "Fuel station (no name on the map)",
        miles: Math.max(0.1, Number(place.miles.toFixed(1))),
        ...(place.tags.opening_hours === "24/7" ? { allDay: true } : {}),
      })),
    };
  };
  result[exit] = { truckStops: group("truckStops"), fuel: group("fuel"), food: group("food"), lodging: group("lodging") };
}

const file = {
  source: "OpenStreetMap contributors",
  license: "ODbL 1.0, https://www.openstreetmap.org/copyright",
  asOf: reply.osm3s.timestamp_osm_base.slice(0, 10),
  method: `Straight-line miles from the middle of the interchange. Within ${NEAR} mile, or within ${FAR} miles when no other exit is closer. Up to ${LISTED} nearest per group.`,
  exits: result,
};
writeFileSync(join(root, "data/exit-services.json"), `${JSON.stringify(file, null, 1)}\n`);
writeFileSync(join(root, "data/exit-locations.json"), `${JSON.stringify({
  source: file.source,
  license: file.license,
  asOf: file.asOf,
  exits: Object.fromEntries([...located].map(([exit, at]) => [exit, [Number(at.lat.toFixed(5)), Number(at.lon.toFixed(5))]])),
})}\n`);
const count = (key) => Object.values(result).filter((row) => row[key].total).length;
console.log(`${exits.length} exits as of ${file.asOf}: truck stops at ${count("truckStops")}, fuel at ${count("fuel")}, food at ${count("food")}, lodging at ${count("lodging")}`);
