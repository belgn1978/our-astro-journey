# Astro migration progress

Updated: 30 November 2026 (after Actions run 46420585482)

## Safety boundary

- All work remains on `astro-migration`. Production `main`, the GitHub Pages production deployment, DNS, IONOS and live Content Control have not been changed.
- The migration branch is required by CI to contain the current `main` commit. The last verified source comparison matched all 36 current public HTML pages.
- No production deployment is authorized. The production build artifact is stored separately from the sanitized staging artifact.

## Inventory and current site model

- The original 38 `.html` files reconcile to 36 public routes plus two prototype fragments (`home-rest.html` and `dvo-main.html`). All 36 public routes are generated at their existing URLs, including `.html` paths and both review index paths. The 189 sitemap URLs, media, downloadable files, `robots.txt` and `CNAME` are copied into the build.
- The collections cover pages, articles, review listings, tools, guides, galleries and legal pages. Source HTML is still the publishing input so the existing Content Control style publisher can update content without changing its workflow.
- The migration now converts page content to Astro's `render(entry)` / `<Content />` path. Navigation, mobile menu, skip link/banner, footer and metadata are represented as typed collection data and rendered by Astro components. The extractor no longer stores the shared header/footer as raw HTML fragments. Page-specific source content, scripts and head extras are retained.
- The latest CI parity check passed after component conversion: titles, meta attributes, headings, links, images/alt text, scripts, JSON-LD and body attributes match for all 36 source pages. Live production/source parity also passed for the same 36 routes.

## Latest completed GitHub Actions verification

Run 46413145025, commit `4f331b6badc87ecb3141d65527c41750e8a39b9a`:
https://github.com/belgn1978/our-astro-journey/actions/runs/46413145025

The verification job passed, including the genuine Astro content renderer/components, 36-page production comparison, test publishing fixture, Chromium/WebKit checks, interactive tools, consent/tracking, axe comparison, controlled Lighthouse runs and generation of separate production and sanitized preview artifacts.

Verified successfully:

- Astro static build, the 36-page inventory, content-sync fixture, collection freshness check, source/Astro parity and current-live/source parity.
- SEO checks on source and build: 36 HTML pages, 189 sitemap URLs, 27 JSON-LD blocks, 91 image-alt checks, no validation errors or warnings.
- Chromium and WebKit sweeps across 39 URL variants at mobile, tablet and desktop sizes.
- Functional checks for ISS lookup/live-position, weather, Dark Skies filtering/map, target search/details/FOV and calendar navigation, using deterministic API fixtures.
- Cookie consent, analytics single-loader/event checks, affiliate tracking and QR event checks in the isolated test site.
- Hubble/FITS regression check.
- Axe comparison over 39 route variants at mobile and desktop: source and Astro each had 3 mobile and 2 desktop findings; no new Astro-only findings.
- Three-run Lighthouse medians: source/Astro mobile scores were home 69/68 (LCP 10.36/10.36 s), DVO 71/71 (7.65/7.65 s), ISS 90/90 (2.88/2.88 s), affiliate 90/90 (2.88/2.88 s), and DWARF Mini review 85/83 (3.33/3.48 s); desktop home 92/93 (1.73/1.69 s). Accessibility scored 100 in each measured case. Paired transfer sizes were essentially identical except the review page where Astro was about 19 KB higher. These results do not demonstrate a broad migration speed improvement.
- Protected preview preparation for 36 pages: noindex/noarchive directives, disallow-all robots policy, no Analytics loader and no tracked outbound actions. The preview server verified unauthenticated 401, authenticated 200 and noindex/no-store headers.

The paired source/Astro runs used identical local responses with no compression or caching. Production scores were higher (75 home, 78 DVO, 99 ISS, 99 affiliate, 99 review, 97 desktop home), with lower measured LCP and bytes. That comparison also includes GitHub Pages delivery and CDN differences and is not an Astro gain. Request-level diagnostics identified the local DWARF Mini review video as a 14.1 MB transfer on both local hosts, while the production Lighthouse run transferred only about 1.38 MB total. The source HTML uses `preload="metadata"`; the Python static test/preview server did not honor byte-range requests, so a metadata read downloaded the full video. This is a test-server fidelity issue rather than a demonstrated Astro regression. A follow-up change adds protected-server Range support, an isolated test for 206/416 behavior, and a read-only production Range probe before the next comparison. Analytics endpoints were blocked in every Lighthouse run. Large shared assets include the 585 KB homepage hero, 304 KB logo and 107 KB stylesheet. Lighthouse did not produce optimization audit findings for the selected image, cache, responsive-image or render-blocking checks. No Astro speed gain or image-quality tradeoff is claimed.

## Content Control and protected preview

