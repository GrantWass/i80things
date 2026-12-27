import Link from "next/link";
import { notFound } from "next/navigation";
import { Prose, proseLink } from "@/components/Prose";
import { DataPage, RowSection } from "@/components/data-page";
import {
  exits,
  exitTown,
  hasFuel,
  milesBetween,
  milesLabel,
  nearestTownFor,
  servicesAsOf,
  servicesFor,
  type ExitRecord,
  type ServiceKey,
} from "@/lib/exits";
import { formatDate, pageJsonLd, pageMeta } from "@/lib/utils";

export const dynamicParams = false;

type Guide = { keys: ServiceKey[]; heading: string; title: string; what: string; intro: string };

const guides: Record<string, Guide> = {
  "truck-stops": {
    keys: ["truckStops"],
    heading: "Truck stops on I-80 in Nebraska",
    title: "I-80 Nebraska truck stops by exit",
    what: "truck stops",
    intro: "Love's, Pilot, Flying J, TA, Petro, Sapp Bros. and other travel centers near I-80, west to east, with the exit for each.",
  },
  gas: {
    keys: ["truckStops", "fuel"],
    heading: "Gas stations on I-80 in Nebraska",
    title: "I-80 Nebraska gas stations by exit",
    what: "gas stations",
    intro: "Where to fill up between Omaha and the Wyoming line, and the longest stretches between exits with gas.",
  },
  hotels: {
    keys: ["lodging"],
    heading: "Hotels along I-80 in Nebraska",
    title: "Hotels along I-80 in Nebraska by exit",
    what: "hotels and motels",
    intro: "Hotels and motels close to an I-80 exit, west to east, for planning an overnight stop or finding a room when the road closes.",
  },
  restaurants: {
    keys: ["food"],
    heading: "Restaurants along I-80 in Nebraska",
    title: "Restaurants along I-80 in Nebraska by exit",
    what: "places to eat",
    intro: "Restaurants, cafes and fast food near each I-80 exit, west to east, so you can pick a meal stop before you reach it.",
  },
};

type Props = { params: Promise<{ guide: string }> };

export const generateStaticParams = () => Object.keys(guides).map((guide) => ({ guide }));

const placesAt = (row: ExitRecord, keys: ServiceKey[]) =>
  keys.flatMap((key) => servicesFor(row.exit)[key].places).sort((a, b) => a.miles - b.miles);
const totalAt = (row: ExitRecord, keys: ServiceKey[]) =>
  keys.reduce((sum, key) => sum + servicesFor(row.exit)[key].total, 0);

const describe = ({ keys, what }: Guide) => {
  const at = exits.filter((row) => totalAt(row, keys)).length;
  return `${what[0].toUpperCase()}${what.slice(1)} near ${at} I-80 exits in Nebraska, from the Wyoming line to Omaha, with names and distance from the interchange.`;
};

export async function generateMetadata({ params }: Props) {
  const { guide } = await params;
  const page = guides[guide];
  return page ? pageMeta(`/${guide}`, page.title, describe(page)) : {};
}

const withGas = exits.filter(hasFuel);
const gaps = withGas
  .slice(1)
  .map((to, index) => ({ from: withGas[index], to, miles: milesBetween(withGas[index], to) }))
  .sort((a, b) => b.miles - a.miles)
  .slice(0, 5);

export default async function GuidePage({ params }: Props) {
  const { guide } = await params;
  const page = guides[guide];
  if (!page) notFound();
  const rows = exits.filter((row) => totalAt(row, page.keys));
  const names = (row: ExitRecord) => {
    const places = placesAt(row, page.keys).slice(0, 8);
    const more = totalAt(row, page.keys) - places.length;
    return (
      <>
        {places.map((place) => `${place.name} (${place.miles} mi)`).join(", ")}
        {more > 0 ? ` and ${more} more` : ""}
      </>
    );
  };
  const exitLink = (row: ExitRecord) => (
    <Link href={`/exits/${row.exit}`} className={proseLink}>
      Exit {row.exit}
    </Link>
  );
  const town = (row: ExitRecord) => exitTown(row, nearestTownFor(row.mile));

  return (
    <DataPage
      jsonLd={pageJsonLd(`/${guide}`, page.heading, describe(page))}
      kicker={`${rows.length} of ${exits.length} exits`}
      title={page.heading}
      intro={page.intro}
      current={`/${guide}`}
    >
      {guide === "gas" ? (
        <Prose title="Longest stretches without gas we could confirm">
          <p>Between exits with an open station. Some stations are a mile or two off the interstate, and a small town may have a pump we missed.</p>
          <ul className="space-y-1">
            {gaps.map(({ from, to, miles }) => (
              <li key={from.exit}>
                <strong className="text-ink">{milesLabel(miles)}</strong>: {exitLink(from)} ({town(from)}) to{" "}
                {exitLink(to)} ({town(to)})
              </li>
            ))}
          </ul>
        </Prose>
      ) : null}
      <RowSection<ExitRecord>
        title={`${page.what[0].toUpperCase()}${page.what.slice(1)} by exit`}
        note="West to east"
        rows={rows}
        rowKey={(row) => String(row.exit)}
        columns={[{ label: "Exit" }, { label: "Town" }, { label: "Nearby" }]}
        renderMobile={(row) => (
          <>
            <p className="font-serif text-lg font-semibold">
              {exitLink(row)} · {town(row)}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">{names(row)}</p>
          </>
        )}
        renderCells={(row) => (
          <>
            <td className="px-3 py-2 whitespace-nowrap">{exitLink(row)}</td>
            <td className="px-3 py-2 whitespace-nowrap">{town(row)}</td>
            <td className="px-3 py-2 leading-relaxed text-ink-soft">{names(row)}</td>
          </>
        )}
      />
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
