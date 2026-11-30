# Astro migration progress

Updated: 30 November 2026

## Safety boundary

- All work remains on `astro-migration`. Production `main`, the GitHub Pages production deployment, DNS, IONOS and live Content Control have not been changed.
- The migration branch is required by CI to contain the current `main` commit. The last verified source comparison matched all 36 current public HTML pages.
- No production deployment is authorized. The production build artifact is stored separately from the sanitized staging artifact.

## Inventory and current site model

- The original 38 `.html` files reconcile to 36 public routes plus two prototype fragments (`home-rest.html` and `dvo-main.html`). All 36 public routes are generated at their existing URLs, including `.html` paths and both review index paths. The 189 sitemap URLs, media, downloadable files, `robots.txt` and `CNAME` are copied into the build.
- The collections cover pages, articles, review listings, tools, guides, galleries and legal pages. Source HTML is still the publishing input so the existing Content Control style publisher can update content without changing its workflow.
- The migration now converts page content to Astro's `render(entry)` / `<Content />` path. Navigation, mobile menu, skip link/banner, footer and metadata are represented as typed collection data and rendered by Astro components. The extractor no longer stores the shared header/footer as raw HTML fragments. Page-specific source content, scripts and head extras are retained.
- The previous Astro build already preserved titles, metadata, canonical/resource links, structured data, heading structure, image sources/alt text, scripts and body attributes. The updated CI parity check will verify these again after component conversion.

## Latest completed GitHub Actions verification

Run 46404355559, commit `4008f62cc03512f9568115b825f02835c8379041`:
https://github.com/belgn1978/our-astro-journey/actions/runs/46404355559

Verified successfully:

- Astro static build, the 36-page inventory, content-sync fixture, collection freshness check, source/Astro parity and current-live/source parity.
- SEO checks on source and build: 36 HTML pages, 189 sitemap URLs, 27 JSON-LD blocks, 91 image-alt checks, no validation errors or warnings.
- Chromium and WebKit sweeps across 39 URL variants at mobile, tablet and desktop sizes.
- Functional checks for ISS lookup/live-position, weather, Dark Skies filtering/map, target search/details/FOV and calendar navigation, using deterministic API fixtures.
- Cookie consent, analytics single-loader/event checks, affiliate tracking and QR event checks in the isolated test site.
- Hubble/FITS regression check.
- Axe comparison over 39 route variants at mobile and desktop: source and Astro each had 3 mobile and 2 desktop findings; no new Astro-only findings.
- Three-run Lighthouse medians for five mobile pages and the desktop homepage. The source-to-Astro performance scores were home 69→68, DVO 72→72, ISS planner 89→90, affiliate links 90→89, DWARF Mini review 87→85; desktop home 91→92. Accessibility scored 100 in every comparison. These results do not demonstrate a broad migration speed improvement.
- Protected preview preparation for 36 pages: noindex/noarchive directives, disallow-all robots policy, no Analytics loader and no tracked outbound actions. The preview server verified unauthenticated 401, authenticated 200 and noindex/no-store headers.

The Lighthouse source/Astro hosts use the same local server, without compression or caching. The much higher production scores include different hosting and delivery conditions, so they are not treated as an Astro gain. The local DWARF Mini review transferred about 15.9 MB from the source and 15.7 MB from Astro, versus about 1.5 MB in the production audit. The existing comparison did not expose enough request-level detail to identify why those totals differ. The next run adds top-resource and image/cache-audit diagnostics and blocks Analytics endpoints during all Lighthouse runs. No image-quality tradeoff or performance gain is claimed until those findings are reviewed.

## Content Control and protected preview

- The isolated content-sync fixture edits a temporary HTML source, builds it through the extractor and confirms the change appears in generated output, then restores the source. It passed in the latest run.
- No dashboard code, login/session correction, campaigns, MariaDB, PHP endpoint, server, secret or deployment workflow was changed. This verifies the website publishing input contract, not an end-to-end authenticated Content Control session.
- The latest phone preview required HTTP Basic Auth and returned noindex headers. Its access credential is encrypted with a public key whose matching private key was in an earlier, now unavailable execution workspace, so that particular temporary URL cannot be handed over. The next migration run rotates the staging public key; the matching private key remains outside the repository for credential recovery. Do not share a preview URL until its credential has been recovered and the external 401/authorized 200 checks are confirmed.

## Open verification gates

- Run CI against the structured Astro components and content renderer. Fix any build, parity, browser, accessibility or tool regressions it finds.
- Retrieve the new sanitized build and encrypted staging credential, decrypt it in the isolated execution workspace, and verify the new preview URL from both unauthenticated and authenticated requests before sharing it for Android review.
- Inspect Lighthouse request-level diagnostics and actual production response headers; then make only evidence-based image, caching or rendering changes. Preserve full-resolution astrophotography source files and avoid reducing image detail.
- Complete broader download/external-link review and verify the isolated publisher contract against available Content Control publishing documentation. The live dashboard remains out of scope.
- Record final testing, cost and rollback evidence. Production backup/deployment/rollback steps remain unverified; deployment is prohibited until staging review and explicit approval.

## SEO baselines and deployment boundary

- Keep `docs/seo-improvement-baseline-2026-11-29.md`, `docs/affiliate-seo-baseline-2026-11-29.md` and their scheduled 14/28-day comparison work unchanged. Migration checks should be evaluated separately from those post-publication baselines.
- The unmodified production build is uploaded as `astro-production-build`; the temporary preview is built from a separate sanitized copy. No DNS, Pages setting, production workflow, branch, IONOS file, database or Content Control system is altered.
- The current tunnel expires when its Actions job ends. A production snapshot, tested deployment procedure and rollback procedure must be documented and verified before production approval is requested.
