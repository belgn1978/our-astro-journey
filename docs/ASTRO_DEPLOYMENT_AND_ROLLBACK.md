# Astro deployment preparation and rollback

Status: preparation only; no production changes are authorized or made.

## Current production boundary

- Production is the existing GitHub Pages site at `https://ourastrojourney.co.uk/`.
- `main` remains the production source branch. The migration branch must contain its latest commit before a release candidate is built.
- The existing Pages deployment workflow and Pages settings have not been altered. A read-only Pages API probe is being added to the migration workflow to collect the current source, CNAME and HTTPS settings. This permission is limited to the workflow token; it does not change the Pages configuration.
- IONOS, DNS, PHP endpoints, MariaDB, Content Control, repository secrets and deployment credentials are out of scope and untouched.

## Release candidate checks

1. Fetch the latest `main` and verify it is an ancestor of `astro-migration`.
2. Run `npm ci`, the production Astro build, route/content parity, SEO checks, link checks, Playwright functional tests, Axe comparison and repeated controlled Lighthouse comparisons in GitHub Actions.
3. Preserve the tested `astro-production-build` artifact and its originating commit SHA. Do not use the sanitized preview artifact for production.
4. Compare the release artifact against all current public production routes and media, including `.html` paths, both review index aliases, sitemap, robots, CNAME and downloadable resources.
5. Before approval, prepare a recoverable copy of the currently deployed Pages artifact/source and record the Pages workflow run and commit. The existing tracked production source is not by itself proof of the exact deployed snapshot.

## Cutover gate (requires explicit user approval)

After the user approves the reviewed staging version, choose a deployment method that retains the current domain and URLs. Verify the current Pages source and custom-domain configuration first. Do not change DNS or IONOS. Do not disable the old workflow until a replacement has passed a dry run and rollback is available. A production workflow change or merge is a production cutover and must wait for explicit approval.

## Rollback

1. If a critical check fails after an approved cutover, restore the saved prior Pages source/workflow configuration and redeploy the recorded pre-cutover production commit/artifact.
2. Verify the homepage, representative `.html` article, review directory aliases, tools, sitemap, robots, CNAME/custom domain, GA4 consent behavior, Search Console verification and affiliate tracking.
3. Confirm the original production site is serving the restored content and record the deployment run/commit.

The rollback remains a documented, untested procedure. The baseline source commit is `1adff0e233cde9a27018bd8a84d9f959af378539`; this is recoverable source history, not a verified copy of the deployed Pages artifact. Production readiness remains pending the read-only Pages configuration result, a reachable protected preview, and a recoverable copy of the currently deployed artifact/configuration.
