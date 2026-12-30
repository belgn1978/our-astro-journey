const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const assert = require('node:assert/strict');

const API_HOST = 'oaj-darksky-proxy.matt-f77.workers.dev';
const ORIGIN = 'http://127.0.0.1:4178';
const basePoints = [
  { latitude: 51.5074, longitude: -0.1278, sqm: 19.2, bortleClass: 7, name: 'Sample A' },
  { latitude: 51.6900, longitude: -0.3000, sqm: 20.6, bortleClass: 5, name: 'Sample B' }
];
const targetFixture = {
  id: 'm42', name: 'Orion Nebula', catalogue: 'M42 · NGC 1976', category: 'emission',
  ra: '05:35:16.48', dec: -5.3897, constellation: 'Orion'
};
const results = [];
const failures = [];

const envelope = data => ({
  success: true, attribution: 'darkskysites.com', estimateType: 'modeled',
  data: { ...data, attribution: 'darkskysites.com' }
});

async function createPage(browser, viewport) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const calls = [];
  const pageErrors = [];
  const failedRequests = [];
  const badResponses = [];
  const apiEvents = [];
  const routeErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:')) {
      pageErrors.push(message.text().slice(0, 300));
    }
  });
  page.on('request', request => {
    try {
      const url = new URL(request.url());
      if (url.hostname === API_HOST) {
        let bodyKeys = [];
        try { bodyKeys = Object.keys(request.postDataJSON() || {}); } catch { /* No JSON body, such as OPTIONS. */ }
        apiEvents.push({ stage: 'request', method: request.method(), path: url.pathname, bodyKeys });
      }
    } catch { /* Ignore malformed non-test URLs. */ }
  });
  page.on('response', response => {
    try {
      const url = new URL(response.url());
      if (url.hostname === API_HOST) apiEvents.push({ stage: 'response', method: response.request().method(), path: url.pathname, status: response.status() });
    } catch { /* Ignore malformed non-test URLs. */ }
  });
  page.on('requestfailed', request => {
    try {
      const url = new URL(request.url());
      failedRequests.push({ host: url.hostname, path: url.pathname, error: request.failure()?.errorText || 'request failed' });
    } catch {
      failedRequests.push({ host: 'unparseable URL', path: '/', error: 'request failed' });
    }
  });
  page.on('response', response => {
    try {
      const url = new URL(response.url());
      if (url.origin === ORIGIN && url.pathname.startsWith('/assets/js/target-data') && response.status() >= 400) {
        badResponses.push({ host: url.hostname, path: url.pathname, status: response.status() });
      }
    } catch { /* Ignore non-URL resources. */ }
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === ORIGIN) return route.continue();

    if (url.hostname === 'api.zippopotam.us' || url.hostname === 'api.postcodes.io') {
      return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ status: 404, result: null }) });
    }
    if (url.hostname === 'geocoding-api.open-meteo.com') {
      const result = {
        name: 'London', admin1: 'Greater London', country: 'United Kingdom',
        latitude: 51.5074, longitude: -0.1278, country_code: 'GB', timezone: 'Europe/London'
      };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [result] }) });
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
      const cors = {
        'access-control-allow-origin': ORIGIN,
        'access-control-allow-methods': 'POST, OPTIONS',
        'access-control-allow-headers': 'content-type',
        'access-control-max-age': '600'
      };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      let body = {};
      try { body = route.request().postDataJSON() || {}; } catch { /* Finder may send an empty body. */ }
      calls.push(url.pathname || '/');
      if (url.pathname === '/' || url.pathname === '') {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors,
          body: JSON.stringify({ success: true, points: basePoints }) });
      }
      let data;
      if (url.pathname === '/history') {
        data = {
          latitude: body.latitude, longitude: body.longitude,
          data: [
            { month: body.from, status: 'available', sqm: 21.1, baseSqm: 21.0, dataset: { id: 'test-month' }, quality: { flags: [] } },
            { month: body.to, status: 'unavailable', sqm: null }
          ]
        };
      } else if (url.pathname === '/directions') {
        const validProfile = Array.isArray(body.profile?.altitudes)
          && body.profile.altitudes.length > 0
          && body.profile.altitudes.every(alt => Number.isFinite(alt) && alt >= 0 && alt <= 90)
          && Number.isInteger(body.profile?.azimuthStep)
          && body.profile.azimuthStep > 0 && 360 % body.profile.azimuthStep === 0;
        const validBatch = Array.isArray(body.directions)
          && body.directions.length > 0 && body.directions.length <= 72
          && body.directions.every(point => point
            && Number.isFinite(point.alt) && point.alt >= 0 && point.alt <= 90
            && Number.isFinite(point.az) && point.az >= 0 && point.az < 360);
        if (!validProfile && !validBatch) {
          const detail = { path: url.pathname, bodyKeys: Object.keys(body), profileKeys: Object.keys(body.profile || {}),
            hasDirections: Array.isArray(body.directions), directionCount: Array.isArray(body.directions) ? body.directions.length : null };
          routeErrors.push(detail);
          return route.fulfill({ status: 400, contentType: 'application/json', headers: cors,
            body: JSON.stringify({ success: false, error: { code: 'INVALID_FIXTURE_REQUEST', detail } }) });
        }
        const directions = validBatch ? body.directions : body.profile.altitudes.flatMap(alt =>
          Array.from({ length: 360 / body.profile.azimuthStep }, (_, index) => ({ alt, az: index * body.profile.azimuthStep })));
        data = {
          latitude: body.latitude, longitude: body.longitude,
          valueType: 'modeled-sky-brightness', dataset: { id: 'test-apex' },
          model: { version: 'fixture-v1' },
          zenithReference: { dataset: { id: 'test-zenith' }, quality: { flags: [] } },
          sampleCount: directions.length,
          results: directions.map((point, index) => ({ alt: point.alt, az: point.az, sqm: 19 + index / 100, bortleClass: 6 }))
        };
      } else if (url.pathname === '/skytrack') {
        const timeline = ['2026-12-02T20:00:00Z', '2026-12-02T20:30:00Z', '2026-12-02T21:00:00Z'];
        data = {
          schema: 'skytrack.v1', requestId: 'fixture-only',
          timeline: timeline.map(utc => ({ utc })),
          targets: (body.targets || []).map(target => ({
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
        return route.fulfill({ status: 404, headers: cors, contentType: 'application/json',
          body: JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'Not found' } }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(envelope(data)) });
    }
    return route.abort();
  });
  await page.goto(ORIGIN + '/dark-skies.html', { waitUntil: 'networkidle' });
  return { context, page, calls, pageErrors, failedRequests, badResponses, apiEvents, routeErrors };
}

