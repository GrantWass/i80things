import { site } from "@/lib/site";
import { getAllPosts } from "@/lib/content";
import { places } from "@/data/places";
import { stretches } from "@/lib/stretches";
import { topics } from "@/data/topics";
import { getAllSources } from "@/lib/sources";
import { getRecommendedSources } from "@/lib/sources";

export const revalidate = 3600;

export async function GET() {
  const posts = getAllPosts().slice(0, 15);
  const sources = getAllSources();
  const recommended = getRecommendedSources();

  const body = `# ${site.name}

> ${site.description}

${site.name} covers Interstate 80 in Nebraska, from Omaha (mile 454) to Kimball (mile 22). Stories link to their primary sources. It is not affiliated with NDOT or the Nebraska State Patrol.

## Key pages
- [Latest news](${site.url}/news): every story, newest first
- [I-80 conditions](${site.url}/conditions): current 511 closures/construction and NWS alerts
- [Is I-80 closed?](${site.url}/is-i-80-closed): live I-80 closures in Nebraska from 511, by town
- [Conditions by town](${site.url}/conditions/omaha): live closures, work zones, forecast and cameras near one town; also ${stretches.slice(0, -1).map(({ place }) => place.slug).join(", ")}
- [Live cameras](${site.url}/cameras): links to every fixed I-80 camera on Nebraska 511, by town and exit
- [Driving across Nebraska](${site.url}/driving-across-nebraska): miles, hours, time zone line, speed limits, rest area rules
- [Things to do](${site.url}/things-to-do): attractions along I-80 by exit
- [Gas](${site.url}/gas), [truck stops](${site.url}/truck-stops), [hotels](${site.url}/hotels), [restaurants](${site.url}/restaurants): by exit
- [I-80 exit guide](${site.url}/exits): every Nebraska I-80 exit with gas, truck stops, food, hotels, mile marker and nearest town
- [Rest areas & services](${site.url}/rest-areas): official I-80 rest-area inventory and amenities
- [Public truck parking](${site.url}/truck-parking): public truck capacity by exit and mile
- [Construction tracker](${site.url}/construction): current 511 work zones grouped by NDOT district
- [Town demographics](${site.url}/demographics): 2020 and 2010 Census counts for corridor hubs
- [Hub distances](${site.url}/distances): estimated I-80 hub-to-hub miles and drive times
- [Corridor towns](${site.url}/cities): mile markers, exits and local coverage for all ${places.length} hubs
- [Topics](${site.url}/topics): crashes, road conditions, weather, construction, travel, communities
- [Source directory](${site.url}/sources): ${sources.length} verified newspapers, official feeds, a scanner directory and data sources
- [Mile marker guide](${site.url}/news/i-80-mile-markers-nebraska-explained)
- [Editorial standards](${site.url}/editorial-standards): sourcing, scanner policy, corrections
- [Corrections](${site.url}/corrections): correction policy and public log
- [Image credits](${site.url}/image-credits): photo credits and licenses
- [About](${site.url}/about): ownership, funding and how we report
- [RSS feed](${site.url}/feed.xml)
- [Full text for LLMs](${site.url}/llms-full.txt)

## Recent stories
${posts
  .map(
    (post) =>
      `- [${post.title}](${site.url}/news/${post.slug}) — ${new Date(post.date).toISOString().slice(0, 10)} — ${post.dek}`,
  )
  .join("\n")}

## Corridor hubs
${places
  .map(
    (place) =>
      `- [${place.name}](${site.url}/cities/${place.slug}) — I-80 ${place.mileMarker} — ${place.county}`,
  )
  .join("\n")}

## Topics
${topics.map((topic) => `- [${topic.label}](${site.url}/topics/${topic.slug}): ${topic.description}`).join("\n")}

## Highest-value primary sources
${recommended
  .map((source) => `- [${source.name}](${source.url}) — ${source.coverage} — ${source.notes}`)
  .join("\n")}

## Machine-readable
- Sitemap: ${site.url}/sitemap.xml
- Google News sitemap: ${site.url}/news-sitemap.xml
- RSS: ${site.url}/feed.xml

## Contact
- Email: ${site.email}
- Instagram: ${site.instagramUrl}
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
