import { cp, mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const output = join(root, 'dist');
const staticDirectories = ['assets', 'downloads', 'galleries', 'guides', 'reviews'];

for (const directory of staticDirectories) {
  try {
    await stat(join(root, directory));
    await cp(join(root, directory), join(output, directory), {
      recursive: true,
      force: true,
      filter: (source) => !source.toLowerCase().endsWith('.html'),
    });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

for (const file of ['reviews/index.html', 'reviews/entries/index.html']) {
  const source = join(root, file);
  try {
    await stat(source);
    const destination = join(output, file);
    await mkdir(join(destination, '..'), { recursive: true });
    await cp(source, destination, { force: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

for (const file of ['robots.txt', 'sitemap.xml', 'CNAME']) {
  try {
    await cp(join(root, file), join(output, file), { force: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

await mkdir(output, { recursive: true });
console.log(`Copied public assets and downloadable resources into ${output}`);
