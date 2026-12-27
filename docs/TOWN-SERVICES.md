# TOWN-SERVICES — practical block on `/cities/[slug]`

`data/town-services.json` is a derived file: it is built only from datasets
already in this repo, and it is the single input for `components/TownServices.tsx`
on every corridor town page. Nothing in it was scraped, geocoded or invented.

- Data: `data/town-services.json`
- Types and lookup: `lib/town-services.ts` (`getTownServices`)
- UI: `components/TownServices.tsx`
- Page: `app/cities/[slug]/page.tsx` (rendered directly after the Local guide)

Every row in the UI names the source file it came from. Rest-area and
truck-parking figures also carry the NDOT guide's own date (Oct. 2015) and the
transcription date (2026-11-06).

## Sources

| File | Fields used | Date in the source |
| --- | --- | --- |
| `data/places.ts` | `county`, `mileMarker`, `exit`, `knownFor`, quoted service sentences from `blurb`/`localGuide` | undated |
| `data/i80-exits.json` | `exit`, decimal `mile`, `road` for every exit number in `places.exit` | undated; NDOT reference log via Wikipedia |
| `data/rest-areas.json` | name, milepost, direction, nearest exit, car/truck spaces, pull-thru, amenities | guide dated 2015-10; transcribed 2026-11-06 |
| `data/truck-parking.json` | open sites, mile, direction, nearest exit, truck/car spaces | Oct. 2015 guide; `lastChecked` 2026-11-06 |
| `data/hub-distances.json` | hub reference mile, adjacent legs, Hastings spur | `lastChecked` 2026-11-06 |
| `data/town-demographics.json` | 2020 and 2010 decennial counts, county 2020 count, % change | 2020-04-01 / 2010-04-01; last verified 2026-11-06 |

The rest-area guide is **not a live inventory**. Its own caveat applies: sites
may have been rebuilt, resized or closed since 2015. The page says so and links
to 511.

## Derivation rules (deterministic)

1. **Exits** — the numbers in `places.exit`, in that order. Each is joined to
   `data/i80-exits.json` for the decimal mile and cross street. If an exit
   number is missing from the exit table, the derivation fails rather than
   guessing.
2. **Nearest rest areas** — full-service sites in `data/rest-areas.json`
   (`truckOnly: false`), sorted by `abs(milepost - hub reference mile)`.
   Ties break on milepost. The nearest **two** are stored.
3. **Nearest truck parking** — open sites in `data/truck-parking.json` with a
   mile, same sort, nearest **two**. The planned Dawson County site is excluded
   (`status: "planned"`, no mile or exit yet).
4. **Distances** — `previous` is the leg whose `to` is this town, `next` is the
   leg whose `from` is this town. Kimball has no previous leg; Omaha has no
   next leg. Hastings is not in the hub chain: it carries the
   `hub-distances.json` `spur` block (Exit 312, US-281, 16 road miles) instead.
5. **Population** — the exact 2020 Census count plus the 2010 count and the
   percent change, from `data/town-demographics.json`. The rounded figure in
   `places.population` (used in the page header) is deliberately not used here.
6. **Fuel, food and lodging** — only when `data/places.ts` contains a sentence
   that states it. The quoted sentence is copied verbatim; the JSON records the
   `localGuide` path it came from. Towns with no such sentence get
   `"fuelFoodLodging": null` and the section is omitted.
7. **`distanceMiles`** on rest-area/truck rows is a **milepost difference** from
   the town reference mile, rounded to 0.1 mi. It is not a road distance and is
   labelled "about" in the UI.

## JSON shape

```
{
  meta: { generated, method, caveat, sources[] },
  towns: [{
    slug, name,
    county:        { value, source, sourceDate, crossCheck },
    mileMarker:    { value, referenceMile, source, sourceDate },
    population:    { censusYear, value, previousCensusYear, previousValue,
                     pctChange, countyValue, source, sourceDate, lastVerified },
    knownFor:      { values[], source, sourceDate },
    exits:         { values: [{ exit, mile, road, source }], source,
                     sourceDate, note },
    connections:   { source, sourceDate, lastVerified, estimateNote,
                     previous|next: { slug, name, miles, minutesAt65,
                                      minutesAt70 } | null,
                     spur: { fromExit, route, roadMiles, minutesAt65,
                             minutesAt70, note, source, sourceUrl } | null },
    restAreas:     { values: [{ id, name, direction, mile, mileApproximate,
                                nearestExit, distanceMiles, truckSpaces,
                                carSpaces, pullThru, amenities[] }],
                     source, sourceDate, lastVerified, note },
    truckParking:  { values: [{ id, name, direction, mile, mileApproximate,
                                nearestExit, distanceMiles, truckSpaces,
                                carSpaces, status }],
                     source, sourceDate, lastVerified, note },
    fuelFoodLodging: { categories[], statement, caution, source, sourceDate,
                       sourcePaths[] } | null
  }]
}
```

`sourceDate: null` means the repo file carries no date for that value — not
that the value is current.

## What each town renders

All 12 hubs get: county, 2020/2010 population, corridor position, "known for",
exits (with links), previous/next distance (or the Hastings spur), two nearest
rest areas, two nearest truck sites, the 511 caveat and a link to `/conditions`.

