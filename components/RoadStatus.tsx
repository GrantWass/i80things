import { TrackedLink } from "@/components/TrackedLink";
import type { RoadStatus as Status } from "@/lib/road-conditions";
import { formatDateTime } from "@/lib/utils";

const LOOK = {
  closed: "border-alert",
  open: "border-highway",
  unknown: "border-amber-dark",
} as const;

/** The answer to "is it closed?", in words that never promise more than 511 says. */
export function RoadStatus({
  status,
  where,
  checkedAt,
}: {
  status: Status;
  where: string;
  checkedAt: string | null;
}) {
  const { state, closures, ramps } = status;
  return (
    <section className={`border-l-8 bg-paper p-5 md:p-7 ${LOOK[state]}`}>
      <p className="font-serif text-3xl leading-tight font-semibold md:text-4xl">
        {state === "closed"
          ? `Yes, 511 lists ${closures.length === 1 ? "a closure" : `${closures.length} closures`} ${where}.`
          : state === "open"
            ? `No closure of I-80 is listed ${where}.`
            : "We can't reach Nebraska 511 right now."}
      </p>
      {closures.map((event) => (
        <p key={event.id} className="mt-3 text-base leading-relaxed text-ink">
          <strong>{event.title}</strong> {event.description}
        </p>
      ))}
      {ramps.length && state !== "unknown" ? (
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          {ramps.length === 1 ? "One ramp is" : `${ramps.length} ramps are`} listed as closed, not
          the interstate itself. Details are below.
        </p>
      ) : null}
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">
        {checkedAt ? `Checked ${formatDateTime(checkedAt)}. ` : ""}
        {state === "unknown"
          ? "Open the official map or call 511 before you drive. Do not take this page as a sign the road is open."
          : "A new closure can take a few minutes to appear, so check the official map or call 511 before you leave."}
      </p>
      <TrackedLink
        href="https://511.nebraska.gov/"
        external
        event="conditions_511_click"
        eventData={{ placement: "status" }}
        className="mt-4 inline-flex min-h-11 items-center bg-ink px-5 py-3 text-[11px] font-bold tracking-[0.1em] text-paper uppercase hover:bg-highway"
      >
        Open Nebraska 511
      </TrackedLink>
    </section>
  );
}
