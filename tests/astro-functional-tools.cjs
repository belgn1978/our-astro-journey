const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const base = process.env.OAJ_TEST_BASE || 'http://127.0.0.1:4173';
const browserPath = process.env.CHROME_BIN || undefined;
let browser;

(async () => {
  browser = await chromium.launch({ executablePath: browserPath, headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: 53.002, longitude: -2.18 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.route('https://geocoding-api.open-meteo.com/v1/search**', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ results: [{ name: 'Stoke-on-Trent', country: 'United Kingdom', admin1: 'Staffordshire', latitude: 53.002, longitude: -2.18 }] }),
  }));
  await page.route('https://geocoding-api.open-meteo.com/v1/reverse**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ results: [{ name: 'Stoke-on-Trent', admin1: 'Staffordshire', country: 'United Kingdom' }] }),
  }));
  await page.route('https://nominatim.openstreetmap.org/**', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ display_name: 'Stoke-on-Trent, Staffordshire, United Kingdom', lat: '53.002', lon: '-2.18', address: { city: 'Stoke-on-Trent', county: 'Staffordshire' } }),
  }));
  await page.route('https://api.zippopotam.us/**', route => route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  await page.route('https://api.postcodes.io/**', route => route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  await page.route('https://api.wheretheiss.at/v1/satellites/25544', route => route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({ latitude: 4.25, longitude: -23.7, altitude: 420.4, velocity: 27580, timestamp: Date.now() / 1000 }),
  }));
  await page.route('https://oaj-darksky-proxy.matt-f77.workers.dev/**', async route => {
    const body = route.request().postDataJSON();
    const points = Number(body.radiusKm) <= 1.1
      ? [{ latitude: body.latitude, longitude: body.longitude, bortleClass: 5, sqm: 19.52 }]
      : [
          { latitude: body.latitude + 0.01, longitude: body.longitude + 0.01, bortleClass: 4, sqm: 20.82 },
          { latitude: body.latitude + 0.05, longitude: body.longitude + 0.03, bortleClass: 6, sqm: 19.02 },
        ];
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, points }) });
  });
  await page.route('https://clearoutside.com/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Forecast fixture</title>' }));

  // ISS: geocoding, planning coordinates, live position and copy control.
  await page.goto(`${base}/iss-transit-planner.html`, { waitUntil: 'domcontentloaded' });
  await page.locator('#iss-location-input').fill('Stoke-on-Trent');
  await page.locator('#iss-search-btn').click();
  await page.locator('#iss-result-card:not(.hidden)').waitFor();
  assert.equal((await page.locator('#iss-coords-text').innerText()).trim(), '53.0020, -2.1800');
  await page.waitForFunction(() => document.getElementById('iss-live-lat')?.textContent === '4.25°', null, { timeout: 5000 });
  assert.match(await page.locator('#iss-status').innerText(), /Planning coordinates ready/);

  // Weather: manual location search reveals a location-specific Clear Outside forecast.
  await page.goto(`${base}/weather.html`, { waitUntil: 'domcontentloaded' });
  await page.locator('#weather-location-input').fill('Stoke-on-Trent');
  await page.locator('#weather-search-btn').click();
  await page.locator('#clearoutside-result:not(.hidden)').waitFor();
  assert.match(await page.locator('#weather-location-name').innerText(), /Stoke-on-Trent/);
  assert.match(await page.locator('#clearoutside-embed').getAttribute('src'), /clearoutside\.com\/forecast\/53\.0020\/-2\.1800/);
  assert.equal(await page.locator('#weather-fallback-link').isVisible(), false);

  // Dark Skies: geocoding, model query, filtering, nearby place and mini-map interaction.
  await page.goto(`${base}/dark-skies.html`, { waitUntil: 'domcontentloaded' });
  assert.equal(await page.locator('.darksky-attribution a[href="https://darkskysites.com"]').count(), 2);
  await page.locator('#darksky-location-input').fill('Stoke-on-Trent');
  await page.locator('#darksky-search-btn').click();
  await page.locator('#darksky-list .darksky-site').first().waitFor({ timeout: 10000 });
  assert.match(await page.locator('#darksky-summary').innerText(), /2 of 2 sampled points/);
  assert.match(await page.locator('#darksky-status').innerText(), /approximate modeled sky-brightness estimates/);
  assert.equal(await page.locator('#darksky-list .darksky-attribution a[href="https://darkskysites.com"]').count(), 2);
  assert.equal(await page.locator('#darksky-known-sites .darksky-attribution a[href="https://darkskysites.com"]').count(), 1);
  assert.equal(await page.locator('#darksky-list .darksky-attribution a').first().isVisible(), true);
  await page.setViewportSize({ width: 1280, height: 900 });
  assert.equal(await page.locator('#darksky-list .darksky-attribution a').first().isVisible(), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#darksky-list .darksky-site').first().locator('.darksky-preview-button').click();
  assert.equal(await page.locator('#darksky-list iframe[title^="Map showing sampled location"]').count(), 1);
  const finderRefinements = page.locator('details.darksky-refine-search');
  assert.equal(await finderRefinements.evaluate(node => node.open), false,
    'beginner Finder refinements start collapsed');
  await finderRefinements.locator('summary').click();
  assert.equal(await finderRefinements.evaluate(node => node.open), true,
    'visitors can open Finder refinements before changing Bortle filters');
  await page.locator('#darksky-bortle').selectOption('4');
  await page.locator('#darksky-search-btn').click();
  await page.waitForFunction(() => document.getElementById('darksky-summary')?.textContent.includes('1 of 2 sampled points'));
  assert.equal(await page.locator('#darksky-list .darksky-site:visible').count(), 1);
  assert.match(await page.locator('#darksky-summary').innerText(), /1 of 2 sampled points/);

  // Target catalogue: local catalogue data, search/filter and per-target field-of-view controls.
  await page.goto(`${base}/target-category.html?category=all`, { waitUntil: 'domcontentloaded' });
  await page.locator('#target-grid .target-card').first().waitFor({ timeout: 10000 });
  await page.locator('#target-search').fill('M31');
  await page.waitForFunction(() => document.querySelectorAll('#target-grid .target-card').length === 1);
  assert.match(await page.locator('#result-count').innerText(), /1 target/);
  await page.locator('#target-grid a[href="/targets/m-31/"]').first().click();
  await page.waitForURL('**/targets/m-31/');
  await page.goto(`${base}/target.html?id=m31&utm_source=legacy#page-main`, { waitUntil: 'commit' });
  await page.waitForURL('**/targets/m-31/?utm_source=legacy#page-main');
  await page.locator('#target-detail h1').waitFor();
  assert.match(await page.locator('#target-detail h1').innerText(), /Andromeda|M31/i);
  await page.locator('#fov-assessment strong').waitFor();
  await page.locator('#fov-rotate').click();
  assert.equal(await page.locator('#fov-rotate').getAttribute('aria-pressed'), 'true');
  await page.locator('#fov-preset').selectOption('custom');
  assert.equal(await page.locator('#fov-custom-fields').isVisible(), true);

  // Browser-side schedule: month navigation changes the visible calendar period.
  await page.goto(`${base}/news.html`, { waitUntil: 'domcontentloaded' });
  const monthBefore = (await page.locator('#currentMonth').innerText()).trim();
  await page.locator('#nextMonth').click();
  const monthAfter = (await page.locator('#currentMonth').innerText()).trim();
  assert.notEqual(monthAfter, monthBefore, 'calendar month navigation should change the visible month');

  if (pageErrors.length) throw new Error(`Uncaught browser exceptions: ${pageErrors.join(' | ')}`);
  console.log('PASS: ISS manual lookup and live position; weather forecast location; Dark Skies results/filter/map; target catalogue search/details/FOV controls; calendar month navigation. All external API responses were deterministic fixtures.');
  await browser.close();
})().catch(async error => {
  if (browser) await browser.close().catch(() => {});
  console.error(error);
  process.exitCode = 1;
});
