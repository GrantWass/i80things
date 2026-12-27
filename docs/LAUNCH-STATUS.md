# Launch status

**Live:** https://www.i80things.com (moved from `i80things.vercel.app` on December 26, 2026; the old address and bare domain redirect here)
**Repo:** https://github.com/GrantWass/i80things
**Verified:** November 5, 2026 · **Updated:** December 27, 2026

> **December 27 status:** 57 stories and 197 sitemap URLs, including the new search pages and 79 exit pages. Search Console is verified for the `www` property and both sitemaps read with no errors, but that property is new and holds no history yet — share the old property with the service account to see historical queries. URL Inspection on Dec 27: 85 of 197 URLs indexed, 50 discovered-not-indexed, 47 not yet known to Google, 15 still canonicalised to `i80things.vercel.app`. Email still has no MX record; Publisher Center and AdSense are still open.

**Distribution status:** [PUBLICITY.md](./PUBLICITY.md) · [playbook](./DISTRIBUTION.md)

## Live now

- 57 corridor stories, including the 511 guide, mile-marker reference, winter-driving guide, service-gap guide, scanner explainer, city stories and daily pipeline stories.
- `/conditions` — a five-minute-cached corridor status page combining Nebraska 511 closures/construction with point-based NWS alerts for every town.
- 81-source directory at `/sources`, with search, category filters, copyable RSS/API URLs, one human-only scanner directory link and live feed-health status from `data/source-health.json`.
- Public trust pages at `/corrections` and `/image-credits`.
- Public JSON APIs: `/api/posts`, `/api/sources`, `/api/alerts`.
- City hubs, topic hubs, author pages, RSS, sitemaps, Google News sitemap, `llms.txt`, `llms-full.txt`, `ads.txt`.
- Generated 1200×675 OG images and 1080×1350 Instagram JPEGs per selected gallery image. Real photos are used full-bleed, with a corner brand watermark; captions use a "link in bio" CTA, no QR codes.
- Story galleries: click-to-expand lightbox, thumbnails, captions/credits, photo-count badges and an `npm run images:audit` check.
- AdSense-ready slots, privacy notice, editorial standards, corrections policy.
- Daily agent: the `i80-daily` OpenCode agent on DeepSeek V4.1 Flash, a 5:30 a.m. Central macOS scheduler, and `npm run daily`.
- Cookieless Vercel Analytics + Speed Insights, custom events for search and outbound actions; responsive `next/image` delivery for story photos.
- Full-content RSS, site search, corridor map and NWS point forecasts on town hubs.
- Daily agent tooling: `npm run log`, `npm run sources`, `npm run new`, `npm run validate`, `npm run social`.
- Password-protected admin UI for stories, sources, image uploads and the Instagram kit (needs env vars below).
- GitHub → Vercel auto-deploy on every push to `main`.

## Needs your action

| Item | Why | Where |
| --- | --- | --- |
| Set up email | The site shows `hello@i80things.com`, but the domain has no mail yet. | Squarespace → Domains → Email. |
| Set `ADMIN_PASSWORD` | Enables `/admin`. Without it the page shows "Admin is locked". | Vercel → Settings → Environment Variables. |
| Set `GITHUB_TOKEN` | Lets `/admin` commit stories, sources and images. Fine-grained token, Contents: Read and write. | Vercel env. Keep `GITHUB_REPO=GrantWass/i80things`, `GITHUB_BRANCH=main`. |
| Apply for AdSense | Revenue. Needs the site live, 15–20 substantial stories (we have 22), legal pages and a custom domain. | https://www.google.com/adsense/ |
| Set AdSense IDs | `NEXT_PUBLIC_ADSENSE_CLIENT`, `ADSENSE_PUB_ID`, three slot IDs. | Vercel env. `/ads.txt` updates automatically. |
| Set up Google CMP | Required for personalized ads in EEA/UK. | AdSense → Privacy & messaging. |
| Publisher Center | News branding. Search Console is done. | publishercenter.google.com. |
| Instagram Business + API | Optional. Manual kit works without it. Needs Business account, linked Facebook Page, `instagram_content_publish`, long-lived token. | Meta for Developers. |

## First post-launch checks

```bash
curl https://www.i80things.com/api/posts?limit=5
curl https://www.i80things.com/api/sources?recommended=true
curl https://www.i80things.com/api/alerts
curl https://www.i80things.com/api/conditions
curl https://www.i80things.com/api/health
curl -I https://www.i80things.com/api/social/how-to-read-nebraska-511
```

- Create the Publisher Center publication and verify ownership.
- Test `/admin` after setting the password and GitHub token: publish a draft, confirm Vercel rebuilds, delete the test post.
- Post the first Instagram story using the admin **Instagram kit**.
- Apply to AdSense after 2–3 more original stories.

## Deliberate limits

- Nebraska 511 has no supported public incident/camera API. We link and describe; we do not scrape camera images.
- Broadcastify requires a free account for live listening. Archives and the Calls API are paid.
- NSP and NDOT newsrooms do not publish RSS. `npm run sources` now pulls the NSP HTML list and NDOT's public JSON endpoint.
- Omaha PD, Lincoln PD and Council Bluffs PD block automated requests; open them in a browser.
- We do not auto-publish from scanners. Every scanner tip requires agency confirmation.
