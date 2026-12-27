import Link from "next/link";
import { proseLink } from "@/components/Prose";
import { DataPage } from "@/components/data-page";
import { cameras, camerasAsOf, camerasByTown, cameraUrl } from "@/lib/stretches";
import { formatDate, pageJsonLd, pageMeta } from "@/lib/utils";

const path = "/cameras";
const title = "I-80 Nebraska cameras: live road views by town";
const description = `Links to ${cameras.length} live I-80 traffic cameras in Nebraska, listed west to east by town and nearest exit, from the Wyoming line to Omaha.`;

export const metadata = pageMeta(path, title, description);

export default function CamerasPage() {
  return (
    <DataPage
      jsonLd={pageJsonLd(path, "I-80 Nebraska cameras", description)}
      kicker={`${cameras.length} cameras`}
      title="I-80 Nebraska road cameras"
      intro="Every fixed I-80 camera on Nebraska 511, west to east. Pick the one closest to you and it opens on the state's site with its latest pictures."
      current={path}
    >
      <nav aria-label="Jump to a town" className="flex flex-wrap gap-2">
        {camerasByTown.map(({ place }) => (
          <a
            key={place.slug}
            href={`#${place.slug}`}
            className="inline-flex min-h-11 items-center border border-line bg-paper px-3 text-sm font-semibold hover:border-ink"
          >
            {place.name}
          </a>
        ))}
      </nav>
      {camerasByTown.map(({ place, cameras: near }) => (
        <section key={place.slug} id={place.slug} className="mt-10 scroll-mt-24">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink pb-2">
            <h2 className="font-serif text-2xl font-semibold">{place.name} area</h2>
            <Link href={`/conditions/${place.slug}`} className={`text-sm ${proseLink}`}>
              Road conditions near {place.name}
            </Link>
          </div>
          <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">
            {near.map((camera) => (
              <li key={camera.id} className="flex items-center justify-between gap-3 border-b border-line text-sm">
                <a href={cameraUrl(camera)} className={`inline-flex min-h-11 items-center ${proseLink}`}>
                  {camera.name}
                </a>
                <Link href={`/exits/${camera.exit}`} className="shrink-0 text-slate hover:text-amber-dark">
                  near Exit {camera.exit}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-8 text-[12px] leading-relaxed text-slate">
        Camera list from Nebraska 511 on {formatDate(`${camerasAsOf}T12:00:00-06:00`)}. The state adds, moves and switches off
        cameras, and cameras in work zones are left out because they move. We link to the pictures and do not copy them.
      </p>
    </DataPage>
  );
}
