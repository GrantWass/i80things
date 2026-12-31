import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/AutoRefresh";
import { PastClosures } from "@/components/PastClosures";
import { Prose, proseLink } from "@/components/Prose";
import { AlertList, RoadEvents } from "@/components/RoadEvents";
import { RoadStatus } from "@/components/RoadStatus";
import { DataPage } from "@/components/data-page";
import { getLiveAlerts, getPointForecast } from "@/lib/nws";
import { getLiveRoads, roadStatus } from "@/lib/road-conditions";
import { cameraUrl, camerasBetween, stretches, stretchFor } from "@/lib/stretches";
import { pageJsonLd, pageMeta } from "@/lib/utils";

export const revalidate = 300;

type Props = { params: Promise<{ town: string }> };

export function generateStaticParams() {
  return stretches.map(({ place }) => ({ town: place.slug }));
}

const wording = (name: string) => ({
  title: `I-80 road conditions near ${name}, NE`,
  description: `I-80 near ${name}, Nebraska right now: closures, crashes and work zones from Nebraska 511, the National Weather Service forecast, and live camera links.`,
});

export async function generateMetadata({ params }: Props) {
  const stretch = stretchFor((await params).town);
  if (!stretch) return {};
  const { title, description } = wording(stretch.place.name);
  return pageMeta(`/conditions/${stretch.place.slug}`, title, description);
}

export default async function TownConditionsPage({ params }: Props) {
  const stretch = stretchFor((await params).town);
  if (!stretch) notFound();
  const { place, from, to } = stretch;
  const [roads, alerts, forecast] = await Promise.all([
    getLiveRoads(),
    getLiveAlerts(place.slug),
    getPointForecast(place.lat, place.lon),
  ]);
  const status = roadStatus(roads, from, to);
  const nearby = camerasBetween(from, to);
  const { title, description } = wording(place.name);
  const index = stretches.indexOf(stretch);

  return (
    <DataPage
      before={<AutoRefresh checkedAt={roads.fetchedAt} />}
      jsonLd={pageJsonLd(`/conditions/${place.slug}`, title, description, ["Conditions", "/conditions"])}
      kicker={`Miles ${from} to ${to}`}
      title={`I-80 road conditions near ${place.name}`}
      intro={`What Nebraska 511 and the National Weather Service list for the stretch of I-80 around ${place.name}, checked when you open this page.`}
      current="/conditions"
    >
      <RoadStatus status={status} where={`near ${place.name}`} checkedAt={roads.fetchedAt} />
      <p className="mt-4 text-base leading-relaxed text-ink-soft">
        Going further? See{" "}
        <Link href="/conditions" className={proseLink}>
          I-80 road conditions across Nebraska
        </Link>
        .
      </p>

      <section className="mt-10">
        <h2 className="border-b border-ink pb-2 font-serif text-2xl font-semibold">Weather alerts</h2>
        <AlertList alerts={alerts} />
      </section>

      {forecast.length ? (
        <section className="mt-10">
          <h2 className="border-b border-ink pb-2 font-serif text-2xl font-semibold">
            {place.name} weather
          </h2>
          <div className="mt-4 grid gap-px border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {forecast.map((period) => (
              <div key={period.name} className="bg-paper p-4">
                <h3 className="kicker text-amber-dark">{period.name}</h3>
                <p className="mt-1 font-serif text-2xl font-semibold">
                  {period.temperature}°{period.temperatureUnit}
                </p>
                <p className="mt-1 text-sm text-ink-soft">{period.shortForecast}</p>
                <p className="mt-1 text-[12px] text-slate">
                  Wind {period.windDirection} {period.windSpeed}
                </p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate">Forecast: National Weather Service.</p>
        </section>
      ) : null}

      {roads.error ? null : (
        <section className="mt-10">
          <h2 className="border-b border-ink pb-2 font-serif text-2xl font-semibold">
            Closures, crashes &amp; work zones
          </h2>
          {status.events.length ? (
            <RoadEvents events={status.events} />
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">
              511 lists nothing on this stretch right now.
            </p>
          )}
        </section>
      )}

      <section className="mt-10">
        <h2 className="border-b border-ink pb-2 font-serif text-2xl font-semibold">
          I-80 cameras near {place.name}
        </h2>
        <ul className="mt-3 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
          {nearby.map((camera) => (
            <li key={camera.id} className="border-b border-line">
              <a href={cameraUrl(camera)} className={`inline-flex min-h-11 items-center ${proseLink}`}>
                {camera.name}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-slate">Each link opens that camera on Nebraska 511.</p>
      </section>

      <PastClosures from={from} to={to} near={place.name} />

      <Prose title="Next along I-80">
        <p>
          {[stretches[index - 1], stretches[index + 1]].map((next, side) =>
            next ? (
              <Link key={next.place.slug} href={`/conditions/${next.place.slug}`} className={`mr-5 ${proseLink}`}>
                {side ? "East" : "West"}: {next.place.name}
              </Link>
            ) : null,
          )}
          <Link href="/is-i-80-closed" className={`mr-5 ${proseLink}`}>
            Is I-80 closed anywhere?
          </Link>
          <Link href={`/cities/${place.slug}`} className={proseLink}>
            {place.name} exits and news
          </Link>
        </p>
      </Prose>
    </DataPage>
  );
}
