import { TrackedLink } from "@/components/TrackedLink";
import { isRampOnly } from "@/lib/corridor-511.mjs";
import type { CorridorAlert } from "@/lib/nws";
import type { RoadConditionEvent } from "@/lib/road-conditions";
import { formatDateTime } from "@/lib/utils";

const CATEGORY_LABEL: Record<string, string> = {
  closure: "Closure",
  incident: "Incident",
  construction: "Construction",
  conditions: "Conditions",
  other: "Notice",
};

function formatMile(value: string | undefined): string | null {
  if (!value) return null;
  const number = Number(value);
  if (Number.isFinite(number)) return `Mile ${number.toFixed(1)}`;
  return value;
}

const CATEGORY_STYLE: Record<string, string> = {
  closure: "border-alert bg-alert/10 text-alert",
  incident: "border-amber-dark bg-amber/10 text-amber-dark",
  construction: "border-amber-dark bg-amber/10 text-amber-dark",
  conditions: "border-highway bg-highway/10 text-highway",
  other: "border-line bg-cream text-slate",
};

/** Nebraska 511 events as cards, with a link to each one on 511. */
export function RoadEvents({ events }: { events: RoadConditionEvent[] }) {
  return (
    <ul className="mt-4 space-y-3">
      {events.map((event) => (
        <li
          key={event.id}
          className="border border-line bg-paper p-4 md:p-5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`border px-2 py-0.5 text-[9px] font-bold tracking-[0.1em] uppercase ${
                CATEGORY_STYLE[event.category] ?? CATEGORY_STYLE.other
              }`}
            >
              {event.category === "closure" && isRampOnly(event) ? "Ramp closure" : (CATEGORY_LABEL[event.category] ?? "Notice")}
            </span>
            {event.location?.primaryLinearReference ? (
              <span className="text-[10px] font-semibold tracking-wide text-slate uppercase">
                {formatMile(event.location.primaryLinearReference)}
              </span>
            ) : null}
            {event.agency ? (
              <span className="text-[10px] text-slate">
                {event.agency}
              </span>
            ) : null}
          </div>
          <h3 className="mt-2 font-serif text-xl leading-tight font-semibold text-ink">
            {event.title}
          </h3>
          {event.description ? (
            <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
              {event.description}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate">
            {event.lastUpdated ? (
              <span>Updated {formatDateTime(event.lastUpdated)}</span>
            ) : null}
            {event.beginTime ? (
              <span>Started {formatDateTime(event.beginTime)}</span>
            ) : null}
            <TrackedLink
              href={event.url}
              external
              event="conditions_event_click"
              eventData={{
                category: event.category,
                mile: event.location?.primaryLinearReference ?? null,
              }}
              className="inline-flex min-h-11 items-center font-bold tracking-[0.06em] text-highway uppercase hover:text-amber-dark"
            >
              Open on 511
            </TrackedLink>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Active National Weather Service alerts, or a plain word that there are none, or that we could not ask. */
export function AlertList({ alerts }: { alerts: CorridorAlert[] | null }) {
  if (!alerts?.length) {
    return (
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">
        {alerts
          ? "No active National Weather Service alerts here right now. Conditions can change quickly, especially in winter."
          : "We can't reach the National Weather Service right now. Check weather.gov before you drive."}
      </p>
    );
  }
  return (
    <ul className="mt-4 space-y-3">
      {alerts.map((alert) => (
        <li
          key={alert.id}
          className="border-l-4 border-alert bg-paper p-4"
        >
          <p className="text-[9px] font-bold tracking-[0.1em] text-alert uppercase">
            {alert.severity} · {alert.event}
          </p>
          <p className="mt-1 font-serif text-lg leading-snug font-semibold">
            {alert.headline}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate">
            {alert.areaDesc}
            {alert.ends
              ? ` · until ${formatDateTime(alert.ends)}`
              : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}
