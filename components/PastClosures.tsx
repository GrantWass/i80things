import closureData from "@/data/closures.json";
import type { Closure } from "@/lib/closure-log.mjs";
import { formatDate, formatDateTime } from "@/lib/utils";

const CAUSE = { weather: "Weather", crash: "Crash", roadwork: "Road work", other: "Cause not given" } as const;

/** Closures that have ended on these miles, from our own record. Nothing until there is one. */
export function PastClosures({ from, to, near }: { from: number; to: number; near: string }) {
  const past = (closureData.closures as Closure[])
    .filter((entry) => entry.to && entry.miles && entry.miles[0] <= to && entry.miles[1] >= from)
    .slice(0, 10);
  if (!past.length) return null;
  return (
    <section className="mt-10">
      <h2 className="border-b border-ink pb-2 font-serif text-2xl font-semibold">Past I-80 closures near {near}</h2>
      <ul className="mt-3 divide-y divide-line">
        {past.map((entry) => (
          <li key={`${entry.id}-${entry.from}`} className="py-3 text-sm leading-relaxed text-ink-soft">
            <strong className="text-ink">
              {formatDateTime(entry.from)} to {formatDateTime(entry.to!)}
            </strong>{" "}
            · {CAUSE[entry.cause]}. {entry.description}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-slate">
        Recorded from Nebraska 511 since {formatDate(`${closureData.since}T12:00:00-06:00`)}. Times are approximate, and
        short closures can be missing.
      </p>
    </section>
  );
}
