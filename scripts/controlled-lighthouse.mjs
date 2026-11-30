import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const reportDirectory = 'reports/lighthouse';
await mkdir(reportDirectory, { recursive: true });
const chromePath = process.env.CHROME_BIN;
if (!chromePath) throw new Error('CHROME_BIN must identify the Playwright Chromium executable.');
const pages = [
  { id: 'home', path: 'index.html', device: 'mobile' },
  { id: 'dvo-interview', path: 'reviews/entries/death-valley-observatories-interview.html', device: 'mobile' },
  { id: 'iss-planner', path: 'iss-transit-planner.html', device: 'mobile' },
  { id: 'affiliate-links', path: 'affiliate-links.html', device: 'mobile' },
  { id: 'dwarf-mini-review', path: 'reviews/entries/index.html', device: 'mobile' },
  { id: 'home', path: 'index.html', device: 'desktop' },
];
const variants = [
  { id: 'source', base: 'http://127.0.0.1:4173' },
  { id: 'astro', base: 'http://127.0.0.1:4174' },
  { id: 'production', base: 'https://ourastrojourney.co.uk' },
];

for (let sample = 1; sample <= 3; sample++) {
  for (const page of pages) {
    for (const variant of variants) {
      const file = `${variant.id}-${page.id}-${page.device}-${sample}.json`;
      const args = [
        'lighthouse', `${variant.base}/${page.path}`, '--quiet',
        ...(page.device === 'mobile' ? ['--form-factor=mobile'] : ['--preset=desktop']),
        '--only-categories=performance,accessibility', '--output=json',
        `--output-path=${reportDirectory}/${file}`, `--chrome-path=${chromePath}`,
        '--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage',
      ];
      const result = spawnSync('npx', args, { stdio: 'inherit', env: process.env });
      if (result.status !== 0) throw new Error(`Lighthouse failed: ${variant.id} ${page.id} ${page.device} sample ${sample}`);
    }
  }
}

const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
const rows = [];
for (const page of pages) {
  const results = {};
  for (const variant of variants) {
    const samples = [];
    for (let sample = 1; sample <= 3; sample++) {
      const json = JSON.parse(await readFile(`${reportDirectory}/${variant.id}-${page.id}-${page.device}-${sample}.json`, 'utf8'));
      samples.push({
        performance: (json.categories.performance.score ?? 0) * 100,
        accessibility: (json.categories.accessibility.score ?? 0) * 100,
        lcp: json.audits['largest-contentful-paint'].numericValue / 1000,
        cls: json.audits['cumulative-layout-shift'].numericValue,
        tbt: json.audits['total-blocking-time'].numericValue,
        bytes: json.audits['total-byte-weight'].numericValue,
      });
    }
    results[variant.id] = Object.fromEntries(Object.keys(samples[0]).map(key => [key, median(samples.map(sample => sample[key]))]));
  }
  rows.push({ page: `${page.id} (${page.device})`, ...results });
}
const fmt = (value, unit = '') => `${Number.isFinite(value) ? (Number.isInteger(value) ? value : value.toFixed(2)) : 'n/a'}${unit}`;
const lines = [
  '# Controlled Lighthouse comparison',
  '',
  'Each cell is the median of three Lighthouse runs on the same GitHub Actions runner. Production is measured separately from the branch source snapshot and Astro output. Source and Astro use the same local static server with identical no-store headers and no compression; therefore their paired difference isolates the generated HTML/build change far better than a local preview versus GitHub Pages comparison. Production versus either local host also includes GitHub Pages CDN, gzip and cache effects.',
  '',
  '| Page/device | Variant | Performance | Accessibility | LCP | CLS | TBT | Total bytes |',
  '|---|---|---:|---:|---:|---:|---:|---:|',
];
for (const row of rows) {
  for (const id of ['source', 'astro', 'production']) {
    const r = row[id];
    lines.push(`| ${row.page} | ${id} | ${fmt(r.performance)} | ${fmt(r.accessibility)} | ${fmt(r.lcp, ' s')} | ${fmt(r.cls)} | ${fmt(r.tbt, ' ms')} | ${fmt(r.bytes, ' B')} |`);
  }
}
lines.push('', 'No performance improvement is inferred from a score alone. The paired source/Astro medians are the primary indicator of migration impact; run-to-run noise and page-specific LCP content should be considered before acting on small deltas.');
await writeFile(`${reportDirectory}/controlled-comparison.md`, `${lines.join('\n')}\n`);
await writeFile(`${reportDirectory}/controlled-comparison.json`, `${JSON.stringify(rows, null, 2)}\n`);
console.log(lines.join('\n'));
