# Public page and route inventory

Baseline: current production source synced into the migration branch on 30 November 2026. The initial broad `*.html` count of 38 included **36 public documents plus two prototype fragments** (`src/content/home-rest.html` and `src/content/dvo-main.html`). Those fragments were never public routes: the homepage and DVO interview already existed as complete public documents. The build emits all 36 public documents: 34 through explicit Astro routes and the two historical review-index aliases as static compatibility files. The sitemap lists 189 URL entries because catalogue URLs include query-string variants that share the same three catalogue templates.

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

Each public page has a typed Astro content entry with route, page category, title, description, canonical URL, metadata and body content. The reusable Astro layouts own the document shell, shared navigation/footer components and metadata. Article, review and interview entries use a shared editorial template with optional headline, standfirst, byline, date and hero image fields. Existing rich page markup is preserved in the Markdown collection body while it is progressively converted to authored Markdown and focused Astro components. The two nested review index pages remain static compatibility copies because Astro normalizes those legacy `index.html` paths.

The native Astro `pages` content collection is loaded with Astro's Markdown glob loader. Every collection item is routed through an explicit generated Astro page and reusable page/editorial layouts. A parity check compares all 36 public documents for headings, navigation and other links, image sources and alternative text, scripts, structured data, and body attributes. The two historical review-directory `index.html` aliases remain copied static compatibility files because Astro normalizes those names; the 189 sitemap entries are checked separately against emitted route templates.

The separate Content Control application, its MariaDB tracker, IONOS PHP endpoints and any other subdomains are outside this public-site inventory and remain outside the migration output.
