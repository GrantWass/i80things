"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { trackEvent } from "@/lib/analytics";
import {
  headingOrder,
  locate,
  mapLabel,
  mapUrl,
  parsePlace,
  stopsAhead,
  type Heading,
  type Here,
  type RoutePoint,
  type Stop,
} from "@/lib/nearby";

const SHOWN = 3;
const METERS_PER_MILE = 1609;
const link =
  "font-semibold text-highway underline decoration-amber underline-offset-2 hover:text-amber-dark";

type Result = { here: Here; headings: Heading[]; message: string; approaching?: boolean };

const miles = (n: number) => {
  const rounded = Math.round(n);
  return rounded < 1 ? "under 1 mile" : `about ${rounded} ${rounded === 1 ? "mile" : "miles"}`;
};

/**
 * The next few stops each way from where the visitor is. Location is read only
 * after a tap and used only here, in the browser. Links to results are not
 * prefetched: asking the server for the nearest exits would give the place away.
 */
export function NearbyStops({
  guide,
  title,
  noun,
  stops,
  points,
  longGap,
  note,
}: {
  /** Page name for analytics; the location itself is never recorded. */
  guide: string;
  title: string;
  /** Plural, as in "No more ___ listed": "exits with gas". */
  noun: string;
  stops: Stop[];
  points: RoutePoint[];
  /** Point out stretches at least this many miles long with nothing listed. */
  longGap?: number;
  note?: string;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  const fail = (message: string) => {
    setBusy(false);
    setResult(null);
    setProblem(message);
  };
  const show = (next: Result) => {
    setBusy(false);
    setProblem("");
    setResult(next);
  };

  const useMyLocation = () => {
    trackEvent("nearby_stops", { guide, method: "location" });
    if (!navigator.geolocation) {
      fail("This browser can't share a location. Enter the mile marker or town instead.");
      return;
    }
    setBusy(true);
    setProblem("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const found = locate(coords.latitude, coords.longitude, points);
        if (found.kind === "far") {
          fail(
            `You're about ${Math.round(found.offRoad)} miles from I-80 in Nebraska, too far to say what's ahead. Enter the mile marker or town you'll be near instead.`,
          );
          return;
        }
        const rough =
          coords.accuracy > 2 * METERS_PER_MILE
            ? ` Your device is only sure to within about ${Math.round(coords.accuracy / METERS_PER_MILE)} miles, so check a mile marker.`
            : "";
        if (found.kind !== "on") {
          const west = found.kind === "west";
          const edge = west ? points[0] : points[points.length - 1];
          show({
            here: { ...found.here, label: "" },
            headings: [west ? "eastbound" : "westbound"],
            approaching: true,
            message: `You're about ${Math.round(found.offRoad)} miles ${found.kind} of Exit ${edge.exit}, the ${west ? "first" : "last"} exit in Nebraska. Miles below count from that exit.${rough}`,
          });
          return;
        }
        show({
          here: found.here,
          headings: headingOrder(coords.heading, coords.speed),
          message: `You're ${found.here.label}${
            found.offRoad >= 2 ? `, about ${Math.round(found.offRoad)} miles off I-80` : ""
          }.${rough}`,
        });
      },
      (error) =>
        fail(
          error.code === 1
            ? "Location is turned off for this site. Enter the mile marker or town instead."
            : "Your device couldn't find its location. Enter the mile marker or town instead.",
        ),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  };

  const lookUp = (event: FormEvent) => {
    event.preventDefault();
    trackEvent("nearby_stops", { guide, method: "typed" });
    const here = parsePlace(text, points);
    if (!here) {
      fail(
        text.trim()
          ? `“${text.trim()}” doesn't match an I-80 exit in Nebraska. Try a mile marker from 0 to 455, or a town on the exit signs.`
          : "Enter a mile marker from 0 to 455, or a town on the exit signs.",
      );
      return;
    }
    show({ here, headings: ["eastbound", "westbound"], message: `Showing stops ${here.label}.` });
  };

  return (
    <section aria-labelledby={`${id}-title`} className="border border-ink bg-paper p-4 md:p-6">
      <h2 id={`${id}-title`} className="font-serif text-2xl font-semibold">
        {title}
      </h2>
      <div className="mt-3 grid gap-3 md:grid-cols-[auto_1fr] md:items-end md:gap-6">
        <button
          type="button"
          onClick={useMyLocation}
          disabled={busy}
          className="min-h-12 w-full bg-ink px-5 py-3 text-[12px] font-bold tracking-[0.1em] text-paper uppercase hover:bg-highway disabled:opacity-60 md:w-auto"
        >
          {busy ? "Finding you…" : result ? "Update my location" : "Use my location"}
        </button>
        <form onSubmit={lookUp} className="min-w-0">
          <label htmlFor={`${id}-place`} className="block text-[13px] font-semibold text-ink-soft">
            Or enter a mile marker or town
          </label>
          <div className="mt-1 flex">
            <input
              id={`${id}-place`}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="177 or Kearney"
              autoComplete="off"
              enterKeyHint="search"
              className="min-h-12 w-full min-w-0 border border-ink bg-paper px-3 text-base text-ink outline-none focus:border-amber-dark focus:ring-2 focus:ring-amber/30"
            />
            <button
              type="submit"
              className="min-h-12 shrink-0 border border-l-0 border-ink px-4 text-[12px] font-bold tracking-[0.1em] uppercase hover:bg-ink hover:text-paper"
            >
              Show
            </button>
          </div>
        </form>
      </div>
      <p className="mt-2 text-[12px] leading-relaxed text-slate">
        Your location is worked out on your device and never sent to us or saved. If you&apos;re driving, let a
        passenger do this.
      </p>

      <div aria-live="polite">
        {problem ? (
          <p className="mt-3 border-l-4 border-amber-dark bg-cream p-3 text-sm leading-relaxed text-ink">{problem}</p>
        ) : null}
        {result ? (
          <>
            <p className="mt-4 text-base font-semibold text-ink">{result.message}</p>
            <div className={`mt-3 grid gap-5 ${result.headings.length > 1 ? "md:grid-cols-2" : ""}`}>
              {result.headings.map((heading) => (
                <Ahead key={heading} {...{ heading, stops, noun, longGap }} here={result.here} zero={result.approaching ? "First exit" : "Here"} />
              ))}
            </div>
            {note ? <p className="mt-3 text-[12px] leading-relaxed text-slate">{note}</p> : null}
          </>
        ) : null}
      </div>
    </section>
  );
}

function Ahead({
  heading,
  stops,
  here,
  noun,
  longGap,
  zero,
}: {
  heading: Heading;
  stops: Stop[];
  here: Here;
  noun: string;
  longGap?: number;
  /** Shown in place of a distance for a stop at the starting point. */
  zero: string;
}) {
  const all = stopsAhead(stops, here, heading);
  const east = heading === "eastbound";
  return (
    <div className="min-w-0">
      <h3 className="border-b border-line pb-1 text-[13px] font-bold text-amber-dark">
        {east ? "Eastbound, toward Omaha" : "Westbound, toward Wyoming"}
      </h3>
      {all.length ? (
        <ol className="divide-y divide-line">
          {all.slice(0, SHOWN).map(({ stop, miles: away }, index) => {
            const next = all[index + 1];
            const gap = next ? Math.abs(next.stop.mile - stop.mile) : 0;
            return (
              <li key={stop.id} className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <Link
                    href={stop.href}
                    prefetch={false}
                    className={`font-serif text-lg leading-snug ${link} ${stop.phoneHref ? "hidden sm:inline" : ""}`}
                  >
                    {stop.title}
                  </Link>
                  {stop.phoneHref ? (
                    <Link
                      href={stop.phoneHref}
                      prefetch={false}
                      className={`font-serif text-lg leading-snug sm:hidden ${link}`}
                    >
                      {stop.title}
                    </Link>
                  ) : null}
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                    {away === 0 ? zero : miles(away)}
                  </span>
                </div>
                <p className="text-[13px] font-semibold text-ink-soft">{stop.town}</p>
                <p className="mt-0.5 text-sm leading-snug text-ink-soft">{stop.detail}</p>
                {stop.mapQuery ? (
                  <a
                    href={mapUrl(stop.mapQuery)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex min-h-11 items-center text-[13px] ${link}`}
                  >
                    {mapLabel(stop.mapQuery)}
                  </a>
                ) : null}
                {longGap && gap >= longGap ? (
                  <p className="mt-1 border-l-4 border-amber-dark bg-cream px-3 py-2 text-sm font-semibold text-ink">
                    Then about {Math.round(gap)} miles to the next one.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="py-3 text-sm leading-relaxed text-ink-soft">
          No more {noun} listed in Nebraska this way. {east ? "Iowa" : "Wyoming"} is next.
        </p>
      )}
    </div>
  );
}
