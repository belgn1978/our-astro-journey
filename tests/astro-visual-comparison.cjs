const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');

const bases = {
  source: process.env.OAJ_SOURCE_BASE || 'http://127.0.0.1:4173',
  astro: process.env.OAJ_ASTRO_BASE || 'http://127.0.0.1:4174',
  production: 'https://ourastrojourney.co.uk'
};
const routes = [
  ['home', '/'],
  ['articles', '/articles.html'],
  ['reviews', '/reviews/entries/'],
  ['dvo-interview', '/reviews/entries/death-valley-observatories-interview.html'],
  ['affiliates', '/affiliate-links.html'],
  ['qr-landing', '/scan.html'],
  ['privacy', '/privacy.html']
];
const viewports = [
  ['mobile', { width: 390, height: 844, deviceScaleFactor: 1 }],
  ['desktop', { width: 1365, height: 900, deviceScaleFactor: 1 }]
];
const output = path.resolve('reports/visual-comparison');
const blocked = /google-analytics|googletagmanager|googleadservices|doubleclick|facebook|awin1/i;

(async () => {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const [pageName, route] of routes) {
      for (const [device, viewport] of viewports) {
        for (const [variant, base] of Object.entries(bases)) {
          const context = await browser.newContext({ viewport, reducedMotion: 'reduce', deviceScaleFactor: 1 });
          const page = await context.newPage();
          await page.route('**/*', async requestRoute => {
            const url = requestRoute.request().url();
            if (blocked.test(url)) return requestRoute.abort();
            return requestRoute.continue();
          });
          const response = await page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded', timeout: 45000 });
          if (!response || !response.ok()) throw new Error(`${variant} ${route}: HTTP ${response?.status() ?? 'no response'}`);
          await page.addStyleTag({ content: '*,*::before,*::after{scroll-behavior:auto!important;animation:none!important;transition:none!important;caret-color:transparent!important}' });
          await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 7000))]));
          await page.waitForTimeout(200);
          const filename = `${pageName}-${device}-${variant}.png`;
          await page.screenshot({ path: path.join(output, filename), animations: 'disabled' });
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  await fs.writeFile(path.join(output, 'comparison.json'), JSON.stringify({ bases, routes, viewports }, null, 2));
  console.log(`Captured ${routes.length * viewports.length * Object.keys(bases).length} controlled screenshots.`);
})().catch(error => { console.error(error); process.exit(1); });
