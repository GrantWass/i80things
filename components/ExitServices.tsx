import Link from "next/link";
import { PhoneLink } from "@/components/PhoneLink";
import {
  hasFuel,
  milesBetween,
  milesLabel,
  nearestFuel,
  servicesAsOf,
  servicesFor,
  type ExitRecord,
  type ServiceKey,
} from "@/lib/exits";

const groups: { key: ServiceKey; title: string }[] = [
  { key: "truckStops", title: "Truck stops" },
  { key: "fuel", title: "Gas" },
  { key: "food", title: "Food" },
  { key: "lodging", title: "Hotels & motels" },
];
const link =
  "font-semibold text-highway underline decoration-amber underline-offset-2 hover:text-amber-dark";
const asOf = new Date(`${servicesAsOf}T12:00:00Z`).toLocaleDateString("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "America/Chicago",
});

/** Gas, truck stops, food and lodging near an exit, and where the next gas is. */
export function ExitServices({ row }: { row: ExitRecord }) {
  const near = servicesFor(row.exit);
  const shown = groups.filter(({ key }) => near[key].total);

  return (
    <section aria-labelledby="exit-services">
      <div className="border-b border-ink pb-2">
        <h2 id="exit-services" className="font-serif text-2xl font-semibold">
          Gas, food &amp; hotels at Exit {row.exit}
        </h2>
      </div>
      {shown.length ? (
        <div className="mt-4 grid gap-px border border-line bg-line sm:grid-cols-2">
          {shown.map(({ key, title }) => (
            <div key={key} className="bg-paper p-4">
              <h3 className="kicker text-amber-dark">{title}</h3>
              <ul className="mt-2 divide-y divide-line">
                {near[key].places.map((place, index) => (
                  <li
                    key={index}
                    className="flex items-baseline justify-between gap-3 py-1.5 text-sm text-ink"
                  >
                    <span>
                      {place.name}
                      {place.phone ? <PhoneLink phone={place.phone} name={place.name} /> : null}
                      {place.allDay ? (
                        <span className="ml-2 text-[11px] font-semibold text-slate">
                          Open 24 hours
                        </span>
                      ) : null}
                      {place.diesel ? <span className="ml-2 text-[11px] font-semibold text-slate">Diesel</span> : null}
                    </span>
                    <span className="shrink-0 text-[12px] tabular-nums text-slate">
                      {place.miles} mi
                    </span>
                  </li>
                ))}
              </ul>
              {near[key].total > near[key].places.length ? (
                <p className="mt-2 text-[11px] text-slate">
                  The {near[key].places.length} closest of {near[key].total}.
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 border border-line bg-paper p-4 text-sm leading-relaxed text-ink-soft">
          We could not confirm any gas, food or hotels close to this exit.
        </p>
      )}
      <p className="mt-3 text-sm leading-relaxed text-ink-soft">
        {hasFuel(row) ? "Next exits with gas: " : "Nearest exits with gas: "}
        {nearestFuel(row).map(({ exit, direction }, index) => (
          <span key={exit.exit}>
            {index ? " · " : ""}
            <Link href={`/exits/${exit.exit}`} className={link}>
              Exit {exit.exit}
            </Link>
            , {milesLabel(milesBetween(row, exit))} {direction}
          </span>
        ))}
      </p>
      <p className="mt-2 text-[11px] leading-relaxed text-slate">
        Distances are straight lines from the interchange, so the drive can be
        longer. Map data from {asOf},{" "}
        <a href="https://www.openstreetmap.org/copyright" className={link}>
          © OpenStreetMap contributors
        </a>
        , checked against open businesses in{" "}
        <a href="https://docs.overturemaps.org/attribution/" className={link}>
          Overture Maps
        </a>
        . Places can still open, close or change names; call ahead if you are
        counting on one.
      </p>
    </section>
  );
}
