import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = join(process.cwd(), 'dist');
const htmlFiles = [];
async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) await collect(file);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) htmlFiles.push(file);
  }
}

await collect(root);
const robotsTag = '<meta name="robots" content="noindex,nofollow,noarchive">';
const previewBanner = '<aside class="oaj-staging-notice" style="position:sticky;top:0;z-index:2147483647;padding:10px 14px;background:#ffe27a;color:#111;text-align:center;font:600 14px/1.4 system-ui,sans-serif">STAGING PREVIEW — no indexing or analytics; tracked affiliate, donation and campaign actions are disabled.</aside>';
const stagingGuard = `<script>window.__OAJ_ANALYTICS_DISABLED__=true;document.addEventListener('click',function(event){var link=event.target.closest('a');if(!link)return;var href=(link.getAttribute('href')||'').toLowerCase();if(link.hasAttribute('data-affiliate')||link.hasAttribute('data-oaj-support')||link.hasAttribute('data-dvo-link')||/aff=|clickref=|referralcode=|awin1?\.com|tradedoubler|ko-fi\.com|control\.ourastrojourney/.test(href)){event.preventDefault();event.stopImmediatePropagation();}},true);</script>`;

for (const file of htmlFiles) {
  let html = await readFile(file, 'utf8');
  // Keep legacy absolute same-site redirects inside the protected preview.
  html = html.replace(/(window\.location\.replace\(\s*['\"])https:\/\/ourastrojourney\.co\.uk(?=\/)/gi, '$1');
  html = html.replace(/<script\b[^>]*analytics-control\.js[^>]*>\s*<\/script>/gi, '');
  html = html.replace(/<meta\s+name=["']robots["'][^>]*>/gi, '');
  html = html.replace(/<\/head>/i, `${robotsTag}<script>window.__OAJ_ANALYTICS_DISABLED__=true;</script></head>`);
  html = html.replace(/<body\b[^>]*>/i, (tag) => `${tag}${previewBanner}`);
  html = html.replace(/<\/body>/i, `${stagingGuard}</body>`);
  await writeFile(file, html);
}

await writeFile(join(root, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log(`Prepared ${htmlFiles.length} noindex preview pages with analytics and tracked outbound actions disabled.`);
