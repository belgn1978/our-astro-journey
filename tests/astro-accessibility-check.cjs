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
          await page.waitForFunction(() => {
            const list = document.querySelector('#mobileUpcomingList');
            return list?.querySelectorAll('.mobile-upcoming-day').length === 7 &&
              list.querySelectorAll('button').length === 1;
          });
          // The list is populated by a DOMContentLoaded listener. Wait for the
          // rendered calendar layout to settle before Axe inspects scroll regions.
          await page.evaluate(() => new Promise(resolve => {
            requestAnimationFrame(() => requestAnimationFrame(resolve));
          }));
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
