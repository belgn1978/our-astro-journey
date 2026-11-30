---
route: /target-category.html
source: target-category.html
title: Astrophotography Targets | Our Astro Journey
description: Filter amateur astrophotography targets by difficulty, visibility, observing type and integration time.
canonical: ""
kind: tool
lang: en-GB
bodyClass: ""
bodyAttributes:
  data-catalogue-view: listing
meta:
  - meta: true
    charset: UTF-8
  - meta: true
    name: viewport
    content: width=device-width, initial-scale=1.0
  - meta: true
    name: referrer
    content: strict-origin-when-cross-origin
  - meta: true
    name: description
    content: Filter amateur astrophotography targets by difficulty, visibility, observing type and integration time.
  - meta: true
    name: theme-color
    content: "#050812"
headerHtml: |-
  <header id="header-main"><div class="logo-container"><a href="./" class="nav-link logo-link" id="logo"><img src="./assets/images/branding/logo.png" alt="Our Astro Journey home" class="logo-img" width="1408" height="768"></a></div><button type="button" id="mobile-menu-button" class="mobile-menu-toggle" aria-label="Open navigation menu" aria-controls="mobile-navigation-main" aria-expanded="false"><i class="fas fa-bars" aria-hidden="true"></i></button><nav id="navigation-main" aria-label="Primary navigation"><a href="./tools.html" class="nav-link" aria-current="page">Tools</a><a href="./gallery.html" class="nav-link">Gallery</a><a href="./reviews.html" class="nav-link">Reviews</a><a href="./useful-resources.html" class="nav-link">Resources</a><a href="./news.html" class="nav-link">News</a>
          <a href="./articles.html" class="nav-link">Articles</a>
          <a href="./affiliate-links.html" class="nav-link">Discounts &amp; Deals</a><a href="./about.html" class="nav-link">About</a><a href="./contact.html" class="nav-link">Contact</a></nav><nav id="mobile-navigation-main" class="mobile-navigation" aria-label="Mobile primary navigation" aria-hidden="true" inert><button type="button" id="mobile-menu-close" class="mobile-menu-close" aria-label="Close navigation menu"><i class="fas fa-times" aria-hidden="true"></i></button><a href="./tools.html" class="nav-link mobile-nav-link" aria-current="page">Tools</a><a href="./gallery.html" class="nav-link mobile-nav-link">Gallery</a><a href="./reviews.html" class="nav-link mobile-nav-link">Reviews</a><a href="./useful-resources.html" class="nav-link mobile-nav-link">Resources</a><a href="./news.html" class="nav-link mobile-nav-link">News</a>
          <a href="./articles.html" class="nav-link">Articles</a>
          <a href="./affiliate-links.html" class="nav-link">Discounts &amp; Deals</a><a href="./about.html" class="nav-link mobile-nav-link">About</a><a href="./contact.html" class="nav-link mobile-nav-link">Contact</a></nav></header><div id="mobile-nav-backdrop" class="mobile-nav-backdrop" aria-hidden="true"></div>
beforeHeaderHtml: "

  \    <a class=\"skip-link\" href=\"#page-main\">Skip to main content</a>

  \    "
footerHtml: <footer><div class="footer-content"><div class="social-container"><p class="footer-heading">Connect With Us</p></div><div class="copyright-container"><p>&copy; 2026 Matt Brambley | OurAstroJourney</p></div></div></footer>
bodyEndHtml: |2-
  
      <script src="./assets/js/main.js?v=20260918-catalogue1"></script><script src="./assets/js/target-data.js?v=20260918-1"></script><script src="./assets/js/target-data-messier.js?v=20260918-1"></script><script src="./assets/js/target-data-messier-extra.js?v=20260918-1"></script><script src="./assets/js/target-data-notable.js?v=20260918-1"></script><script src="./assets/js/target-catalogue.js?v=20260918-1"></script>
    <div style="text-align:center;padding:1rem"><button type="button" class="footer-cookie-settings" data-cookie-settings>Cookie settings</button></div><script>document.addEventListener("click",function(e){var b=e.target.closest("[data-cookie-settings]");if(b&&window.OAJCookiePreferences){window.OAJCookiePreferences.show();}});</script>
headExtrasHtml: "\n\n\n\n    <link rel=\"icon\" type=\"image/png\" sizes=\"32x32\" href=\"./assets/images/branding/favicon-32x32.png\" /><link rel=\"stylesheet\" href=\"https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css\" /><link rel=\"stylesheet\" href=\"./assets/css/reset.css\" /><link rel=\"stylesheet\" href=\"./assets/css/styles.css?v=20260918-catalogue3\" />\n  <script src=\"/assets/js/analytics-control.js?v=20261123-fix2\" defer></script>"
---
<main id="page-main">
      <section class="page-hero catalogue-hero"><div class="content-wrapper"><nav class="catalogue-breadcrumbs" aria-label="Breadcrumb"><a href="./targets.html">Target catalogue</a><span aria-hidden="true">/</span><span id="category-breadcrumb">Targets</span></nav><p class="eyebrow">Target catalogue</p><h1 id="category-title" class="section-heading">All targets</h1><p id="category-description" class="section-intro">Search and filter the catalogue.</p></div></section>
      <section><div class="content-wrapper"><div class="catalogue-location-panel compact"><div><strong id="location-summary">General northern-sky view</strong><p>Set a location for maximum altitude and visibility guidance.</p></div><button type="button" class="button button-secondary" data-open-location>Change location</button></div>
        <div id="target-filters" class="target-filters" role="search">
          <label>Search<input id="target-search" type="search" placeholder="Name, catalogue code or constellation" /></label>
          <label>Difficulty<select id="difficulty-filter"><option value="all">All levels</option><option value="1">1 — Very easy</option><option value="2">2 — Easy</option><option value="3">3 — Moderate</option><option value="4">4 — Hard</option><option value="5">5 — Very hard</option></select></label>
          <label>Use<select id="use-filter"><option value="all">Visual and imaging</option><option value="visual">Viewable</option><option value="imaging">Imaging targets</option><option value="imaging-primary">Primarily imaging</option></select></label>
          <label class="checkbox-label"><input id="visible-filter" type="checkbox" /> Suitable from my latitude</label>
        </div>
        <div class="results-heading"><p id="result-count" aria-live="polite"></p><select id="sort-targets" aria-label="Sort targets"><option value="recommended">Sort: Recommended</option><option value="difficulty">Sort: Easiest</option><option value="name">Sort: Name</option><option value="altitude">Sort: Highest altitude</option></select></div>
        <div id="target-grid" class="target-card-grid"></div><div id="no-results" class="empty-state" hidden><h2>No matching targets</h2><p>Try changing one of the filters or broadening the search.</p></div>
      </div></section>
    </main><div id="location-dialog-host"></div>
    