# SEO and distribution checklist

The technical foundation is already strong: server-rendered pages, canonicals,
Open Graph/Twitter cards, NewsArticle JSON-LD, breadcrumbs, RSS, sitemap,
news sitemap, `robots.txt`, `llms.txt`, city/topic hubs, author pages and
`max-image-preview:large` for Discover.

The remaining work is mostly **domain, verification, content depth and links**.

## 1. Domain and canonical origin (done)

The site is `https://www.i80things.com`. The bare domain and `i80things.vercel.app`
redirect to it. DNS is at Squarespace.

## 2. Search Console, Bing and Publisher Center

The Google tag is in `app/layout.tsx`; set `NEXT_PUBLIC_BING_SITE_VERIFICATION` for Bing.

Then:

- Google Search Console: done. `crosspost site report --to i80things` shows results.
- Bing Webmaster Tools: verify, submit the same sitemaps, consider IndexNow.
- Google Publisher Center: create the publication, verify ownership, add logo
  and sections. This is separate from Search Console.
- Check the Rich Results Test on one article and one city page.

## 3. Structured data

Current article schema includes `NewsArticle`, `BreadcrumbList`, `Place`,
`ImageObject` with credit/license, `citation` links and a
`NewsMediaOrganization` publisher with editorial/corrections policies.

Still worth adding:

- `sameAs` links for every real social profile.
- A real named editor/publisher as `Person`, not only the desk as an
  organization, where a story has a named byline.
- `dateModified` on every substantive update (already supported from frontmatter).
- `CorrectionComment` or a visible correction note for corrected stories.
- `ImageObject` width/height/caption for every image (now present for stories).

Validate after template changes:

```bash
# Google Rich Results Test or Schema Markup Validator
open https://search.google.com/test/rich-results
open https://validator.schema.org/
```

## 4. Content depth and internal links

The site now has 23 stories and no empty city hubs. That is enough to launch,
not enough to dominate.

Priorities:

- **Corridor data**: the header groups `/exits`, `/rest-areas`,
  `/truck-parking`, `/construction`, `/demographics` and `/distances` under one
  dropdown. The old `/data` hub is gone; `/data` redirects to `/exits`.
- **I-80 exit guide**: `/exits` lists every current interstate exit with mile
  marker, connecting road and nearest corridor town. The exit registry also
  powers the fact-checker's unknown-exit guard. Each exit page lists nearby gas,
  truck stops, food and lodging listed only when OpenStreetMap and Overture
  Maps agree the place is open; refresh them with `npm run exits:services` (needs
  `brew install duckdb`), then `npm run exits:check`.
- **Search pages**: `/is-i-80-closed`, `/conditions/[town]`, `/cameras`, `/gas`,
  `/truck-stops`, `/hotels`, `/restaurants`, `/things-to-do` and
  `/driving-across-nebraska` each answer something people type into Google. `/is-i-80-closed`
  owns "is it closed"; `/conditions` owns crashes, work zones and weather, and links
  to it for closures. Both are cached for five minutes; if a visitor is handed an
  older copy, `components/AutoRefresh.tsx` says so and fetches a new one.
  `/gas`, `/truck-stops`, `/hotels`, `/restaurants` and `/rest-areas` share the "Use my
  location" box (`components/NearbyStops.tsx`, `lib/nearby.ts`); the location stays in
  the browser, so keep it out of analytics and don't prefetch its links. `npm run cameras`
  refreshes the camera list; check `/things-to-do` for closed stops each season.
- **More local reporting per hub**: one story per town is a start; three to five
  original local stories per hub is a real footprint. Do not pad with generic
  copy.
- **Topic clusters**: link every crash story to the crash topic, every closure
  to road conditions, every weather story to the weather topic, and every town
  story to its city hub.
- **Follow-ups and updates**: a corrected or updated story should keep the same
  URL, update `updated`, and add a correction note. Do not create a new URL for
  a routine update.
- **Original data**: the exit table, 511 guide, service-gap guide and scanner
  explainer are stronger than rewritten feeds. Build more assets like these.
- **Avoid thin pages**: `/search` is already `noindex`; keep paginated archive
  pages canonical and avoid indexable empty filter pages.

## 5. On-page details

- Article titles should stay under roughly 60 characters where possible. Use
  `seoTitle` in frontmatter when the H1 should stay longer.
- Deks/descriptions should stay roughly 120–160 characters. Use
  `seoDescription` when the visible dek is longer.
- Keep one H1 per page, descriptive H2s and a clean breadcrumb.
- Use the city name, exit number and mile marker naturally in headlines.
- Add `news_keywords` (already emitted from tags) but do not stuff it.
- Do not reuse the same image across stories; the image audit enforces this.
- Keep image alt text descriptive and captions factual.
- Every story should link to its city hub, its topic hub and at least one
  related story.

## 6. Mobile audit

Reference pages can be checked at phone widths with the local Chrome audit:

```bash
node scripts/mobile-audit.mjs --pages /exits,/rest-areas,/truck-parking,/construction,/demographics,/distances --width 390 --height 844
node scripts/mobile-audit.mjs --pages /exits,/rest-areas,/truck-parking,/construction,/demographics,/distances --width 320 --height 568
```

It writes screenshots and `audit.json` to `/tmp/i80-mobile-audit` (or `--out`).
Check page-level `scrollWidth`, wide tables inside scroll containers, tap
targets under 44px, and the first useful section above the fold.

## 7. Performance and monitoring

- Run Lighthouse or PageSpeed Insights on mobile for the homepage, one article,
  one city hub and `/conditions`.
- Watch Core Web Vitals in Vercel Speed Insights after ads are enabled.
- Keep ad slots height-reserved to protect CLS.
- Add a link checker to `npm test`; the fact-check script already checks source formats,
  but not every outbound URL.
- Add uptime monitoring for `/`, `/conditions`, `/api/health`, `/feed.xml` and
  `/sitemap.xml`.
- Add a weekly check of Search Console queries, indexed pages and 404s.

## 8. Distribution

- Google Discover depends on large images, fresh stories and a clear publisher;
  `max-image-preview:large` is already set.
- Google News depends on Publisher Center, a news sitemap, clear authorship and
  a working contact page. The contact email still needs to be fixed.
- Submit only high-value corridor stories to local groups and Reddit; do not
  mass-post.
- Consider IndexNow for Bing after the domain is stable.

## Quick audit commands

```bash
npm run validate
npm run factcheck
npm run images:audit
npm run build
```

Then check:

```bash
curl -s https://www.i80things.com/robots.txt
curl -s https://www.i80things.com/sitemap.xml | head
curl -s https://www.i80things.com/news-sitemap.xml | head
curl -s https://www.i80things.com/feed.xml | head
```
