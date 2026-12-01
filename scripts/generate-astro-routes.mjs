import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { parse } from 'yaml';

const root = process.cwd();
const contentRoot = join(root, 'src/content/pages');
const pagesRoot = join(root, 'src/pages');
const check = process.argv.includes('--check');
const found = [];

async function filesIn(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await filesIn(path));
    else if (entry.name.endsWith('.md')) files.push(path);
  }
  return files;
}

function routeFile(route) {
  if (route === '/') return join(pagesRoot, 'index.astro');
  let clean = route.replace(/^\//, '');
  if (/\/index\.html$/i.test(clean)) clean = clean.replace(/index\.html$/i, 'index');
  else clean = clean.replace(/\.html$/i, '');
  if (!clean || clean.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error(`Unsafe or unsupported route: ${route}`);
  }
  return join(pagesRoot, `${clean}.astro`);
}

for (const path of await filesIn(contentRoot)) {
  const source = await readFile(path, 'utf8');
  const match = /^---\s*\n([\s\S]*?)\n---/.exec(source);
  if (!match) throw new Error(`Missing frontmatter: ${relative(root, path)}`);
  const data = parse(match[1]);
  if (typeof data.route !== 'string' || typeof data.kind !== 'string') throw new Error(`Missing route/kind in ${relative(root, path)}`);
  // These two historical directory-index URLs are copied verbatim for URL compatibility;
  // Astro's file routing normalizes them to /reviews.html and /reviews/entries.html.
  if (['reviews/index.html', 'reviews/entries/index.html'].includes(data.source)) continue;
  const destination = routeFile(data.route);
  if (found.includes(destination)) throw new Error(`Duplicate route ${data.route}`);
  found.push(destination);
  const relLayouts = relative(dirname(destination), join(root, 'src/layouts')).split(sep).join('/');
  const id = relative(contentRoot, path).replace(/\.md$/i, '').split(sep).join('/');
  const output = `---\nimport { getEntry, render } from 'astro:content';\nimport EditorialLayout from '${relLayouts}/EditorialLayout.astro';\nimport SectionPageLayout from '${relLayouts}/SectionPageLayout.astro';\nconst page = await getEntry('pages', ${JSON.stringify(id)});\nif (!page) throw new Error('Missing content entry: ${id}');\nconst { Content } = await render(page);\nconst Layout = page.data.kind === 'article' ? EditorialLayout : SectionPageLayout;\n---\n<Layout page={page} Content={Content} />\n`;
  if (check) {
    if (await readFile(destination, 'utf8').catch(() => null) !== output) throw new Error(`Outdated generated route: ${relative(root, destination)}`);
  } else {
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, output);
  }
}

for (const legacyIndex of ['reviews/index.astro', 'reviews/entries/index.astro']) {
  const destination = join(pagesRoot, legacyIndex);
  if (await readFile(destination, 'utf8').catch(() => null)) {
    if (check) throw new Error(`Outdated generated route: ${legacyIndex}`);
    const { unlink } = await import('node:fs/promises');
    await unlink(destination);
  }
}

if (check) console.log(`Verified ${found.length} explicit Astro routes.`);
else console.log(`Generated ${found.length} explicit Astro routes from the native pages collection.`);