async function openAdvanced(page) {
  const advanced = page.locator('#darksky-advanced-tools');
  await advanced.locator('summary').first().click();
  await page.waitForFunction(() => document.querySelector('#darksky-advanced-tools')?.dataset.loaded === 'true', undefined, { timeout: 8000 });
}

async function enable(page, key) {
  await page.locator('#feature-' + key).check();
  assert.equal(await page.locator('[data-feature-panel="' + key + '"]').isVisible(), true,
    key + ' controls should appear when enabled');
}

async function seedLocation(page) {
  await page.evaluate(points => {
    window.dispatchEvent(new CustomEvent('oaj:darksky-search-results', {
      detail: { latitude: 51.5074, longitude: -0.1278, points }
    }));
  }, basePoints);
}

async function injectTargetFixture(page) {
  await page.evaluate(target => {
    window.OAJ_TARGET_CATALOGUE = { targets: [target] };
  }, targetFixture);
}

async function captureState(page) {
  try {
    return await page.evaluate(() => ({
      advancedReady: document.querySelector('#darksky-advanced-tools')?.dataset.loaded || null,
      explanationButton: document.getElementById('explanations-toggle')?.getAttribute('aria-pressed') || null,
      helpHistory: (() => {
        const el = document.querySelector('[data-help-key="history"]');
        return el ? { hidden: el.hidden, open: el.open } : null;
      })(),
      preference: localStorage.getItem('oaj-darksky-advanced-v1'),
      finderStatus: document.getElementById('darksky-status')?.textContent || null,
      historyStatus: document.getElementById('history-status')?.textContent || null,
      directionsStatus: document.getElementById('directions-status')?.textContent || null,
      catalogueStatus: document.getElementById('target-status')?.textContent || null,
      targetOptions: document.getElementById('target-select')?.options.length || 0,
      catalogueLength: window.OAJ_TARGET_CATALOGUE?.targets?.length || 0,
      skytrackStatus: document.getElementById('skytrack-status')?.textContent || null,
      plannerStatus: document.getElementById('planner-status')?.textContent || null
    }));
  } catch { return null; }
}

