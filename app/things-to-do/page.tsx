import Link from "next/link";
import { proseLink } from "@/components/Prose";
import { DataPage } from "@/components/data-page";
import { pageJsonLd, pageMeta } from "@/lib/utils";

const path = "/things-to-do";
const title = "Things to do along I-80 in Nebraska, by exit";
const description =
  "Museums, parks, cranes and roadside stops along I-80 in Nebraska, west to east with the exit for each: the Archway, Golden Spike Tower, Omaha zoo and more.";

export const metadata = pageMeta(path, title, description);

type Stop = { exit: number; town: string; name: string; body: string; url: string };

/** Facts checked against each place's own site or the state's; no prices, and hours only as a pointer. */
const stops: Stop[] = [
  { exit: 59, town: "Sidney", name: "Cabela's", url: "/cities/sidney", body: "The outdoor retailer started in Sidney, and its original store is just off the interstate." },
  { exit: 126, town: "Ogallala", name: "Lake McConaughy", url: "https://visitnebraska.com/ogallala/lake-mcconaughy", body: "Nebraska's largest reservoir, north of Ogallala, with beaches, boating and camping." },
  { exit: 177, town: "North Platte", name: "Golden Spike Tower", url: "https://goldenspiketower.com/", body: "An eight-story lookout over Union Pacific's Bailey Yard, the largest rail classification yard in the world." },
  { exit: 177, town: "North Platte", name: "Fort Cody Trading Post", url: "https://www.fortcody.com/", body: "A family-run gift shop built like a frontier fort, right where US 83 meets I-80. It dates to the opening of the interstate in 1968." },
  { exit: 177, town: "North Platte", name: "Buffalo Bill Ranch", url: "https://visitnebraska.com/north-platte/buffalo-bill-ranch-state-historical-park", body: "Scout's Rest, William F. Cody's home, kept as a state historical park." },
  { exit: 211, town: "Gothenburg", name: "Pony Express Station", url: "https://www.ponyexpressstation.org/", body: "An original station moved into a city park. You can walk around the outside at any time; the inside is closed for the winter and reopens April 3, 2027." },
  { exit: 275, town: "Kearney", name: "The Archway", url: "https://archway.org/", body: "The museum you drive under. It spans I-80 and tells the story of the Platte River road, from wagon trails to the interstate. Open all year, though it closes for some holidays and for maintenance in mid-January." },
  { exit: 279, town: "Minden", name: "Pioneer Village", url: "https://pioneervillage.org/", body: "Harold Warp's huge collection of American machines, cars and buildings, 12 miles south of the exit." },
  { exit: 285, town: "Gibbon", name: "Rowe Sanctuary", url: "https://rowe.audubon.org/visit", body: "Audubon's center on the Platte River. In March and early April, book a blind to watch sandhill cranes at dawn or sunset." },
  { exit: 305, town: "Alda", name: "Crane Trust Nature & Visitor Center", url: "https://cranetrust.org/", body: "Trails and guided crane viewing on the Platte. The cranes pass through from about mid-February to mid-April." },
  { exit: 312, town: "Grand Island", name: "Stuhr Museum", url: "https://stuhrmuseum.org/", body: "A living-history museum of prairie town life. It is closed on Mondays from November through February." },
  { exit: 312, town: "Hastings", name: "Hastings Museum", url: "https://hastingsmuseum.org/", body: "Natural history, a planetarium and the story of Kool-Aid, which was invented in Hastings. It is south of I-80 on US 281." },
  { exit: 401, town: "Lincoln", name: "Nebraska State Capitol", url: "https://capitol.nebraska.gov/", body: "The tower on Lincoln's skyline, close to downtown and the Haymarket. Take I-180 south." },
  { exit: 426, town: "Ashland", name: "Strategic Air Command & Aerospace Museum", url: "https://sacmuseum.org/", body: "Cold War bombers and spy planes in two huge hangars, between Lincoln and Omaha." },
  { exit: 426, town: "Ashland", name: "Mahoney State Park and the Wildlife Safari", url: "https://visitcasscounty.com/directory/eugene-t-mahoney-state-park/", body: "Cabins, trails and family activities above the Platte, with the zoo's drive-through wildlife park at the same exit." },
  { exit: 454, town: "Omaha", name: "Henry Doorly Zoo and Aquarium", url: "https://www.omahazoo.com/", body: "Omaha's zoo, a short drive south of the 13th Street exit." },
  { exit: 454, town: "Omaha", name: "Lauritzen Gardens", url: "https://lauritzengardens.org/", body: "Omaha's botanical garden, also at the 13th Street exit." },
];

export default function ThingsToDoPage() {
  return (
    <DataPage
      jsonLd={pageJsonLd(path, "Things to do along I-80 in Nebraska", description)}
      kicker={`${stops.length} stops, west to east`}
      title="Things to do along I-80 in Nebraska"
      intro="Stops worth leaving the interstate for, in the order you reach them driving east. Hours change with the season, so check each place's own site first."
      current={path}
    >
      <ol className="grid gap-4 sm:grid-cols-2">
        {stops.map((stop) => (
          <li key={stop.name} className="border border-line bg-paper p-5">
            <p className="kicker text-amber-dark">
              <Link href={`/exits/${stop.exit}`} className="hover:text-ink">
                Exit {stop.exit}
              </Link>{" "}
              · {stop.town}
            </p>
            <h2 className="mt-1 font-serif text-2xl leading-tight font-semibold">{stop.name}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{stop.body}</p>
            <p className="mt-3 text-sm">
              {stop.url.startsWith("/") ? (
                <Link href={stop.url} className={proseLink}>
                  {stop.town} guide
                </Link>
              ) : (
                <a href={stop.url} className={proseLink}>
                  Hours and visitor information
                </a>
              )}
            </p>
          </li>
        ))}
      </ol>
      <p className="mt-8 text-base leading-relaxed text-ink-soft">
        Planning the whole trip? See{" "}
        <Link href="/driving-across-nebraska" className={proseLink}>
          driving across Nebraska on I-80
        </Link>{" "}
        and{" "}
        <Link href="/restaurants" className={proseLink}>
          restaurants by exit
        </Link>
        .
      </p>
    </DataPage>
  );
}
