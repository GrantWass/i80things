import Link from "next/link";
import { notFound } from "next/navigation";
import { PhoneLink } from "@/components/PhoneLink";
import { NearbyStops } from "@/components/NearbyStops";
import { Prose, proseLink } from "@/components/Prose";
import { DataPage, RowSection } from "@/components/data-page";
import { places as hubs } from "@/data/places";
import {
  exits,
  hasFuel,
  milesBetween,
  milesLabel,
  servicesAsOf,
  type ExitRecord,
  type ServiceKey,
} from "@/lib/exits";
import { mapLabel, mapUrl } from "@/lib/nearby";
import {
  mapQueryFor,
  placeLabel,
  placesAt,
  routePoints,
  serviceStops,
  totalAt,
  townOf,
} from "@/lib/nearby-data";
import { absoluteUrl, formatDate, pageJsonLd, pageMeta } from "@/lib/utils";

export const dynamicParams = false;

type Guide = {
  keys: ServiceKey[];
  heading: string;
  title: string;
  description?: string;
  what: string;
  intro: string;
  /** Heading of the "near me" box. */
  finder: string;
  /** What to search for on Google Maps. */
  search: string;
};

const guides: Record<string, Guide> = {
  "truck-stops": {
    keys: ["truckStops"],
    heading: "Truck stops on I-80 in Nebraska",
    title: "I-80 Nebraska truck stops by exit",
    what: "truck stops",
    intro: "Love's, Pilot, Flying J, TA, Petro, Sapp Bros. and other travel centers near I-80, west to east, with the exit for each.",
    finder: "Find the next truck stop",
    search: "truck stops",
  },
  gas: {
    keys: ["truckStops", "fuel"],
    heading: "Gas stations on I-80 in Nebraska",
    title: "I-80 gas stations near you, by Nebraska exit",
    description:
      "Find the next I-80 exit with gas in Nebraska from your location, mile marker or town: station names, distance off the interstate and the longest gaps.",
    what: "gas stations",
    intro: "The next exits with gas each way, from where you are, and the long stretches to fill up before.",
    finder: "Find the next gas",
    search: "gas stations",
  },
  hotels: {
    keys: ["lodging"],
    heading: "Hotels along I-80 in Nebraska",
    title: "Hotels along I-80 in Nebraska by exit",
    description:
      "Hotels and motels near I-80 exits in Nebraska, from the Wyoming line to Omaha, with phone numbers and distance from the interchange.",
    what: "hotels and motels",
    intro: "Hotels and motels close to an I-80 exit, west to east, for planning an overnight stop or finding a room when the road closes.",
    finder: "Find the next hotels",
    search: "hotels",
  },
  restaurants: {
    keys: ["food"],
    heading: "Restaurants along I-80 in Nebraska",
    title: "Restaurants along I-80 in Nebraska by exit",
    what: "places to eat",
    intro: "Restaurants, cafes and fast food near each I-80 exit, west to east, so you can pick a meal stop before you reach it.",
    finder: "Find the next place to eat",
    search: "restaurants",
  },
};

type Props = { params: Promise<{ guide: string }> };

export const generateStaticParams = () => Object.keys(guides).map((guide) => ({ guide }));

const describe = ({ keys, what, description }: Guide) => {
  if (description) return description;
  const at = exits.filter((row) => totalAt(row, keys)).length;
  return `${what[0].toUpperCase()}${what.slice(1)} near ${at} I-80 exits in Nebraska, from the Wyoming line to Omaha, with names and distance from the interchange.`;
};

export async function generateMetadata({ params }: Props) {
  const { guide } = await params;
  const page = guides[guide];
  return page ? pageMeta(`/${guide}`, page.title, describe(page)) : {};
}

/** Miles without gas worth a warning in the list. */
const LONG_GAP = 20;

const withGas = exits.filter(hasFuel);
const allGaps = withGas
  .slice(1)
  .map((to, index) => ({ from: withGas[index], to, miles: milesBetween(withGas[index], to) }));
