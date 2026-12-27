# Google News, Publisher Center and Discover

Status as of **2026-11-12**. This page is the runbook for the one part of news
distribution that needs a human Google account. Everything on the code side is
done and checked by `npm run news:check`.

Nothing here has been submitted. Do not describe the site as "approved for
Google News" anywhere until a human has completed the steps below and Google has
actually accepted the publication.

## Current blockers

| # | Blocker | Where | Fix |
| --- | --- | --- | --- |
| 1 | `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` is unset, so the verification `<meta>` tag is not emitted and Search Console (and therefore Publisher Center) cannot verify the site | `app/layout.tsx` reads the value; `.env.example` documents it; Vercel env still empty | Add the Search Console token in Vercel → Settings → Environment Variables, redeploy, verify the property |
| 2 | Contact addresses use `i80things.com`, which has no MX records yet | `lib/site.ts` (`site.email` default `hello@i80things.com`), `/contact` | Set `NEXT_PUBLIC_CONTACT_EMAIL` to a mailbox that actually receives mail before submitting for review |
| 3 | The desk has not published in the last 48 hours, so `/news-sitemap.xml` is empty **right now** | `content/posts/` — newest story is dated 2026-11-07 09:00 CT | Publish a story. The sitemap is generated, not hand-edited |

`npm run news:check -- --url https://i80things.vercel.app/news-sitemap.xml`
currently returns `PASS WITH WARNINGS (0 errors, 1 warning)` and the warning is
`empty-sitemap`. That is expected while blocker 3 is open.

## Prerequisites that already exist in this repo

Anyone checking the site for News — a policy reviewer, a Search Console
specialist or a reader — looks for the same things: who publishes this, how it
is funded, how to reach a human and how mistakes are fixed. All of it is already
built.

| Requirement | Route | Source |
| --- | --- | --- |
| About / masthead / funding | `/about` | `app/about/page.tsx` |
| Editorial standards, sourcing, scanner policy, image credits | `/editorial-standards` | `app/editorial-standards/page.tsx` |
| Contact and tips | `/contact` | `app/contact/page.tsx` |
| Corrections policy and public log | `/corrections` | `app/corrections/page.tsx`, `data/corrections.ts` |
| Privacy policy | `/privacy` | `app/privacy/page.tsx` |
| Terms | `/terms` | `app/terms/page.tsx` |
| Named authors with bios and roles | `/authors/[slug]` | `app/authors/[slug]/page.tsx`, `data/authors.ts` |
| Dateline: publish time with timezone, byline, city, mile marker | every `/news/[slug]` | `app/news/[slug]/page.tsx` (uses `formatDateTime`, `America/Chicago`) |
| `NewsArticle` structured data with publisher policies | every `/news/[slug]` | `app/news/[slug]/page.tsx` |
| RSS feed | `/feed.xml` | `app/feed.xml/route.ts` |
| Sitemaps, both declared in `robots.txt` | `/sitemap.xml`, `/news-sitemap.xml` | `app/sitemap.ts`, `app/news-sitemap.xml/route.ts`, `app/robots.ts` |
| Large image previews for Discover | all pages | `app/layout.tsx` (`max-image-preview: large`) |
| 1200 px-wide social/article images | `/api/og`, story images | `app/api/og/route.tsx` (1200×675) |

The weak spot is not plumbing. It is that a meaningful share of the desk output
is rewritten from official releases and 511 feeds. See "Honest expectations".

## Five-minute submission runbook

Do these in order, signed in as the same Google account that will own the
Search Console property. If `i80things.com` is live by then, do the domain
migration first — see `docs/SEO.md` §1 — because you cannot cleanly move a
verified property later.

1. **Set the verification token** in Vercel: `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`
   (and `NEXT_PUBLIC_BING_SITE_VERIFICATION` while you are there), redeploy.
2. **Search Console** → Add property → Domain property for the live host →
   verify (DNS TXT is the durable method; the meta tag is the fallback).
3. **Search Console → Sitemaps** → submit `sitemap.xml`, then `news-sitemap.xml`.
4. **Publisher Center** → add the publication (steps below).
5. **Publisher Center → Publication settings → Verify in Search Console.**
6. **Publisher Center → Review → Publish.**
7. Run `npm run news:check -- --url <live sitemap>` and paste the result into the
   tracking issue / `docs/LAUNCH-STATUS.md`.

## Publisher Center, step by step

Current UI (November 2026). Labels drift; if a label is missing, look for the
closest equivalent rather than skipping the step.

### 1. Create the publication

1. Go to <https://publishercenter.google.com/> and sign in with the Google
   account that owns the Search Console property. Using a different account is
   the single most common verification failure.
2. **More options → Add another publication** (on a fresh account this is the
   **Add publication** button). Enter the live URL: `https://i80things.vercel.app`
   today, `https://i80things.com` after the migration.
