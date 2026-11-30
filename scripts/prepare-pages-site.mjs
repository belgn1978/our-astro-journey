import { cp, mkdir, readFile, readdir, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const [sourceArg, outputArg] = process.argv.slice(2);
if (!sourceArg || !outputArg) {
  throw new Error('Usage: node scripts/prepare-pages-site.mjs <source-root> <output-directory>');
}

const source = resolve(sourceArg);
const output = resolve(outputArg);
if (source === output || output.startsWith(source + '/')) {
  throw new Error('The Pages output directory must be outside the source tree.');
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

for (const name of await readdir(source)) {
  const from = join(source, name);
  const info = await stat(from);
  const isPublicPage = info.isFile() && name.toLowerCase().endsWith('.html');
  const isPublicDirectory = info.isDirectory() && ['assets', 'downloads', 'galleries', 'guides', 'reviews'].includes(name);
  const isPublicMetadata = info.isFile() && ['CNAME', 'robots.txt', 'sitemap.xml', '.nojekyll'].includes(name);
  if (!isPublicPage && !isPublicDirectory && !isPublicMetadata) continue;
  await cp(from, join(output, name), {
    recursive: info.isDirectory(),
    force: true,
    filter: (path) => !path.split(/[\\/]/).some((part) => ['.git', 'node_modules', 'backend-ionos'].includes(part)),
  });
}

const domain = (await readFile(join(output, 'CNAME'), 'utf8')).trim();
if (domain !== 'ourastrojourney.co.uk') {
  throw new Error(`Unexpected CNAME in Pages artifact: ${domain || '(empty)'}`);
}

console.log(`Prepared isolated GitHub Pages tree from ${source} with CNAME ${domain}.`);
