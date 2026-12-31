#!/usr/bin/env node
/**
 * Rebuild data/exit-services.json (fuel, truck stops, food and lodging near each I-80 exit)
 * and data/exit-locations.json (where each interchange is).
 *
 *   npm run exits:services                    # ask both sources, then write the files
 *   npm run exits:services -- --from osm.json --places places.json   # reuse saved replies
 *
 * A place is listed only when two independent sources agree: OpenStreetMap
 * (ODbL) has it mapped, and Overture Maps (business listings from Meta,
 * Microsoft and others, with an open/closed status) has an open business of the
 * same kind there. If the names differ, Overture's is used: it is refreshed
 * monthly, while a map entry can be years old. Pages that show this data must
 * credit "© OpenStreetMap contributors" and Overture Maps Foundation.
 * Overture is read with the duckdb command (brew install duckdb).
 * Distances are straight lines from the middle of the interchange.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const from = option("--from");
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

async function overture() {
  const list = await (await fetch("https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/")).text();
  const release = [...list.matchAll(/<Prefix>release\/([^/<]+)\/<\/Prefix>/g)].map((m) => m[1]).sort().at(-1);
  // Through a file: duckdb mixes its warnings into what it prints.
  const file = join(mkdtempSync(join(tmpdir(), "overture-")), "places.json");
  const sql = `INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';
    COPY (SELECT names."primary" AS name, taxonomy."primary" AS cat, operating_status AS status, confidence,
      phones[1] AS phone, websites[1] AS website, addresses[1].region AS region, (bbox.xmin + bbox.xmax) / 2 AS lon, (bbox.ymin + bbox.ymax) / 2 AS lat
    FROM read_parquet('s3://overturemaps-us-west-2/release/${release}/theme=places/type=place/*')
    WHERE bbox.xmin BETWEEN -104.15 AND -95.85 AND bbox.ymin BETWEEN 40.6 AND 41.35)
    TO '${file}' (FORMAT json, ARRAY true)`;
  execFileSync("duckdb", ["-c", sql], { stdio: "ignore" });
  if (option("--save")) copyFileSync(file, option("--save"));
  return JSON.parse(readFileSync(file, "utf8"));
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

const TRUCK_STOP = /\b(shoemaker'?s|truck plaza|pilot|flying j|love'?s|petro stopping|travel ?centers? of america|^ta$|sapp bro(s|thers)|bosselman travel|one9|truck ?stop|travel (center|centers|stop|plaza))\b/i;
const NOT_FOR_TRAVELERS = /^nowhere$|apartments|licensee$|petroleum|diesel$|dealer$|truck (service|wash|repair)|\b(llc|inc|l\.l\.c)\b|- closed|cat scale|aviation|private|aviation|propane|\bcng\b|truck fuel|alternative energy|repair|\btires?\b|hope lodge/i;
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

/* ------------------------------------------------- is it really open? -- */

const listed = option("--places") ? JSON.parse(readFileSync(option("--places"), "utf8")) : await overture();
const KIND = {
  fuel: /gas_station|truck_stop|fuel|convenience|rest_stop/,
  lodging: /hotel|motel|lodg|^inn$|resort|bed_and_breakfast/,
  food: /restaurant|food|cafe|coffee|diner|deli|sandwich|pizza|bakery|bar_and_grill|ice_cream|donut|bagel|smoothie|steakhouse|buffet|brewery|pub$/,
};
/** Listings that share a business's name without being the place itself. */
const SIDELINE = /charging|transfer|bank|atm|manufactur|b2b|repair|parking|car_wash|rental/;
const kindOf = (group) => (group === "truckStops" ? "fuel" : group);
const TILE = 0.01;
const tiles = new Map();
const tile = (lat, lon) => `${Math.round(lat / TILE)}:${Math.round(lon / TILE)}`;
for (const p of listed) {
  if (!p.name) continue;
  const key = tile(p.lat, p.lon);
  if (!tiles.has(key)) tiles.set(key, []);
  tiles.get(key).push(p);
}
const around = (at) =>
  [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => tiles.get(tile(at.lat + i * TILE, at.lon + j * TILE)) ?? []))
    .map((p) => ({ ...p, away: miles(at, p) }));
