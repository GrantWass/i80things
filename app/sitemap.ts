import type { MetadataRoute } from "next";
import { getAllPosts } from "@/lib/content";
import { places } from "@/data/places";
import { topics } from "@/data/topics";
import { authors } from "@/data/authors";
import { exitPagesLastModified, exits } from "@/lib/exits";
import { camerasAsOf, stretches } from "@/lib/stretches";
import { site } from "@/lib/site";
import { absoluteUrl } from "@/lib/utils";

/** When these pages last changed: phone numbers and diesel labels went in. */
const TRAVEL_PAGES_EDITED = "2026-12-31";
const travelPagesLastModified =
  exitPagesLastModified > TRAVEL_PAGES_EDITED ? exitPagesLastModified : TRAVEL_PAGES_EDITED;

/**
 * Every page's address changed when the site moved to www.i80things.com. A page dated earlier than
 * that would tell Google nothing is new, and it would keep listing the old address.
 */
const MOVED_TO_DOMAIN = "2026-12-26";
const sinceMove = (date: string) => (date > MOVED_TO_DOMAIN ? date : MOVED_TO_DOMAIN);

export default function sitemap(): MetadataRoute.Sitemap {
  const posts = getAllPosts();
  const latest = posts[0]?.date ?? new Date().toISOString();

  const staticPages: MetadataRoute.Sitemap = [
    { url: site.url, lastModified: latest, changeFrequency: "hourly", priority: 1 },
    { url: `${site.url}/news`, lastModified: latest, changeFrequency: "hourly", priority: 0.9 },
    { url: `${site.url}/conditions`, lastModified: latest, changeFrequency: "hourly", priority: 0.9 },
    { url: `${site.url}/is-i-80-closed`, lastModified: latest, changeFrequency: "always", priority: 0.9 },
    ...stretches.map(({ place }) => ({
      url: `${site.url}/conditions/${place.slug}`,
      lastModified: latest,
      changeFrequency: "always" as const,
      priority: 0.8,
    })),
    { url: `${site.url}/cameras`, lastModified: camerasAsOf, changeFrequency: "monthly", priority: 0.8 },
    { url: `${site.url}/things-to-do`, lastModified: exitPagesLastModified, changeFrequency: "monthly", priority: 0.8 },
    ...["driving-across-nebraska", "gas", "truck-stops", "hotels", "restaurants"].map((page) => ({
      url: `${site.url}/${page}`,
      lastModified: travelPagesLastModified,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    { url: `${site.url}/exits`, lastModified: exitPagesLastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${site.url}/rest-areas`, lastModified: travelPagesLastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${site.url}/truck-parking`, lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
    { url: `${site.url}/construction`, lastModified: TRAVEL_PAGES_EDITED, changeFrequency: "hourly", priority: 0.8 },
    { url: `${site.url}/demographics`, lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.7 },
    { url: `${site.url}/distances`, lastModified: TRAVEL_PAGES_EDITED, changeFrequency: "monthly", priority: 0.7 },
    { url: `${site.url}/sources`, lastModified: "2026-11-05", changeFrequency: "weekly", priority: 0.8 },
    { url: `${site.url}/cities`, lastModified: latest, changeFrequency: "weekly", priority: 0.8 },
    { url: `${site.url}/topics`, lastModified: latest, changeFrequency: "weekly", priority: 0.7 },
    { url: `${site.url}/about`, lastModified: "2026-11-05", changeFrequency: "monthly", priority: 0.5 },
    { url: `${site.url}/editorial-standards`, lastModified: "2026-11-05", changeFrequency: "monthly", priority: 0.5 },
    { url: `${site.url}/corrections`, lastModified: "2026-11-05", changeFrequency: "monthly", priority: 0.5 },
    { url: `${site.url}/image-credits`, lastModified: "2026-11-05", changeFrequency: "monthly", priority: 0.4 },
    { url: `${site.url}/contact`, lastModified: "2026-11-05", changeFrequency: "monthly", priority: 0.4 },
    { url: `${site.url}/advertise`, lastModified: "2026-11-06", changeFrequency: "monthly", priority: 0.4 },
    { url: `${site.url}/privacy`, lastModified: "2026-11-05", changeFrequency: "yearly", priority: 0.3 },
    { url: `${site.url}/terms`, lastModified: "2026-11-05", changeFrequency: "yearly", priority: 0.3 },
  ];

  const pages: MetadataRoute.Sitemap = [
    ...staticPages,
    ...exits.map((row) => ({
      url: `${site.url}/exits/${row.exit}`,
      lastModified: exitPagesLastModified,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...posts.map((post) => ({
      url: `${site.url}/news/${post.slug}`,
      lastModified: post.updated ?? post.date,
      changeFrequency: "daily" as const,
      priority: 0.9,
      ...(post.images.length
        ? { images: post.images.map((image) => absoluteUrl(image.src)) }
        : {}),
    })),
    ...places.map((place) => ({
      url: `${site.url}/cities/${place.slug}`,
      lastModified: latest,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...topics.map((topic) => ({
      url: `${site.url}/topics/${topic.slug}`,
      lastModified: latest,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...authors.map((author) => ({
      url: `${site.url}/authors/${author.slug}`,
      lastModified: "2026-11-05",
      changeFrequency: "monthly" as const,
      priority: 0.4,
    })),
  ];

  return pages.map((page) => ({ ...page, lastModified: sinceMove(String(page.lastModified)) }));
}
