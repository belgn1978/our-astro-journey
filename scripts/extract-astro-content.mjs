import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { stringify as yamlStringify } from 'yaml';
import { decodeHTML } from 'entities';

const root = process.cwd();
const outputRoot = join(root, 'src/content/pages');
const excluded = new Set(['.git', '.astro', 'dist', 'node_modules', 'src', 'tests', 'docs', 'backend-ionos']);
const checkOnly = process.argv.includes('--check');
const staleEntries = [];

async function publicHtml(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || excluded.has(entry.name)) continue;
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await publicHtml(fullPath));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.html')) files.push(fullPath);
  }
  return files;
}

function firstMatch(source, expression, fallback = '') {
  return expression.exec(source)?.[1]?.trim() ?? fallback;
}

function attribute(source, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return firstMatch(source, new RegExp(`\\b${escaped}\\s*=\\s*["']([^"']*)["']`, 'i'));
}

function attributes(source) {
  const result = {};
  for (const match of source.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    const [, name, doubleQuoted, singleQuoted, unquoted] = match;
    if (name.toLowerCase() === 'body') continue;
    const value = doubleQuoted ?? singleQuoted ?? unquoted ?? true;
    result[name] = typeof value === 'string' ? decodeHTML(value) : value;
  }
  return result;
}

function classify(route) {
  if (/^reviews\/entries\/(death-valley-observatories-interview|draco-first-look|seestar-s30-plus-first-look)\.html$/.test(route)) return 'article';
  if (/^reviews(\/entries)?\/index\.html$/.test(route) || route === 'reviews.html') return 'review-list';
  if (/^(dark-skies|iss-transit-planner|weather|targets|target-category|target)\.html$/.test(route)) return 'tool';
  if (/^(beginner-learning-path|common-beginner-mistakes|first-night-checklist|smart-telescope-setup|solar-eclipse-guide|start-here|useful-resources)\.html$/.test(route)) return 'guide';
  if (/^(gallery|moon-gallery|hubble-gallery)\.html$/.test(route)) return 'gallery';
  if (/^(privacy|terms)\.html$/.test(route)) return 'legal';
  if (/^(affiliate-links|scan)\.html$/.test(route)) return 'landing';
  if (/^(about|contact)\.html$/.test(route)) return 'information';
  return 'page';
}

function entryId(route) {
  if (route === 'index.html') return 'home';
  return route.replace(/\.html$/i, '').replaceAll('/', '--');
}

const files = (await publicHtml(root)).sort();
if (!files.length) throw new Error('No public HTML source documents were found.');

