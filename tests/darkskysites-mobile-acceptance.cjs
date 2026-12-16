// Populated responsive review with deterministic, attributed fixtures and no production requests.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const fs = require('node:fs');
const path = require('node:path');
const root = process.env.OAJ_TEST_BASE || 'http://127.0.0.1:4178';
const evidence = process.env.OAJ_MOBILE_EVIDENCE;
const api = 'oaj-darksky-proxy.matt-f77.workers.dev';
const site = { latitude: 52.99, longitude: -2.18, label: 'Stoke-on-Trent', timezone: 'Europe/London' };
const points = [
  { latitude: 52.991, longitude: -2.184, sqm: 21.66, bortleClass: 3 },
  { latitude: 53.001, longitude: -2.145, sqm: 21.01, bortleClass: 4 }
];
const pause = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const ready = (page, id, state) =>
  page.locator('#' + id + '[data-state="' + state + '"]').waitFor({ state: 'attached' });
function fixture(route, body, state) {
  const base = { latitude: body.latitude, longitude: body.longitude, attribution: 'darkskysites.com' };
  if (route === '/history' && points.some(p => p.latitude === body.latitude))
    return { ...base, data:[{month:body.from,status:'available',sqm:points.find(p => p.latitude === body.latitude).sqm,
      baseSqm:19,bortleClass:4,dataset:{id:'test-sample',period:body.from},quality:{flags:[]}}] };
  if (route === '/history')
    return {
      ...base,
      data: Array.from({ length: 12 }, (_, i) => {
        const month = '2026-' + String(i + 1).padStart(2, '0');
        return i === 5 || i === 10 || state.emptyHistory
          ? { month, status: 'unavailable', sqm: null }
          : {
              month,
              status: 'available',
              sqm: i === 7 ? 21.85 : 19 + i / 10,
              bortleClass: 4,
              baseSqm: 19,
              dataset: { id: 'fixture-month' },
              quality: { flags: [] }
            };
      })
    };
  if (route === '/directions') {
    const dirs =
      body.directions ||
      Array.from({ length: 12 }, (_, i) => ({ az: i * 30, alt: body.profile.altitudes[0] }));
    return {
      ...base,
      valueType: 'modeled-sky-brightness',
      dataset: { id: 'fixture' },
      model: { version: 'fixture' },
      sampleCount: dirs.length,
      results: dirs.map((p, i) => ({ ...p, sqm: 19 + 0.04 * i, bortleClass: 5 }))
    };
  }
  const start = Date.parse(body.period.date + 'T17:00:00Z');
  const times = Array.from({ length: 29 }, (_, i) => new Date(start + i * 1800000).toISOString());
  return {
    ...base,
    schema: 'skytrack.v1',
    requestId: 'fixture',
    period: { time_zone: 'Europe/London' },
    timeline: times.map((utc) => ({ utc })),
    targets: body.targets.map((t) => ({
      client_id: t.client_id,
      samples: times.map((_, i) => ({
        time_index: i,
        geometry: {
          altitude_deg: Math.round(60 * Math.sin((i * Math.PI) / 34) - 8),
          azimuth_deg: 25 + 7 * i,
          above_horizon: i > 1,
          astronomical_darkness: !state.noDark && i >= 4 && i <= 24
        }
      }))
    }))
  };
}
async function exercise(browser, width) {
  const context = await browser.newContext({
    viewport: { width, height: width < 700 ? 850 : 960 },
    hasTouch: width < 700,
    isMobile: width < 700,
    timezoneId: 'America/Los_Angeles',
    geolocation: { latitude: site.latitude, longitude: site.longitude },
    permissions: ['geolocation']
  });
  const page = await context.newPage(),
    calls = [],
    errors = [],
    violations = [];
  const state = {};
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(root).origin) return route.continue();
    if (url.hostname === api) {
      const headers = {
        'Access-Control-Allow-Origin': root,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'content-type'
      };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const body = route.request().postDataJSON();
      calls.push({ route: url.pathname, body });
      if (url.pathname === '/') {
        if (body.radiusKm > 1 && state.finderGate) {
          const gate = state.finderGate;
          delete state.finderGate;
          gate.started.resolve();
          await gate.release.promise;
          if (gate.fail) return route.fulfill({ status: 429, json: { success: false }, headers });
        }
        return route.fulfill({ json: { success: true, points }, headers });
      }
      if (state.gate && state.gate.path === url.pathname) {
        const gate = state.gate;
        delete state.gate;
        gate.started.resolve();
        await gate.release.promise;
      }
      if (state.fail) {
        state.fail = false;
        return route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE' } }, headers });
      }
      return route.fulfill({
        headers,
        json: {
          success: true,
          estimateType: 'modeled',
          attribution: 'darkskysites.com',
          data: fixture(url.pathname, body, state)
        }
      });
    }
    if (url.hostname.includes('geocoding-api')) {
      const q = url.searchParams.get('name');
      const results = q === 'Missing' ? [] : q === 'Springfield' ? [
        { name:q,admin1:'Illinois',country:'United States',latitude:39.8,longitude:-89.6 },
        { name:q,admin1:'Oregon',country:'United States',latitude:44.05,longitude:-123.02 }
      ] : [{ name:q,admin1:'England',country:'United Kingdom',latitude:53,longitude:-2.18 }];
      return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:{results}});
    }
    if (url.hostname.includes('nominatim') && url.pathname === '/search')
      return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:[]});
    if (url.hostname.includes('nominatim'))
      return route.fulfill({ json: { address: { town: 'Fixture area' } } });
    return route.fulfill({ status: 200, body: '', contentType: 'text/plain' });
  });
  const shot = async (label, selector) => {
    if (!evidence) return;
    fs.mkdirSync(evidence, { recursive: true });
    await page.locator(selector).scrollIntoViewIfNeeded();
    await page.screenshot({
      path: path.join(evidence, width + '-' + label + '.png'),
      animations: 'disabled'
    });
  };
  const overflow = async (label) => {
    const dims = await page.evaluate(() => [
      document.documentElement.clientWidth,
      document.documentElement.scrollWidth
    ]);
    assert.ok(dims[1] <= dims[0] + 1, label + ' document overflow ' + dims);
    const fields = await page
      .locator('#darksky-advanced-tools :is(select,input,button,summary)')
      .evaluateAll((nodes) =>
        nodes
          .filter((n) => n.checkVisibility() && n.getBoundingClientRect().width > 0)
          .map((n) => ({
            id: n.id || n.tagName,
            x: n.getBoundingClientRect().x,
            r: n.getBoundingClientRect().right,
            h: n.getBoundingClientRect().height,
            tag: n.type
          }))
      );
    for (const f of fields) {
      assert.ok(f.x >= -1 && f.r <= dims[0] + 1, label + ' clipped ' + f.id);
      if (f.tag !== 'checkbox') assert.ok(f.h >= 43, label + ' short touch target ' + f.id + ' ' + f.h);
    }
  };
  await page.goto(root + '/dark-skies.html', { waitUntil: 'networkidle' });
  const adv = page.locator('#darksky-advanced-tools'),
    summary = adv.locator(':scope > summary');
  assert.equal(await adv.evaluate((n) => n.open), false);
  assert.equal(calls.length, 0);
  assert.equal(
    await page
      .locator('#page-main')
      .innerText()
      .then((t) => t.includes('\\n')),
    false
  );
  await shot('finder', '#darksky-location-btn');
  await overflow('initial');
  await page.locator('#darksky-location-btn').click();
  await page.waitForFunction(() => document.getElementById('darksky-status').textContent.includes('Found'));
  const baseline = calls.length;
  await summary.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => document.getElementById('darksky-advanced-tools').dataset.loaded === 'true'
  );
  assert.match(await page.locator('#advanced-location-status').innerText(), /52\.990/);
  for (const key of ['history', 'directions', 'comparison', 'skytrack', 'planner'])
    await page.locator('#feature-' + key).check();
  assert.equal(calls.length, baseline);
  await page.locator('#history-from').fill('2026-01');
  await page.locator('#history-to').fill('2026-12');
  await page.locator('#history-load').click();
  await ready(page, 'history-status', 'success');
  assert.ok(await page.locator('#history-table').isHidden());
  const range = page.locator('.ds-fields:has(#history-from)');
  for (const size of [100, 125]) {
    await page.evaluate(size => { document.documentElement.style.fontSize = size + '%'; }, size);
    const fields = await range.locator('input').evaluateAll(nodes => nodes.map(n => ({
      width: n.getBoundingClientRect().width,
      font: parseFloat(getComputedStyle(n).fontSize)
    })));
    assert.equal(fields.length, 2);
    for (const f of fields) assert.ok(f.width >= 10 * f.font, 'Room for December 2026 and picker icon');
    if (evidence) await range.screenshot({ path: path.join(evidence, width + '-range-' + size + '.png') });
  }
  await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  if (width === 412) await checkHistoryRange(page, calls, state);
  await shot('history', '#history-chart');
  await page.locator('#history-table').locator('..').locator('summary').click();
  assert.equal(await page.locator('#history-table tbody tr').count(), 12);
  assert.match(await page.locator('#history-table').innerText(), /Aug 2026\s+21.85/);
  await shot('months', '#history-table');
  await overflow('history');
  await page.locator('#directions-load').click();
  await ready(page, 'directions-status', 'success');
  await shot('compass', '#directions-chart');
  await page.locator('#directions-table').locator('..').locator('summary').click();
  await overflow('APEX');
  await page.locator('#direction-compare').click();
  assert.match(await page.inputValue('#place-from'), /Device location/);
  await page.selectOption('#site-comparison-from','0');
  await page.selectOption('#site-comparison-to','1');
  const compare = page.locator('#site-compare');
  await compare.click();
  await ready(page,'site-comparison-status','success');
  assert.match(await page.locator('#site-comparison-status').innerText(), /45(?:\.0)?% less.*0\.55×/);
  await shot('locations', '#site-comparison-status');
  await overflow('location comparison');
  const cached = calls.length;
  await compare.click();
  await ready(page,'site-comparison-status','success');
  assert.equal(calls.length,cached);
  await page.selectOption('#site-comparison-to','0');
  assert.equal(await page.locator('#site-results').innerText(),'');
  await compare.click();
  await ready(page,'site-comparison-status','error');
  assert.equal(calls.length,cached);
  if (width === 412) {
    const search = async (side,query) => {
      await page.fill('#place-'+side,query);
      await page.press('#place-'+side,'Enter');
      await page.waitForFunction(side => !document.getElementById('find-'+side).disabled,side);
    };
    await search('from','Elan Valley, Wales');
    assert.match(await page.inputValue('#place-from'),/Powys/);
    await search('to','Stoke-on-Trent');
    await compare.click();
    await ready(page,'site-comparison-status','success');
    assert.match(await page.innerText('#site-results'),/Stoke-on-Trent/);
    await search('to','Missing');
    assert.match(await page.innerText('#place-note-to'),/No match/);
    await search('to','Springfield');
    await page.selectOption('#matches-to','1');
    assert.match(await page.inputValue('#place-to'),/Oregon/);
    state.fail = true;
    await compare.click();
    await ready(page,'site-comparison-status','error');
    const pending = { path:'/history', started:pause(), release:pause() };
    state.gate = pending;
    await compare.click();
    await pending.started.promise;
    await ready(page,'site-comparison-status','loading');
    await page.fill('#place-to','Changed');
    pending.release.resolve();
    await ready(page,'site-comparison-status','idle');
    await search('to','Springfield');
    await page.selectOption('#matches-to','1');
    await compare.click();
    await ready(page,'site-comparison-status','success');
    assert.match(await page.innerText('#site-results'),/Oregon/);
  }
  await page.locator('#catalogue-load').click();
  await page.waitForFunction(() => document.querySelector('#target-select').options.length > 4);
  const id = await page
    .locator('#target-select option')
    .filter({ hasText: /Andromeda Galaxy/i })
    .first()
    .getAttribute('value');
  await page.locator('#target-select').selectOption(id);
  await page.locator('#planner-date').fill('2026-10-24');
  await shot('forms', '#planner-date');
  await page.locator('#skytrack-load').click();
  await ready(page, 'skytrack-status', 'success');
  assert.match(await page.locator('#skytrack-status').innerText(), /Andromeda.*Europe\/London/);
  await shot('path', '#skytrack-chart');
  await page.locator('#skytrack-table').locator('..').locator('summary').click();
  assert.match(await page.locator('#skytrack-table').innerText(), /25 Oct · 01:00 BST/);
  assert.match(await page.locator('#skytrack-table').innerText(), /25 Oct · 01:00 GMT\s/);
  await shot('positions', '#skytrack-table');
  await overflow('track');
  await page.locator('#planner-build').click();
  await ready(page, 'planner-status', 'success');
  const pos = await page.locator('#planner-status').boundingBox();
  assert.ok(pos.y > 0 && pos.y < 750, 'Planner result shown immediately');
  assert.equal(await page.locator('#planner-windows li').count(), 3);
  assert.match(await page.locator('#planner-windows').innerText(), /overlap/);
  assert.equal(calls.filter((c) => c.route === '/skytrack').length, 1);
  await shot('windows', '#planner-windows');
  await page.locator('#planner-table').locator('..').locator('summary').click();
  await overflow('planner records');
  await shot('samples', '#planner-table');
  const scroll = page.locator('#planner-table .ds-table-scroll');
  if (await scroll.evaluate((n) => n.scrollWidth > n.clientWidth)) {
    await scroll.focus();
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(
      () => document.querySelector('#planner-table .ds-table-scroll').scrollLeft > 0
    );
    const finalVisible = await scroll.evaluate((n) => {
      n.scrollLeft = n.scrollWidth;
      return (
        n.querySelector('thead th:last-child').getBoundingClientRect().right <=
        n.getBoundingClientRect().right + 1
      );
    });
    assert.ok(finalVisible, 'The last column can be reached inside the scroll region');
  }
  const axe = await new AxeBuilder({ page }).include('#darksky-advanced-tools').analyze();
  violations.push(
    ...axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id)
  );
  assert.deepEqual(violations, []);
  if (width === 412) {
    const location = async (lat) =>
      page.evaluate(
        ({ lat, site, points }) =>
          window.dispatchEvent(
            new CustomEvent('oaj:darksky-search-results', { detail: { ...site, latitude: lat, points } })
          ),
        { lat, site, points }
      );
    const gate = { path: '/history', started: pause(), release: pause() };
    state.gate = gate;
    await page.locator('#history-load').click();
    await gate.started.promise;
    await ready(page, 'history-status', 'loading');
    await location(54);
    await page.locator('#history-load').click();
    await ready(page, 'history-status', 'success');
    gate.release.resolve();
    await page.waitForFunction(() =>
      document.getElementById('history-status').textContent.includes('54.000')
    );
    assert.equal(await page.locator('#planner-windows li').count(), 0);
    await page.locator('#directions-load').click();
    await ready(page, 'directions-status', 'success');
    await page.locator('#directions-altitude').selectOption('45');
    assert.equal(await page.locator('#directions-chart svg').count(), 0);
    state.emptyHistory = true;
    await page.locator('#history-load').click();
    await ready(page, 'history-status', 'empty');
    await shot('empty', '#history-status');
    await page.locator('#planner-date').fill('2026-10-25');
    state.noDark = true;
    await page.locator('#planner-build').click();
    await ready(page, 'planner-status', 'empty');
    await page.locator('#target-select').selectOption({ index: 2 });
    assert.equal(await page.locator('#skytrack-chart svg').count(), 0);
    state.fail = true;
    await page.locator('#skytrack-load').click();
    await ready(page, 'skytrack-status', 'error');
    await shot('error', '#skytrack-status');
    const before = calls.length;
    await page.locator('[data-feature-panel="history"] > summary').click();
    await page.locator('#feature-directions').uncheck();
    await page.reload({ waitUntil: 'networkidle' });
    await summary.click();
    await page.waitForFunction(
      () => document.getElementById('darksky-advanced-tools').dataset.loaded === 'true'
    );
    assert.equal(await page.locator('#feature-history').isChecked(), true);
    assert.equal(await page.locator('[data-feature-panel="history"]').evaluate((n) => n.open), false);
    assert.equal(await page.locator('#feature-directions').isChecked(), false);
    assert.equal(calls.length, before);
    // A UK place search must use the public Welsh site even if a general geocoder ranks a namesake first.
    state.emptyHistory = false;
    await page.locator('#darksky-location-input').fill('Elan Valley, Wales');
    await page.locator('#darksky-search-btn').click();
    await page.waitForFunction(() => window.oajGetDarkSkyResult?.()?.label.includes('Elan Valley Visitor Centre'));
    assert.match(await page.locator('#advanced-location-status').innerText(), /Elan Valley Visitor Centre.*Powys, Wales/);
    assert.equal(calls.findLast(c => c.route === '/' && c.body.radiusKm > 1).body.latitude, 52.2694);
    await page.locator('[data-feature-panel="history"] > summary').click();
    await page.locator('#history-load').click();
    await ready(page, 'history-status', 'success');
    const locationHistory = calls.findLast(c => c.route === '/history').body;
    assert.equal(locationHistory.latitude, 52.2694);
    assert.equal(locationHistory.longitude, -3.5724);
    await checkNightControls(page, calls, state);
  }
  assert.deepEqual(errors, []);
  await context.close();
  console.log('PASS populated responsive review at ' + width + ' CSS pixels');
}

