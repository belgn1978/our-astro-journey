# Astro migration progress

Updated: 30 November 2026 — `astro-final-phase` continuation

## Current safety boundary

- Work is isolated on `astro-final-phase`; the live site, `main`, production Pages deployment, custom-domain setting, DNS, IONOS and Content Control have not been changed.
- Production remains the existing site at `https://ourastrojourney.co.uk/`. No production deployment is authorized.
- Content Control is campaign tracking only. Content publishing compatibility is not part of the acceptance criteria.

## Architecture work completed in this continuation

- Replaced the source-HTML extraction script with Astro's native Markdown glob content loader.
- Removed the catch-all `[...slug].astro` route. The build generates 34 explicit Astro route components from validated collection entries; the two review-directory `index.html` compatibility aliases are copied as static files because Astro normalizes those route names.
- Added typed editorial fields and a reusable editorial layout for articles, reviews and observatory interviews. The DRACO and Seestar S30 Plus review headline and standfirst now live in frontmatter and render through the reusable review template. A section-page template supports native Astro page headings for tools, guides, galleries and information pages.
- Kept the existing typed navigation, footer, metadata and base layout components. New collection entries can omit legacy header/footer fragments and use the common Astro shell.
- Added [ASTRO_CONTENT_AUTHORING.md](ASTRO_CONTENT_AUTHORING.md) with a concise template for future articles, reviews and interviews.
- Removed the isolated Content Control HTML-sync test from the workflow and repository. The campaign tracking service itself remains untouched.

## Local verification for this continuation

Passed after native collection and route changes:

- `npm run build`: 34 Astro routes built, plus the two static review-index aliases, yielding all 36 public HTML documents.
- `npm run content:check`: 34 explicit routes verified against the collection.
- `python3 tests/astro-content-parity.py dist`: all 36 pages match source for titles, metadata, headings, links, images/alt text, scripts, JSON-LD and body attributes.
- `python3 tests/seo-validation.py dist`: 36 HTML pages, 189 sitemap URLs and 27 JSON-LD blocks; zero errors and warnings.
- Astro component contract, Hubble regression and protected-server byte-range tests passed.
- Optimized-image comparisons against the pre-optimization commit passed quality thresholds. Logo: 43.65 dB PSNR / 0.9992 SSIM. Homepage AVIF: 38.40–38.85 dB / 0.9606–0.9733 SSIM. DWARF Mini derivatives: 42.78–43.28 dB / 0.9994–0.9995 SSIM. Seestar S30 Plus derivatives: 37.50–40.36 dB / 0.9964–0.9982 SSIM. Photo thresholds are 35 dB and 0.95 SSIM.

These are targeted local checks, not the final release verification. Local Chromium/Playwright remains unavailable in this workspace; the final browser suite must run in GitHub Actions.

## Final verification still required

A single full Actions run on the completed candidate is configured to perform:

- Chromium and WebKit route/layout checks, tool interaction fixtures, Hubble regression, analytics/cookie/affiliate tests, and explicit assertions that no analytics request or GA configuration occurs before consent.
- Accessibility comparison, representative mobile/desktop screenshot regression, image-quality checks and three-run Lighthouse comparisons.
- Controlled Lighthouse comparisons across the pre-image-optimization snapshot, current source HTML, Astro build and live production. The same local static server is used for the first three variants. The report records transfer sizes, the LCP element and Lighthouse breakdown details to identify the homepage bottleneck.
- Protected preview preparation and tunnel checks, including unauthenticated 401, authenticated content, noindex/no-store headers, and analytics/tracked-outbound-action removal.

The previous verification already covered all 36 public pages, 39 URL variants, Chromium/WebKit, the astronomy tool smoke checks, accessibility parity and representative visual comparisons. Those results remain useful history, but this continuation changes route and editorial rendering, so the final candidate must receive a fresh comprehensive run.

## Deployment and rollback readiness

- The manual GitHub Pages deployment workflow is guarded by an explicit boolean confirmation that defaults to false and checks a release commit SHA. It preserves `CNAME`, robots policy and analytics for a production build. It has not been run.
- The rollback helper restores the tracked production snapshot at `1adff0e233cde9a27018bd8a84d9f959af378539` into an isolated Pages tree. The earlier isolated restore check passed SEO validation and HTTP checks for the homepage, review routes, CSS and CNAME.
- The deployment workflow must not be run until Matt explicitly approves the exact release candidate. DNS, IONOS and production Pages settings remain untouched.

## Protected preview access

The prior preview's encrypted credential could not be decrypted with workspace credentials. This continuation replaces only the preview encryption public key on the migration branch; its private half is retained outside the repository and is not written to artifacts or workflow logs. The fresh Actions run is configured to publish only the encrypted credential artifact and a separate preview URL artifact. The decrypted temporary password can then be shared privately with Matt; no plaintext credential is required in a repository file, artifact, workflow log or Actions summary.

The previous HTTP 403 came from this review environment's request to the Cloudflare tunnel. Actions-side checks had reached the protected server and observed 401 without authentication and 200 with authentication. That evidence points to an egress/browser restriction affecting this workspace, not an open-access or access-denial policy for normal visitors. The new run will repeat standard unauthenticated/authenticated checks from the tunnel runner; Android access remains to be confirmed by the user after the fresh URL is issued.
