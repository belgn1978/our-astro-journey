# DarkSkySites integration preparation (2 December 2026)

## Scope and release safety

This is a development-only preparation package on branch `prepare/darkskysites-secure-integration-20261202`. It does not alter the live Worker, add routes/pages to the Astro build, call DarkSkySites, or deploy to production. The existing public Dark Sky Finder remains the only production experience. New features remain disabled until the existing proxy has been reviewed and authenticated live tests pass.

The isolated UI under `experiments/darkskysites-prototype/` uses labelled synthetic values only. It is outside `src/pages`, `public`, and route/content generation. Do not copy its values into production or use it as evidence of API values.

## Current documented API contract

Source: [DarkSkySites API access and schema reference](https://darkskysites.com/api-access), checked 2 December 2026.

- Authenticated calls use the `x-api-key` header. Never put a credential in a URL, browser bundle, fixture, log, or source commit.
- Zenith: `GET /api/sqm?lat=…&lng=…`, optional `date=YYYY-MM`. Result carries `sqm`, derived `bortleClass`, selected dataset/fallback, quality flags and attribution. Zero or missing source values must not be treated as darkness.
- History: `GET /api/sqm/history?lat=…&lng=…&from=YYYY-MM&to=YYYY-MM`. `data[]` is oldest-first and contiguous; each month is explicitly `available` or `unavailable`. Missing months must remain gaps. Current correction metadata is not a historical reconstruction.
- Direction: `GET /api/sqm/directional?lat=…&lng=…&alt=…&az=…`; `alt` is 0–90°, `az` is clockwise from north. Preserve APEX dataset, model version, fallback, quality, Zenith reference and attribution.
- Batch direction: `POST /api/sqm/directions`, with exactly one of `directions[]` or `profile`. Batch returns input-order samples or the documented altitude-then-azimuth profile order. Keep request sample counts within the provider's current technical caps.
- SkyTrack: `POST /api/sqm/skytrack`. Current docs specify 1–8 fixed deep-sky targets, maximum 200 shared timestamps, 1,000 eligible directions and 25 hours; dates are civil nights or UTC intervals. Do not send moving Solar System targets. Catalogue targets use `client_id` plus `catalog_id`; manual J2000 coordinates use `coordinates: { ra_deg, dec_deg, frame: "J2000_MEAN_EQUATORIAL" }`. Sampling below 120 seconds is rejected; default 600 seconds.
- SkyTrack's date controls geometry, not an annual light-pollution model becoming date-specific lighting, weather, Moonlight, seeing or a measured forecast. Join target samples through `time_index`; use the response's local time-zone disclosure.
- The provider confirms the complimentary Builder allowance is 100,000 successful authenticated requests per UTC calendar month, averaged rate limit of 10 requests/sec, no separate APEX work-unit quota, and one successful batch/SkyTrack request counts as one API call. This allowance is distinct from Cloudflare/GitHub free allowances.
- Attribution is required close to each displayed result on Builder: linked “DarkSkySites.com”. The model and quality/provenance caveats must travel with cached/displayed data.

## Worker architecture prepared for source review

Do not replace the live Worker until its exact script, Wrangler configuration, bindings, routes, current callers and rollback path are available. First review and adapt in a separate branch; preserve every existing binding and endpoint.

Recommended processing path:

1. Accept only a small fixed set of named routes and methods. Reject unknown paths, methods, query/body fields, oversized JSON, non-finite/out-of-range coordinates, duplicate/oversized target lists and disallowed request combinations.
2. Enforce same-site browser-origin policy as a CSRF/exposure reduction. Treat Origin/CORS as browser policy, never as authentication or bot/abuse protection.
3. Apply a short per-client burst limit and a separate global monthly call budget before upstream requests. To guarantee global limits under concurrency, use atomic coordination (a single Durable Object or equivalent transaction store); do not claim a per-process counter or eventually consistent KV is a global quota guard. If no approved free service can provide atomic coordination, fail closed for new API-dependent features.
4. Keep the DarkSkySites key only as an encrypted Cloudflare Worker secret. Restrict the upstream host to `https://darkskysites.com` and endpoint paths to the documented allowlist. Never accept a caller-supplied URL or forward arbitrary headers.
5. Canonicalize full semantic parameters into cache keys. Suggested TTLs from provider guidance: latest Zenith 7 days; monthly history 90 days or longer; directional/APEX results 30 days; identical SkyTrack request 30 days. Include model/data/version, requested month, location precision, all target/time/sampling/impact settings and schema version. Preserve provenance; invalidate when source/model/revision changes.
6. Coalesce identical in-flight requests where practical. Cache success only; do not cache auth, validation, quota or transient errors as success. Bound upstream timeout and retry count. Respect structured retry hints and `Retry-After`; do not automatically retry 429, invalid-input or permission errors.
7. Return bounded, redacted logs: route, status class, latency, cache hit/miss and coarse counters only. Never record API keys, full request body, exact coordinates, user-entered location, or upstream auth headers.
8. Retain current API output compatibility for existing Finder callers. Add new versioned routes (e.g. `/v2/…`) for history, APEX and SkyTrack only after the actual Worker has been inspected. Keep a rollback version and test it before promotion.

Conservative usage target: hard stop at 80,000 upstream calls/month or lower if the live dashboard shows less headroom; alerting/guard at 70,000; maximum 8 upstream calls/second. The provider's dashboard remains authoritative. Verify current Cloudflare free-plan storage, Durable Object and request allowances separately before enabling any stateful protection. Do not permit paid overages. If any guard's configuration/state is unavailable, new API routes return a clear unavailable response without upstream use.

## GitHub Actions deployment approach

The prepared workflow is intentionally manual-only, restricted to a full-main SHA, explicit target name, dry-run-first and a protected GitHub Environment. It requires a real `cloudflare/darksky-proxy/wrangler.toml`, package lock and Worker source. Those files are intentionally absent until the current live project is supplied; therefore the workflow cannot deploy this draft.

Production deployment requires a Cloudflare API token with **Individual Workers Editor** scoped to the existing `oaj-darksky-proxy` resource, plus the account ID. Cloudflare's current role documentation says a Worker-scoped Editor can deploy that existing Worker; Workers Routes Write is only needed if changing route/custom-domain configuration. The workflow will not edit routes or secrets. The API key remains an existing encrypted Worker secret. Store the API token and account ID only in GitHub Actions secrets, with token named `CLOUDFLARE_API_TOKEN` and account id `CLOUDFLARE_ACCOUNT_ID`. Never add them to repository files, issues, PRs, build output or logs.

Suggested GitHub mobile setup after the workflow has been reviewed and the Worker source is added:

1. On GitHub, open the repository → **Settings → Environments**; create `darkskysites-production`. Add Matt as a required reviewer if GitHub allows it for this repository plan. Limit deployment branches to `main`.
2. Under **Settings → Secrets and variables → Actions**, add repository or environment secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. A secret's value is entered into GitHub and cannot be read back later.
3. In Cloudflare dashboard, create an account-owned API token, choose **Workers Editor**, scope the resource to this single existing Worker, and copy the token once into the GitHub secret. Do not use the broad default “Edit Cloudflare Workers” template without removing unrelated storage/route permissions.
4. No new DarkSkySites key is needed in GitHub. Confirm only that the current Worker secret binding exists; do not send its value.
5. Start the workflow in **Actions** with mode `dry-run` first. A production release will remain gated until the source/configuration, test suite, rollback and live smoke test are reviewed.

No GitHub or Cloudflare secret has been created by this preparation. Do not dispatch production deployment until configuration review and explicit release readiness are complete.

## Prepared scientific handling

- Convert catalogue RA `HH:MM:SS` to degrees by multiplying decimal hours by 15; preserve the catalogue's documented J2000 target data. Use API's exact manual coordinate frame literal. Never pass extra client-only properties in the API request object.
- Compare SQM in linear background-flux space: relative modeled background flux `F/F_ref = 10^(-0.4 (SQM - SQM_ref))`. A one-magnitude difference is 2.512× in modeled sky background. Larger SQM is darker, so sign matters.
- For time-varying data, integrate linear brightness only across adjacent valid timestamps, using actual elapsed time. Report coverage and leave gaps where data are unavailable; do not average magnitudes arithmetically, extrapolate, or bridge long/invalid gaps.
- Theoretical sky-background ratios alone do not imply exposure-time or image-quality improvements. Do not apply broad-band assumptions to dual-band/narrowband/SHO. SkyTrack relative efficiency is normalized per target; do not compare its 100% peaks between targets or sites as absolute outcomes.
- Weather and Moon status must come from existing verified sources and remain clearly separated from annual model output. No weather or observing condition is inferred from fixture/API annual-model fields.

## Workbench and verification status

- Pure JavaScript contract guards cover Zenith, history, APEX direction/batch provenance, missing-month semantics, catalog target conversion, target count limits and flux-ratio math.
- Isolated prototype creates a disabled enhanced finder with credited, explicitly synthetic fixture cards, a history line that breaks at a missing month, an accessible compass chart with data table, a synthetic linear-flux location comparison, and a deliberately disabled planner. Its data are marked synthetic in the page and module.
- Automated unit tests are runnable with `node --test tests/darkskysites-preparation.test.mjs`; they do not contact the API.
- The prototype is outside Astro's page and public directories. It is not integrated, linked, indexed, or deployed.
- Live API, existing Worker authentication/cache/rate/quota controls, actual Cloudflare limits and usage dashboard remain unverified.
- A Chromium browser test uses 390×844 mobile emulation and 1280×900 desktop viewport, checks overflow/fixture isolation/credits/disabled controls/no external requests, and runs axe-core. Lighthouse mobile and desktop audits require at least 0.90 performance score. These run only on the review PR; they do not run against live API data.
- This execution runtime has no local Chromium binary, so the browser and Lighthouse checks are prepared in GitHub Actions but have not yet run locally. Report only completed CI outcomes after checking their run.