const GENERIC = new Set("the and inn suites suite hotel motel by wyndham hilton marriott restaurant cafe grill bar of a nebraska ne omaha lincoln kearney sidney north platte grand island york ogallala lexington travel center stop store gas station south west east express i80 kimball".split(" "));
const tokens = (name) => {
  const all = name.toLowerCase().replace(/&/g, " and ").replace(/-/g, " ").replace(/[^a-z0-9 ]/g, "").replace(/\bbros\b/g, "brothers").replace(/\bshoemakers\b/g, "shoemaker").split(/ +/).filter(Boolean);
  const telling = all.filter((word) => !GENERIC.has(word));
  return new Set(telling.length ? telling : all);
};
const sameName = (a, b) => {
  const [x, y] = [tokens(a), tokens(b)];
  return [...x].filter((word) => y.has(word)).length / Math.min(x.size, y.size) >= 0.6;
};
/** Is one name just a shorter form of the other? "Kwik Shop" and "Kwik Stop" are not. */
const within = (a, b) => {
  const [x, y] = [a, b].map((name) => name.toLowerCase().replace(/&/g, "and").replace(/\bbros\b/g, "brothers").replace(/[^a-z0-9 ]/g, "").split(/ +/));
  return x.every((word) => y.includes(word)) || y.every((word) => x.includes(word)) || x.slice(0, 2).join() === y.slice(0, 2).join();
};
const best = (rows) => rows.sort((a, b) => b.confidence - a.confidence || a.away - b.away)[0];

/** The place under its current name, or nothing when the second source does not back it up. */
function confirmed(place) {
  const kind = kindOf(place.group);
  const all = around(place).filter((p) => !NOT_FOR_TRAVELERS.test(p.name) && !SIDELINE.test(p.cat ?? ""));
  const near = all.filter((p) => KIND[kind].test(p.cat ?? ""));
  // The same name also counts under another traveler category: Casey's is filed as a "pizza restaurant".
  const travel = all.filter((p) => !p.cat || p.cat === "travel_service" || Object.values(KIND).some((is) => is.test(p.cat)));
  const named = place.name ? travel.filter((p) => p.away <= 0.3 && sameName(place.name, p.name)) : [];
  const alive = named.filter((p) => !p.status?.includes("closed") && p.confidence >= 0.6);
  if (alive.length) {
    const alike = alive.filter((p) => near.includes(p));
    const match = best(alike.length ? alike : alive);
    return { ...place, match, name: !alike.length || within(place.name, match.name) ? place.name : match.name };
  }
  if (named.some((p) => p.status?.includes("closed"))) return null; // the second source knows it, and says it is gone
  const instead = best(near.filter((p) => p.away <= (kind === "food" ? 0.03 : 0.06) && p.status === "open" && p.confidence >= 0.9));
  if (!instead) return null;
  return { ...place, name: instead.name, match: instead, group: kind === "fuel" ? (TRUCK_STOP.test(instead.name) ? "truckStops" : "fuel") : place.group };
}

const inIowa = (place) => /IA$/.test(place.match.region ?? "") || (!place.match.region && place.lon > -95.915);
const checked = [];
const dropped = [];
for (const place of places) {
  const now = confirmed(place);
  if (!now || inIowa(now)) dropped.push(place);
  else if (!checked.some((other) => other.match.name === now.match.name && miles(other.match, now.match) < 0.05)) checked.push(now);
}
if (process.argv.includes("--dropped")) {
  for (const p of dropped.filter((p) => p.name)) console.log(`not confirmed: ${p.group} ${p.name} ${p.lat.toFixed(4)},${p.lon.toFixed(4)}`);
}

// One real place is often mapped several times: the site, its canopy and its truck lanes.
const words = (name) => name.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(" ")[0];
const unique = [];
for (const place of checked.sort((a, b) => b.name.length - a.name.length)) {
  const pump = ["fuel", "truckStops"].includes(place.group);
  const same = unique.find((other) => {
    const apart = miles(place, other);
    if (pump !== ["fuel", "truckStops"].includes(other.group)) return false;
    return ((words(place.name) === words(other.name) || (pump && sameName(place.name, other.name))) && apart < 0.2) || (pump && !place.name && apart < 0.2);
  });
  if (!same) unique.push(place);
  else if (place.group === "truckStops") same.group = "truckStops";
}

/* ---------------------------------------------------- looked up by hand -- */

/**
 * Stops checked by hand in December 2026 against a third source (Trucker Path;
 * iExit and GasBuddy for Gibbon). These names win over both databases. When one
 * closes or changes brand, edit it here.
 */
