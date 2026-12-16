/* Dark Sky Finder: modeled sampling, not verified observing locations. */
(() => {
  'use strict';
  const API = 'https://oaj-darksky-proxy.matt-f77.workers.dev/';
  const KM_PER_MILE = 1.609344;
  const status = (message, error = false) => {
    const node = document.getElementById('darksky-status');
    if (node) {
      node.textContent = message;
      node.style.color = error ? '#ffb3b3' : '';
    }
  };
  const list = () => document.getElementById('darksky-list');
  const summary = () => document.getElementById('darksky-summary');
  const escapeHtml = value => String(value).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const distanceKm = (a, b, c, d) => {
    const rad = n => n * Math.PI / 180;
    const dl = rad(c - a), dn = rad(d - b);
    const h = Math.sin(dl / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(dn / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  };
  // Public Nominatim permits low-volume reverse lookups (maximum 1 request/second).
  // Cache results locally to avoid repeating lookups during subsequent searches.
  const placeCache = new Map();
  const PLACE_CACHE_PREFIX = 'oaj_place_v1_';
  const PLACE_CACHE_TTL = 30 * 24 * 60 * 60 * 1000;
  let lookupQueue = Promise.resolve();
  let lastLookupAt = 0;
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  function nearbyName(lat, lon) {
    const key = lat.toFixed(4) + ',' + lon.toFixed(4);
    if (placeCache.has(key)) return Promise.resolve(placeCache.get(key));
    try {
      const cached = JSON.parse(localStorage.getItem(PLACE_CACHE_PREFIX + key) || 'null');
      if (cached && cached.expires > Date.now() && cached.label) {
        placeCache.set(key, cached.label);
        return Promise.resolve(cached.label);
      }
    } catch (_) { /* Storage can be unavailable. */ }
    const task = lookupQueue.catch(() => {}).then(async () => {
      if (placeCache.has(key)) return placeCache.get(key);
      await delay(Math.max(0, 1100 - (Date.now() - lastLookupAt)));
      lastLookupAt = Date.now();
      const url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=12&addressdetails=1&lat=' +
        encodeURIComponent(lat) + '&lon=' + encodeURIComponent(lon);
      const response = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Place name lookup unavailable');
      const data = await response.json();
      const a = data.address || {};
      const name = [a.village || a.town || a.city || a.hamlet || a.suburb || a.municipality || a.county,
        a.county, a.state].filter((part, i, parts) => part && parts.indexOf(part) === i).slice(0, 2).join(', ');
      const label = name || data.name || 'Remote or unnamed area';
      placeCache.set(key, label);
      try { localStorage.setItem(PLACE_CACHE_PREFIX + key, JSON.stringify({ label, expires: Date.now() + PLACE_CACHE_TTL })); } catch (_) { /* Storage optional. */ }
      return label;
    });
    lookupQueue = task.catch(() => {});
    return task;
  }
  function showKnownSites(latitude, longitude, radiusKm, points = null) {
    const host = document.getElementById('darksky-known-sites');
    const summary = document.getElementById('darksky-known-summary');
    if (!host) return;
    host.replaceChildren();
    const sites = (window.OAJ_KNOWN_ASTRONOMY_SITES || [])
      .map(site => ({ ...site, distance: distanceKm(latitude, longitude, site.latitude, site.longitude) }))
      .filter(site => site.distance <= radiusKm)
      .sort((a, b) => a.distance - b.distance);
    if (summary) summary.textContent = sites.length
      ? sites.length + ' known astronomy location' + (sites.length === 1 ? '' : 's') + ' within your search radius.'
      : 'No curated astronomy locations in this radius yet. More locations will be added.';
    sites.forEach(site => {
      const card = document.createElement('article');
      card.className = 'darksky-site darksky-known-card';
      const map = 'https://www.google.com/maps/search/?api=1&query=' +
        encodeURIComponent(site.latitude + ',' + site.longitude);
      card.innerHTML = '<span class="darksky-result-eyebrow">' + escapeHtml(site.type) + '</span>' +
        '<h3>' + escapeHtml(site.name) + '</h3>' +
        '<p>' + escapeHtml(site.region) + '</p>' +
        '<p><strong>Distance:</strong> ' + escapeHtml((site.distance / KM_PER_MILE).toFixed(1)) + ' miles</p>' +
        '<p class="darksky-known-quality"><strong>Estimated Bortle:</strong> Checking local sky model…</p>' +
        '<p class="darksky-attribution">Modeled sky data: <a href="https://darkskysites.com" rel="noopener noreferrer">DarkSkySites.com</a>.</p>' +
        '<p><strong>Visiting:</strong> ' + escapeHtml(site.access) + '</p>' +
        (site.approximateCoordinates ? '<p>Map pin represents the general area, not a specific observing spot.</p>' : '') +
        '<p class="darksky-site-note">Known astronomy location, not a Bortle measurement or a guarantee of public access.</p>' +
        '<div class="darksky-card-actions"><a class="button darksky-map-button" target="_blank" rel="noopener noreferrer" href="' + map + '">View location on map ↗</a>' +
        (site.website ? '<a class="button darksky-map-button" target="_blank" rel="noopener noreferrer" href="' + escapeHtml(site.website) + '">Official website ↗</a>' : '') + '</div>';
      host.appendChild(card);
      const qualityNode = card.querySelector('.darksky-known-quality');
      if (!points) return;
      // Reuse the unfiltered Finder samples. A parallel radius query can consume
      // the per-client cooldown before the requested search reaches the Worker.
      const nearest = points
        .filter(p => p.sqm != null && p.bortleClass != null &&
          Number.isFinite(Number(p.sqm)) && Number.isFinite(Number(p.bortleClass)))
        .map(p => ({ ...p, km: distanceKm(site.latitude, site.longitude, Number(p.latitude), Number(p.longitude)) }))
        .filter(p => p.km <= 1.5)
        .sort((a, b) => a.km - b.km)[0];
      if (nearest) {
        qualityNode.textContent = 'Estimated Bortle ' + Math.round(Number(nearest.bortleClass)) +
          ' · SQM ' + Number(nearest.sqm).toFixed(2) + ' mag/arcsec² (modeled sample ' +
          (nearest.km < 0.05 ? 'at this location' : nearest.km.toFixed(1) + ' km away') + ')';
      } else {
        qualityNode.textContent = 'No modeled sample within 1.5 km of this location.';
        if (site.distance > 0.05) {
          const centre = document.createElement('button');
          centre.type = 'button';
          centre.className = 'button darksky-map-button';
          centre.textContent = 'Search around ' + site.name;
          centre.addEventListener('click', () => {
            document.getElementById('darksky-location-input').value = site.name;
            searchAt(site.latitude, site.longitude, site.name + ', ' + site.region,
              site.countryCode === 'GB' ? 'Europe/London' : undefined, beginSearch());
          });
          card.querySelector('.darksky-card-actions').appendChild(centre);
        }
      }
    });
  }
  let searchVersion = 0;
  let observingSite = null;
  let lastResult = null;
  window.oajGetDarkSkyLocation = () => observingSite;
  window.oajGetDarkSkyResult = () => lastResult;
  function beginSearch() {
    searchVersion += 1;
    observingSite = null;
    lastResult = null;
    for (const id of ['darksky-search-btn', 'darksky-location-btn']) {
      const button = document.getElementById(id);
      if (button) button.disabled = false;
    }
    window.dispatchEvent(new CustomEvent('oaj:darksky-search-start'));
    return searchVersion;
  }
  function bortleDescription(level) {
    return ({
      1: 'Excellent dark-sky conditions',
      2: 'Very dark rural sky',
      3: 'Rural sky',
      4: 'Rural-to-suburban transition',
      5: 'Suburban sky',
      6: 'Bright suburban sky',
      7: 'Suburban-to-urban transition',
      8: 'City sky',
      9: 'Inner-city sky'
    })[level] || 'Approximate modeled sky class';
  }
  async function searchAt(latitude, longitude, label, timezone, version) {
    if (version !== searchVersion) return;
    const radiusMiles = Number(document.getElementById('darksky-radius')?.value || 25);
    const bortle = document.getElementById('darksky-bortle')?.value || 'any';
    const radiusKm = radiusMiles * KM_PER_MILE;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(radiusKm)) {
      status('Invalid search location or radius.', true);
      return;
    }
    // The chosen coordinates are usable even if the nearby sky samples are delayed or unavailable.
    observingSite = { latitude, longitude, label, timezone };
    window.dispatchEvent(new CustomEvent('oaj:darksky-location', { detail: observingSite }));
    showKnownSites(latitude, longitude, radiusKm);
    const button = document.getElementById('darksky-search-btn');
    const locationButton = document.getElementById('darksky-location-btn');
    if (button) button.disabled = true;
    if (locationButton) locationButton.disabled = true;
    status('Checking modeled sky brightness at sampled locations. This may take a few seconds…');
    if (list()) list().replaceChildren();
    if (summary()) summary().hidden = true;
    try {
      const response = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude, longitude, radiusKm })
      });
      const data = await response.json();
      if (version !== searchVersion) return;
      if (!response.ok || !data.success || !Array.isArray(data.points)) {
        throw new Error(data?.error?.message || 'Sky quality lookup failed.');
      }
      showKnownSites(latitude, longitude, radiusKm, data.points);
      const results = data.points
        .filter(p => Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude))
          && Number.isFinite(Number(p.bortleClass)) && Number.isFinite(Number(p.sqm)))
        .map(p => ({ ...p, distance: distanceKm(latitude, longitude, Number(p.latitude), Number(p.longitude)) }))
        .filter(p => bortle === 'any' || Math.round(Number(p.bortleClass)) === Number(bortle))
        .sort((a, b) => Number(b.sqm) - Number(a.sqm) || a.distance - b.distance);
      // Advanced tools reuse this completed Finder response; no second location call is needed.
      lastResult = { ...observingSite, points: results };
      window.dispatchEvent(new CustomEvent('oaj:darksky-search-results', { detail: lastResult }));
      const overview = summary();
      if (overview) {
        overview.hidden = false;
        overview.textContent = results.length + ' of ' + data.points.length + ' sampled points match your selection. Sorted by darkest estimated sky first (higher SQM = darker sky).';
      }
      const host = list();
      if (host) {
        if (!results.length) {
          const empty = document.createElement('p');
          empty.className = 'darksky-empty';
          empty.textContent = 'No sampled points matched that Bortle level. Try a wider radius or another level.';
          host.appendChild(empty);
        }
        results.forEach(p => {
          const article = document.createElement('article');
          article.className = 'darksky-site';
          const lat = Number(p.latitude), lon = Number(p.longitude);
          const mapUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(lat.toFixed(5) + ',' + lon.toFixed(5));
          const sqm = Number(p.sqm).toFixed(2);
          const bortleLabel = Math.round(Number(p.bortleClass));
          article.innerHTML =
            '<div class="darksky-result-heading"><div class="darksky-result-title">' +
            '<span class="darksky-result-eyebrow">Estimated sky quality</span>' +
            '<h3>Bortle ' + escapeHtml(bortleLabel) + '</h3>' +
            '<span class="darksky-result-subtitle">' + escapeHtml(bortleDescription(bortleLabel)) + ' · modeled estimate</span></div></div>' +
            '<details class="darksky-model-details"><summary>View technical model details</summary>' +
            '<p>Modeled sky brightness: ' + escapeHtml(sqm) + ' mag/arcsec² (SQM). A higher SQM value means a darker modeled sky.</p>' +
            '<p>Sample coordinates: ' + escapeHtml(lat.toFixed(4)) + ', ' + escapeHtml(lon.toFixed(4)) + '.</p></details>' +
            '<div class="darksky-nearby-place"><span>Nearby named area</span><strong class="darksky-place-name">Looking up nearby place…</strong><small>Approximate place name, not the exact sampling point</small></div>' +
            '<div class="darksky-result-details">' +
            '<span><strong>Distance from search centre</strong><b>' + escapeHtml((p.distance / KM_PER_MILE).toFixed(1)) + ' miles</b></span></div>' +
            '<p class="darksky-attribution">Modeled sky data: <a href="https://darkskysites.com" rel="noopener noreferrer">DarkSkySites.com</a>.</p>' +
            '<div class="darksky-card-actions"><button class="button darksky-preview-button" type="button" aria-expanded="false">Show mini map</button>' +
            '<a class="button darksky-map-button" href="' + mapUrl + '" target="_blank" rel="noopener noreferrer">Open in Google Maps ↗</a></div>' +
            '<div class="darksky-mini-map" hidden></div>';
          const previewButton = article.querySelector('.darksky-preview-button');
          const preview = article.querySelector('.darksky-mini-map');
          previewButton.addEventListener('click', () => {
            const opening = preview.hidden;
            preview.hidden = !opening;
            previewButton.setAttribute('aria-expanded', String(opening));
            previewButton.textContent = opening ? 'Hide mini map' : 'Show mini map';
            if (opening && !preview.firstChild) {
              const bounds = [Math.max(-90, lat - .025), Math.max(-180, lon - .04), Math.min(90, lat + .025), Math.min(180, lon + .04)];
              const bbox = [bounds[1], bounds[0], bounds[3], bounds[2]].join(',');
              const iframe = document.createElement('iframe');
              iframe.title = 'Map showing sampled location at ' + lat.toFixed(4) + ', ' + lon.toFixed(4);
              iframe.loading = 'lazy';
              iframe.referrerPolicy = 'strict-origin-when-cross-origin';
              iframe.src = 'https://www.openstreetmap.org/export/embed.html?bbox=' +
                encodeURIComponent(bbox) + '&layer=mapnik&marker=' +
                encodeURIComponent(lat.toFixed(5) + ',' + lon.toFixed(5));
              preview.appendChild(iframe);
              const credit = document.createElement('p');
              credit.className = 'darksky-map-credit';
              credit.textContent = 'Map © OpenStreetMap contributors. A marker is not confirmation of public access.';
              preview.appendChild(credit);
            }
          });
          host.appendChild(article);
          const nameNode = article.querySelector('.darksky-place-name');
          const loadName = () => nearbyName(lat, lon).then(name => {
            if (article.isConnected) nameNode.textContent = name;
          }).catch(() => {
            if (article.isConnected) nameNode.textContent = 'Place name unavailable · view map';
          });
          loadName();
        });
      }
      status('Found ' + results.length + ' matching sampled estimates near ' + label +
        '. These are approximate modeled sky-brightness estimates, not confirmed public observing sites.');
    } catch (error) {
      if (version !== searchVersion) return;
      if (summary()) summary().hidden = true;
      showKnownSites(latitude, longitude, radiusKm, []);
      console.error('Dark sky lookup:', error);
      status(error.message || 'Unable to retrieve sky-quality estimates right now.', true);
    } finally {
      if (version === searchVersion) {
        if (button) button.disabled = false;
        if (locationButton) locationButton.disabled = false;
      }
    }
  }
  function curatedSearchPlace(query, countryCode) {
    const normalize = text => text.toLocaleLowerCase('en-GB').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const name = normalize(query);
    const site = (window.OAJ_KNOWN_ASTRONOMY_SITES || []).find(site =>
      (!countryCode || countryCode === site.countryCode) &&
      [site.name, ...(site.aliases || [])].some(alias => normalize(alias) === name)
    );
    if (!site) return null;
    return { name: site.name + ', ' + site.region, latitude: site.latitude, longitude: site.longitude,
      timezone: site.countryCode === 'GB' ? 'Europe/London' : undefined };
  }
  window.oajDarkSkySearch = async function () {
    const input = document.getElementById('darksky-location-input');
    const country = document.getElementById('darksky-country-select');
    const query = input?.value.trim() || '';
    if (!query) return status('Please enter a town, city, or postcode, or use device location.', true);
    const version = beginSearch();
    status('Finding location…');
    try {
      const countryCode = country?.value || '';
      const place = curatedSearchPlace(query, countryCode) || await geocodePlaceByCountry(query, countryCode);
      if (version !== searchVersion) return;
      if (!place) return status('Location not found. Try another town or postcode.', true);
      await searchAt(Number(place.latitude), Number(place.longitude), formatLocationName(place), place.timezone, version);
    } catch (error) {
      if (version !== searchVersion) return;
      console.error(error);
      status('Unable to find that location right now.', true);
    }
  };
  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('darksky-location-btn');
    btn?.addEventListener('click', () => {
      if (!navigator.geolocation) return status('Device location is not available in this browser.', true);
      const version = beginSearch();
      status('Requesting location permission…');
      navigator.geolocation.getCurrentPosition(
        position => searchAt(position.coords.latitude, position.coords.longitude, 'Device location', undefined, version),
        () => version === searchVersion && status('Location permission was denied or unavailable. Use a town or postcode instead.', true),
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 }
      );
    });
  });
})();
