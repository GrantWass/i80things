/**
 * Towns on the I-80 corridor, ordered west → east by mile marker.
 *
 * Plain ESM so the map renderer in the app (lib/corridor-map.ts) and the
 * reel renderer (scripts/make-reel.mjs) place towns from the same list.
 * Coordinates are the town centers from data/places; the mile is the
 * Nebraska mile marker at the main interchange.
 *
 * @typedef {object} CorridorTown
 * @property {string} name
 * @property {number} mile
 * @property {number} lon
 * @property {number} lat
 * @property {"above" | "below"} label  Label placement on the north-up map.
 * @property {number} [labelShift]      Extra separation from a nearby event marker.
 * @property {boolean} [minor]
 */

/** @type {CorridorTown[]} */
export const CORRIDOR_TOWNS = [
  { name: "Kimball", mile: 22, lon: -103.663, lat: 41.2358, label: "above" },
  { name: "Sidney", mile: 59, lon: -102.9777, lat: 41.1428, label: "above" },
  { name: "Ogallala", mile: 126, lon: -101.7199, lat: 41.1281, label: "above" },
  {
    name: "North Platte",
    mile: 183,
    lon: -100.7654,
    lat: 41.1239,
    label: "above",
  },
  {
    name: "Lexington",
    mile: 237,
    lon: -99.7415,
    lat: 40.7808,
    label: "below",
    minor: true,
  },
  { name: "Kearney", mile: 275, lon: -99.0817, lat: 40.6995, label: "above" },
  {
    name: "Grand Island",
    mile: 312,
    lon: -98.342,
    lat: 40.9247,
    label: "above",
  },
  {
    name: "York",
    mile: 348,
    lon: -97.592,
    lat: 40.8681,
    label: "below",
    labelShift: 8,
  },
  {
    name: "Seward",
    mile: 379,
    lon: -97.0986,
    lat: 40.9072,
    label: "above",
    minor: true,
  },
  { name: "Lincoln", mile: 398, lon: -96.7026, lat: 40.8136, label: "below" },
  { name: "Omaha", mile: 446, lon: -95.9345, lat: 41.2565, label: "above" },
];
