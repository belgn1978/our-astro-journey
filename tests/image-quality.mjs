import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const baseline = process.env.OAJ_IMAGE_BASELINE || 'd9e59b3b1a2df2a350dec8d00ecdd452d78a3924';
const candidates = [
  { name: 'logo', source: 'assets/images/branding/logo.png', original: 'assets/images/branding/logo.png', outputs: ['assets/images/branding/logo.png'] },
  { name: 'homepage hero', source: 'assets/images/branding/hero-ing.jpg', original: 'assets/images/branding/hero-ing.jpg', outputs: ['assets/images/branding/hero-ing-640.avif', 'assets/images/branding/hero-ing-640.webp', 'assets/images/branding/hero-ing-1040.avif', 'assets/images/branding/hero-ing-1040.webp'] },
  { name: 'DWARF Mini review image', source: 'reviews/images/dwarfmini.jpg', original: 'reviews/images/dwarfmini.jpg', outputs: ['reviews/images/dwarfmini-640.avif', 'reviews/images/dwarfmini-640.webp', 'reviews/images/dwarfmini-1040.avif', 'reviews/images/dwarfmini-1040.webp'] },
  { name: 'Seestar S30 Plus hero', source: 'assets/images/Seestar-S30-Plus/s30-plus-hero.webp', original: 'assets/images/Seestar-S30-Plus/s30-plus-hero.webp', outputs: ['assets/images/Seestar-S30-Plus/s30-plus-hero-640.avif', 'assets/images/Seestar-S30-Plus/s30-plus-hero-640.webp', 'assets/images/Seestar-S30-Plus/s30-plus-hero-1040.avif', 'assets/images/Seestar-S30-Plus/s30-plus-hero-1040.webp'] },
];

function baselineBytes(path) {
  return execFileSync('git', ['show', `${baseline}:${path}`], { maxBuffer: 20 * 1024 * 1024 });
}

async function raw(buffer, width, height) {
  return sharp(buffer).resize(width, height, { fit: 'fill' }).removeAlpha().raw().toBuffer();
}

function metrics(reference, actual) {
  assert.equal(reference.length, actual.length);
  let squared = 0, meanA = 0, meanB = 0;
  for (let i = 0; i < reference.length; i++) {
    const delta = reference[i] - actual[i];
    squared += delta * delta;
    meanA += reference[i];
    meanB += actual[i];
  }
  const mse = squared / reference.length;
  meanA /= reference.length;
  meanB /= reference.length;
  let varianceA = 0, varianceB = 0, covariance = 0;
  for (let i = 0; i < reference.length; i++) {
    const a = reference[i] - meanA;
    const b = actual[i] - meanB;
    varianceA += a * a;
    varianceB += b * b;
    covariance += a * b;
  }
  varianceA /= reference.length;
  varianceB /= reference.length;
  covariance /= reference.length;
  const c1 = 6.5025, c2 = 58.5225;
  return {
    psnrDb: mse === 0 ? Infinity : 10 * Math.log10(255 * 255 / mse),
    ssim: ((2 * meanA * meanB + c1) * (2 * covariance + c2)) / ((meanA * meanA + meanB * meanB + c1) * (varianceA + varianceB + c2)),
  };
}

const report = [];
for (const item of candidates) {
  const original = baselineBytes(item.original);
  if (item.name === 'logo') {
    const optimized = await sharp(item.source).metadata();
    const reference = await raw(original, optimized.width, optimized.height);
    const actual = await raw(item.source, optimized.width, optimized.height);
    const result = metrics(reference, actual);
    report.push({ image: item.name, output: item.source, width: optimized.width, height: optimized.height, ...result });
    assert.ok(result.ssim >= 0.95, `Logo SSIM ${result.ssim} is below 0.95`);
    continue;
  }
  for (const output of item.outputs) {
    const meta = await sharp(output).metadata();
    const reference = await raw(original, meta.width, meta.height);
    const actual = await raw(output, meta.width, meta.height);
    const result = metrics(reference, actual);
    report.push({ image: item.name, output, width: meta.width, height: meta.height, ...result });
    assert.ok(result.psnrDb >= 35 && result.ssim >= 0.95, `${output} quality below threshold: ${result.psnrDb.toFixed(2)} dB / ${result.ssim.toFixed(4)}`);
  }
}

await mkdir('reports/image-quality', { recursive: true });
const rows = ['# Optimized image quality comparison', '', `Reference commit: ${baseline}`, '', '| Image | Candidate | Dimensions | PSNR | SSIM |', '|---|---|---:|---:|---:|'];
for (const row of report) rows.push(`| ${row.image} | ${row.output} | ${row.width} × ${row.height} | ${Number.isFinite(row.psnrDb) ? row.psnrDb.toFixed(2) + ' dB' : 'lossless'} | ${row.ssim.toFixed(4)} |`);
rows.push('', 'Acceptance threshold for derivative photos: PSNR ≥ 35 dB and SSIM ≥ 0.95 against the original resized to the candidate dimensions. The logo is compared at its optimized intrinsic size, which remains well above its 52 px display size.', '');
await writeFile('reports/image-quality/optimized-images.md', rows.join('\n'));
await writeFile('reports/image-quality/optimized-images.json', JSON.stringify(report, null, 2) + '\n');
console.log(rows.join('\n'));