- The isolated content-sync fixture edits a temporary HTML source, builds it through the extractor and confirms the change appears in generated output, then restores the source. It passed in the latest run.
- No dashboard code, login/session correction, campaigns, MariaDB, PHP endpoint, server, secret or deployment workflow was changed. This verifies the website publishing input contract, not an end-to-end authenticated Content Control session.
- Run 46413145025 produced a new protected phone-preview tunnel and an encrypted credential artifact using the current public key. GitHub Actions' local tunnel check passed before publishing. The preview artifact is noindex, analytics-free, and removes tracked outbound actions.
- The external cloud-browser request to the former tunnel was blocked, so it could not be used to verify the content. The range test exposed the more important issue: `NoIndexHandler` subclassed `SimpleHTTPRequestHandler` without forwarding the configured directory, so the tunnel served the Actions working directory rather than `preview-artifact/dist`. That preview was not fit for user review. The handler now explicitly binds to the requested directory; the isolated test verifies that the page returned at `/` is from the configured preview folder, and CI also compares the tunneled root response byte-for-byte to the sanitized build's `index.html`.
- The fixture verifies source-HTML synchronization but not an authenticated end-to-end Content Control session. The live Content Control dashboard and its infrastructure remain unchanged.

## Open verification gates

- Add a rendered screenshot comparison between repository source, Astro output and current production on representative routes and mobile/desktop sizes; inspect flagged captures before interpreting visual changes.
- Obtain the current GitHub Pages configuration through a read-only workflow token query. No Pages settings or production workflow will be changed.
- Android access to the protected Cloudflare preview has not been independently confirmed here: the Actions tunnel passed authenticated/noindex checks, while this environment's outbound request to Cloudflare returns HTTP 403. Confirm the preview endpoint externally before presenting it for review; if phone access fails, use another protected staging channel.
- Content Control compatibility is verified with an isolated temporary HTML edit/build fixture. Authenticated dashboard-to-publish end-to-end testing is not available without accessing the live dashboard, which remains untouched.
- Deployment rollback is documented but untested. The exact deployed Pages artifact/configuration is not yet captured; current production main at `1adff0e233cde9a27018bd8a84d9f959af378539` is a recoverable source snapshot, not proof of the deployed artifact.
- Do not request production approval until these checks, full deployment readiness documentation and a reachable protected staging preview are complete.

## SEO baselines and deployment boundary

- Keep `docs/seo-improvement-baseline-2026-11-29.md`, `docs/affiliate-seo-baseline-2026-11-29.md` and their scheduled 14/28-day comparison work unchanged. Migration checks should be evaluated separately from those post-publication baselines.
- The unmodified production build is uploaded as `astro-production-build`; the temporary preview is built from a separate sanitized copy. No DNS, Pages setting, production workflow, branch, IONOS file, database or Content Control system is altered.
- The current tunnel expires when its Actions job ends. A production snapshot, tested deployment procedure and rollback procedure must be documented and verified before production approval is requested.


## Run 46420585482 follow-up (30 November 2026)

The verification job completed successfully on commit `bfe519261736a66ad51d32a286d294dab6f5114e`: https://github.com/belgn1978/our-astro-journey/actions/runs/46420585482

- The prior run's staging server directory bug is fixed. The phone-preview job compared the authenticated tunnel root response byte-for-byte with the sanitized `index.html`; authentication, noindex and byte-range tests passed.
- The current Lighthouse run used three repeated samples per page/device and a range-aware static server. Local source and Astro had near-identical transfer sizes, confirming the framework conversion does not introduce a meaningful payload increase. The measured mobile scores were home 68/69, DVO 72/71, ISS 90/90, affiliates 90/90 and review 87/89 (source/Astro); paired local LCP values were 9.91/9.91 s, 6.83/7.65 s, 2.88/2.88 s, 2.88/2.88 s and 3.16/3.01 s. All measured accessibility scores were 100. Production mobile scores were higher, but local server/CDN/protocol differences make that an invalid attribution to Astro. No broad performance gain is claimed.
- Both source and Astro still share a 585 KB home hero, 304 KB logo, 108 KB stylesheet and external icon fonts. Lighthouse produced no image-format, responsive-image, caching or render-blocking recommendation for the selected pages. No astrophotography image was degraded for a score.
- The production MP4 correctly returns HTTP 206 for a 1 KB range request; source, Astro and production passed this check. The prior local 14 MB over-read was a test-server issue and is closed.
- The authenticated tunnel passed the Actions-side check but the review environment's request to its Cloudflare host returns HTTP 403. Preview availability from the user's Android network is not yet confirmed, so it remains an approval gate.
- The Content Control compatibility check is an isolated fixture that exercises the existing HTML-to-collection extraction and build. It does not log into the live dashboard or write to production systems.