| Town | Exits | Previous / next leg | Rest + truck rows | Fuel, food, lodging |
| --- | --- | --- | --- | --- |
| Kimball | 20, 22, 29 | — / Sidney 37 | yes | Fuel, food (quoted) |
| Sidney | 55, 59 | Kimball 37 / Ogallala 67 | yes | Fuel, food, lodging (quoted) |
| Ogallala | 126, 133 | Sidney 67 / North Platte 51 | yes | **omitted** |
| North Platte | 177, 179, 190 | Ogallala 51 / Lexington 60 | yes | Fuel, lodging (quoted) |
| Lexington | 237, 248 | North Platte 60 / Kearney 35 | yes | Fuel, food (quoted) |
| Kearney | 272, 275, 279 | Lexington 35 / Grand Island 40 | yes | Lodging (overnight-stop quote) |
| Hastings | 312 + spur note | spur only: Exit 312, US-281, 16 mi | yes (near Exit 312) | **omitted** |
| Grand Island | 305, 312, 314, 318 | Kearney 40 / York 41 | yes | **omitted** |
| York | 348, 353 | Grand Island 41 / Seward 26 | yes | Fuel, food (quoted) |
| Seward | 373, 379, 382, 388 | York 26 / Lincoln 22 | yes | Fuel, with caution (quoted) |
| Lincoln | 395, 397, 399, 401 | Seward 22 / Omaha 53 | yes | **omitted** |
| Omaha | 439, 445, 449, 452, 454 | Lincoln 53 / — | yes | **omitted** |

## Needs verification

These are gaps, not hidden assumptions. None of them were filled by guessing.

1. **Fuel, food and lodging is missing for Ogallala, Hastings, Grand Island,
   Lincoln and Omaha.** No sentence in `data/places.ts` states fuel, food or
   lodging for those towns, so the section is not rendered. Grand Island's
   local guide says "not just a fuel stop", but that is a rhetorical phrase,
   not a service statement; it was not promoted into the block. Adding these
   towns requires an editorially verified source in `data/places.ts` first.
2. **Grand Island exit list contradicts itself.** `places.exit` and
   `data/i80-exits.json` agree on **305, 312, 314, 318**. The
   `localGuide.highlights[0].body` text says "Exits 306, 309, 312 and 314",
   and 306/309 are not exits in the table. The block follows `places.exit`;
   the prose needs a correction in `data/places.ts`.
3. **Sidney prose mentions Exit 65.** `localGuide.highlights[0].body` says
   "Exits 55, 59 and 65 serve Sidney", but Exit 65 is not in
   `data/i80-exits.json` (the next entry is Exit 69, Sunol). The block uses
   `places.exit` (55, 59). The prose needs verification.
4. **North Platte says "Five exits" but lists three.** The block uses the
   three exits in `places.exit` (177, 179, 190); the prose count is unverified.
5. **Rest-area and truck counts are from Oct. 2015.** Open/closed status,
   truck-space availability and amenities must be checked on 511. The UI says
   this explicitly; no live status is claimed.
6. **Nearest-site selection is a milepost rule, not a local recommendation.**
   It does not use `citySlug`/`nearestTown` and does not account for which ramp
   is practically closest. It stores only the nearest two of each, so a town
   with more nearby sites shows a subset; the full lists are on `/rest-areas`
   and `/truck-parking`.
7. **Interchange 101 has no milepost in `data/rest-areas.json`.** Its
   `101.2` (approximate) comes from `data/truck-parking.json`. It is currently
   outside the top two for every town, so it does not appear in this block.
8. **`/exits/<n>` detail routes.** The block links each exit to `/exits/<n>` as
   specified for this work. At the time of writing, this working tree only has
   `/exits` with `#exit-<n>` anchors — the detail route is owned by another
   change. If it is not added, those links will 404.
9. **Hastings has no previous/next leg.** It is a spur, so the block shows the
   16-road-mile US-281 connection from Exit 312 instead of inventing chain
   neighbours.
10. **The header population and this block differ on purpose.** The page header
    shows the rounded `places.population` (e.g. Kimball 2,400). The block shows
    the exact 2020 Census count (2,290) and names the Census year.

## How to update

1. Change the upstream dataset first (`data/places.ts`, `data/i80-exits.json`,
   `data/rest-areas.json`, `data/truck-parking.json`,
   `data/hub-distances.json`, `data/town-demographics.json`), not the derived
   file.
2. Re-derive `data/town-services.json` using the rules above:
   - exits in `places.exit` order, joined to the exit table;
   - two nearest full-service rest areas by `abs(mile - referenceMile)`;
   - two nearest open truck sites with a mile, same rule;
   - previous/next legs from `hub-distances.json` (spur block for Hastings);
   - 2020/2010 counts from `town-demographics.json`;
   - fuel/food/lodging sentences copied verbatim from `places.ts`, with the
     `localGuide` path recorded, or `null`.
3. If a new sentence in `places.ts` states fuel, food or lodging, add it to the
   town's `fuelFoodLodging` entry and remove that town from "Needs
   verification". Do not paraphrase it into a business list; names, hours and
   phone numbers are out of scope.
4. Update `meta.generated` and any `lastVerified`/`sourceDate` values that
   changed upstream, then run `npm run typecheck` and ESLint on the touched
   files. Read one generated page's data (e.g. Kimball, Grand Island, Ogallala)
   against the source files before shipping.
