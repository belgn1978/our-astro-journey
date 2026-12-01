const fs = require('node:fs');
const assert = require('node:assert/strict');

const read = (path) => fs.readFileSync(path, 'utf8');
const header = read('src/components/SiteHeader.astro');
const footer = read('src/components/SiteFooter.astro');
const layout = read('src/layouts/BaseLayout.astro');
const editorial = read('src/layouts/EditorialLayout.astro');
const sectionPage = read('src/layouts/SectionPageLayout.astro');
const schema = read('src/content.config.ts');
const routes = fs.readdirSync('src/pages', { recursive: true }).filter((file) => String(file).endsWith('.astro'));

assert.match(header, /<header\s/);
assert.match(header, /<nav\s/);
assert.match(header, /<a\s/);
assert.doesNotMatch(header, /set:html/);
assert.match(footer, /<footer\s/);
assert.match(footer, /<nav\s/);
assert.doesNotMatch(footer, /set:html/);
assert.match(layout, /<SiteHeader\s+header=\{page\.data\.headerData\}/);
assert.match(layout, /<SiteFooter\s+footer=\{page\.data\.footerData\}/);
assert.match(schema, /loader: glob\(/);
assert.match(schema, /editorialType: z\.enum\(\['article', 'review', 'interview'\]\)/);
assert.match(editorial, /editorial-header/);
assert.match(editorial, /page\.data\.headline/);
assert.match(sectionPage, /page\.data\.pageHeading/);
assert.ok(routes.length >= 34, `Expected explicit Astro routes, found ${routes.length}`);
assert.ok(routes.includes('index.astro'));
assert.ok(routes.includes('reviews/entries/draco-first-look.astro'));
assert.ok(!routes.some((file) => String(file).includes('[...slug]')));
assert.ok(!fs.existsSync('scripts/extract-astro-content.mjs'));

console.log('PASS: Native collection routes, reusable Astro layouts, and typed editorial templates are present.');
