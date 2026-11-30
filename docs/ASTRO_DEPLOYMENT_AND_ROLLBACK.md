# Astro deployment preparation and rollback

Status: release candidate work only. Production changes are not authorized or made.

## Production boundary

- The current public site remains on the existing GitHub Pages custom domain, `https://ourastrojourney.co.uk/`.
- The exact custom-domain file `CNAME` remains in the Astro build and the legacy production snapshot. The deployment workflow requires the output CNAME to equal `ourastrojourney.co.uk`.
- Deployment is a manual workflow dispatch from `main`, guarded by a boolean confirmation that defaults to false and a full approved release commit SHA. It is not run as part of candidate verification.
- DNS, IONOS, Content Control and the existing live site are untouched. Content Control remains campaign tracking only.

## Candidate preparation

The verification workflow will store a 90-day `astro-production-source-snapshot` artifact from the previously verified production source commit `1adff0e233cde9a27018bd8a84d9f959af378539`. The workflow prepares it as an isolated static Pages tree, validates the sitemap and metadata, checks the homepage and review route over HTTP, and confirms its CNAME. A live-production/source parity check in the same verification job confirms whether that source snapshot still matches the current public pages.

The separate Astro build artifact is the proposed release output. The protected staging artifact is sanitized and must never be used for production.

## Isolated rollback procedure

The rollback helper `scripts/prepare-pages-site.mjs` copies the selected production source snapshot into a clean Pages tree. The candidate verification job runs the helper in `/tmp`, validates the output, starts a local static server, and checks the homepage, review route and custom-domain CNAME. The manual workflow's `restore-snapshot` operation uses the same locked source commit and helper. Neither process touches live Pages unless the separate deployment job is explicitly confirmed after user approval.

The earlier isolated local rollback rehearsal passed SEO validation and HTTP checks for the homepage, review index, CSS and CNAME. The final remote candidate run repeats the isolated recovery-tree checks and publishes the source snapshot artifact for recovery.

## Release gate

A production cutover requires Matt's explicit approval of the exact protected preview and release commit. Only after approval should a release be integrated into `main` and the guarded workflow be dispatched. No DNS or IONOS changes are required by the prepared workflow. After an approved cutover, verify the homepage, representative `.html` article, review directory aliases, tools, sitemap, robots, CNAME, consent-controlled analytics and affiliate tracking.
