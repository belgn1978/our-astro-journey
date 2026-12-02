const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;

const root = path.resolve('.');
const types = { '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript' };

function serve() {
  const server = http.createServer((request, response) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { response.writeHead(400).end(); return; }
    const target = path.resolve(root, '.' + pathname);
    if (!target.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
    fs.readFile(target, (error, content) => {
      if (error) { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'content-type': types[path.extname(target)] || 'application/octet-stream' });
      response.end(content);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

(async () => {
  const server = await serve();
  const address = server.address();
  const url = 'http://127.0.0.1:' + address.port + '/experiments/darkskysites-prototype/index.html';
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const failures = [];
  try {
    for (const [name, viewport, mobile] of [
      ['mobile', { width: 390, height: 844 }, true],
      ['desktop', { width: 1280, height: 900 }, false]
    ]) {
      const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const pageErrors = [], externalRequests = [];
      page.on('pageerror', error => pageErrors.push(error.message));
      page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:')) externalRequests.push(request.url()); });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: 'Plan with the sky model' }).waitFor();
      const checks = await page.evaluate(() => ({
        noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth,
        fixtureLabelVisible: document.querySelector('.fixture-banner').innerText.includes('NOT LIVE DATA'),
        finderFixtureCards: document.querySelectorAll('#finder-results .result-card').length === 2,
        finderDisabled: document.querySelector('#finder-form button').disabled,
        everyFinderCardCredited: [...document.querySelectorAll('#finder-results .result-card .attribution a')].length === 2,
        historyAndDirectionCharts: document.querySelectorAll('svg[role="img"]').length === 2,
        chartRegionsFocusable: [...document.querySelectorAll('.chart-wrap')].every(node => node.tabIndex === 0 && node.getAttribute('aria-label')),
        historyGapNamed: [...document.querySelectorAll('#history-chart svg text')].some(node => node.textContent === 'Unavailable'),
        equivalentTables: document.querySelectorAll('.chart-table').length === 3,
        plannerDisabled: document.querySelector('#planner-form button').disabled,
        noApiScript: ![...document.scripts].some(script => /darksky-proxy|api\.darkskysites/.test(script.src))
      }));
      const accessibility = await new AxeBuilder({ page }).analyze();
      if (Object.values(checks).some(value => !value)) failures.push(name + ': failed layout/fixture checks ' + JSON.stringify(checks));
      if (accessibility.violations.length) failures.push(name + ': axe violations ' + JSON.stringify(accessibility.violations.map(v => ({
        id: v.id, impact: v.impact, nodes: v.nodes.map(node => ({ target: node.target, summary: node.failureSummary }))
      }))));
      if (pageErrors.length) failures.push(name + ': browser errors ' + JSON.stringify(pageErrors));
      if (externalRequests.length) failures.push(name + ': unexpected network requests ' + JSON.stringify(externalRequests));
      console.log(JSON.stringify({ viewport: name, checks, axeViolations: accessibility.violations.length, consoleErrors: pageErrors.length, externalRequests: externalRequests.length }));
      await context.close();
    }
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
  if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
})().catch(error => { console.error(error); process.exit(1); });
