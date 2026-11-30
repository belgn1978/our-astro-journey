# Astro migration progress

Updated: 30 November 2026

## Current state

- Work is isolated on `astro-migration`. The migration branch contains production `main` commit `1adff0e233cde9a27018bd8a84d9f959af378539` as an ancestor; the Actions workflow now rejects a build if it falls behind `main`.
- Production, its GitHub Pages deployment, DNS, IONOS configuration and live Content Control have not been modified.
- The original inventory count of 38 `.html` files was reconciled: 36 were public routes; `src/content/home-rest.html` and `src/content/dvo-main.html` were internal fragments from the early prototype, not omitted pages. Those fragments are removed. The complete homepage and DVO interview remain in the public route inventory.
- Full-document passthrough routes were replaced by Astro static routes, a typed content collection with page, article, tool, guide, legal and gallery collections, a shared Astro layout, reusable navigation/footer components, and a `PageMetadata` component which emits title and metadata from typed collection fields. The extractor removes the parsed `<meta>` tag name from its attributes; a regression check rejects stray `meta="true"` attributes in generated HTML. Each page entry is compiled through Astro's Markdown `Content` renderer; the source's rich HTML fragments remain the authored content so page-specific scripts, visual identity and astronomy image detail are retained. The extractor safely removes only inter-block blank lines needed for Markdown's raw-HTML parsing and preserves `<pre>` blocks byte-for-byte.
- The build produces 34 Astro prerendered HTML files plus the two nested review index documents at their existing directory/index paths, for 36 public HTML documents total. All assets, download files, sitemap, production `robots.txt` and `CNAME` are copied into the build.
- The source HTML remains the synchronization input for content entries. Every build refreshes the entries first, so a future Content Control page update that changes a source `.html` file is reflected in the Astro output. No Content Control application or server-side code has been changed.

## Latest remote browser run

- Run 46390369309 passed its Astro build, 36-page parity/SEO checks and content-sync fixture. Its browser step was cancelled at the job limit after a weather fallback visibility assertion failed; the test had also left Chromium open on failure. Run 46403414576 passed the 39-route Chromium and WebKit sweeps at mobile, tablet and desktop widths, then passed the weather fallback check after the CSS correction. Its tool test stopped at a strict-mode locator that matched two Dark Skies result cards after filtering. The latest correction waits for the one-result summary and asserts one visible card. Accessibility, Lighthouse and the protected phone preview have not run successfully yet.

## Verified in the current remote execution workspace

- `npm ci` and `npm run build` pass.
- Source and generated SEO validation each report 36 HTML pages, 189 sitemap URLs, 27 structured-data blocks, 91 image alt-text checks, and zero errors or warnings.
- A page parity check passes across all 36 pages for headings, links, images and alt text, script sources, JSON-LD and body attributes after rendering the collection entries with Astro's `Content` component.
- The live production comparison passed across all 36 public pages against the latest repository snapshot: titles, meta tags, canonical/resource links, anchors, image sources/alt text, scripts and headings matched.
- The existing Hubble/FITS regression test passes.
- `npm audit` reports no known vulnerabilities for the dependency tree at the current lockfile.
- The preview server returns `401` without credentials and `200` with credentials. Both responses include `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store`. Legacy migration preview runs were cancelled; the migration workflow now cancels older in-progress migration runs before testing.
- Browser binary downloads are blocked in this execution workspace (Playwright CDN returned HTTP 403). GitHub Actions installs Chromium and WebKit and runs browser checks at mobile (390px), tablet (768px) and desktop (1365px) viewports. Browser assertions cover tracked partner links and QR events. The currently running remote suite must complete before those checks can be marked verified.

## Next verification gates

- Complete the current GitHub Actions run for all routes in Chromium and WebKit at mobile, tablet and desktop sizes; review its browser errors and screenshots/reports. Exercise ISS lookup/live-position display, weather search, Dark Skies results/filter/map, target search/detail/field-of-view controls, calendar navigation, cookie consent, and tracked affiliate rendering.
- Compare Axe findings from the current source and Astro output across all public routes. Fix migration-only regressions and record pre-existing findings separately.
- Run three-repeat Lighthouse medians for five representative mobile pages (home, observatory interview, DWARF Mini review, affiliate offers and ISS planner) plus desktop homepage, using identical local static-server settings for source versus Astro. Measure production separately and record its GitHub Pages cache/compression headers; the previous one-run local-preview comparison was not equivalent to production hosting.
- Verify QR, affiliate, campaign and Analytics consent behaviour in the protected staging copy. Staging disables Analytics and outbound tracked actions; production output keeps the existing code.
- An isolated source-publishing fixture was exercised: a temporary HTML page edit was picked up by the extractor/build, appeared in generated output, then the source was restored and rebuilt. The repeatable fixture is included in GitHub Actions. A read-only investigation of the separate private Content Control repository found its documented dashboard workflow handles gear discovery and social-post drafts/publishing, not website-page authoring or Astro deployment. The website content synchronization contract is therefore the source HTML-to-Astro extractor fixture; no dashboard, login/session code, campaigns, server, database or deployment workflow has been changed.
- Finish broader external-link, download, responsive, browser-console and security review. Add the production snapshot and rollback checks to the deployment runbook.

## Preview and deployment boundary

GitHub Actions creates a temporary Cloudflare Tunnel preview only after the verified static build and tests complete. The preview requires a random per-run HTTP Basic Auth password, sends noindex/no-store headers, disables Google Analytics and intercepts tracked affiliate, donation and campaign actions. The URL is published as an artifact and in the Actions summary; the password is encrypted with a per-task public key before it enters a public artifact. The private key stays in the isolated execution workspace and is not committed. The tunnel expires when its workflow run ends.

The unmodified production-ready static build is uploaded as its own Actions artifact. A separate sanitized build artifact feeds the protected phone preview. Neither artifact is deployed. No production deployment workflow, production branch, Pages setting, DNS record, IONOS server, database, PHP endpoint, Content Control app or secret has been changed. No production deployment is authorized until the completed staged site has been reviewed and explicitly approved.