const CHECKED = [
  [59, "Love's Travel Stop"], [59, "Sapp Bros. Travel Center"], [107, "Flying J Travel Center"],
  [126, "TA Travel Center"], [126, "Sapp Bros. Travel Center"], [179, "Love's Travel Stop"],
  [179, "Flying J Travel Center"], [257, "ONE9 Travel Center"], [263, "Sapp Bros. Travel Center"],
  [285, "Sinclair (Foote Oasis)", "fuel"], [300, "Pilot Travel Center"], [305, "TA Travel Center"],
  [312, "Bosselman Travel Center (Pilot)"], [332, "Love's Travel Stop"], [353, "Petro Travel Center"],
  [353, "Sapp Bros. Travel Center"], [395, "Shoemaker's Travel Center"], [405, "Sapp Bros. Travel Center"],
  [432, "Flying J Travel Center"], [440, "Love's Travel Stop"], [440, "Sapp Bros. Travel Center"],
];
const pumps = (place) => ["fuel", "truckStops"].includes(place.group);
const found = CHECKED.map(([exit, name, group = "truckStops"]) => {
  const here = located.get(exit);
  const [first] = tokens(name);
  const at = [...listed, ...things.map((t) => ({ tags: t.tags, name: nameOf(t), lat: t.lat, lon: t.lon }))]
    .filter((p) => p.name && tokens(p.name).has(first) && !/petroleum|scale|transfer/i.test(p.name) && miles(here, p) < FAR)
    .sort((a, b) => miles(here, a) - miles(here, b))[0];
  if (!at) throw new Error(`${name} at Exit ${exit} is in neither source any more; look it up and edit CHECKED`);
  return { name, group, lat: at.lat, lon: at.lon, tags: at.tags ?? {}, match: at.tags ? undefined : at };
});
const shares = (a, b) => [...tokens(a)].some((word) => tokens(b).has(word));
const already = (place) => found.some((stop) => miles(stop, place) < (shares(stop.name, place.name) ? 0.5 : 0.1));
const everything = [...unique.filter((place) => !pumps(place) || !already(place)), ...found];

/* ------------------------------------------------------------ details -- */

/** "402-555-0123" for a local Nebraska number; call centers and foreign numbers are left out. */
function phoneOf(raw) {
  const digits = (raw ?? "").split(";")[0].replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return /^(308|402|531)[2-9]\d{6}$/.test(digits) ? digits.replace(/(\d{3})(\d{3})(\d{4})/, "$1-$2-$3") : null;
}

/** The business's own page over https, without tracking codes. Social pages and booking sites do not count. */
function websiteOf(raw) {
  try {
    const url = new URL((raw ?? "").split(";")[0].trim().replace(/^http:/, "https:"));
    if (url.protocol !== "https:" || /facebook|instagram|twitter|booking|expedia|hotels\.com|tripadvisor|yelp|google|business\.site/.test(url.hostname)) return null;
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

/** One source is enough for a phone number, but if both have one they must agree. */
function detailsOf({ tags, match, group }) {
  const [ours, theirs] = [phoneOf(tags.phone ?? tags["contact:phone"]), phoneOf(match?.phone)];
  const phone = ours && theirs && ours !== theirs ? null : (theirs ?? ours);
  const website = group === "lodging" ? (websiteOf(match?.website) ?? websiteOf(tags.website ?? tags["contact:website"])) : null;
  const diesel = group === "fuel" && (tags["fuel:diesel"] === "yes" || tags["fuel:HGV_diesel"] === "yes");
  return { ...(phone ? { phone } : {}), ...(website ? { website } : {}), ...(diesel ? { diesel } : {}) };
}

/* ------------------------------------------------------------- output -- */

const result = {};
for (const { exit } of exits) {
  const here = located.get(exit);
  const near = everything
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
        name: place.name,
        miles: Math.max(0.1, Number(place.miles.toFixed(1))),
        ...(place.tags.opening_hours === "24/7" ? { allDay: true } : {}),
        ...detailsOf(place),
      })),
    };
  };
  result[exit] = { truckStops: group("truckStops"), fuel: group("fuel"), food: group("food"), lodging: group("lodging") };
}

const file = {
  source: "OpenStreetMap contributors, checked against Overture Maps Foundation places",
  license: "ODbL 1.0, https://www.openstreetmap.org/copyright; Overture: https://docs.overturemaps.org/attribution/",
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