async function checkHistoryRange(page, calls, state) {
  const button = page.locator('#history-load');
  const records = page.locator('#history-table tbody tr');
  const commit = (field, value, events = ['change']) =>
    field.evaluate((node, [next, types]) => {
      node.value = next;
      for (const type of types) node.dispatchEvent(new Event(type, { bubbles: true }));
    }, [value, events]);
  const checkCleared = async () => {
    await ready(page, 'history-status', 'idle');
    assert.equal(await records.count(), 0);
    assert.equal(await page.locator('#history-chart svg').count(), 0);
    assert.ok(await button.isEnabled());
  };
  for (const [id, initial, changed] of [['from', '2026-01', '2026-02'], ['to', '2026-12', '2026-11']]) {
    const field = page.locator('#history-' + id);
    await commit(field, initial, ['input', 'change']);
    assert.equal(await records.count(), 12, 'Same-value events preserve the completed result');
    const before = calls.length;
    await commit(field, changed);
    await checkCleared();
    await commit(field, initial);
    assert.equal(calls.length, before, 'Editing a range must not start a lookup');
    for (const events of [['change'], []]) {
      const gate = { path: '/history', started: pause(), release: pause() };
      state.gate = gate;
      await button.click();
      await gate.started.promise;
      const response = page.waitForResponse(r => new URL(r.url()).pathname === '/history' &&
        r.request().method() === 'POST');
      try {
        await commit(field, initial);
        assert.ok(await button.isDisabled(), 'Duplicate picker event preserves pending request');
        await commit(field, changed, events);
      } finally {
        gate.release.resolve();
      }
      await (await response).finished();
      await checkCleared();
      await commit(field, initial, ['input', 'change']);
    }
    await button.click();
    await ready(page, 'history-status', 'success');
  }
  const to = page.locator('#history-to');
  const before = calls.length;
  await commit(to, '2026-11', []);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await checkCleared();
  for (const invalid of ['', '2025-12']) {
    await commit(to, invalid);
    await button.click();
    await ready(page, 'history-status', 'error');
    assert.equal(calls.length, before);
  }
  await commit(to, '2026-12');
  await button.click();
  await ready(page, 'history-status', 'success');
}

