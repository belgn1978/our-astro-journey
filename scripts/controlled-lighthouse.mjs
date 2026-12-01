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
  { id: 'baseline', base: 'http://127.0.0.1:4175' },
  { id: 'source', base: 'http://127.0.0.1:4173' },
  { id: 'astro', base: 'http://127.0.0.1:4174' },
  { id: 'production', base: 'https://ourastrojourney.co.uk' },
];

const mediaPath = '/reviews/images/dwarf_app_20mb.mp4';
async function probeVideoRange(base, required) {
  try {
    const response = await fetch(base + mediaPath, { headers: { Range: 'bytes=0-1023' } });
    const result = { status: response.status, contentRange: response.headers.get('content-range'), contentLength: response.headers.get('content-length') };
    if (required && response.status !== 206) throw new Error(base + ' did not honor a 1 KiB Range request (HTTP ' + response.status + ').');
    if (response.status === 206) {
      const body = await response.arrayBuffer();
      result.receivedBytes = body.byteLength;
      if (required && body.byteLength !== 1024) throw new Error(base + ' returned ' + body.byteLength + ' range bytes instead of 1024.');
    } else {
      await response.body?.cancel();
    }
    return result;
  } catch (error) {
    if (required) throw error;
    return { error: String(error.message || error) };
  }
}
const mediaRangeChecks = {
  baseline: await probeVideoRange('http://127.0.0.1:4175', true),
  source: await probeVideoRange('http://127.0.0.1:4173', true),
  astro: await probeVideoRange('http://127.0.0.1:4174', true),
  production: await probeVideoRange('https://ourastrojourney.co.uk', false),
};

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
        '--blocked-url-patterns', 'https://www.googletagmanager.com/*',
        '--blocked-url-patterns', 'https://www.google-analytics.com/*',
        '--blocked-url-patterns', 'https://analytics.google.com/*',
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
    const requests = new Map();
    const signalRows = new Map();
    const lcpElements = [];
    const lcpPhaseRows = new Map();
    const lcpBreakdowns = [];
    for (let sample = 1; sample <= 3; sample++) {
      const reportFile = reportDirectory + '/' + variant.id + '-' + page.id + '-' + page.device + '-' + sample + '.json';
      const json = JSON.parse(await readFile(reportFile, 'utf8'));
      const lcpAudit = json.audits['largest-contentful-paint-element'];
      const lcpNode = lcpAudit?.details?.items?.[0]?.node;
      lcpElements.push(lcpNode?.snippet || lcpNode?.nodeLabel || 'not reported');
      const lcpBreakdown = json.audits['lcp-breakdown-insight']?.details?.items?.[0];
      lcpBreakdowns.push({ nodeLabel: lcpNode?.nodeLabel, selector: lcpNode?.selector, path: lcpNode?.path, breakdown: lcpBreakdown });
      const phaseItems = json.audits['lcp-breakdown-insight']?.details?.items || [];
      for (const item of phaseItems) {
        const phase = item.phase || item.subitem || item.name || item.statistic;
        const duration = item.duration ?? item.numericValue ?? item.value;
        if (phase && Number.isFinite(Number(duration))) {
          const prior = lcpPhaseRows.get(phase) || [];
          prior.push(Number(duration));
          lcpPhaseRows.set(phase, prior);
        }
      }
      samples.push({
        performance: (json.categories.performance.score ?? 0) * 100,
        accessibility: (json.categories.accessibility.score ?? 0) * 100,
        lcp: json.audits['largest-contentful-paint'].numericValue / 1000,
        cls: json.audits['cumulative-layout-shift'].numericValue,
        tbt: json.audits['total-blocking-time'].numericValue,
        bytes: json.audits['total-byte-weight'].numericValue,
      });
      const requestItems = json.audits['network-requests']?.details?.items || [];
      for (const item of requestItems) {
        if (!item.url || (item.transferSize ?? 0) < 30000) continue;
        let label = item.url;
        try {
          const parsed = new URL(item.url);
          label = parsed.host + parsed.pathname;
        } catch {}
        const old = requests.get(label) || { sizes: [], type: item.resourceType || 'other', statuses: [] };
        old.sizes.push(item.transferSize ?? 0);
        if (item.statusCode) old.statuses.push(item.statusCode);
        requests.set(label, old);
      }
      for (const id of ['uses-optimized-images', 'uses-responsive-images', 'modern-image-formats', 'uses-long-cache-ttl', 'render-blocking-resources']) {
        const audit = json.audits[id];
        if (!audit || audit.score === null || audit.score >= 1) continue;
        const signal = {
          savings: audit.details?.overallSavingsBytes ?? 0,
          details: (audit.details?.items || []).slice(0, 5).map(item => {
            const url = item.url || item.node?.nodeLabel || item.node?.snippet || '';
            return String(url).slice(0, 220);
          }),
        };
        const existing = signalRows.get(id) || [];
        existing.push(signal);
        signalRows.set(id, existing);
      }
    }
    results[variant.id] = Object.fromEntries(Object.keys(samples[0]).map(key => [key, median(samples.map(sample => sample[key]))]));
    delete results[variant.id].lcpElement;
    delete results[variant.id].lcpPhases;
    results[variant.id].lcpElement = lcpElements.sort((a, b) => lcpElements.filter(x => x === a).length - lcpElements.filter(x => x === b).length).at(-1);
    results[variant.id].lcpPhases = Object.fromEntries([...lcpPhaseRows].map(([phase, values]) => [phase, median(values)]));
    results[variant.id].lcpDetail = lcpBreakdowns.sort((a, b) => lcpBreakdowns.filter(x => JSON.stringify(x) === JSON.stringify(a)).length - lcpBreakdowns.filter(x => JSON.stringify(x) === JSON.stringify(b)).length).at(-1);
    results[variant.id].largeResources = [...requests.entries()]
      .map(([url, info]) => ({ url, type: info.type, medianTransferBytes: median(info.sizes), samples: info.sizes.length, statuses: [...new Set(info.statuses)] }))
      .sort((a, b) => b.medianTransferBytes - a.medianTransferBytes)
      .slice(0, 5);
    results[variant.id].auditSignals = [...signalRows.entries()].map(([id, items]) => ({
      id,
      medianSavingsBytes: median(items.map(item => item.savings)),
      affected: [...new Set(items.flatMap(item => item.details))].slice(0, 5),
    }));
  }
  rows.push({ page: page.id + ' (' + page.device + ')', ...results });
}
const fmt = (value, unit = '') => (Number.isFinite(value) ? (Number.isInteger(value) ? value : value.toFixed(2)) : 'n/a') + unit;
const lines = [
  '# Controlled Lighthouse comparison',
  '',
  'Each cell is the median of three Lighthouse runs on the same GitHub Actions runner. Production is measured separately from the branch source snapshot and Astro output. Source and Astro use the same local static server with identical no-store headers and no compression; therefore their paired difference isolates the generated HTML/build change far better than a local preview versus GitHub Pages comparison. Production versus either local host also includes production hosting and delivery effects. Analytics endpoints are blocked in every run.',
  '',
  '| Page/device | Variant | Performance | Accessibility | LCP | CLS | TBT | Total bytes |',
  '|---|---|---:|---:|---:|---:|---:|---:|',
];
for (const row of rows) {
  for (const id of ['baseline', 'source', 'astro', 'production']) {
    const r = row[id];
    lines.push('| ' + row.page + ' | ' + id + ' | ' + fmt(r.performance) + ' | ' + fmt(r.accessibility) + ' | ' + fmt(r.lcp, ' s') + ' | ' + fmt(r.cls) + ' | ' + fmt(r.tbt, ' ms') + ' | ' + fmt(r.bytes, ' B') + ' |');
  }
}
lines.push('', '## Largest measured resources', '', 'Each resource row is the median transfer size across its three runs. URLs are reduced to host and path, without query strings.', '');
for (const row of rows) {
  for (const id of ['baseline', 'source', 'astro', 'production']) {
    for (const asset of row[id].largeResources) {
      lines.push('- ' + row.page + ', ' + id + ': ' + asset.url + ' — ' + fmt(asset.medianTransferBytes, ' B') + ' (' + asset.type + ', ' + asset.samples + '/3 samples' + (asset.statuses.length ? ', HTTP ' + asset.statuses.join('/') : '') + ')');
    }
  }
}
lines.push('', '## Largest Contentful Paint diagnostics', '', 'The element label is the most frequently reported LCP candidate across three runs. Phase values are medians when Lighthouse reports the LCP breakdown insight; Lighthouse versions may omit that optional insight.', '');
for (const row of rows) {
  for (const id of ['baseline', 'source', 'astro', 'production']) {
    const result = row[id];
    lines.push('- ' + row.page + ', ' + id + ': candidate `' + String(result.lcpElement).replace(/`/g, "'") + '`; breakdown detail `' + JSON.stringify(result.lcpDetail).replace(/`/g, "'").slice(0, 600) + '`; phases ' + (Object.keys(result.lcpPhases).length ? Object.entries(result.lcpPhases).map(([phase, value]) => phase + '=' + fmt(value, ' ms')).join(', ') : 'details are recorded in the Lighthouse JSON'));
  }
}
lines.push('', '## Video byte-range probe', '', 'The staging test server and the live site are asked for only the first 1 KiB of the review video. A 206 response confirms that this audit does not need to transfer the full video to read its metadata.', '');
for (const id of ['baseline', 'source', 'astro', 'production']) {
  const check = mediaRangeChecks[id];
  lines.push('- ' + id + ': ' + (check.error || ('HTTP ' + check.status + (check.contentRange ? ', ' + check.contentRange : '') + (check.contentLength ? ', Content-Length ' + check.contentLength : '') + (check.receivedBytes !== undefined ? ', read ' + check.receivedBytes + ' bytes' : ''))));
}
lines.push('', '## Lighthouse optimization findings', '');
for (const row of rows) {
  for (const id of ['baseline', 'source', 'astro', 'production']) {
    for (const signal of row[id].auditSignals) {
      lines.push('- ' + row.page + ', ' + id + ', ' + signal.id + ': estimated savings ' + fmt(signal.medianSavingsBytes, ' B') + '; ' + (signal.affected.join('; ') || 'no request-level details'));
    }
  }
}
lines.push('', 'Baseline is the pre-image-optimization branch snapshot served by the same local static server; baseline-to-source isolates asset optimization under controlled local conditions. Source and Astro isolate framework output differences. Production also includes GitHub Pages delivery and caching. No performance improvement is inferred from a score alone; run-to-run noise and page-specific LCP content remain relevant.');
await writeFile(reportDirectory + '/controlled-comparison.md', lines.join('\n') + '\n');
await writeFile(reportDirectory + '/controlled-comparison.json', JSON.stringify(rows, null, 2) + '\n');
console.log(lines.join('\n'));