for (const file of files) {
  const route = relative(root, file).split(sep).join('/');
  const document = await readFile(file, 'utf8');
  const head = firstMatch(document, /<head\b[^>]*>([\s\S]*?)<\/head\s*>/i);
  const bodyMatch = /<body\b([^>]*)>([\s\S]*?)<\/body\s*>/i.exec(document);
  if (!head || !bodyMatch) throw new Error(`Could not parse document head/body: ${route}`);

  const title = decodeHTML(firstMatch(head, /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i));
  const description = firstMatch(head, /<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i)
    || firstMatch(head, /<meta\b[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i);
  const canonical = firstMatch(head, /<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']*)["'][^>]*>/i)
    || firstMatch(head, /<link\b[^>]*href=["']([^"']*)["'][^>]*rel=["']canonical["'][^>]*>/i);

  const meta = [...head.matchAll(/<meta\b[^>]*>/gi)].map(([tag]) => {
    const parsed = attributes(tag);
    delete parsed.meta; // The parser sees the tag name as its first attribute.
    return parsed;
  });
  const headExtrasHtml = head
    .replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/i, '')
    .replace(/<meta\b[^>]*>/gi, '')
    .replace(/^[ \t]+$/gm, '');

  let bodyHtml = bodyMatch[2];
  const header = /<header\b(?=[^>]*\bid=["']header-main["'])[^>]*>[\s\S]*?<\/header\s*>/i.exec(bodyHtml)?.[0] ?? '';
  const backdrop = /<div\b(?=[^>]*\bid=["']mobile-nav-backdrop["'])[^>]*>[\s\S]*?<\/div\s*>/i.exec(bodyHtml)?.[0] ?? '';
  const footer = /<footer\b[^>]*>[\s\S]*?<\/footer\s*>/i.exec(bodyHtml)?.[0] ?? '';
  // The old Hubble finder URL is a noindex redirect notice and intentionally
  // has no navigation chrome. Preserve that exceptional maintenance page as is.
  const headerIndex = header ? bodyHtml.indexOf(header) : -1;
  const beforeHeaderHtml = headerIndex < 0 ? '' : bodyHtml.slice(0, headerIndex);
  bodyHtml = bodyHtml.replace(header, '').replace(backdrop, '');
  const withoutHeaderLead = headerIndex < 0 ? bodyHtml : bodyHtml.slice(beforeHeaderHtml.length);
  const adjustedFooterIndex = footer ? withoutHeaderLead.indexOf(footer) : -1;
  // Markdown treats raw HTML indented by four spaces as a code block. These
  // documents are HTML content entries, so discard only outer leading
  // whitespace while retaining all page markup and its internal indentation.
  let mainHtml = (adjustedFooterIndex < 0 ? withoutHeaderLead : withoutHeaderLead.slice(0, adjustedFooterIndex)).trimStart();
  const preservedPre = [];
  mainHtml = mainHtml.replace(/<pre\b[^>]*>[\s\S]*?<\/pre\s*>/gi, (block) => {
    const marker = `\u0000OAJPRE${preservedPre.length}\u0000`;
    preservedPre.push(block);
    return marker;
  });
  // Markdown's raw-HTML block ends at a blank line. Collapse only inter-block
  // blank lines so the source HTML is compiled as one Astro Content body;
  // preserve preformatted code and all in-block whitespace.
  mainHtml = mainHtml.replace(/\n[ \t]*\n+/g, '\n');
  mainHtml = mainHtml.replace(/\u0000OAJPRE(\d+)\u0000/g, (_, index) => preservedPre[Number(index)]);
  const bodyEndHtml = adjustedFooterIndex < 0 ? '' : withoutHeaderLead.slice(adjustedFooterIndex + footer.length);

  const id = entryId(route);
  const entry = {
    route: route === 'index.html' ? '/' : `/${route}`,
    source: route,
    title,
    description,
    canonical,
    kind: classify(route),
    lang: attribute(document, 'lang') || 'en-GB',
    bodyClass: attribute(bodyMatch[1], 'class'),
    bodyAttributes: attributes(bodyMatch[1]),
    headExtrasHtml,
    meta,
    headerHtml: `${header}${backdrop}`,
    beforeHeaderHtml,
    mainHtml,
    footerHtml: footer,
    bodyEndHtml,
  };
  const destination = join(outputRoot, `${id}.md`);
  const frontmatter = { ...entry };
  delete frontmatter.mainHtml;
  delete frontmatter.headExtrasHtml;
  const serialized = `---\n${yamlStringify(frontmatter, { lineWidth: 0 })}headExtrasHtml: ${JSON.stringify(entry.headExtrasHtml)}\n---\n${mainHtml}`;
  if (checkOnly) {
    let existing = '';
    try { existing = await readFile(destination, 'utf8'); } catch (_) { /* reported below */ }
    if (existing !== serialized) staleEntries.push(route);
  } else {
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, serialized);
  }
}

if (checkOnly) {
  const expected = new Set(files.map((file) => entryId(relative(root, file).split(sep).join('/')) + '.md'));
  const existing = (await readdir(outputRoot)).filter((file) => file.endsWith('.md'));
  for (const file of existing) if (!expected.has(file)) staleEntries.push(`${file} (stale entry)`);
  if (staleEntries.length) throw new Error(`Astro collection content is out of sync with source HTML: ${staleEntries.join(', ')}. Run node scripts/extract-astro-content.mjs and commit the refreshed entries.`);
  console.log(`Verified ${files.length} public documents are synchronized with Astro collection entries.`);
} else {
  for (const file of await readdir(outputRoot)) if (file.endsWith('.json')) await rm(join(outputRoot, file));
  console.log(`Extracted ${files.length} public documents into the Astro pages collection.`);
}
