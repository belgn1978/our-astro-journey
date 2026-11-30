# Public page and route inventory

Baseline: current production source synced into the `astro-migration` branch on 30 November 2026. The repository contains 36 public HTML documents and the sitemap lists 189 URL entries, including query-based target catalogue routes. The sitemap is copied into the Astro build unchanged at this stage.

| Page area | Existing public routes | Functionality to retain |
|---|---|---|
| Homepage and article index | `/`, `/index.html`, `/articles.html` | Homepage support links, article cards, metadata and structured data |
| About and contact | `/about.html`, `/contact.html` | Contact form and outbound contact methods |
| Reviews | `/reviews.html`, `/reviews/index.html`, `/reviews/entries/`, `/reviews/entries/index.html`, `/how-we-test-gear.html` | Review listings, article navigation, affiliate disclosures and current tracked URLs |
| Telescope reviews and observatory features | `/reviews/entries/death-valley-observatories-interview.html`, `/reviews/entries/draco-first-look.html`, `/reviews/entries/seestar-s30-plus-first-look.html` | Article content, credits, images, metadata, disclosures, affiliate links and external references |
| Astronomy guides | `/beginner-learning-path.html`, `/common-beginner-mistakes.html`, `/first-night-checklist.html`, `/smart-telescope-setup.html`, `/solar-eclipse-guide.html`, `/start-here.html`, `/useful-resources.html` | Guide content, internal links, downloadable safety resources and disclosure text |
| Observing and planning tools | `/dark-skies.html`, `/iss-transit-planner.html`, `/weather.html` | Search inputs, location access, calculations, API calls, results and error handling |
| Target catalogue | `/targets.html`, `/target-category.html`, `/target.html` and sitemap query variants | Catalogue data, filters, URL parameters, target details and browser-side calculations |
| Hubble and JWST resources | `/hubble-jwst-data-finder.html`, `/hubble-jwst-fits-downloader.html`, `/hubble-jwst-fits-downloader-test-9f4c2d7a.html` | Current redirect and maintenance behavior, downloads, APIs and test-page access controls |
| Image galleries | `/gallery.html`, `/moon-gallery.html`, `/hubble-gallery.html` | Image loading, alternative text, gallery navigation and full-resolution files |
| News and updates | `/news.html` | Calendar display, month navigation and update content |
| Affiliates and donations | `/affiliate-links.html` | DWARFLAB OAJ5 automatic discount, Seestar Rewards referral, Unistellar and Clifton links, Ko-fi and disclosures |
| QR landing page | `/scan.html` | Social destinations and QR-source click tracking on production |
| Legal | `/privacy.html`, `/terms.html` | Consent explanation, privacy and terms content |

## Current build mapping

The Astro build emits the three originally prototyped routes and 31 additional routes through the catch-all document adapter. The two nested directory index documents are copied to their exact existing `index.html` paths to preserve slash routes. All 36 generated documents have been byte-compared against their source versions. This establishes route and content coverage; it does not yet count as completed interaction testing or conversion to Astro-authored page templates.

The separate Content Control application, its MariaDB tracker, IONOS PHP endpoints and any other subdomains are outside this public-site inventory and remain outside the migration output.
