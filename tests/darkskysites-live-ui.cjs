// Preserve this existing workflow path so the focused loader diagnostic is eligible on PR updates.
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const assert = require('node:assert/strict');
const collectFailures = process.env.DARKSKY_COLLECT_FAILURES === '1';
const diagnosticFailures = [];
let activeViewport = 'unknown';
if (collectFailures) {
  for (const name of ['deepEqual', 'equal', 'match', 'ok']) {
    const strictCheck = assert[name].bind(assert);
    assert[name] = (...args) => {
      try { return strictCheck(...args); }
      catch (error) {
        const failure = { viewport: activeViewport, assertion: name, message: error.message };
        diagnosticFailures.push(failure);
        console.error('DARKSKY_FEATURE_ASSERTION ' + JSON.stringify(failure));
      }
    };
  }
}

const API_HOST = 'oaj-darksky-proxy.matt-f77.workers.dev';
const basePoints = [
  { latitude: 51.5074, longitude: -0.1278, sqm: 19.2, bortleClass: 7, name: 'Sample A' },
  { latitude: 51.6900, longitude: -0.3000, sqm: 20.6, bortleClass: 5, name: 'Sample B' }
];
const envelope = data => ({
  success: true, attribution: 'darkskysites.com', estimateType: 'modeled',
  data: { ...data, attribution: 'darkskysites.com' }
});

