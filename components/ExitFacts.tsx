import type { ReactNode } from "react";
import Link from "next/link";
import {
  directionLabel,
  milesBetween,
  milesLabel,
  townDistanceLabel,
  type ExitRecord,
  type ExitStop,
  type NearestTown,
} from "@/lib/exits";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="bg-paper p-4">
      <dt className="kicker text-slate">{label}</dt>
      <dd className="mt-1.5 text-sm leading-snug text-ink-soft">{children}</dd>
    </div>
  );
}

function NeighborLink({
  row,
  relation,
  current,
}: {
  row: ExitRecord;
  relation: "west" | "east";
  current: ExitRecord;
}) {
  return (
    <>
      <Link
        href={`/exits/${row.exit}`}
        className="font-serif text-xl font-semibold text-highway underline decoration-amber underline-offset-2 hover:text-amber-dark"
      >
        Exit {row.exit}
      </Link>
      <span className="mt-1 block text-[11px] leading-snug text-slate">
        Mile {row.mile.toFixed(1)} · {milesLabel(milesBetween(current, row))}{" "}
        {relation}
      </span>
    </>
  );
}

/**
 * The six facts that locate an exit: mile, road, town, exit number, and the
 * two exits before and after it in mile order.
 */
export function ExitFacts({
  exit,
  nearest,
  previous,
  next,
}: {
  exit: ExitRecord;
  nearest: NearestTown | null;
  previous: ExitRecord | null;
  next: ExitRecord | null;
}) {
  return (
    <dl className="grid gap-px border border-line bg-line sm:grid-cols-2">
      <Fact label="Nebraska mile marker">
        <span className="font-serif text-2xl leading-none font-semibold tabular-nums text-ink">
          {exit.mile.toFixed(1)}
        </span>
      </Fact>
      <Fact label="Connecting route">
        <span className="font-medium text-ink">{exit.road}</span>
      </Fact>
      <Fact label="Nearest corridor town">
        {nearest ? (
          <>
            <Link
              href={`/cities/${nearest.place.slug}`}
              className="font-serif text-xl font-semibold text-highway underline decoration-amber underline-offset-2 hover:text-amber-dark"
            >
              {nearest.place.name}
            </Link>
            <span className="mt-1 block text-[11px] leading-snug text-slate">
              {townDistanceLabel(nearest)}
            </span>
          </>
        ) : (
          <span>Open corridor</span>
        )}
      </Fact>
      <Fact label="Exit number">
        <span className="font-serif text-2xl leading-none font-semibold tabular-nums text-ink">
          Exit {exit.exit}
        </span>
      </Fact>
      <Fact label="Previous exit">
        {previous ? (
          <NeighborLink row={previous} relation="west" current={exit} />
        ) : (
          <span>None — west end of the Nebraska corridor</span>
        )}
      </Fact>
      <Fact label="Next exit">
        {next ? (
          <NeighborLink row={next} relation="east" current={exit} />
        ) : (
          <span>None — east end of the Nebraska corridor</span>
        )}
      </Fact>
    </dl>
  );
}

function parkingLabel(stop: ExitStop): string {
  const parts: string[] = [];
  if (stop.truckSpaces !== null) parts.push(`${stop.truckSpaces} truck spaces`);
  if (stop.carSpaces !== null) parts.push(`${stop.carSpaces} car spaces`);
  if (!parts.length && stop.kind === "truck-parking") {
    return "Space count not stated in the guide";
  }
  return parts.join(" · ");
}

/** The rest areas and truck-only lots nearest the exit, from the NDOT data. */
export function ExitStops({ stops }: { stops: ExitStop[] }) {
  return (
    <ul className="mt-4 grid gap-3 sm:grid-cols-2">
      {stops.map((stop) => (
        <li
          key={`${stop.kind}-${stop.id}`}
          className="border border-line bg-paper p-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="kicker text-amber-dark">
              {stop.kind === "rest-area" ? "Rest area" : "Truck parking"}
            </p>
            <span className="text-[10px] font-bold tracking-wide text-slate uppercase">
              {directionLabel(stop.direction)}
            </span>
          </div>
          <h3 className="mt-1 font-serif text-lg font-semibold">
            <Link
              href={
                stop.kind === "rest-area"
                  ? `/rest-areas#${stop.id}`
                  : `/truck-parking#${stop.id}`
              }
              className="text-ink underline decoration-transparent underline-offset-2 hover:text-highway hover:decoration-amber"
            >
              {stop.name}
            </Link>
          </h3>
          <p className="mt-1 text-[11px] font-bold tracking-wide text-slate uppercase">
            {stop.mile !== null
              ? `Mile ${stop.mile.toFixed(2)}`
              : stop.nearestExit !== null
                ? `Near Exit ${stop.nearestExit}`
                : "Location to be announced"}
          </p>
          {parkingLabel(stop) ? (
            <p className="mt-2 text-sm font-semibold text-ink-soft">
              {parkingLabel(stop)}
            </p>
          ) : null}
          {stop.amenities.length ? (
            <p className="mt-1 text-[12px] leading-snug text-slate">
              {stop.amenities.join(" · ")}
            </p>
          ) : null}
          {stop.notes ? (
            <p className="mt-1 text-[12px] leading-relaxed text-slate">
              {stop.notes}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
