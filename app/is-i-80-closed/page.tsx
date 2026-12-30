import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Prose, proseLink } from "@/components/Prose";
import { AlertList, RoadEvents } from "@/components/RoadEvents";
import { RoadStatus } from "@/components/RoadStatus";
import { DataPage, RowSection } from "@/components/data-page";
import { getLiveAlerts } from "@/lib/nws";
import { getLiveRoads, roadStatus } from "@/lib/road-conditions";
import { stretches, type Stretch } from "@/lib/stretches";
import { pageJsonLd, pageMeta } from "@/lib/utils";

export const revalidate = 300;

const path = "/is-i-80-closed";
const title = "Is I-80 closed in Nebraska right now?";
const description =
  "Live answer from Nebraska 511: whether I-80 is closed today, where, and in which direction, from Omaha to the Wyoming line, plus weather alerts and cameras.";

export const metadata = pageMeta(path, "Is I-80 closed right now? Nebraska closures", description);

export default async function ClosedPage() {
  const [roads, alerts] = await Promise.all([getLiveRoads(), getLiveAlerts()]);
  const status = roadStatus(roads);
  const answer = (stretch: Stretch) => {
    const { state } = roadStatus(roads, stretch.from, stretch.to);
    return state === "closed" ? (
      <strong className="text-alert">Closure listed</strong>
    ) : state === "open" ? (
      "None listed"
    ) : (
      "Unknown"
    );
  };

  const whatToDo = (
    <Prose title="What to do if I-80 is closed">
      <p>
        Stop early, while there are still rooms and parking. See{" "}
        <Link href="/hotels" className={proseLink}>
          hotels by exit
        </Link>
        ,{" "}
        <Link href="/truck-stops" className={proseLink}>
          truck stops
        </Link>
        ,{" "}
        <Link href="/truck-parking" className={proseLink}>
          truck parking
        </Link>{" "}
        and{" "}
        <Link href="/cameras" className={proseLink}>
          live cameras
        </Link>
        . Do not drive around a barricade: nearby highways are often closed for the same reason.
      </p>
    </Prose>
  );

  return (
    <DataPage
      before={<AutoRefresh checkedAt={roads.fetchedAt} />}
      jsonLd={pageJsonLd(path, title, description)}
      kicker="Live from Nebraska 511"
      title={title}
      intro="Closures of Interstate 80 from Omaha to the Wyoming line, read from the state's own road map every few minutes."
      current={path}
    >
      <RoadStatus status={status} where="in Nebraska" checkedAt={roads.fetchedAt} />
      <p className="mt-4 text-base leading-relaxed text-ink-soft">
        For crashes, work zones and the map, see{" "}
        <Link href="/conditions" className={proseLink}>
          I-80 road conditions
        </Link>
        . To look at the road itself, open the{" "}
        <Link href="/cameras" className={proseLink}>
          live cameras
        </Link>
        .
      </p>

      {status.state === "open" ? null : whatToDo}

      <RowSection<Stretch>
        title="Closures by town"
        note="West to east"
        rows={stretches}
        rowKey={({ place }) => place.slug}
        minWidth=""
        columns={[{ label: "Near" }, { label: "Miles" }, { label: "I-80 closures" }]}
        renderCells={(stretch) => (
          <>
            <td className="px-3 py-2">
              <Link href={`/conditions/${stretch.place.slug}`} className={proseLink}>
                {stretch.place.name}
              </Link>
            </td>
            <td className="px-3 py-2 tabular-nums">
              {stretch.from}–{stretch.to}
            </td>
            <td className="px-3 py-2">{answer(stretch)}</td>
          </>
        )}
      />

      <section className="mt-10">
        <h2 className="border-b border-ink pb-2 font-serif text-2xl font-semibold">
          Weather alerts on the corridor
        </h2>
        <AlertList alerts={alerts} />
      </section>

      {status.events.length ? (
        <section className="mt-10">
          <h2 className="border-b border-ink pb-2 font-serif text-2xl font-semibold">
            Everything 511 lists on I-80
          </h2>
          <RoadEvents events={status.events} />
        </section>
      ) : null}

      <Prose title="Why does I-80 close in Nebraska?">
        <p>
          Mostly wind and blowing snow. The Nebraska Department of Transportation looks at wind
          direction and speed, drifting snow and the pavement itself, and decides together with the
          State Patrol, sheriffs, local police and emergency managers.
        </p>
        <p>
          The road can also close where the weather is fine. When hotels, truck stops and parking
          lots fill up in the towns near a storm, the state moves the closure to a bigger town so
          drivers have somewhere to stop. In December 2023 a closure that ran from North Platte to
          Cheyenne reached as far east as Kearney for that reason, an NDOT manager{" "}
          <a
            href="https://central.newschannelnebraska.com/story/50287238/what-goes-into-the-decision-to-close-highways-during-storms-we-ask-the-ndot"
            className={proseLink}
          >
            told News Channel Nebraska
          </a>
          .
        </p>
      </Prose>

      {status.state === "open" ? whatToDo : null}

      <Prose title="What about Wyoming, Iowa and Colorado?">
        <p>
          This page covers Nebraska only. Check{" "}
          <a href="https://www.wyoroad.info/" className={proseLink}>
            Wyoming
          </a>
          ,{" "}
          <a href="https://www.511ia.org/" className={proseLink}>
            Iowa
          </a>{" "}
          or{" "}
          <a href="https://www.cotrip.org/" className={proseLink}>
            Colorado
          </a>{" "}
          if you are crossing a state line. A closure in Wyoming can stop westbound traffic in
          western Nebraska too.
        </p>
      </Prose>
    </DataPage>
  );
}
