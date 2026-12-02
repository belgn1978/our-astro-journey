const { chromium } = require('playwright');
const AxeBuilder = require('@axe-core/playwright').default;
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve('dist');
const sourceBase = process.env.OAJ_SOURCE_BASE || 'http://127.0.0.1:4173';
const astroBase = process.env.OAJ_ASTRO_BASE || 'http://127.0.0.1:4174';
const reportDir = 'reports/accessibility';
fs.mkdirSync(reportDir, { recursive: true });
function htmlFiles(directory = root) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? htmlFiles(file) : entry.isFile() && entry.name.endsWith('.html') ? [file] : [];
  });
}
const urls = [...new Set(htmlFiles().flatMap((file) => {
  const rel = path.relative(root, file).split(path.sep).join('/');
  if (rel === 'index.html') return ['/', '/index.html'];
  if (rel.endsWith('/index.html')) return [`/${rel.slice(0, -'index.html'.length)}`, `/${rel}`];
  return [`/${rel}`];
}))];
const viewports = [{ name: 'mobile', width: 390, height: 844 }, { name: 'desktop', width: 1365, height: 900 }];

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  const report = { pages: urls.length, viewports: viewports.map(x => x.name), standard: 'WCAG 2.2 A/AA plus best-practice axe rules', results: {} };
  for (const viewport of viewports) {
    for (const [variant, base] of [['source', sourceBase], ['astro', astroBase]]) {
      const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
      const page = await context.newPage();
      // Keep legacy absolute same-site redirects inside this source/Astro variant.
      await page.route('https://ourastrojourney.co.uk/**', route => {
        const destination = new URL(route.request().url());
        const localUrl = `${base}${destination.pathname}${destination.search}`;
        return route.fetch({ url: localUrl }).then(response => route.fulfill({ response }));
      });
      const results = [];
      for (const url of urls) {
        await page.goto(`${base}${url}`, { waitUntil: 'domcontentloaded' });
        if (url === '/target.html' || url.startsWith('/target.html?')) {
          await page.locator('#target-detail').waitFor({ state: 'attached' });
        }
        // The news calendar is populated by a DOMContentLoaded listener. Playwright's
        // domcontentloaded navigation can resolve before that handler finishes, so wait
        // for the mobile list before auditing to avoid a race in the dynamic scroll region.
        if (viewport.name === 'mobile' && url === '/news.html') {
          await page.locator('#mobileUpcomingList .mobile-upcoming-days').waitFor({ state: 'attached' });
        }
        if (viewport.name === 'mobile' && url === '/news.html') {
          const diagnostics = await page.evaluate(() => {
            const root = document.documentElement;
            const body = document.body;
            const focusable = [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')]
              .filter((element) => {
                const style = getComputedStyle(element);
                return element.getClientRects().length > 0 && style.display !== 'none' &&
                  style.visibility !== 'hidden' && !element.closest('[aria-hidden="true"],[hidden]');
              })
              .slice(0, 60)
              .map((element) => ({
                tag: element.tagName.toLowerCase(),
                id: element.id || null,
                className: typeof element.className === 'string' ? element.className : null,
                tabindex: element.getAttribute('tabindex'),
                disabled: Boolean(element.disabled),
              }));
            const scrollRegions = [...document.querySelectorAll('html,body,*')]
              .filter((element) => {
                const style = getComputedStyle(element);
                return (/(auto|scroll|overlay)/.test(style.overflowX) && element.scrollWidth > element.clientWidth + 1) ||
                  (/(auto|scroll|overlay)/.test(style.overflowY) && element.scrollHeight > element.clientHeight + 1);
              })
              .slice(0, 30)
              .map((element) => ({
                tag: element.tagName.toLowerCase(),
                id: element.id || null,
                className: typeof element.className === 'string' ? element.className : null,
                clientWidth: element.clientWidth,
                scrollWidth: element.scrollWidth,
                clientHeight: element.clientHeight,
                scrollHeight: element.scrollHeight,
                overflowX: getComputedStyle(element).overflowX,
                overflowY: getComputedStyle(element).overflowY,
                tabindex: element.getAttribute('tabindex'),
              }));
            return {
              viewport: { width: innerWidth, height: innerHeight },
              root: {
                clientWidth: root.clientWidth, scrollWidth: root.scrollWidth,
                clientHeight: root.clientHeight, scrollHeight: root.scrollHeight,
                overflowX: getComputedStyle(root).overflowX,
                overflowY: getComputedStyle(root).overflowY,
              },
              body: {
                clientWidth: body.clientWidth, scrollWidth: body.scrollWidth,
                clientHeight: body.clientHeight, scrollHeight: body.scrollHeight,
                overflowX: getComputedStyle(body).overflowX,
                overflowY: getComputedStyle(body).overflowY,
              },
              mobileUpcoming: {
                childCount: document.querySelector('#mobileUpcomingList')?.children.length ?? 0,
                toggleCount: document.querySelectorAll('#mobileUpcomingList button').length,
                dayCount: document.querySelectorAll('#mobileUpcomingList .mobile-upcoming-day').length,
              },
              scrollRegions,
              focusable,
            };
          });
          report.runtime ??= {};
          report.runtime[`${variant}-news-mobile`] = diagnostics;
          console.log(`News mobile runtime diagnostic (${variant}): ${JSON.stringify(diagnostics)}`);
        }
        const audit = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
          .analyze();
        for (const violation of audit.violations) {
          for (const node of violation.nodes) {
            results.push({
              id: violation.id,
              impact: violation.impact,
              help: violation.help,
              target: node.target.join(' '),
              summary: node.failureSummary || '',
              url,
            });
          }
        }
      }
      report.results[`${variant}-${viewport.name}`] = results;
      await context.close();
    }
  }
  await browser.close();

  const fingerprints = (items) => new Set(items.map((x) => `${x.id}|${x.url}|${x.target}`));
  const introduced = [];
  for (const viewport of viewports) {
    const baseline = fingerprints(report.results[`source-${viewport.name}`]);
    for (const issue of report.results[`astro-${viewport.name}`]) {
      if (!baseline.has(`${issue.id}|${issue.url}|${issue.target}`)) introduced.push({ viewport: viewport.name, ...issue });
    }
  }
  report.introducedInAstro = introduced;
  report.totals = Object.fromEntries(Object.entries(report.results).map(([key, values]) => [key, values.length]));
  fs.writeFileSync(path.join(reportDir, 'axe-regression.json'), `${JSON.stringify(report, null, 2)}\n`);
  const lines = [
    '# Accessibility regression comparison',
    '',
    `Audited ${urls.length} route variants at mobile and desktop widths against WCAG 2.2 A/AA and axe best-practice rules.`,
    '',
    '| Set | Axe node findings |', '|---|---:|',
    ...Object.entries(report.totals).map(([key, value]) => `| ${key} | ${value} |`),
    '',
    `New Astro-only findings: ${introduced.length}.`,
    '',
    'Findings already present in the current production source are listed for comparison and are not counted as migration regressions.',
  ];
  fs.writeFileSync(path.join(reportDir, 'axe-regression.md'), `${lines.join('\n')}\n`);
  console.log(lines.join('\n'));
  if (introduced.length) {
    console.error(introduced.slice(0, 30));
    process.exitCode = 1;
  }
})().catch((error) => { console.error(error); process.exit(1); });