async function phase(browser, viewport, name, check) {
  let env;
  try {
    env = await createPage(browser, viewport);
    const evidence = await check(env);
    assert.deepEqual(env.pageErrors, [], name + ': no uncaught browser errors');
    const unexpected = env.failedRequests.filter(request =>
      !['fonts.googleapis.com', 'cdnjs.cloudflare.com'].includes(request.host));
    assert.deepEqual(unexpected, [], name + ': no unexpected failed requests');
    assert.deepEqual(env.badResponses, [], name + ': target catalogue assets load successfully');
    assert.deepEqual(env.routeErrors, [], name + ': mocked API request matches its documented fixture contract');
    results.push({ viewport: viewport.width + 'x' + viewport.height, phase: name, result: 'passed', evidence });
  } catch (error) {
    const failure = {
      viewport: viewport.width + 'x' + viewport.height,
      phase: name, result: 'failed', message: error.message,
      state: env ? await captureState(env.page) : null,
      pageErrors: env?.pageErrors.slice(0, 10) || [],
      failedRequests: env?.failedRequests.slice(0, 10) || [],
      badResponses: env?.badResponses.slice(0, 10) || [],
      apiEvents: env?.apiEvents.slice(-20) || [],
      routeErrors: env?.routeErrors.slice(0, 10) || [],
      workerRoutes: env?.calls.slice(0, 30) || []
    };
    failures.push(failure);
    console.error('DARKSKY_ISOLATED_FEATURE_FAILURE ' + JSON.stringify(failure));
  } finally {
    if (env) await env.context.close();
  }
}

