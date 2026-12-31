import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { causeOf, updateLog } from "./closure-log.mjs";

const event = (over = {}) => ({
  id: "event/1",
  title: "I-80 westbound: Road closed.",
  description: "Between Exit 59 and Exit 102. The road is closed due to blowing snow.",
  beginTime: "2027-01-05T10:00:00.000Z",
  location: { primaryLinearReference: 102.04, secondaryLinearReference: 59 },
  ...over,
});
const at = (time: string) => `2027-01-05T${time}:00.000Z`;

describe("updateLog", () => {
  it("records a closure once, with its miles and cause", () => {
    const first = updateLog([], [event()], at("10:05"), null);
    const second = updateLog(first, [event()], at("10:20"), at("10:05"));
    assert.equal(second.length, 1);
    assert.deepEqual(second, first);
    assert.deepEqual(second[0].miles, [59, 102]);
    assert.equal(second[0].cause, "weather");
    assert.equal(second[0].to, null);
  });

  it("ends a closure at the last check that listed it", () => {
    const open = updateLog([], [event()], at("10:05"), null);
    const done = updateLog(open, [], at("14:20"), at("14:05"));
    assert.equal(done[0].to, at("14:05"));
    assert.equal(open[0].to, null, "the old log is left alone");
  });

  it("joins a short gap but starts a new entry after a long one", () => {
    const done = updateLog(updateLog([], [event()], at("10:05"), null), [], at("11:00"), at("10:45"));
    assert.equal(updateLog(done, [event()], at("11:15"), at("11:00")).length, 1);
    const again = updateLog(done, [event({ beginTime: at("20:00") })], at("20:05"), at("19:50"));
    assert.equal(again.length, 2);
  });

  it("skips closures that are only announced", () => {
    assert.deepEqual(updateLog([], [event({ beginTime: at("22:00") })], at("10:05"), null), []);
  });

  it("reads the cause from 511's words", () => {
    assert.equal(causeOf("Road closed due to a crash."), "crash");
    assert.equal(causeOf("Bridge construction work is in progress."), "roadwork");
    assert.equal(causeOf("The road is closed."), "other");
  });
});