3. Fill in:
   - **Publication name:** `I-80 Things`. This name is internal to Publisher
     Center; the name shown in Google News and the News tab comes from the site
     name / structured data, so keep `lib/brand.mjs` and `site.name` as the
     single source of truth.
   - **Location:** United States. Tick the certification that the publication is
     principally and permanently located there.
4. **Add publication.**

One publication per website property. Do not create a second publication for a
subfolder, and do not point this one at `i80things.vercel.app` if the custom
domain is about to launch.

### 2. Verify ownership

1. **Publication settings → Primary website property → Verify in Search Console.**
   The button only appears after the URL is added.
2. It succeeds only if the property is already verified in Search Console with
   the same account. Verification depends on `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`
   (or the DNS TXT record); that env var is currently unset — see blocker 1.
3. Confirm the property reads **Verified** in Publication settings.

Verification is per property. Moving to `i80things.com` means re-verifying and
updating this field, not just redeploying.

### 3. Fill in publication settings

| Field | Value for this site |
| --- | --- |
| Primary language | English (United States) |
| Website property | `https://i80things.vercel.app` now, `https://i80things.com` after migration |
| Technical contact | a mailbox that receives mail (`NEXT_PUBLIC_CONTACT_EMAIL`) |
| Product / news contact | same, or `grant@` once the domain has MX records |
| Square logo | `/brand/logo.png` is exactly 512×512, the minimum; export a 1024×1024 PNG before submitting |
| Rectangular logo | optional; max 10:1 ratio, use `/brand/og-default.jpg` or skip |
| Category | News (closest to "local / regional news") |
| Countries | United States |
| Products | Google News and Search |

Then **Google News → sections**: add web-location sections that point at real
indexable pages, for example:

- `Latest` → `https://<host>/news`
- `Road conditions` → `https://<host>/conditions`
- `Corridor towns` → `https://<host>/cities`
- `Construction` → `https://<host>/construction`

Sections are the publication page in Google News. Empty or noindex URLs will
make the publication look broken, so use the four above and nothing else.

### 4. Submit the news sitemap

- **Search Console → Sitemaps** is what Google actually crawls. Add
  `sitemap.xml` and `news-sitemap.xml` (relative to the verified property).
- If the Publisher Center build still exposes **Google News → Settings →
  Sitemaps**, add the full `https://<host>/news-sitemap.xml` there as well.
  Some builds have removed that field; its absence is not a blocker.
- `robots.txt` already declares both sitemaps (`app/robots.ts`), and
  `/news-sitemap.xml` is not blocked for any crawler, including `Googlebot-News`.

### 5. Review and publish

**Review → fill in the responsible person → Publish.** This submits the
publication setup for review. Track the outcome in `docs/LAUNCH-STATUS.md`; do
not assume acceptance, and do not announce it before Google shows the
publication as live.

## Google News vs Discover

They are different products with different gates. Conflating them is how
publishers waste a month.

| | Google News | Google Discover |
| --- | --- | --- |
| Application | No application form; Google crawls and considers eligible content automatically. Publisher Center manages branding, sections, contacts and (optionally) Showcase/Reader Revenue | None at all |
| What you control | Publication identity, logo, categories, sections, contact details | Nothing directly; you influence it with content and page quality |
| Main requirements | News content policies, transparent ownership/contact, original reporting, crawlable articles, news sitemap | Freshness, page experience (Core Web Vitals), large images (≥1200 px wide), `max-image-preview:large`, original value, clear authorship |
| Feed to maintain | `/news-sitemap.xml`, `/feed.xml` | `/sitemap.xml`, normal crawl |
| Failure mode | Content is aggregated, thin or opaque → not surfaced / removed | Template pages, small images, slow mobile pages → no impressions |
| Measurement | Search Console → **Google News performance report** | Search Console → Discover report |

Discover has no submission step and no approval. If a story earns Discover
traffic it is because it was fresh, useful, well-imaged and fast — not because
anything was filed.

## Honest expectations