async function runViewport(viewport) {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    await phase(browser, viewport, 'preferences, feature switches, explanation visibility, and on-demand requests', async ({ page, calls }) => {
      assert.equal(await page.locator('#darksky-advanced-tools').evaluate(node => node.open), false, 'Advanced Tools starts collapsed');
      for (const key of ['history', 'directions', 'comparison', 'skytrack', 'planner']) {
        assert.equal(await page.locator('#feature-' + key).isChecked(), false, key + ' starts disabled');
      }
      assert.equal(calls.length, 0, 'initial page load makes no Worker request');
      await openAdvanced(page);
      assert.equal(calls.length, 0, 'opening Advanced Tools makes no Worker request');
      for (const key of ['history', 'directions', 'comparison', 'skytrack', 'planner']) await enable(page, key);
      assert.equal(calls.length, 0, 'enabling features makes no Worker request');
      await page.locator('#explanations-toggle').click();
      assert.equal(await page.locator('.darksky-advanced-explanation').first().isHidden(), true, 'Hide explanations hides all help');
      assert.equal(await page.locator('.darksky-attribution').first().isVisible(), true, 'mandatory attribution remains visible');
      await page.locator('#explanations-toggle').click();
      const help = page.locator('[data-help-key="history"]');
      assert.equal(await help.evaluate(node => node.open), false, 'help starts collapsed');
      await help.locator('summary').click();
      assert.equal(await help.evaluate(node => node.open), true, 'help opens on request');
      await help.locator('summary').click();
      assert.equal(await help.evaluate(node => node.open), false, 'individual help disclosure closes');
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('oaj-darksky-advanced-v1')).help.history), false,
        'individual help preference is saved immediately');
      assert.equal(calls.length, 0, 'help controls make no Worker request');
      await page.reload({ waitUntil: 'networkidle' });
      await openAdvanced(page);
      assert.equal(await page.locator('#feature-history').isChecked(), true, 'feature preference persists locally');
      assert.equal(await page.locator('#explanations-toggle').getAttribute('aria-pressed'), 'true', 'explanations preference persists locally');
      assert.equal(await page.locator('[data-help-key="history"]').evaluate(node => node.open), false,
        'individual help preference persists after reload');
      assert.equal(calls.length, 0, 'restoring preferences makes no Worker request');
      return { calls: calls.length, preferences: 'restored' };
    });

    await phase(browser, viewport, 'beginner Finder search and attribution', async ({ page, calls }) => {
      await page.locator('#darksky-location-input').fill('London');
      await page.locator('#darksky-search-btn').click();
      await page.waitForFunction(() => document.querySelector('#darksky-status')?.textContent.includes('Found'), undefined, { timeout: 8000 });
      assert.ok(calls.includes('/'), 'Finder action calls the Worker');
      assert.equal(await page.locator('.darksky-attribution').first().isVisible(), true, 'Finder attribution is visible');
      return { calls: calls.slice() };
    });

    await phase(browser, viewport, 'historical data and missing-record gaps', async ({ page, calls }) => {
      await openAdvanced(page); await enable(page, 'history'); await seedLocation(page);
      assert.equal(calls.length, 0, 'location handoff does not call the Worker');
      await page.locator('#history-load').click();
      await page.waitForFunction(() => document.querySelector('#history-status')?.textContent.includes('months have published'), undefined, { timeout: 8000 });
      assert.ok(calls.includes('/history'));
      assert.equal(await page.locator('#history-table tbody tr').count(), 2, 'unavailable month remains represented as a gap');
      return { calls: calls.slice(), rows: await page.locator('#history-table tbody tr').count() };
    });

    await phase(browser, viewport, 'directional APEX and both relative comparisons', async ({ page, calls }) => {
      await openAdvanced(page); await enable(page, 'directions'); await enable(page, 'comparison'); await seedLocation(page);
      assert.equal(calls.length, 0, 'loading controls makes no Worker request');
      await page.locator('#directions-load').click();
      await page.waitForFunction(() => document.querySelector('#directions-status')?.textContent.includes('Brightest modeled sample'), undefined, { timeout: 8000 });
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
      return { calls: calls.slice() };
    });

    await phase(browser, viewport, 'live target catalogue integration', async ({ page }) => {
      await openAdvanced(page); await enable(page, 'skytrack');
      await page.locator('#catalogue-load').click();
      await page.waitForFunction(() => document.querySelector('#target-select')?.options.length > 1, undefined, { timeout: 8000 });
      return {
        options: await page.locator('#target-select option').count(),
        assets: await page.evaluate(() => performance.getEntriesByType('resource')
          .map(item => item.name).filter(name => name.includes('/assets/js/target-data')))
      };
    });

    await phase(browser, viewport, 'SkyTrack API with isolated fixed-target fixture', async ({ page, calls }) => {
      await openAdvanced(page); await enable(page, 'skytrack'); await seedLocation(page); await injectTargetFixture(page);
      await page.locator('#catalogue-load').click();
      await page.waitForFunction(() => document.querySelector('#target-select')?.options.length > 1, undefined, { timeout: 3000 });
      await page.locator('#target-select').selectOption({ index: 1 });
      await page.locator('#planner-date').fill('2026-12-02');
      await page.locator('#skytrack-load').click();
      await page.waitForFunction(() => document.querySelector('#skytrack-status')?.textContent.includes('modeled target geometry'), undefined, { timeout: 8000 });
      assert.equal(calls.filter(path => path === '/skytrack').length, 1, 'SkyTrack makes one request on explicit action');
      return { calls: calls.slice() };
    });

    await phase(browser, viewport, 'Intelligent Imaging Planner with isolated fixed-target fixture', async ({ page, calls }) => {
      await openAdvanced(page); await enable(page, 'planner'); await seedLocation(page); await injectTargetFixture(page);
      await page.locator('#catalogue-load').click();
      await page.waitForFunction(() => document.querySelector('#target-select')?.options.length > 1, undefined, { timeout: 3000 });
      await page.locator('#target-select').selectOption({ index: 1 });
      await page.locator('#planner-date').fill('2026-12-02');
      await page.locator('#planner-build').click();
      await page.waitForFunction(() => document.querySelector('#planner-status')?.textContent.includes('Ranked windows'), undefined, { timeout: 8000 });
      assert.equal(calls.filter(path => path === '/skytrack').length, 1, 'Planner computes SkyTrack only after the user asks');
      assert.equal(calls.filter(path => path === '/directions').length, 1, 'Planner uses one bounded directional batch');
      assert.equal(await page.locator('#planner-windows li').count(), 1);
      return { calls: calls.slice() };
    });

    await phase(browser, viewport, 'advanced mode axe accessibility', async ({ page, calls }) => {
      await openAdvanced(page);
      for (const key of ['history', 'directions', 'comparison', 'skytrack', 'planner']) await enable(page, key);
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      const serious = axe.violations.filter(item => ['serious', 'critical'].includes(item.impact));
      assert.deepEqual(serious.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.length })), [],
        JSON.stringify(serious.map(item => ({ id: item.id, impact: item.impact, help: item.help }))));
      assert.equal(calls.length, 0, 'accessibility scan and feature toggles make no Worker request');
      return { axeViolations: axe.violations.length };
    });
  } finally {
    await browser.close();
  }
}

(async () => {
  await runViewport({ width: 390, height: 844 });
  await runViewport({ width: 1280, height: 900 });
  const summary = {
    viewports: ['390x844', '1280x900'],
    results,
    failures,
    completedPhases: results.length,
    failedPhases: failures.length
  };
  console.log('DARKSKY_INDEPENDENT_FEATURE_SUMMARY ' + JSON.stringify(summary));
  if (failures.length) process.exitCode = 1;
})().catch(error => {
  console.error('DARKSKY_INDEPENDENT_SUITE_FATAL ' + error.stack);
  process.exitCode = 1;
});
