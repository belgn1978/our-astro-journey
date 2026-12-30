const fs = require('node:fs/promises');

const article = '/reviews/entries/zulualpha-review-7b42c9.html';
const destinations = new Map([
  ['/index.html', '/'],
  ['/reviews/', '/reviews.html'],
  ['/reviews/index.html', '/reviews.html'],
  ['/reviews/entries/index.html', '/reviews/entries/'],
  ['/reviews/entries/privacy.html', '/privacy.html'],
  ['/reviews/entries/terms.html', '/terms.html'],
  ['/hubble-jwst-data-finder.html', '/hubble-jwst-fits-downloader.html'],
  [article, '/reviews/entries/zulualpha-interview.html'],
]);

// WebKit cannot fulfill a synthetic 302. Keep the real meta refresh and JS
// navigation, changing only their production origin in the test response.
function localize(html) {
  return html.replace(/(\burl\s*=\s*|location\.replace\(\s*['"])https:\/\/ourastrojourney\.co\.uk(?=\/)/gi, '$1');
}

async function isolateRedirects(page, base, source = false) {
  await page.route('https://ourastrojourney.co.uk/**', route => route.abort());
  for (const path of ['/reviews/', '/reviews/index.html', '/hubble-jwst-data-finder.html', article]) {
    await page.route(base + path, async route => {
      // The legacy server serves the repo root. Astro copies public/ into dist.
      if (source && path === article) {
        const html = await fs.readFile('public' + path, 'utf8');
        return route.fulfill({ contentType: 'text/html', body: localize(html) });
      }
      const response = await route.fetch({ maxRedirects: 0 });
      return route.fulfill({ response, body: localize(await response.text()) });
    });
  }
}

async function visit(page, base, url) {
  const target = destinations.get(url);
  const response = await page.goto(base + url, { waitUntil: target ? 'commit' : 'domcontentloaded' });
  if (target) {
    if (response?.status() !== 200) throw new Error('Missing redirect page: ' + base + url);
    await page.waitForURL(base + target, { waitUntil: 'domcontentloaded' });
  }
  return response;
}

module.exports = { isolateRedirects, visit, localize };
