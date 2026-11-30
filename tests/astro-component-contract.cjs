const fs = require('node:fs');
const assert = require('node:assert/strict');

const read = (path) => fs.readFileSync(path, 'utf8');
const header = read('src/components/SiteHeader.astro');
const footer = read('src/components/SiteFooter.astro');
const layout = read('src/layouts/BaseLayout.astro');
const route = read('src/pages/[...slug].astro');
const extractor = read('scripts/extract-astro-content.mjs');
const schema = read('src/content.config.ts');

assert.match(header, /<header\s/);
assert.match(header, /<nav\s/);
assert.match(header, /<a\s/);
assert.doesNotMatch(header, /set:html/);
assert.match(footer, /<footer\s/);
assert.match(footer, /<nav\s/);
assert.doesNotMatch(footer, /set:html/);
assert.match(layout, /<SiteHeader\s+header=\{page\.data\.headerData\}/);
assert.match(layout, /<SiteFooter\s+footer=\{page\.data\.footerData\}/);
assert.match(route, /import \{ getCollection, render \} from 'astro:content'/);
assert.match(route, /const \{ Content \} = await render\(page\)/);
assert.match(route, /<Content \/>/);
assert.match(extractor, /headerData,/);
assert.match(extractor, /beforeHeaderData,/);
assert.match(extractor, /footerData,/);
assert.doesNotMatch(extractor, /headerHtml:|beforeHeaderHtml,|footerHtml:/);
assert.match(schema, /headerData: headerSchema/);
assert.match(schema, /footerData: footerSchema/);

console.log('PASS: Astro routes render typed content with reusable Astro navigation and footer components.');
