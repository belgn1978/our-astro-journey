#!/usr/bin/env python3
from pathlib import Path
from PIL import Image, ImageChops, ImageStat
import json

root = Path('reports/visual-comparison')
manifest = json.loads((root / 'comparison.json').read_text())
rows = []
for name, route in manifest['routes']:
    for device, _viewport in manifest['viewports']:
        images = {key: Image.open(root / f'{name}-{device}-{key}.png').convert('RGB') for key in ('source','astro','production')}
        for left, right in (('source','astro'), ('astro','production')):
            a, b = images[left], images[right]
            if a.size != b.size:
                rows.append((name, device, left, right, 'size mismatch', 1.0, 'FLAG'))
                continue
            diff = ImageChops.difference(a, b)
            mae = sum(ImageStat.Stat(diff).mean) / (3 * 255)
            changed = sum(1 for pixel in diff.getdata() if max(pixel) > 24) / (a.width * a.height)
            flag = 'FLAG' if changed > 0.08 else 'review'
            rows.append((name, device, left, right, f'{a.width}x{a.height}', mae, f'{flag}; pixels >24: {changed:.2%}'))
lines = ['# Rendered-page comparison results', '', 'Pixel measures are diagnostic. “FLAG” means more than 8% of viewport pixels differ by over 24/255; inspect saved captures before deciding whether a change is material.', '', '| Page | Viewport | Pair | Dimensions | Mean absolute pixel difference | Diagnostic |', '|---|---|---|---|---:|---|']
for page, device, left, right, dims, mae, note in rows:
    lines.append(f'| {page} | {device} | {left} / {right} | {dims} | {mae:.3%} | {note} |')
(root / 'results.md').write_text('\n'.join(lines) + '\n')
print('\n'.join(lines))