- **Publisher Center is not an approval gate in the 2019 sense.** Google's
  current documentation says publishers are automatically considered for News
  and the News tab, and that there is "no application needed". What gets
  reviewed is the publication setup, and eligibility still depends on the
  [Google News content policies](https://support.google.com/news/publisher-center/answer/6204050).
  Older guides that describe "apply and wait for approval" are out of date.
- **You can still be rejected or removed.** The setup review can come back with
  questions or a refusal, and content can be dropped from News later. There is
  no support channel that guarantees reinstatement.
- **Aggregation and rewriting are the most common failure.** A site that only
  restates NDOT releases, 511 alerts and other outlets' stories has no original
  value to rank. The exit table, rest-area inventory, truck-parking data,
  demographics and distances pages are the strongest assets here; the daily
  rewrite pieces are the weakest. More original reporting per corridor town is
  the fix, not more volume.
- **The 48-hour window is real.** The news sitemap only lists articles from the
  last two days. If the desk goes quiet, the file goes empty and Search Console
  reports an **Empty Sitemap** warning. Google documents this as harmless — it
  is a heartbeat signal, not an error. A publishing gap is the actual problem.
- **Timing is unknown.** Review can take days or weeks, and Google does not
  promise a response. Keep publishing while you wait.
- **Nobody can promise News or Discover traffic.** This repo can only guarantee
  that the sitemap, structured data, feeds and policies are correct.

## The news sitemap and its checker

`/news-sitemap.xml` is generated by `app/news-sitemap.xml/route.ts` on every
request (5-minute cache, `revalidate = 300`). It reads `content/posts/`, drops
drafts, keeps stories newer than 48 hours, and emits at most 1,000 entries
(Google's per-file limit).

Check it with:

```bash
npm run news:check
# against production
npm run news:check -- --url https://i80things.vercel.app/news-sitemap.xml
# expected origin is read from NEXT_PUBLIC_SITE_URL (.env.local then .env),
# falling back to https://i80things.vercel.app; override with --site
```

`scripts/news-sitemap-check.mjs` is dependency-free and safe for CI. It exits
`1` on errors and `0` otherwise (warnings allowed). What it verifies:

| Rule | Severity |
| --- | --- |
| HTTP 200, non-empty XML body, `application/xml` | error / warning |
| `<urlset>` with sitemap + news namespaces; image namespace when image tags exist | error |
| ≤ 1,000 `<url>` entries | error |
| Absolute `https` `<loc>`, no duplicates, origin matches the expected site | error |
| `<news:news>` present, one per URL | error |
| `<news:name>` non-empty and identical across entries | error |
| `<news:language>` a two- or three-letter ISO 639 code (`en`, not `en-US`) | error |
| `<news:title>` present and non-empty | error |
| `<news:publication_date>` ISO 8601 with timezone, not in the future, within 48 h | error |
| Absolute `https` `<image:loc>` when images are present | error |
| Empty sitemap (no story in 48 h) | warning + `fix: publish a story` |
| URL outside `/news/…`, no images, date-only publication date | warning |

Sample output when the desk is current (numbers are illustrative):

```
News sitemap check
  url        https://i80things.vercel.app/news-sitemap.xml
  expected   https://i80things.vercel.app
  status     200 in 210 ms
  type       application/xml; charset=utf-8
  bytes      1820

Content
  urls       2
  images     2
  publication I-80 Things
  language   en
  newest     2026-11-12T15:15:00Z (3.0 h ago)
  oldest     2026-11-11T22:15:00Z (20.0 h ago)

Issues
  none

Result: PASS (0 errors, 0 warnings)
```

## Monthly maintenance checklist

Do this on the first weekday of the month. Nothing in the sitemap or feeds is
ever hand-edited — if a value is wrong, fix the generator or the frontmatter.

- [ ] `npm run news:check -- --url <production sitemap>` → must print `PASS`
      (an `empty-sitemap` warning means the desk has been quiet; publish).
- [ ] `npm run validate && npm run factcheck` locally.
- [ ] Search Console → Sitemaps: both files read **Success**, no new errors.
- [ ] Search Console → **Google News performance report**: is there any
      eligible content at all? If it is empty for two months, the problem is
      content, not configuration.
- [ ] Search Console → Page indexing: 404s and "Crawled – currently not indexed"
      on `/news/*` are the early warning for thin stories.
- [ ] Search Console → Manual actions and Security issues: must be empty.
- [ ] Publisher Center → Publication settings: property still **Verified**.
      (Domain migrations break this; re-verify after any host change.)
- [ ] Publisher Center → Google News: sections still resolve, logo still loads.
- [ ] Rich Results Test on the newest story: `NewsArticle` valid.
- [ ] Confirm the desk published at least one story in the last 7 days. A news
      sitemap with nothing in it is a symptom, not a task.

After a domain migration, add: update the primary website property in Publisher
Center, re-verify, resubmit both sitemaps, run Search Console **Change of
Address**, and update `NEXT_PUBLIC_SITE_URL` before redeploying.

## Reference links

- News sitemap spec: <https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap>
- Publisher Center: <https://publishercenter.google.com/>
- Publisher Center initial setup: <https://support.google.com/news/publisher-center/answer/10598560>
- Publisher Center overview: <https://support.google.com/news/publisher-center/answer/9606538>
- News content policies: <https://support.google.com/news/publisher-center/answer/6204050>
- News across Google (eligibility, no application): <https://support.google.com/news/publisher-center/answer/9607025>
- Google News performance report: <https://support.google.com/webmasters/answer/10083653>
- Discover eligibility: <https://developers.google.com/search/docs/appearance/google-discover>
