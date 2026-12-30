import Link from "next/link";
import { Prose, proseLink } from "@/components/Prose";
import { DataPage, DataSummary, RowSection } from "@/components/data-page";
import hubData from "@/data/hub-distances.json";
import { pageJsonLd, pageMeta } from "@/lib/utils";

const path = "/driving-across-nebraska";
const title = "Driving across Nebraska on I-80: miles, hours, time zone";
const description =
  "I-80 crosses Nebraska in about 455 miles, or 6.5 hours without stops. Where the time zone changes, the speed limit, the halfway point, gas and rest areas.";

// The title is already 56 characters; keep it absolute rather than adding a brand suffix past the snippet limit.
export const metadata = {
  ...pageMeta(path, title, description),
  title: { absolute: title },
};

const LENGTH = 455;
const hours = (miles: number) => {
  const quarters = Math.round((miles / 70) * 4);
  if (!quarters) return "a few minutes";
  const [whole, part] = [Math.floor(quarters / 4), ["", "¼", "½", "¾"][quarters % 4]];
  return `${whole || ""}${part} ${quarters > 4 ? "hours" : "hour"}`;
};

type Hub = (typeof hubData.hubs)[number];

export default function DrivingAcrossPage() {
  return (
    <DataPage
      jsonLd={pageJsonLd(path, "Driving across Nebraska on I-80", description)}
      kicker="Trip planner"
      title="Driving across Nebraska on I-80"
      intro="Nebraska is about 455 miles across on I-80, from the Wyoming line to the Missouri River. That is about 6.5 hours at 70 mph without stops, or 8 with gas and a meal."
      current={path}
    >
      <DataSummary
        items={[
          { value: "455", label: "miles", detail: "Wyoming to Iowa" },
          { value: "6.5", label: "hours", detail: "at a steady 70 mph" },
          { value: "79", label: "exits" },
          { value: "2", label: "time zones" },
        ]}
      />
      <RowSection<Hub>
        title="How far is each town?"
        note="West to east"
        rows={hubData.hubs}
        rowKey={(hub) => hub.slug}
        minWidth=""
        columns={[{ label: "Town" }, { label: "From Wyoming" }, { label: "To Iowa" }]}
        renderCells={(hub) => (
          <>
            <td className="px-3 py-2">
              <Link href={`/exits/${hub.mainExit}`} className={proseLink}>
                {hub.name}
              </Link>
            </td>
            {[hub.referenceMile, LENGTH - hub.referenceMile].map((miles, index) => (
              <td key={index} className="px-3 py-2 tabular-nums">
                {miles} mi <span className="block text-[12px] text-slate sm:inline">{hours(miles)}</span>
              </td>
            ))}
          </>
        )}
        footer={
          <p className="text-[12px] leading-relaxed text-slate">
            Estimates at a steady 70 mph, counted from each town&apos;s main exit. They leave out stops, traffic, weather
            and the time zone change.
          </p>
        }
      />
      <Prose title="How long does it take to drive across Nebraska?">
        <p>
          About six and a half hours at a steady 70 mph, without stopping. With gas, a meal and a
          couple of breaks, plan on eight. Snow, wind and work zones can add much more, so{" "}
          <Link href="/is-i-80-closed" className={proseLink}>
            check for closures
          </Link>{" "}
          first. For one town to the next, see{" "}
          <Link href="/distances" className={proseLink}>
            distances and drive times
          </Link>
          .
        </p>
      </Prose>
      <Prose title="How many miles is it across Nebraska?">
        <p>
          About 455 on I-80. Mile markers start at the Wyoming line and count up going east, and exit numbers
          match them, so the distance between two exits is one number minus the other. The halfway
          point is near mile 227, between{" "}
          <Link href="/exits/222" className={proseLink}>
            Cozad
          </Link>{" "}
          and{" "}
          <Link href="/exits/237" className={proseLink}>
            Lexington
          </Link>
          .
        </p>
      </Prose>
      <Prose title="Where does the time zone change?">
        <p>
          At the line between Keith and Lincoln counties, between{" "}
          <Link href="/exits/145" className={proseLink}>
            Exit 145 (Paxton)
          </Link>{" "}
          and{" "}
          <Link href="/exits/158" className={proseLink}>
            Exit 158 (Sutherland)
          </Link>
          . Ogallala, Sidney and Kimball are on Mountain Time; North Platte and everything east of it
          are on Central. You lose an hour driving east and gain one driving west. The line is set in{" "}
          <a href="https://www.law.cornell.edu/cfr/text/49/71.7" className={proseLink}>
            federal rules
          </a>
          .
        </p>
      </Prose>
      <Prose title="What is the speed limit?">
        <p>
          <a href="https://nebraskalegislature.gov/laws/statutes.php?statute=60-6,186" className={proseLink}>
            State law
          </a>{" "}
          sets 75 mph on most of I-80 and 65 mph in Douglas County, which is Omaha. The state can post
          lower limits, and does in the cities and in{" "}
          <Link href="/construction" className={proseLink}>
            work zones
          </Link>
          , so go by the signs.
        </p>
      </Prose>
      <Prose title="Where are the long stretches without gas?">
        <p>
          Mostly in the west. See the{" "}
          <Link href="/gas" className={proseLink}>
            gas stations by exit
          </Link>{" "}
          for the longest gaps and the next gas from where you are. Fill up in Ogallala or Sidney if you are heading for
          Wyoming.
        </p>
      </Prose>
      <Prose title="Can I sleep at a rest area?">
        <p>
          You can stop for up to 10 hours. The{" "}
          <a href="https://dot.nebraska.gov/media/fb3doqlu/rest-area-rules-and-regulations.pdf" className={proseLink}>
            state&apos;s rest area rules
          </a>{" "}
          do not allow camping or overnight parking. See{" "}
          <Link href="/rest-areas" className={proseLink}>
            rest areas by mile
          </Link>{" "}
          or{" "}
          <Link href="/hotels" className={proseLink}>
            hotels by exit
          </Link>
          .
        </p>
      </Prose>
      <Prose title="Do I need snow chains?">
        <p>
          Nebraska{" "}
          <a href="https://nebraskalegislature.gov/laws/statutes.php?statute=60-6,250" className={proseLink}>
            allows tire chains
          </a>{" "}
          when snow or ice makes them necessary. Studded tires are{" "}
          <a href="https://dot.nebraska.gov/safety/driving/winter/" className={proseLink}>
            allowed from November 1 to April 1
          </a>
          . Wyoming and Colorado have their own rules, so check those if you are going on.
        </p>
      </Prose>
      <Prose title="What is there to see?">
        <p>
          More than you would think from the road:{" "}
          <Link href="/things-to-do" className={proseLink}>
            things to do along I-80, by exit
          </Link>
          .
        </p>
      </Prose>
    </DataPage>
  );
}
