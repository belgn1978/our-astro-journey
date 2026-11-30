# Astro migration progress

Updated: 30 November 2026

## Current state

- All development is isolated on `astro-migration`. The branch is being refreshed from the current production `main`; production, GitHub Pages, DNS, IONOS, and Content Control have not been changed.
- Astro's static build now emits every one of the 36 public HTML source pages at its existing route, plus the 189-URL sitemap and the existing downloadable files and public assets.
- Three original directory-index routes are currently preserved by the build asset-copy step because Astro's `format: file` route mapping does not retain nested `index.html` paths reliably.
- Existing HTML is being passed through a shared Astro document adapter to preserve its current copy, metadata, scripts, layout and tracking exactly. This is a compatibility stage; shared page templates and Astro-authored content have not yet replaced the legacy HTML sources across the site.
- The branch build excludes `backend-ionos/` and does not deploy PHP endpoints or any Content Control files.

## Verified locally in the remote workspace

- `npm ci` and `npm run build` succeed.
- A byte comparison confirms all 36 generated HTML files currently match their production source files; no route content was dropped during this compatibility pass.
- `python3 tests/seo-validation.py` and `python3 tests/seo-validation.py dist` each pass with zero errors: 36 pages, 189 sitemap URLs, structured data and local links checked.
- A staging-only preparation step adds `noindex`, disallows crawling, removes the Analytics loader and blocks tracked affiliate, donation and campaign actions. The preview server adds `X-Robots-Tag: noindex` and `Cache-Control: no-store`; these changes affect only the preview output.

## Remaining before production approval

- Run the new GitHub Actions build, Playwright suite and paired Lighthouse checks; this workspace cannot download Playwright's Chromium bundle, so those browser checks have not yet run here.
- Establish and inspect the temporary Android-accessible preview after Actions succeeds.
- Verify each interactive astronomy tool and API behavior in a browser, including the ISS planner, Dark Skies Finder, weather and target catalogue. Static source and generated-site link checks are not substitutes for these interaction tests.
- Convert the remaining HTML sources to maintainable Astro templates and reusable layouts while comparing every output against the source. The compatibility adapter is not the final content architecture.
- Complete visual, accessibility, security, analytics-consent and performance comparisons against production; document backup and rollback before any cutover proposal.

## Deployment boundary

No production workflow, production branch, Pages setting, DNS, server configuration, database, PHP endpoint or Content Control deployment has been changed. The old manual IONOS workflow is not used. No production deployment is authorized until the completed staging version is reviewed and explicitly approved.
