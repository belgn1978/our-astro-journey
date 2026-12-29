import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const origin = 'https://ourastrojourney.co.uk';

// Load the same four trusted data files and renderer that power the live planner.
export async function buildTargetGuides(output) {
  globalThis.window = {};
  try {
    await import('../assets/js/target-data.js');
    await import('../assets/js/target-data-messier.js');
    await import('../assets/js/target-data-messier-extra.js');
    await import('../assets/js/target-data-notable.js');
    await import('../assets/js/target-catalogue.js');
    await writeGuides(output, window.OAJ_TARGET_CATALOGUE);
  } finally {
    delete globalThis.window;
  }
}

async function writeGuides(output, { targets, guidePath, guideMarkup, escapeHtml }) {
  const template = (await readFile('target.html', 'utf8')).replace(/(href|src)="\.\//g, '$1="/');
  const paths = new Set();
  for (const target of targets) {
    const path = guidePath(target.id);
    if (!/^\/targets\/[a-z0-9-]+\/$/.test(path) || paths.has(path)) {
      throw new Error('Invalid or duplicate guide path ' + path);
    }
    paths.add(path);
    const url = origin + path;
    const code = target.catalogue.split(' · ')[0];
    const label = target.name === code ? code : target.name + ' (' + code + ')';
    const title = escapeHtml(label + ' astrophotography guide');
    const description = escapeHtml(`Find ${label} in ${target.constellation}. Plan your framing for ${target.size}, check local visibility and estimate imaging time for your sky.`);
    const head = `<title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <style>
      .target-hero-overlay h1,.target-detail-grid,.target-card {overflow-wrap:anywhere}
      .target-main-column,.target-planner-card {min-width:0}
      @media(max-width:600px){.target-hero-overlay h1{font-size:clamp(2rem,9vw,2.7rem)}}
    </style>`;
    const html = template
      .replace(/<title>.*?<\/title><meta name="description"[^>]*>/, () => head)
      .replace('<div id="target-detail" aria-live="polite"></div>',
        () => `<div id="target-detail" data-target-id="${target.id}">${guideMarkup(target)}</div>`);
    if (!html.includes(`rel="canonical" href="${url}"`) || !html.includes('id="target-plan"') ||
        !html.includes('id="fov-planner-host"') || !html.includes('<h1>' + escapeHtml(target.name) + '</h1>') ||
        /(?:src|href)="\.\//.test(html) || /\b(?:NaN|undefined)\b/.test(html)) {
      throw new Error('Incomplete static guide ' + path);
    }
    const dir = join(output, path);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'index.html'), html);
  }

  // Publish a sitemap from the current catalogue, including newly added objects.
  const source = await readFile('sitemap.xml', 'utf8');
  const entries = [...paths].map(path => `  <url><loc>${origin}${path}</loc></url>`).join('\n');
  const sitemap = source.replace('  <!-- generated-target-guides -->', entries);
  if (sitemap === source || !paths.size || sitemap.includes('target.html?id=')) throw new Error('Invalid guide sitemap');
  await writeFile(join(output, 'sitemap.xml'), sitemap);
  console.log('Generated ' + paths.size + ' target guides and sitemap entries');

  // Pages has no server redirect rules. Provide instant redirects and plain fallback links.
  const legacy = join(output, 'reviews/entries');
  await mkdir(legacy, { recursive: true });
  for (const [name, label] of [['privacy', 'Privacy policy'], ['terms', 'Terms of use']]) {
    const path = '/' + name + '.html';
    await writeFile(join(legacy, name + '.html'), `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${path}">
<title>${label} moved | Our Astro Journey</title>
<meta name="description" content="Continue to the current ${label} page for Our Astro Journey.">
<link rel="canonical" href="${origin}${path}"></head>
<body><h1>${label}</h1><a href="${path}">Continue to ${label}</a></body></html>`);
  }
}
