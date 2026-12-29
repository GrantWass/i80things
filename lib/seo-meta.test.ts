import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { clampDescription, photoCreator } from "./utils";
import { exitSearchTitle, exitTown, exits, nearestTownFor } from "./exits";

describe("clampDescription", () => {
  it("leaves short descriptions untouched and collapses whitespace", () => {
    assert.equal(clampDescription("Short   description\nwith a break."), "Short description with a break.");
  });

  it("cuts long descriptions at a word boundary within the limit", () => {
    const long =
      "Westbound I-80 closes at the I-180 interchange the night of Dec. 16 and eastbound the night of Dec. 17, 9 p.m. to 6 a.m. per NDOT releases; 511 currently shows a 10 p.m. eastbound start.";
    const out = clampDescription(long, 155);
    assert.ok(out.length <= 155, `${out.length} chars`);
    assert.ok(out.endsWith("…"));
    assert.ok(out.startsWith("Westbound I-80"));
    const stem = out.slice(0, -1);
    assert.ok(long.startsWith(stem));
    assert.match(long[stem.length] ?? "", /[\s,.;:—–-]/);
    assert.ok(!/\s{2,}/.test(out));
  });

  it("respects smaller limits too", () => {
    const long = "word ".repeat(60).trim();
    for (const max of [40, 60, 100, 155]) {
      const out = clampDescription(long, max);
      assert.ok(out.length <= max, `${max}: ${out.length}`);
      assert.ok(out.endsWith("…"));
    }
  });
});

describe("exitSearchTitle", () => {
  it("keeps every exit title within 60 characters with exit and town up front", () => {
    const suffix = " | I-80 Things";
    for (const row of exits) {
      const town = exitTown(row, nearestTownFor(row.mile));
      const base = exitSearchTitle(row, town);
      const finalTitle = base.length <= 60 - suffix.length ? `${base}${suffix}` : base;
      assert.ok(finalTitle.length <= 60, `Exit ${row.exit}: ${finalTitle.length} chars — ${finalTitle}`);
      assert.ok(base.startsWith(`I-80 Exit ${row.exit}, ${town}`), base);
      assert.ok(!/\s{2,}/.test(base));
    }
  });

  it("leads with confirmed services and drops truck stop when space is tight", () => {
    const exit = exits.find((row) => row.exit === 179);
    assert.ok(exit);
    const town = exitTown(exit, nearestTownFor(exit.mile));
    assert.equal(exitSearchTitle(exit, town), "I-80 Exit 179, North Platte, NE: gas, food & hotels");
  });

  it("points to nearest gas for exits with no confirmed services", () => {
    const exit = exits.find((row) => row.exit === 369);
    assert.ok(exit);
    const town = exitTown(exit, nearestTownFor(exit.mile));
    const title = exitSearchTitle(exit, town);
    assert.match(title, /: nearest gas/);
  });
});

describe("photoCreator", () => {
  it("names the photographer or agency in a credit line", () => {
    const cases: [string, string, string][] = [
      ["Photo: Doug Kerr (Dougtone) / Wikimedia Commons (CC BY-SA 2.0)", "Person", "Doug Kerr"],
      ["Photo: Carol M. Highsmith / Library of Congress via Openverse (CC0)", "Person", "Carol M. Highsmith"],
      ["Photo: U.S. Geological Survey / Flickr (Public Domain)", "Organization", "U.S. Geological Survey"],
      ["Photo: US Coast Guard Academy / Openverse (PDM)", "Organization", "US Coast Guard Academy"],
      ["Photo: City of Greenville, NC / Flickr (PDM)", "Organization", "City of Greenville, NC"],
      ["National Museum of the U.S. Navy / Library of Congress (public domain)", "Organization", "National Museum of the U.S. Navy"],
    ];
    for (const [credit, type, name] of cases) {
      assert.deepEqual(photoCreator(credit), { "@type": type, name });
    }
  });

  it("claims no creator when none is known", () => {
    assert.equal(photoCreator(undefined), undefined);
    assert.equal(photoCreator("Photo: Unknown / Openverse (CC0)"), undefined);
  });
});
