import Link from "next/link";
import exitData from "@/data/i80-exits.json";
import { getPlace, places } from "@/data/places";
import { mileRange, type MileRange } from "@/lib/corridor-position";
import { Arrow } from "@/components/Icon";

/**
 * The small set of corridor pages every story should link to: its town hub,
 * the exits nearest its mile marker, the neighbouring towns, and the two
 * live/reference pages drivers use before a trip.
 *
 * Every link is resolved from data before it renders. A story with no
 * resolvable mile marker simply gets fewer links; it never gets a guessed
 * `/exits/<n>` href.
 */
export interface CorridorLinksProps {
  /** Post frontmatter `city` — a place slug, or "statewide". */
  city?: string | null;
  /** Post frontmatter `mileMarker`; falls back to the place's own range. */
  mileMarker?: string | null;
  className?: string;
}

type ExitRecord = { exit: number; mile: number; road?: string };

const exits = (exitData.exits as ExitRecord[])
  .slice()
  .sort((a, b) => a.mile - b.mile);

function distanceTo(range: MileRange, place: (typeof places)[number]): number {
  const placeRange = mileRange(place.mileMarker);
  if (!placeRange) return Number.POSITIVE_INFINITY;
  if (range.max < placeRange.min) return placeRange.min - range.max;
  if (range.min > placeRange.max) return range.min - placeRange.max;
  return 0;
}

/**
 * One point (or a short range) resolves to its nearest exit, plus the next
 * one when it is within five miles. A multi-mile story range resolves to the
 * exits inside it, capped at three so the block stays scannable.
 */
function exitsFor(range: MileRange): ExitRecord[] {
  const span = range.max - range.min;

  if (span <= 1) {
    const byDistance = exits
      .slice()
      .sort((a, b) => Math.abs(a.mile - range.min) - Math.abs(b.mile - range.min));
    const nearest = byDistance[0];
    if (!nearest) return [];
    const second = byDistance[1];
    return second && Math.abs(second.mile - nearest.mile) <= 5
      ? [nearest, second].sort((a, b) => a.mile - b.mile)
      : [nearest];
  }

  // Frontmatter ranges are approximate ("359-365" for exits 360 and 366), so
  // allow a little slack at each end before falling back to the midpoint.
  const midpoint = (range.min + range.max) / 2;
  const inside = exits.filter(
    (exit) => exit.mile >= range.min - 0.5 && exit.mile <= range.max + 1.5,
  );
  const candidates = inside.length ? inside : exits;
  return candidates
    .slice()
    .sort((a, b) => Math.abs(a.mile - midpoint) - Math.abs(b.mile - midpoint))
    .slice(0, 3)
    .sort((a, b) => a.mile - b.mile);
}

/** The towns immediately west and east of a hub, in corridor order. */
function neighboursOf(slug: string): (typeof places)[number][] {
  const index = places.findIndex((place) => place.slug === slug);
  if (index === -1) return [];
  return [places[index - 1], places[index + 1]].filter(
    (place): place is (typeof places)[number] => Boolean(place),
  );
}

/**
 * Statewide stories have no hub, so "nearby" is the two closest hubs to the
 * story's mile marker. Without a mile marker there is nothing honest to show.
 */
function nearbyTowns(range: MileRange | null): (typeof places)[number][] {
  if (!range) return [];
  return places
    .map((place) => ({ place, distance: distanceTo(range, place) }))
    .filter((entry) => Number.isFinite(entry.distance) && entry.distance <= 60)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 2)
    .map((entry) => entry.place);
}

function shortRoad(road?: string): string {
  if (!road) return "";
  return road.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

function TownLink({ place }: { place: (typeof places)[number] }) {
  return (
    <Link
      href={`/cities/${place.slug}`}
      className="font-semibold text-highway hover:text-amber-dark"
    >
      {place.name}
    </Link>
  );
}

export function CorridorLinks({
  city,
  mileMarker,
  className = "",
}: CorridorLinksProps) {
  const place = city ? getPlace(city) : undefined;
  // An explicit frontmatter mile marker wins over the hub's own range; a
  // range such as "359-365" should not be widened to all of Seward County.
  const range = mileRange(mileMarker) ?? (place ? mileRange(place.mileMarker) : null);
  const nearestExits = range ? exitsFor(range) : [];
  const neighbours = place ? neighboursOf(place.slug) : nearbyTowns(range);

  return (
    <section
      aria-labelledby="corridor-links-heading"
      className={`border border-line bg-paper ${className}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-2.5">
        <h2 id="corridor-links-heading" className="kicker text-amber-dark">
          Corridor links
        </h2>
        <p className="text-[10px] font-semibold tracking-[0.08em] text-slate uppercase">
          {place ? `${place.name} · I-80 mile ${place.mileMarker}` : "I-80 Nebraska"}
        </p>
      </div>

      <div className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="px-4 py-3.5">
          <p className="kicker text-slate">Town hub</p>
          <Link
            href={place ? `/cities/${place.slug}` : "/cities"}
            className="group mt-1 flex min-h-11 items-center justify-between gap-2 font-serif text-lg leading-tight font-semibold text-ink hover:text-amber-dark"
          >
            {place ? `${place.name}, Nebraska` : "All corridor towns"}
            <Arrow className="h-4 w-4 shrink-0 text-slate transition group-hover:translate-x-0.5" />
          </Link>
          <p className="text-[11px] leading-snug text-slate">
            {place
              ? `Exits, local sources and every story from ${place.name}.`
              : "Twelve I-80 towns, ordered west to east."}
          </p>
          {neighbours.length > 0 ? (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate">
              <span className="text-[10px] font-semibold tracking-[0.08em] uppercase">
                Nearby
              </span>
              {neighbours.map((neighbour) => (
                <TownLink key={neighbour.slug} place={neighbour} />
              ))}
            </p>
          ) : null}
        </div>

        <div className="px-4 py-3.5">
          <p className="kicker text-slate">Nearest exits</p>
          {nearestExits.length > 0 ? (
            <ul className="mt-1">
              {nearestExits.map((exit) => {
                const road = shortRoad(exit.road);
                return (
                  <li key={exit.exit}>
                    <Link
                      href={`/exits/${exit.exit}`}
                      title={exit.road}
                      className="group flex min-h-11 items-center justify-between gap-3 text-sm font-semibold text-ink hover:text-amber-dark"
                    >
                      <span>Exit {exit.exit}</span>
                      {road ? (
                        <span className="max-w-[9rem] truncate text-[10px] font-normal text-slate group-hover:text-amber-dark">
                          {road}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-1 text-[11px] leading-snug text-slate">
              No mile marker on this story, so use the exit table.
            </p>
          )}
          <Link
            href="/exits"
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[11px] font-semibold text-highway hover:text-amber-dark"
          >
            All Nebraska exits <Arrow className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="px-4 py-3.5">
          <p className="kicker text-slate">Before you drive</p>
          <Link
            href="/conditions"
            className="group mt-1 flex min-h-11 items-center justify-between gap-2 text-sm font-semibold text-ink hover:text-amber-dark"
          >
            Live road conditions
            <Arrow className="h-4 w-4 shrink-0 text-slate transition group-hover:translate-x-0.5" />
          </Link>
          <p className="text-[11px] leading-snug text-slate">
            Closures, cameras and weather alerts on I-80.
          </p>
          <a
            href="https://511.nebraska.gov/"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[11px] font-semibold text-highway hover:text-amber-dark"
          >
            Nebraska 511 <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>
    </section>
  );
}
