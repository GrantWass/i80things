import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExitFacts, ExitStops } from "@/components/ExitFacts";
import { ExitServices } from "@/components/ExitServices";
import { JsonLd } from "@/components/JsonLd";
import {
  exitFromParam,
  exitSearchTitle,
  exitTown,
  exits,
  milesBetween,
  milesLabel,
  nearestTownFor,
  neighborExits,
  noteFor,
  orientationFor,
  serviceWords,
  servicesFor,
  stopsCaveat,
  stopRadiusMiles,
  stopsNearExit,
  townDistanceLabel,
} from "@/lib/exits";
import { getTownServices } from "@/lib/town-services";
import { site } from "@/lib/site";
import { absoluteUrl, clampDescription } from "@/lib/utils";

type ExitPageProps = {
  params: Promise<{ exit: string }>;
};

export function generateStaticParams() {
  return exits.map((row) => ({ exit: String(row.exit) }));
}

const counted = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;
const listWords = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(", ")} & ${words.at(-1)}` : words[0];

export async function generateMetadata({
  params,
}: ExitPageProps): Promise<Metadata> {
  const { exit } = await params;
  const row = exitFromParam(exit);
  if (!row) return {};

  const nearest = nearestTownFor(row.mile);
  const town = exitTown(row, nearest);
  const near = servicesFor(row.exit);
  const words = serviceWords(row);
  const baseTitle = exitSearchTitle(row, town);
  // Append " | I-80 Things" (14 chars) only when it still fits in 60.
  const title = baseTitle.length <= 46 ? baseTitle : { absolute: baseTitle };
  const stations = [...near.truckStops.places, ...near.fuel.places].slice(0, 2).map((place) => place.name);
  const description = clampDescription(
    words.length
      ? `What's at I-80 Exit ${row.exit} in Nebraska (${town}): ${listWords([
          ...stations,
          ...(near.food.total ? [counted(near.food.total, "place to eat", "places to eat")] : []),
          ...(near.lodging.total ? [counted(near.lodging.total, "hotel", "hotels")] : []),
        ])} nearby, plus rest areas and the next exits.`
      : `I-80 Exit ${row.exit} in Nebraska (${town}), mile ${row.mile.toFixed(1)}: the connecting road, the nearest exits with gas each way, rest areas and truck parking.`,
    160,
  );
  const ogTitle = nearest
    ? nearest.distance > 10
      ? `Exit ${row.exit} — near ${nearest.place.name}`
      : `Exit ${row.exit} — ${nearest.place.name}`
    : `Exit ${row.exit}`;

  return {
    title,
    description,
    alternates: { canonical: `/exits/${row.exit}` },
    openGraph: {
      url: absoluteUrl(`/exits/${row.exit}`),
      title,
      description,
      images: [
        {
          url: `/api/og?title=${encodeURIComponent(ogTitle)}&kicker=${encodeURIComponent(`I-80 NEBRASKA · MILE ${row.mile.toFixed(1)}`)}`,
          width: 1200,
          height: 675,
        },
      ],
    },
  };
}

export default async function ExitPage({ params }: ExitPageProps) {
  const { exit } = await params;
  const row = exitFromParam(exit);
  if (!row) notFound();

  const nearest = nearestTownFor(row.mile);
  const { previous, next } = neighborExits(row.exit);
  const stops = stopsNearExit(row);
  const note = noteFor(row.exit);
  const services = nearest ? getTownServices(nearest.place.slug)?.fuelFoodLodging : null;
  const knownFor = nearest?.place.knownFor ?? [];
  const url = absoluteUrl(`/exits/${row.exit}`);
  const town = exitTown(row, nearest);
  const pageTitle = `I-80 Exit ${row.exit}, ${town}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#page`,
        url,
        name: pageTitle,
        description: `I-80 exit ${row.exit} at Nebraska mile ${row.mile.toFixed(1)}, connecting to ${row.road}.`,
        isPartOf: { "@id": `${site.url}/#website` },
        about: {
          "@type": "Place",
          name: `Exit ${row.exit}, Interstate 80, Nebraska`,
          address: {
            "@type": "PostalAddress",
            addressRegion: "NE",
            addressCountry: "US",
          },
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: site.url },
          {
            "@type": "ListItem",
            position: 2,
            name: "Exits",
            item: absoluteUrl("/exits"),
          },
          {
            "@type": "ListItem",
            position: 3,
            name: `Exit ${row.exit}`,
            item: url,
          },
        ],
      },
    ],
  };

  return (
    <main>
      <JsonLd data={jsonLd} />

      <header className="border-b border-line bg-cream">
        <div className="container-page py-9 md:py-12">
          <nav
            aria-label="Breadcrumb"
            className="mb-4 text-[11px] font-medium tracking-wide text-slate"
          >
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/" className="hover:text-ink">
                  Home
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li>
                <Link href="/exits" className="hover:text-ink">
                  Exits
                </Link>
              </li>
              <li aria-hidden="true">/</li>
              <li className="text-ink" aria-current="page">
                Exit {row.exit}
              </li>
            </ol>
          </nav>

          <p className="kicker text-amber-dark">
            Nebraska I-80 · Mile {row.mile.toFixed(1)}
          </p>
          <h1 className="mt-2 font-serif text-4xl leading-[1.03] font-semibold tracking-tight md:text-6xl">
            I-80 Exit {row.exit}{" "}
            <span className="block text-2xl text-slate md:text-3xl">{town}</span>
          </h1>
          <p className="mt-3 font-serif text-xl font-semibold md:text-2xl">
            {nearest ? (
              <>
                {nearest.distance > 10 ? "Nearest town guide: " : "Near "}
                <Link
                  href={`/cities/${nearest.place.slug}`}
                  className="text-highway underline decoration-amber underline-offset-4 hover:text-amber-dark"
                >
                  {nearest.place.name}
                </Link>
                <span className="ml-2 font-sans text-sm font-normal text-slate">
                  · {townDistanceLabel(nearest)}
                </span>
              </>
            ) : (
              <span className="text-slate">Open corridor</span>
            )}
          </p>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate">
            {orientationFor(row, nearest)}
          </p>
        </div>
      </header>

      <div className="container-page py-10">
        <div className="mx-auto max-w-5xl">
          {note ? (
            <section
              className="mb-10 border-l-2 border-amber bg-cream/70 p-5"
              aria-labelledby="exit-context"
            >
              <h2 id="exit-context" className="kicker text-amber-dark">
                At this exit
              </h2>
              <p className="mt-2 max-w-3xl text-base leading-relaxed text-ink-soft">
                {note.role}
              </p>
              {knownFor.length ? (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {knownFor.map((item) => (
                    <li
                      key={item}
                      className="border border-line bg-paper px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate uppercase"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              ) : null}
              {services ? (
                <p className="mt-4 max-w-3xl text-sm leading-relaxed text-slate">
                  {services.statement}
                  {services.caution ? ` ${services.caution}` : ""}{" "}
                  <span className="text-[11px] font-semibold tracking-wide uppercase">
                    — {nearest?.place.name} town guide
                  </span>
                </p>
              ) : null}
            </section>
          ) : null}
          <ExitServices row={row} />

          <section className="mt-10" aria-labelledby="exit-facts">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-ink pb-2">
              <h2
                id="exit-facts"
                className="font-serif text-2xl font-semibold"
              >
                Exit facts
              </h2>
              <Link
                href="/exits"
                className="kicker text-highway hover:text-amber-dark"
              >
                All {exits.length} exits →
              </Link>
            </div>
            <div className="mt-4">
              <ExitFacts
                exit={row}
                nearest={nearest}
                previous={previous}
                next={next}
              />
            </div>
          </section>

          <section className="mt-10" aria-labelledby="exit-stops">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-ink pb-2">
              <h2 id="exit-stops" className="font-serif text-2xl font-semibold">
                Rest areas &amp; truck parking
              </h2>
              <p className="text-[11px] font-semibold tracking-wide text-slate uppercase">
                Within about {stopRadiusMiles} miles
              </p>
            </div>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate">
              Listed from NDOT&apos;s public rest-area and truck-parking
              inventories. A site is shown when the guide assigns it to this
              exit or its milepost is within about {stopRadiusMiles} miles.
            </p>
            {stops.length ? (
              <ExitStops stops={stops} />
            ) : (
              <p className="mt-4 border border-line bg-paper p-4 text-sm leading-relaxed text-slate">
                No public rest area or truck-parking site in the NDOT
                inventories falls within about {stopRadiusMiles} miles of this
                exit. Check{" "}
                <a
                  href="https://511.nebraska.gov/"
                  className="font-semibold text-highway underline decoration-amber underline-offset-2"
                >
                  Nebraska 511
                </a>{" "}
                before you count on a stop.
              </p>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-slate">
              {stopsCaveat}{" "}
              <Link
                href="/rest-areas"
                className="font-semibold text-highway underline decoration-amber underline-offset-2"
              >
                Full rest-area guide
              </Link>{" "}
              ·{" "}
              <Link
                href="/truck-parking"
                className="font-semibold text-highway underline decoration-amber underline-offset-2"
              >
                Truck parking
              </Link>
            </p>
          </section>

          <section className="mt-10" aria-labelledby="neighboring-exits">
            <div className="border-b border-ink pb-2">
              <h2
                id="neighboring-exits"
                className="font-serif text-2xl font-semibold"
              >
                Neighboring exits
              </h2>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {previous ? (
                <Link
                  href={`/exits/${previous.exit}`}
                  className="group border border-line bg-paper p-4 hover:border-ink"
                >
                  <p className="kicker text-slate">Previous · west</p>
                  <p className="mt-1 font-serif text-2xl font-semibold group-hover:text-highway">
                    Exit {previous.exit}
                  </p>
                  <p className="mt-1 text-[12px] leading-snug text-ink-soft">
                    Mile {previous.mile.toFixed(1)} ·{" "}
                    {milesLabel(milesBetween(previous, row))} west
                  </p>
                  <p className="mt-1 text-[12px] leading-snug text-slate">
                    {previous.road}
                  </p>
                </Link>
              ) : null}
              {next ? (
                <Link
                  href={`/exits/${next.exit}`}
                  className="group border border-line bg-paper p-4 hover:border-ink"
                >
                  <p className="kicker text-slate">Next · east</p>
                  <p className="mt-1 font-serif text-2xl font-semibold group-hover:text-highway">
                    Exit {next.exit}
                  </p>
                  <p className="mt-1 text-[12px] leading-snug text-ink-soft">
                    Mile {next.mile.toFixed(1)} ·{" "}
                    {milesLabel(milesBetween(row, next))} east
                  </p>
                  <p className="mt-1 text-[12px] leading-snug text-slate">
                    {next.road}
                  </p>
                </Link>
              ) : null}
            </div>
          </section>

          <section
            className="mt-10 grid gap-3 border-t border-line pt-5 sm:grid-cols-3"
            aria-label="Keep planning"
          >
            {nearest ? (
              <Link
                href={`/cities/${nearest.place.slug}`}
                className="group border border-line p-4 hover:border-ink"
              >
                <span className="kicker text-amber-dark">Town guide</span>
                <span className="mt-1 block font-serif text-lg font-semibold group-hover:text-highway">
                  {nearest.place.name} →
                </span>
                <span className="mt-1 block text-[12px] leading-snug text-slate">
                  Local guide, sources and the town&apos;s other exits.
                </span>
              </Link>
            ) : null}
            <Link
              href="/conditions"
              className="group border border-line p-4 hover:border-ink"
            >
              <span className="kicker text-amber-dark">Before you drive</span>
              <span className="mt-1 block font-serif text-lg font-semibold group-hover:text-highway">
                Corridor conditions →
              </span>
              <span className="mt-1 block text-[12px] leading-snug text-slate">
                Crashes, closures and weather on I-80.
              </span>
            </Link>
            <Link
              href="/exits"
              className="group border border-line p-4 hover:border-ink"
            >
              <span className="kicker text-amber-dark">Full guide</span>
              <span className="mt-1 block font-serif text-lg font-semibold group-hover:text-highway">
                All {exits.length} exits →
              </span>
              <span className="mt-1 block text-[12px] leading-snug text-slate">
                Every Nebraska interchange, mile and connecting road.
              </span>
            </Link>
          </section>

          <p className="mt-8 border-t border-line pt-4 text-[12px] leading-relaxed text-slate">
            Exit and mile data is a reference, not a live conditions feed. The
            exit list is compiled from the NDOT reference log and cross-checked
            against the current exit list; verify with{" "}
            <a
              href="https://511.nebraska.gov/"
              className="font-semibold text-highway underline decoration-amber underline-offset-2"
            >
              Nebraska 511
            </a>{" "}
            before relying on an exit for fuel, food or lodging. For an
            emergency on the interstate, use *55.
          </p>
        </div>
      </div>
    </main>
  );
}
