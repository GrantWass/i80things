import { places } from "@/data/places";
import cameraData from "@/data/i80-cameras.json";
import { mileRange } from "@/lib/corridor-position";
import { exits } from "@/lib/exits";

/** How far past a town's own exits its stretch of I-80 reaches, at least. */
const REACH = 15;

const hubs = places.flatMap((place) => {
  const range = mileRange(place.mileMarker);
  return range && place.slug !== "hastings" ? [{ place, ...range }] : []; // Hastings is off the interstate
});

/** The towns on I-80, west to east, each with the miles around it. Together they cover the whole state. */
export const stretches = hubs.map(({ place, min, max }, index) => {
  const [west, east] = [hubs[index - 1], hubs[index + 1]];
  return {
    place,
    from: west ? Math.min(min - REACH, Math.floor((west.max + min) / 2)) : 0,
    to: east ? Math.max(max + REACH, Math.ceil((max + east.min) / 2)) : 456,
  };
});
export type Stretch = (typeof stretches)[number];

export const stretchFor = (slug: string) => stretches.find(({ place }) => place.slug === slug);

export type Camera = { id: number; name: string; exit: number };
export const cameras: Camera[] = cameraData.cameras;
export const camerasAsOf = cameraData.asOf;
export const cameraUrl = (camera: Camera) => `https://511.nebraska.gov/camera/${camera.id}`;

const mileOf = new Map(exits.map((row) => [row.exit, row.mile]));

/** Each camera once, under the town whose exits it is closest to. */
export const camerasByTown = stretches.map(({ place }) => ({ place, cameras: [] as Camera[] }));
for (const camera of cameras) {
  const mile = mileOf.get(camera.exit) ?? 0;
  const away = ({ place }: { place: Stretch["place"] }) => {
    const { min, max } = mileRange(place.mileMarker)!;
    return Math.max(min - mile, mile - max, 0);
  };
  camerasByTown.reduce((best, town) => (away(town) < away(best) ? town : best)).cameras.push(camera);
}

export function camerasBetween(from: number, to: number): Camera[] {
  return cameras.filter((camera) => {
    const mile = mileOf.get(camera.exit) ?? -1;
    return mile >= from && mile <= to;
  });
}