async function checkNightControls(page, calls, state) {
  state.noDark = false;
  const path = page.locator('#skytrack-load'), planner = page.locator('#planner-build');
  const target = page.locator('#target-select'), date = page.locator('#planner-date');
  async function actionsDisabled(expected) {
    assert.deepEqual([await path.isDisabled(), await planner.isDisabled()], [expected, expected]);
  }
  async function nativeCommit(field, value, events) {
    await field.evaluate((node, [value, events]) => {
      node.value = value;
      for (const type of events) node.dispatchEvent(new Event(type, { bubbles: true }));
    }, [value, events]);
  }
  await page.locator('#catalogue-load').click();
  await page.waitForFunction(() => !!document.querySelector('#target-select option[value="m82"]'));
  await actionsDisabled(true);
  await nativeCommit(date, '2026-12-06', ['change']);
  await actionsDisabled(true);
  const before = calls.length;
  await nativeCommit(target, 'm82', ['change']);
  await actionsDisabled(false);
  assert.equal(calls.length, before, 'Picker commits do not request modeled data');
  const gate = { path: '/skytrack', started: pause(), release: pause() };
  state.gate = gate;
  await path.tap();
  await gate.started.promise;
  await target.dispatchEvent('change');
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  assert.equal(await path.isDisabled(), true, 'A second event for the same value preserves the pending request');
  assert.equal(await planner.isEnabled(), true);
  gate.release.resolve();
  await ready(page, 'skytrack-status', 'success');
  await planner.tap();
  await ready(page, 'planner-status', 'success');
  for (const key of ['skytrack', 'planner'])
    assert.match(await page.locator('#' + key + '-status').innerText(), /Cigar Galaxy.*Elan Valley Visitor Centre.*6 Dec 2026/);
  const requests = calls.slice(before).filter(c => c.route === '/skytrack');
  assert.equal(requests.length, 1, 'Both results reuse M82 geometry');
  const input = requests[0].body;
  assert.equal(input.targets[0].catalog_id, 'M82');
  assert.equal(input.period.date, '2026-12-06');
  assert.deepEqual([input.site.latitude_deg, input.site.longitude_deg], [52.2694, -3.5724]);
  await nativeCommit(date, '', ['change']);
  await actionsDisabled(true);
  assert.equal(await page.locator('#skytrack-chart svg, #planner-windows li').count(), 0);
  assert.match(await page.locator('#planner-status').innerText(), /Choose an observing date/);
  await nativeCommit(date, '2026-12-06', ['input', 'change']);
  await actionsDisabled(false);
  await page.locator('#feature-planner').uncheck();
  assert.equal(await planner.isHidden(), true);
  assert.equal(await path.isEnabled(), true);
  await page.locator('#feature-planner').check();
  await actionsDisabled(false);
  // Nearby brightness sampling is optional for computing a path at a resolved observing site.
  for (const fail of [true, false]) {
    const finder = { started: pause(), release: pause(), fail };
    state.finderGate = finder;
    await page.locator('#darksky-search-btn').tap();
    await finder.started.promise;
    try {
      await actionsDisabled(false);
      await path.tap();
      await ready(page, 'skytrack-status', 'success');
    } finally {
      finder.release.resolve();
    }
    await page.waitForFunction(() => !document.getElementById('darksky-search-btn').disabled);
    assert.equal(await page.locator('#skytrack-chart svg').count(), 1);
    await actionsDisabled(false);
  }
}
async function runMobileAcceptance() {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    for (const w of [320, 360, 412, 768, 1280]) await exercise(browser, w);
  } finally {
    await browser.close();
  }
}
module.exports = { runMobileAcceptance };
if (require.main === module)
  runMobileAcceptance().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
