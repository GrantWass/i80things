import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { exits, hasFuel } from "./exits";
import { isStale } from "./fresh";
import { headingOrder, locate, mapLabel, mapUrl, parsePlace, stopsAhead, type Here, type Stop } from "./nearby";
import { restAreaStops, routePoints, serviceStops } from "./nearby-data";

const gas = serviceStops(["truckStops", "fuel"], "gas stations");
const rest = restAreaStops();
const at = (mile: number): Here => ({ from: mile, to: mile, label: "" });
const ids = (stops: Stop[], here: Here, heading: "eastbound" | "westbound") =>
  stopsAhead(stops, here, heading).slice(0, 3).map(({ stop }) => stop.id);

describe("locate", () => {
  it("puts every exit's own position back at its own mile", () => {
    for (const p of routePoints) {
      const found = locate(p.lat, p.lon, routePoints);
      assert.equal(found.kind, "on", `Exit ${p.exit}`);
      if (found.kind === "on") assert.ok(Math.abs(found.here.from - p.mile) < 0.3, `Exit ${p.exit}: ${found.here.from}`);
    }
  });

  it("reads a mile between two exits", () => {
    const [a, b] = [routePoints.find((p) => p.exit === 38)!, routePoints.find((p) => p.exit === 48)!];
    const found = locate((a.lat + b.lat) / 2, (a.lon + b.lon) / 2, routePoints);
    assert.ok(found.kind === "on" && Math.abs(found.here.from - (a.mile + b.mile) / 2) < 0.2);
  });

  it("says how far off the interstate a town is", () => {
    const hastings = locate(40.586, -98.389, routePoints);
    assert.equal(hastings.kind, "on");
    assert.ok(hastings.offRoad > 14 && hastings.offRoad < 19, String(hastings.offRoad));
  });

  it("treats people about to enter Nebraska on I-80 as approaching", () => {
    assert.equal(locate(41.14, -104.82, routePoints).kind, "west"); // Cheyenne
    assert.equal(locate(41.26, -95.86, routePoints).kind, "east"); // Council Bluffs
  });

  it("does not guess for places that are not on the way", () => {
    for (const [name, lat, lon] of [
      ["Denver", 39.74, -104.99],
      ["Des Moines", 41.59, -93.62],
      ["Valentine", 42.87, -100.55],
      ["New York", 40.71, -74.0],
      ["Sydney", -33.87, 151.2],
    ] as const) {
      assert.equal(locate(lat, lon, routePoints).kind, "far", name);
    }
  });
});

describe("parsePlace", () => {
  const parse = (text: string) => parsePlace(text, routePoints);

  it("reads mile markers and exits", () => {
    assert.equal(parse("mile 177.5")?.from, 177.5);
    assert.equal(parse("MM 300")?.from, 300);
    assert.equal(parse("exit 59")?.from, 59.92);
    assert.deepEqual([parse("20")?.from, parse("20")?.to], [20, 20.71]);
    assert.equal(parse("0")?.from, 0);
  });

  it("reads towns, with or without the state, and towns that share an exit", () => {
    assert.deepEqual([parse("Sidney, NE")?.from, parse("sidney")?.to], [55.37, 59.92]);
    assert.equal(parse("kear")?.from, 272.6);
    assert.equal(parse("Hastings")?.from, 312.07);
  });

  it("turns away what is not on I-80 in Nebraska", () => {
    for (const text of ["", "  ", "456", "exit 9", "Chicago", "ne", "(", "a.*b"]) assert.equal(parse(text), null, text);
  });
});

describe("stopsAhead", () => {
  it("goes up the miles eastbound and down them westbound", () => {
    assert.deepEqual(ids(gas, at(30), "eastbound"), ["59", "85", "107"]);
    assert.deepEqual(ids(gas, at(30), "westbound"), ["20", "1"]);
  });

  it("gives miles from here, and 0 for a stop you are at", () => {
    const [first, second] = stopsAhead(gas, at(59.9), "eastbound");
    assert.deepEqual([first.stop.id, first.miles], ["59", 0]);
    assert.ok(Math.abs(second.miles - 25.3) < 0.1);
  });

  it("lists a town's own exits both ways", () => {
    const here = parsePlace("North Platte", routePoints)!;
    assert.deepEqual(ids(gas, here, "eastbound").slice(0, 2), ["177", "179"]);
    assert.deepEqual(ids(gas, here, "westbound").slice(0, 2), ["179", "177"]);
  });

  it("does not send westbound drivers to an eastbound-only exit", () => {
    const has = (heading: "eastbound" | "westbound") =>
      stopsAhead(gas, at(heading === "eastbound" ? 390 : 400), heading).some(({ stop }) => stop.id === "396");
    assert.deepEqual([has("eastbound"), has("westbound")], [true, false]);
  });

  it("offers only rest areas on your side of the road", () => {
    for (const heading of ["eastbound", "westbound"] as const) {
      const found = stopsAhead(rest, at(230), heading);
      assert.ok(found.length > 3);
      assert.ok(found.every(({ stop }) => stop.direction === heading));
    }
    assert.equal(rest.length, 19);
  });

  it("is empty past the last stop", () => {
    assert.deepEqual(stopsAhead(rest, at(454), "eastbound"), []);
  });
});

describe("headingOrder", () => {
  it("puts westbound first only for someone moving west", () => {
    assert.equal(headingOrder(265, 30)[0], "westbound");
    assert.equal(headingOrder(85, 30)[0], "eastbound");
    assert.equal(headingOrder(265, 0)[0], "eastbound");
    assert.deepEqual(headingOrder(null, null), ["eastbound", "westbound"]);
  });
});

describe("stop data", () => {
  it("covers exactly the exits the gas page lists", () => {
    assert.deepEqual(gas.map((s) => s.id), exits.filter(hasFuel).map((row) => String(row.exit)));
  });

  it("asks maps about the town, never the visitor's position", () => {
    const url = new URL(mapUrl(gas.find((s) => s.id === "59")!.mapQuery!));
    assert.equal(url.searchParams.get("query"), "gas stations in Sidney, NE");
    assert.equal(mapLabel("gas stations in Sidney, NE"), "Gas stations in Sidney on Google Maps");
  });
});

describe("isStale", () => {
  it("flags only a known time older than the limit", () => {
    const now = Date.parse("2026-12-30T12:00:00Z");
    assert.equal(isStale("2026-12-30T11:56:00Z", now, 300_000), false);
    assert.equal(isStale("2026-12-30T04:00:00Z", now, 300_000), true);
    assert.equal(isStale(null, now, 300_000), false);
    assert.equal(isStale("nonsense", now, 300_000), false);
  });
});