const gaps = allGaps.toSorted((a, b) => b.miles - a.miles).slice(0, 5);
const gapEastOf = new Map(allGaps.filter(({ miles }) => miles >= LONG_GAP).map((gap) => [gap.from.exit, gap]));

const chip =
  "min-h-11 items-center border border-line bg-paper px-3 text-[13px] font-semibold text-ink-soft hover:border-ink";

export default async function GuidePage({ params }: Props) {
  const { guide } = await params;
  const page = guides[guide];
  if (!page) notFound();
  const rows = exits.filter((row) => totalAt(row, page.keys));
  const names = (row: ExitRecord) => {
    const places = placesAt(row, page.keys).slice(0, 8);
    const more = totalAt(row, page.keys) - places.length;
    if (guide === "hotels" || guide === "truck-stops")
      return (
        <>
          {places.map((place, index) => (
            <span key={index} className="block py-0.5">
              {placeLabel(place)}
              {place.phone ? <PhoneLink phone={place.phone} name={place.name} /> : null}
            </span>
          ))}
          {more > 0 ? <span className="block">and {more} more</span> : null}
        </>
      );
    return (
      <>
        {places.map(placeLabel).join(", ")}
        {more > 0 ? ` and ${more} more` : ""}
      </>
    );
  };
  const exitLink = (row: ExitRecord) => (
    <Link href={`/exits/${row.exit}`} className={proseLink}>
      Exit {row.exit}
    </Link>
  );
  const mapLink = (row: ExitRecord) => (
    <a
      href={mapUrl(mapQueryFor(row, page.search))}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-11 items-center text-[13px] sm:min-h-0 ${proseLink}`}
    >
      {mapLabel(mapQueryFor(row, page.search))}
    </a>
  );
  const gapNote = (row: ExitRecord) => {
    const gap = guide === "gas" ? gapEastOf.get(row.exit) : undefined;
    return gap ? (
      <p className="mt-2 border-l-4 border-amber-dark bg-cream px-3 py-2 text-sm font-semibold text-ink">
        Next gas east is {Math.round(gap.miles)} miles on, at Exit {gap.to.exit}.
      </p>
    ) : null;
  };
  const base = pageJsonLd(`/${guide}`, page.heading, describe(page));
  const jsonLd = {
    ...base,
    "@graph": [
      ...base["@graph"],
      {
        "@type": "ItemList",
        name: page.heading,
        numberOfItems: rows.length,
        itemListElement: rows.map((row, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: `Exit ${row.exit}, ${townOf(row)}`,
          url: absoluteUrl(`/exits/${row.exit}`),
        })),
      },
    ],
  };
  const towns = hubs.flatMap((hub) => {
    const row = rows.find((candidate) => townOf(candidate) === `${hub.name}, NE`);
    return row ? [{ name: hub.name, exit: row.exit }] : [];
  });

  return (
    <DataPage
      jsonLd={jsonLd}
      kicker={`${rows.length} of ${exits.length} exits`}
      title={page.heading}
      intro={page.intro}
      current={`/${guide}`}
    >
      <NearbyStops
        guide={guide}
        title={page.finder}
        noun={`exits with ${page.what}`}
        stops={serviceStops(page.keys, page.search)}
        points={routePoints}
        longGap={guide === "gas" ? LONG_GAP : undefined}
        note={`Miles follow I-80's markers and are approximate. Distances in brackets are from the exit. Places were last checked ${formatDate(`${servicesAsOf}T12:00:00-06:00`)}, so call ahead if you are counting on one.`}
      />
      {guide === "gas" ? (
        <Prose title="Longest stretches without gas we could confirm">
          <p>Between exits with an open station. Some stations are a mile or two off the interstate, and a small town may have a pump we missed.</p>
          <ul className="space-y-1">
            {gaps.map(({ from, to, miles }) => (
              <li key={from.exit}>
                <strong className="text-ink">{milesLabel(miles)}</strong>: {exitLink(from)} ({townOf(from)}) to{" "}
                {exitLink(to)} ({townOf(to)})
              </li>
            ))}
          </ul>
        </Prose>
      ) : null}
      {towns.length > 1 ? (
        <nav aria-label="Jump to a town" className="mt-10">
          <p className="kicker text-slate">Jump to a town</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {towns.map(({ name, exit }) => (
              <span key={name}>
                <a href={`#exit-${exit}-m`} className={`inline-flex sm:hidden ${chip}`}>
                  {name}
                </a>
                <a href={`#exit-${exit}`} className={`hidden sm:inline-flex ${chip}`}>
                  {name}
                </a>
              </span>
            ))}
          </div>
        </nav>
      ) : null}
      <RowSection<ExitRecord>
        className="mt-8"
        title={`${page.what[0].toUpperCase()}${page.what.slice(1)} by exit`}
        note="West to east"
        rows={rows}
        rowKey={(row) => String(row.exit)}
        rowId={(row) => `exit-${row.exit}`}
        columns={[{ label: "Exit" }, { label: "Town" }, { label: "Nearby" }]}
        renderMobile={(row) => (
          <>
            <p className="font-serif text-lg font-semibold">
              {exitLink(row)} · {townOf(row)}
            </p>
            <div className="mt-1 text-sm leading-relaxed text-ink-soft">{names(row)}</div>
            {mapLink(row)}
            {gapNote(row)}
          </>
        )}
        renderCells={(row) => (
          <>
            <td className="px-3 py-2 whitespace-nowrap">{exitLink(row)}</td>
            <td className="px-3 py-2 whitespace-nowrap">{townOf(row)}</td>
            <td className="px-3 py-2 leading-relaxed text-ink-soft">
              {names(row)}
              <div>{mapLink(row)}</div>
              {gapNote(row)}
            </td>
          </>
        )}
      />
      {guide === "gas" ? (
        <Prose title="Prices, hours and diesel">
          <p>
            We don&apos;t have prices. &ldquo;Open 24 hours&rdquo; and &ldquo;diesel&rdquo; appear only where
            OpenStreetMap says so; without them, we don&apos;t know. Google Maps often has both. For
            diesel, start with the{" "}
            <Link href="/truck-stops" className={proseLink}>
              truck stops by exit
            </Link>
            .
          </p>
        </Prose>
      ) : null}
      {guide === "hotels" ? (
        <Prose title="Stopping because of the weather?">
          <p>
            Get a room early: they can fill up in the towns next to a closure. We don&apos;t have prices or
            vacancies, so call the hotel: most of those listed have a phone number. Check{" "}
            <Link href="/is-i-80-closed" className={proseLink}>
              whether I-80 is closed
            </Link>{" "}
            first, and if you only need a break, see{" "}
            <Link href="/rest-areas" className={proseLink}>
              rest areas
            </Link>
            .
          </p>
        </Prose>
      ) : null}
      {guide === "truck-stops" ? (
        <Prose title="Need a place to park?">
          <p>
            Rest areas have public truck spaces as well. See{" "}
            <Link href="/truck-parking" className={proseLink}>
              truck parking by mile
            </Link>{" "}
            and{" "}
            <Link href="/rest-areas" className={proseLink}>
              rest areas
            </Link>
            .
          </p>
        </Prose>
      ) : null}
      <p className="mt-8 text-[12px] leading-relaxed text-slate">
        Distances are straight lines from the interchange, so the drive can be longer. A place can be listed at two
        neighboring exits. Map data from {formatDate(`${servicesAsOf}T12:00:00-06:00`)},{" "}
        <a href="https://www.openstreetmap.org/copyright" className={proseLink}>
          © OpenStreetMap contributors
        </a>
        , checked against open businesses in{" "}
        <a href="https://docs.overturemaps.org/attribution/" className={proseLink}>
          Overture Maps
        </a>
        . Places can still open, close or change names; call ahead if you are counting on one.
      </p>
    </DataPage>
  );
}
