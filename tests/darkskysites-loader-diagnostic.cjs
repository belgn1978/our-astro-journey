// Diagnostic only: records generated script paths and loader readiness without live API requests.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const ORIGIN = 'http://127.0.0.1:4178';
const WORKER_HOST = 'oaj-darksky-proxy.matt-f77.workers.dev';

async function diagnose(viewport) {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const diagnostic = {
    viewport,
    pageErrors: [],
    consoleErrors: [],
    scriptRequests: [],
    scriptResponses: [],
    requestFailures: [],
    workerRequests: []
  };

  page.on('pageerror', error => diagnostic.pageErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') diagnostic.consoleErrors.push(message.text());
  });
  page.on('request', request => {
    const url = new URL(request.url());
    if (request.resourceType() === 'script') diagnostic.scriptRequests.push(url.href);
    if (url.hostname === WORKER_HOST) diagnostic.workerRequests.push(url.pathname);
  });
  page.on('response', response => {
    if (response.request().resourceType() === 'script') {
      diagnostic.scriptResponses.push({ status: response.status(), url: response.url() });
    }
  });
  page.on('requestfailed', request => {
    diagnostic.requestFailures.push({
      url: request.url(),
      error: request.failure()?.errorText || 'unknown'
    });
  });

  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === ORIGIN) return route.continue();
    if (url.hostname === WORKER_HOST) diagnostic.workerRequests.push(url.pathname);
    return route.abort();
  });

  try {
    await page.goto(ORIGIN + '/dark-skies.html', { waitUntil: 'networkidle' });
    const advanced = page.locator('#darksky-advanced-tools');
    assert.equal(await advanced.evaluate(node => node.open), false, 'Advanced Tools should start collapsed');
    await advanced.locator(':scope > summary').click();

    try {
      await page.waitForFunction(() => {
        const state = document.querySelector('#darksky-advanced-tools')?.dataset.loaded;
        return state === 'true' || state === 'false';
      }, undefined, { timeout: 6000 });
    } catch {
      // Capture the page state below. The assertion reports the ready-state failure.
    }

    diagnostic.dom = await page.evaluate(() => {
      const advanced = document.querySelector('#darksky-advanced-tools');
      const status = document.querySelector('#advanced-loading-status');
      return {
        open: advanced?.open ?? null,
        loaded: advanced?.dataset.loaded ?? null,
        loadingMessage: status?.textContent?.trim() ?? null,
        loadError: advanced?.dataset.loadError || null,
        scripts: [...document.scripts].map(script => ({
          src: script.src || null,
          type: script.type || null,
          inlineStart: script.src ? null : script.textContent.trim().slice(0, 180)
        })),
        javascriptResources: performance.getEntriesByType('resource')
          .filter(entry => entry.name.includes('.js') || entry.name.includes('.mjs'))
          .map(entry => ({ name: entry.name, duration: Math.round(entry.duration), size: entry.transferSize }))
      };
    });

    diagnostic.apiCallsBeforeFinder = [...new Set(diagnostic.workerRequests)];
    diagnostic.ready = diagnostic.dom.loaded === 'true';
    if (!diagnostic.ready || diagnostic.pageErrors.length || diagnostic.requestFailures.some(item => item.url.includes('.js') || item.url.includes('.mjs'))) {
      console.error('DARKSKYSITES_LOADER_DIAGNOSTIC ' + JSON.stringify(diagnostic));
    }
    assert.equal(diagnostic.ready, true, 'Advanced Tools loader must reach ready state; state=' + diagnostic.dom.loaded + '; error=' + (diagnostic.dom.loadError || 'none'));
    assert.deepEqual(diagnostic.pageErrors, [], 'page must have no uncaught JavaScript errors');
    assert.deepEqual(diagnostic.apiCallsBeforeFinder, [], 'opening Advanced Tools must not call the Worker');
    return diagnostic;
  } finally {
    await context.close();
    await browser.close();
  }
}

(async () => {
  const results = await Promise.allSettled([
    diagnose({ width: 390, height: 844 }),
    diagnose({ width: 1280, height: 900 })
  ]);
  let failed = false;
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      console.log('DARKSKYSITES_LOADER_RESULT ' + JSON.stringify(result.value));
    } else {
      failed = true;
      console.error('DARKSKYSITES_LOADER_FAILURE viewport=' +
        (index === 0 ? '390x844' : '1280x900') + ' error=' + result.reason.message);
    }
  });
  if (failed) process.exitCode = 1;
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