async function runViewport(viewport) {
  activeViewport = viewport.width + 'x' + viewport.height;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const calls = [];
  const errors = [];
  const failedRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    // Failed-resource console messages are network diagnostics, not JavaScript exceptions.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) {
      errors.push(message.text().slice(0, 300));
    }
  });
  page.on('requestfailed', request => {
    try {
      const url = new URL(request.url());
      failedRequests.push({ host: url.hostname, path: url.pathname, error: request.failure()?.errorText || 'request failed' });
    } catch { failedRequests.push({ host: 'unparseable URL', path: '/', error: 'request failed' }); }
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:4178') return route.continue();
    if (url.hostname === 'api.zippopotam.us' || url.hostname === 'api.postcodes.io') {
      return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ status: 404, result: null }) });
    }
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      const results = url.pathname.endsWith('/search') ? [{
        name: 'London', admin1: 'Greater London', country: 'United Kingdom',
        latitude: 51.5074, longitude: -0.1278, country_code: 'GB', timezone: 'Europe/London'
      }] : [{
        name: 'London', admin1: 'Greater London', country: 'United Kingdom',
        latitude: 51.5074, longitude: -0.1278, country_code: 'GB', timezone: 'Europe/London'
      }];
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results }) });
    }
    if (url.hostname === 'nominatim.openstreetmap.org') {
      if (url.pathname.endsWith('/reverse')) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
          name: 'London', address: { city: 'London', state: 'Greater London' }
        }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{
        lat: '51.5074', lon: '-0.1278', display_name: 'London, Greater London, United Kingdom',
        address: { city: 'London', state: 'Greater London', country_code: 'gb' }
      }]) });
    }
    if (url.hostname === API_HOST) {
      const origin = 'http://127.0.0.1:4178';
      const cors = {
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'content-type',
        'access-control-max-age': '600'
      };
      if (route.request().method() === 'OPTIONS') {
        return route.fulfill({ status: 204, headers: cors });
      }
      let body = {};
      try { body = route.request().postDataJSON() || {}; } catch { /* empty finder query */ }
      calls.push(url.pathname || '/');
      let data;
      if (url.pathname === '/' || url.pathname === '') {
        data = { success: true, points: basePoints };
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(data) });
      }
      if (url.pathname === '/history') {
        data = {
          latitude: body.latitude, longitude: body.longitude,
          data: [
            { month: body.from, status: 'available', sqm: 21.1, baseSqm: 21.0, dataset: { id: 'test-month' }, quality: { flags: [] } },
            { month: body.to, status: 'unavailable', sqm: null }
          ]
        };
      } else if (url.pathname === '/directions') {
        const directions = body.directions || body.profile.altitudes.flatMap(alt =>
          Array.from({ length: 360 / body.profile.azimuthStep }, (_, index) => ({
            alt, az: index * body.profile.azimuthStep
          })));
        data = {
          latitude: body.latitude, longitude: body.longitude,
          valueType: 'modeled-sky-brightness', dataset: { id: 'test-apex' },
          model: { version: 'fixture-v1' },
          zenithReference: { dataset: { id: 'test-zenith' }, quality: { flags: [] } },
          sampleCount: directions.length,
          results: directions.map((point, index) => ({
            alt: point.alt, az: point.az, sqm: 19 + index / 100, bortleClass: 6
          }))
        };
      } else if (url.pathname === '/skytrack') {
        const timeline = ['2026-12-02T20:00:00Z', '2026-12-02T20:30:00Z', '2026-12-02T21:00:00Z'];
        data = {
          schema: 'skytrack.v1', requestId: 'fixture-only',
          timeline: timeline.map(utc => ({ utc })),
          targets: body.targets.map(target => ({
            client_id: target.client_id,
            samples: timeline.map((_, time_index) => ({
              time_index,
              geometry: {
                altitude_deg: 35 + time_index, azimuth_deg: 120 + time_index * 5,
                above_horizon: true, astronomical_darkness: true
              }
            }))
          }))
        };
      } else {
        return route.fulfill({ status: 404, headers: cors, contentType: 'application/json', body: JSON.stringify({
          success: false, error: { code: 'NOT_FOUND', message: 'Not found' }
        }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(envelope(data)) });
    }
    return route.abort();
  });

  try {
    await page.goto('http://127.0.0.1:4178/dark-skies.html', { waitUntil: 'networkidle' });
    const advanced = page.locator('#darksky-advanced-tools');
    assert.equal(await advanced.evaluate(node => node.open), false, 'Advanced Tools must start collapsed');
    assert.equal(await page.locator('#feature-history').isChecked(), false, 'Advanced features must start disabled');
    assert.equal(calls.length, 0, 'page load must not call the Worker');

    await advanced.locator('summary').first().click();
    await page.waitForFunction(() => ['true', 'false'].includes(document.querySelector('#darksky-advanced-tools')?.dataset.loaded), undefined, { timeout: 6000 });
    assert.equal(await advanced.getAttribute('data-loaded'), 'true', 'Advanced Tools must initialise: ' + await advanced.getAttribute('data-load-error'));
    assert.equal(calls.length, 0, 'opening Advanced Tools must not call the Worker');
    for (const id of ['history', 'directions', 'comparison', 'skytrack', 'planner']) {
      await page.locator('#feature-' + id).check();
      assert.equal(await page.locator('[data-feature-panel="' + id + '"]').isVisible(), true,
        id + ' controls should appear when enabled');
    }
    assert.equal(calls.length, 0, 'enabling or restoring controls must not request data');

    await page.locator('#explanations-toggle').click();
    assert.equal(await page.locator('.darksky-advanced-explanation').first().isHidden(), true);
    assert.equal(await page.locator('.darksky-attribution').first().isVisible(), true,
      'mandatory attribution must remain visible when explanations are hidden');
    await page.locator('#explanations-toggle').click();
    const historyHelp = page.locator('[data-help-key="history"]');
    assert.equal(await historyHelp.evaluate(node => node.open), false, 'help starts collapsed');
    await historyHelp.locator('summary').click();
    assert.equal(await historyHelp.evaluate(node => node.open), true, 'help opens on request');
    await historyHelp.locator('summary').click();
    assert.equal(await historyHelp.evaluate(node => node.open), false);
    assert.equal(calls.length, 0, 'explanation controls must not request data');

    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('#darksky-advanced-tools').evaluate(node => node.open), false);
    assert.equal(calls.length, 0, 'page reload must not call the Worker');
    await page.locator('#darksky-advanced-tools > summary').click();
    await page.waitForFunction(() => document.querySelector('#darksky-advanced-tools')?.dataset.loaded === 'true');
    assert.equal(await page.locator('#feature-history').isChecked(), true, 'feature preferences should persist locally');
    assert.equal(calls.length, 0, 'restoring preferences must not call the Worker');
    assert.equal(await page.locator('#explanations-toggle').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('[data-help-key="history"]').evaluate(node => node.open), false,
      'individual explanation preference should persist');
    assert.equal(calls.length, 0, 'reopening restored Advanced Tools must not call the Worker');

    await page.locator('#darksky-location-input').fill('London');
    await page.locator('#darksky-search-btn').click();
    await page.waitForFunction(() => document.querySelector('#darksky-status')?.textContent.includes('Found'));
    const afterFinder = calls.length;
    assert.ok(afterFinder >= 1, 'the user action should run the beginner Finder');
    const beforeOpenAgain = calls.length;
    await page.locator('#darksky-advanced-tools > summary').click();
    await page.locator('#darksky-advanced-tools > summary').click();
    assert.equal(calls.length, beforeOpenAgain, 'opening or closing Advanced Tools must not add API calls');

    await page.locator('#history-load').click();
    await page.waitForFunction(() => document.querySelector('#history-status')?.textContent.includes('months have published'));
    assert.ok(calls.includes('/history'));
    assert.equal(await page.locator('#history-table tbody tr').count(), 2, 'missing history remains a gap');
    await page.locator('#directions-load').click();
    await page.waitForFunction(() => document.querySelector('#directions-status')?.textContent.includes('Brightest modeled sample'));
    assert.ok(calls.includes('/directions'));
    await page.locator('#comparison-from').selectOption('0');
    await page.locator('#comparison-to').selectOption('1');
    await page.locator('#direction-compare').click();
    assert.match(await page.locator('#direction-compare-status').textContent(), /not a guaranteed exposure-time change/);
    await page.locator('#site-comparison-from').selectOption('0');
    await page.locator('#site-comparison-to').selectOption('1');
    await page.locator('#site-compare').click();
      await page.locator('#site-comparison-status[data-state="success"]').waitFor({state:'attached'});
    assert.match(await page.locator('#site-comparison-status').textContent(), /does not predict exposure time/);

    await page.locator('#catalogue-load').click();
    await page.waitForFunction(() => document.querySelector('#target-select')?.options.length > 1);
    await page.locator('#target-select').selectOption({ index: 1 });
    await page.locator('#planner-date').fill('2026-12-02');
    await page.locator('#skytrack-load').click();
    await page.waitForFunction(() => document.querySelector('#skytrack-status')?.textContent.includes('modeled target geometry'));
    assert.ok(calls.includes('/skytrack'));
    await page.locator('#planner-build').click();
    await page.waitForFunction(() => document.querySelector('#planner-status')?.textContent.includes('Ranked windows'));
    assert.equal(calls.filter(path => path === '/skytrack').length, 1, 'planner reuses the matching explicit SkyTrack request');
    assert.equal(calls.filter(path => path === '/directions').length, 2, 'planner uses one bounded directional batch');
    assert.equal(await page.locator('#planner-windows li').count(), 1);

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = axe.violations.filter(item => ['serious', 'critical'].includes(item.impact));
    assert.deepEqual(serious.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.length })), [],
      JSON.stringify(serious.map(item => ({ id: item.id, impact: item.impact, help: item.help }))));
    assert.deepEqual(errors, [], 'browser page must have no uncaught JavaScript errors');
    const unexpectedFailures = failedRequests.filter(request =>
      !['fonts.googleapis.com', 'cdnjs.cloudflare.com'].includes(request.host));
    assert.deepEqual(unexpectedFailures, [], 'geocoders and other required resources must not fail');
    console.log(JSON.stringify({ viewport, calls: calls.length, routes: calls, axeViolations: axe.violations.length }));
  } catch (error) {
    let uiState = null;
    try {
      uiState = await page.evaluate(() => {
        const help = document.querySelector('.darksky-advanced-explanation');
        const toggle = document.getElementById('explanations-toggle');
        const advanced = document.getElementById('darksky-advanced-tools');
        return {
          loaderState: advanced?.dataset.loaded || null,
          loaderError: advanced?.dataset.loadError || null,
          explanationsPressed: toggle?.getAttribute('aria-pressed') || null,
          firstHelp: help ? {
            hidden: help.hidden,
            open: help.open,
            display: getComputedStyle(help).display
          } : null,
          storedPreferences: localStorage.getItem('oaj-darksky-advanced-v1')
        };
      });
    } catch { /* Keep the original assertion as the failure signal. */ }
    console.error(JSON.stringify({
      diagnostic: 'DarkSkySites mobile/desktop failure context',
      viewport,
      error: error.message,
      uiState,
      pageErrors: errors.slice(0, 10),
      failedRequests: failedRequests.slice(0, 10),
      workerRoutes: calls.slice(0, 30)
    }));
    if (!collectFailures) throw error;
    diagnosticFailures.push({ viewport: activeViewport, assertion: 'runtime', message: error.message });
  } finally {
    await context.close();
    await browser.close();
  }
}

(async () => {
  await runViewport({ width: 390, height: 844 });
  await runViewport({ width: 1280, height: 900 });
  if (!collectFailures) {
    await require('./darkskysites-mobile-acceptance.cjs').runMobileAcceptance();
  }
  if (collectFailures) {
    console.log('DARKSKY_FEATURE_DIAGNOSTIC_SUMMARY ' + JSON.stringify({
      viewports: ['390x844', '1280x900'], failureCount: diagnosticFailures.length, failures: diagnosticFailures
    }));
    if (diagnosticFailures.length) process.exitCode = 1;
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
