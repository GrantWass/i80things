import Link from "next/link";
import { Arrow } from "@/components/Icon";
import {
  directionShort,
  type FuelFoodLodgingCategory,
  type RestAreaSite,
  type TownLeg,
  type TownServices as TownServicesData,
  type TruckSite,
} from "@/lib/town-services";

const amenityLabels: Record<string, string> = {
  restrooms: "Restrooms",
  "family-restroom": "Family restroom",
  "picnic-shelters": "Picnic shelters",
  "picnic-tables": "Picnic tables",
  playground: "Playground",
  "tourist-info": "Tourist info",
  fishing: "Fishing lake",
  "observation-area": "Observation area",
  "historic-site": "Historic site",
};

const categoryLabels: Record<FuelFoodLodgingCategory, string> = {
  fuel: "Fuel",
  food: "Food",
  lodging: "Lodging",
};

function SourceNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-2 text-[10px] leading-relaxed text-slate">{children}</p>
  );
}

function formatPct(value: number) {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(1)}%`;
}

function LegRow({ leg, side }: { leg: TownLeg; side: "West" | "East" }) {
  return (
    <Link
      href={`/cities/${leg.slug}`}
      className="group flex items-baseline justify-between gap-3 border border-line bg-paper px-3 py-2 hover:border-ink"
    >
      <span>
        <span className="block text-[9px] font-bold tracking-[0.08em] text-slate uppercase">
          {side} · next town
        </span>
        <span className="font-semibold group-hover:text-amber-dark">
          {leg.name}
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-serif text-lg leading-none font-semibold">
          {leg.miles} mi
        </span>
        <span className="mt-0.5 block text-[10px] text-slate">
          ~{leg.minutesAt65} min at 65
        </span>
      </span>
    </Link>
  );
}

function RestAreaRow({
  site,
  referenceLabel,
}: {
  site: RestAreaSite;
  referenceLabel: string;
}) {
  const parking: string[] = [];
  if (site.truckSpaces !== null) parking.push(`${site.truckSpaces} truck`);
  if (site.carSpaces !== null) parking.push(`${site.carSpaces} car`);

  return (
    <li className="border border-line bg-cream p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <span className="text-[13px] leading-snug font-semibold">
          {site.name}{" "}
          <span className="text-[9px] font-bold tracking-wide text-amber-dark uppercase">
            {directionShort(site.direction)}
          </span>
        </span>
        <span className="text-[10px] text-slate">
          MM {site.mile.toFixed(2)}
          {site.mileApproximate ? " approx." : ""}
        </span>
      </div>
      <p className="mt-0.5 text-[10px] text-slate">
        About {site.distanceMiles} mi from {referenceLabel} · Exit{" "}
        {site.nearestExit}
      </p>
      <p className="mt-1 text-[11px] leading-snug text-ink-soft">
        {site.amenities.length
          ? site.amenities
              .map((amenity) => amenityLabels[amenity] ?? amenity)
              .join(" · ")
          : "No amenities listed"}
      </p>
      <p className="mt-1 text-[10px] text-slate">
        {parking.length ? parking.join(" · ") : "Space counts not stated"}
        {site.pullThru ? " · pull-thru truck parking" : ""}
      </p>
    </li>
  );
}

function TruckRow({ site }: { site: TruckSite }) {
  return (
    <li className="border border-line bg-cream p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <span className="text-[13px] leading-snug font-semibold">
          {site.name}{" "}
          <span className="text-[9px] font-bold tracking-wide text-amber-dark uppercase">
            {directionShort(site.direction)}
          </span>
        </span>
        <span className="text-[10px] text-slate">
          MM {site.mile.toFixed(2)}
          {site.mileApproximate ? " approx." : ""}
        </span>
      </div>
      <p className="mt-0.5 text-[10px] text-slate">
        About {site.distanceMiles} mi from the town reference mile · Exit{" "}
        {site.nearestExit}
      </p>
      <p className="mt-1 text-[11px] leading-snug text-ink-soft">
        {site.truckSpaces !== null
          ? `${site.truckSpaces} truck spaces`
          : "Truck-space count not stated in the guide"}
        {site.status === "open" ? " · listed open in the Oct. 2015 guide" : ""}
      </p>
    </li>
  );
}

/**
 * The practical block on `/cities/[slug]`: exits, adjacent-town distances,
 * the nearest rest areas and truck parking, and a fuel/food/lodging statement
 * only when `data/places.ts` makes one. Every number names its source file.
 */
export function TownServices({ town }: { town: TownServicesData }) {
  const { population, connections, restAreas, truckParking, fuelFoodLodging } =
    town;
  const headingId = `services-${town.slug}`;
  const isSpur = !/^\d/.test(town.mileMarker.value);

  return (
    <section
      aria-labelledby={headingId}
      className="mb-10 border-2 border-ink bg-paper"
    >
      <div className="flex flex-col gap-4 border-b border-line bg-cream p-5 md:flex-row md:items-start md:justify-between md:p-7">
        <div>
          <p className="kicker text-amber-dark">Services & practical notes</p>
          <h2
            id={headingId}
            className="mt-1 font-serif text-2xl font-semibold md:text-3xl"
          >
            Exits, rest areas and distances
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate">
            Every figure here comes from a named dataset on this site. Rest-area
            and truck counts are transcribed from NDOT’s October 2015 guide, so
            confirm current status before you rely on one.
          </p>
        </div>
        <div className="flex flex-col gap-2 md:w-56 md:shrink-0">
          <Link
            href={town.slug === "hastings" ? "/conditions" : `/conditions/${town.slug}`}
            className="inline-flex min-h-11 items-center justify-between gap-3 bg-ink px-4 py-2.5 text-[10px] font-bold tracking-[0.1em] text-paper uppercase hover:bg-highway"
          >
            Live conditions <Arrow className="h-4 w-4" />
          </Link>
          <a
            href="https://511.nebraska.gov/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-between gap-3 border border-ink px-4 py-2.5 text-[10px] font-bold tracking-[0.1em] text-ink uppercase hover:border-amber-dark hover:text-amber-dark"
          >
            Nebraska 511 <span aria-hidden="true">↗</span>
          </a>
        </div>
      </div>

      <div className="p-5 md:p-7">
        <dl className="grid gap-4 border-b border-line pb-5 sm:grid-cols-3">
          <div>
            <dt className="kicker text-slate">County</dt>
            <dd className="mt-1 font-serif text-lg font-semibold">
              {town.county.value}
            </dd>
            <dd className="mt-1 text-[10px] text-slate">
              Source: {town.county.source}
            </dd>
          </div>
          <div>
            <dt className="kicker text-slate">Population</dt>
            <dd className="mt-1 font-serif text-lg font-semibold">
              {population.value.toLocaleString("en-US")}{" "}
              <span className="font-sans text-[10px] font-semibold tracking-wide text-slate uppercase">
                {population.censusYear} Census
              </span>
            </dd>
            <dd className="mt-1 text-[10px] leading-relaxed text-slate">
              {population.previousCensusYear}:{" "}
              {population.previousValue.toLocaleString("en-US")} (
              {formatPct(population.pctChange)}) · {town.county.value}:{" "}
              {population.countyValue.toLocaleString("en-US")}
              <br />
              Source: {population.source}
            </dd>
          </div>
          <div>
            <dt className="kicker text-slate">Corridor position</dt>
            <dd className="mt-1 font-serif text-lg font-semibold">
              {isSpur ? town.mileMarker.value : `MM ${town.mileMarker.value}`}
            </dd>
            <dd className="mt-1 text-[10px] text-slate">
              {isSpur
                ? `Reference point: Exit ${town.mileMarker.referenceMile}`
                : `Hub reference mile MM ${town.mileMarker.referenceMile}`}
              <br />
              Source: {town.mileMarker.source}
            </dd>
          </div>
        </dl>

        <div className="mt-5">
          <h3 className="kicker text-slate">Known for</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">
            {town.knownFor.values.join(" · ")}
          </p>
          <SourceNote>Source: {town.knownFor.source}</SourceNote>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div className="border border-line bg-cream p-4">
            <h3 className="font-serif text-lg font-semibold">
              Exits serving {town.name}
            </h3>
            {town.exits.note ? (
              <p className="mt-1 text-[11px] leading-relaxed text-amber-dark">
                {town.exits.note}
              </p>
            ) : null}
            <ul className="mt-2 divide-y divide-line">
              {town.exits.values.map((exit) => (
                <li key={exit.exit} className="py-2 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link
                      href={`/exits/${exit.exit}`}
                      className="font-semibold text-highway underline decoration-amber underline-offset-2 hover:text-amber-dark"
                    >
                      Exit {exit.exit}
                    </Link>
                    <span className="text-[10px] tracking-wide text-slate uppercase">
                      Mile {exit.mile.toFixed(2)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-ink-soft">
                    {exit.road}
                  </p>
                </li>
              ))}
            </ul>
            <SourceNote>Source: {town.exits.source}</SourceNote>
          </div>

          <div className="border border-line bg-cream p-4">
            <h3 className="font-serif text-lg font-semibold">
              Distance to the next and previous town
            </h3>
            <div className="mt-2 space-y-2">
              {connections.previous ? (
                <LegRow leg={connections.previous} side="West" />
              ) : null}
              {connections.next ? (
                <LegRow leg={connections.next} side="East" />
              ) : null}
              {connections.spur ? (
                <div className="border border-line bg-paper p-3">
                  <p className="text-[9px] font-bold tracking-[0.08em] text-slate uppercase">
                    Spur from I-80
                  </p>
                  <p className="mt-1 text-[13px] leading-snug font-semibold">
                    Exit {connections.spur.fromExit} · {connections.spur.route}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate">
                    {connections.spur.roadMiles} road miles · ~
                    {connections.spur.minutesAt65} min at 65 mph
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate">
                    {connections.spur.note} Source: {connections.spur.source}.
                  </p>
                </div>
              ) : null}
            </div>
            <SourceNote>
              {connections.estimateNote} Source: {connections.source}, last
              checked {connections.lastVerified}. Times ignore traffic, weather,
              stops and construction.
            </SourceNote>
          </div>
        </div>

        <div className="mt-5 border border-line p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-serif text-lg font-semibold">
              Rest areas & truck parking nearby
            </h3>
            <span className="border border-amber-dark bg-amber/10 px-2 py-1 text-[9px] font-bold tracking-[0.08em] text-amber-dark uppercase">
              Check 511 for current status
            </span>
          </div>
          <div className="mt-3 grid gap-5 sm:grid-cols-2">
            <div>
              <h4 className="kicker text-slate">Rest areas</h4>
              <ul className="mt-2 space-y-2">
                {restAreas.values.map((site) => (
                  <RestAreaRow
                    key={site.id}
                    site={site}
                    referenceLabel={
                      isSpur
                        ? `Exit ${town.mileMarker.referenceMile}`
                        : `the MM ${town.mileMarker.referenceMile} reference`
                    }
                  />
                ))}
              </ul>
            </div>
            <div>
              <h4 className="kicker text-slate">Truck parking</h4>
              <ul className="mt-2 space-y-2">
                {truckParking.values.map((site) => (
                  <TruckRow key={site.id} site={site} />
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-3 border-t border-line pt-3 text-[10px] leading-relaxed text-slate">
            Listed sites come from NDOT’s Oct. 2015 guide ({restAreas.source},{" "}
            {truckParking.source}; transcribed {restAreas.lastVerified}). They
            are not a live inventory — check{" "}
            <a
              href="https://511.nebraska.gov/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-highway underline decoration-amber underline-offset-2"
            >
              511
            </a>{" "}
            for current open/closed status and truck-space availability.
            Distances are milepost differences from the town reference mile, not
            road distances.{" "}
            <Link
              href="/rest-areas"
              className="font-semibold text-highway underline decoration-amber underline-offset-2"
            >
              All rest areas
            </Link>{" "}
            ·{" "}
            <Link
              href="/truck-parking"
              className="font-semibold text-highway underline decoration-amber underline-offset-2"
            >
              All truck parking
            </Link>
          </p>
        </div>

        {fuelFoodLodging ? (
          <div className="mt-5 border-l-4 border-amber-dark bg-cream p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-serif text-lg font-semibold">
                Fuel, food and lodging
              </h3>
              {fuelFoodLodging.categories.map((category) => (
                <span
                  key={category}
                  className="border border-line bg-paper px-2 py-0.5 text-[9px] font-bold tracking-[0.08em] text-ink-soft uppercase"
                >
                  {categoryLabels[category]}
                </span>
              ))}
            </div>
            <blockquote className="mt-2 text-sm leading-relaxed text-ink-soft">
              “{fuelFoodLodging.statement}”
            </blockquote>
            {fuelFoodLodging.caution ? (
              <p className="mt-2 text-[12px] leading-relaxed font-semibold text-amber-dark">
                {fuelFoodLodging.caution}
              </p>
            ) : null}
            <SourceNote>
              Quoted from {fuelFoodLodging.source} (
              {fuelFoodLodging.sourcePaths.join(", ")}). No business names,
              hours or fuel prices are asserted.
            </SourceNote>
          </div>
        ) : null}

        <p className="mt-5 border-t border-line pt-3 text-[10px] leading-relaxed text-slate">
          Derived for this page from data/places.ts, data/i80-exits.json,
          data/hub-distances.json, data/town-demographics.json,
          data/rest-areas.json and data/truck-parking.json. What is not covered
          is listed in docs/TOWN-SERVICES.md.
        </p>
      </div>
    </section>
  );
}
