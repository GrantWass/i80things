import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fresh } from "./fresh";
import { stretches } from "./stretches";
import { roadStatus, type RoadConditionEvent, type RoadConditions } from "./road-conditions";

const event = (title: string, description: string, from?: number, to?: number) =>
  ({
    id: title,
    title,
    description,
    category: "closure",
    location: from === undefined ? null : { primaryLinearReference: from, secondaryLinearReference: to ?? null },
  }) as unknown as RoadConditionEvent;
const roads = (events: RoadConditionEvent[], error = false): RoadConditions => ({
  events,
  error,
  fetchedAt: null,
  totalStatewideEvents: events.length,
});
const storm = event("I-80 westbound: Road closed.", "Between Exit 20 and Exit 59.", 59, 20);
const ramp = event("I-80 westbound: Road closed.", "At Exit 401C ramp to I-180 SB. The road is closed.", 400.9);

describe("roadStatus", () => {
  it("is closed only on the miles the closure covers", () => {
    assert.equal(roadStatus(roads([storm])).state, "closed");
    assert.equal(roadStatus(roads([storm]), 30, 40).state, "closed");
    assert.equal(roadStatus(roads([storm]), 100, 200).state, "open");
  });

  it("counts a closure without a mile marker everywhere", () => {
    assert.equal(roadStatus(roads([event("I-80: Road closed.", "Statewide.")]), 100, 200).state, "closed");
  });

  it("keeps ramps apart from the road itself", () => {
    const status = roadStatus(roads([ramp]));
    assert.equal(status.state, "open");
    assert.equal(status.ramps.length, 1);
  });

  it("never says open when 511 could not be reached", () => {
    assert.equal(roadStatus(roads([], true)).state, "unknown");
  });
});

describe("fresh", () => {
  it("shares an answer, then asks again once it is old", async () => {
    let asked = 0;
    const read = fresh(async (key: string) => `${key}${(asked += 1)}`, 20);
    assert.deepEqual([await read("a"), await read("a"), await read("b")], ["a1", "a1", "b2"]);
    await new Promise((done) => setTimeout(done, 30));
    assert.equal(await read("a"), "a3");
  });
});

describe("stretches", () => {
  it("leave no mile of I-80 without a town", () => {
    assert.equal(stretches[0].from, 0);
    assert.ok(stretches.at(-1)!.to >= 455);
    stretches.slice(1).forEach((next, index) => assert.ok(next.from <= stretches[index].to, next.place.name));
  });
});
