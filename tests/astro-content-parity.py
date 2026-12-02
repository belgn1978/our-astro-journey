#!/usr/bin/env python3
"""Compare extracted Astro page output to each tracked public document."""
from html.parser import HTMLParser
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / (sys.argv[1] if len(sys.argv) > 1 else 'dist')

class AuditParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.attrs = {}
        self.values = {'title': [], 'meta': [], 'headings': [], 'links': [], 'images': [], 'scripts': [], 'jsonld': []}
        self.current = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'body': self.attrs['body'] = a
        if tag == 'meta': self.values['meta'].append(a)
        if tag == 'link': self.values['links'].append(('link', a.get('rel'), a.get('href')))
        if tag == 'a': self.values['links'].append(('anchor', a.get('href'), a.get('data-affiliate')))
        if tag == 'img': self.values['images'].append((a.get('src'), a.get('alt')))
        if tag == 'script':
            if a.get('src'): self.values['scripts'].append(a['src'])
            if a.get('type') == 'application/ld+json': self.current = ('jsonld', '')
        if tag == 'title': self.current = ('title', '')
        if re.fullmatch(r'h[1-6]', tag): self.current = ('headings', '')

    def handle_data(self, data):
        if self.current:
            key, value = self.current
            self.current = (key, value + data)

    def handle_endtag(self, tag):
        if self.current and ((tag == 'title' and self.current[0] == 'title') or
                             (re.fullmatch(r'h[1-6]', tag) and self.current[0] == 'headings') or
                             (tag == 'script' and self.current[0] == 'jsonld')):
            key, value = self.current
            self.values[key].append(re.sub(r'\s+', ' ', value).strip())
            self.current = None

def inspect(path):
    parser = AuditParser()
    parser.feed(path.read_text(encoding='utf-8'))
    return parser

entries = sorted((ROOT / 'src/content/pages').glob('*.md'))
failures = []
for entry_path in entries:
    frontmatter = entry_path.read_text(encoding='utf-8').split('---', 2)[1]
    source_match = re.search(r'^source:\s*([^\n]+)$', frontmatter, re.MULTILINE)
    if not source_match:
        failures.append(f'{entry_path.name}: missing source route in frontmatter')
        continue
    source_route = source_match.group(1).strip()
    source = inspect(ROOT / source_route)
    built_path = OUTPUT / source_route
    if not built_path.exists():
        failures.append(f"{source_route}: generated page missing")
        continue
    built = inspect(built_path)
    # Dark Skies is intentionally enhanced by PR #20. Preserve the legacy
    # headings, links and scripts in order; permit only the measured UI additions.
    enhanced_dark_sky = source_route == 'dark-skies.html'
    for key in ['title', 'meta', 'images', 'jsonld']:
        if source.values[key] != built.values[key]:
            failures.append(f"{source_route}: {key} differ (source {len(source.values[key])}, build {len(built.values[key])})")
    if enhanced_dark_sky:
        def ordered_subset(original, generated):
            cursor = iter(generated)
            return all(any(item == candidate for candidate in cursor) for item in original)
        for key in ['headings', 'links', 'scripts']:
            if not ordered_subset(source.values[key], built.values[key]):
                failures.append(f"{source_route}: original {key} are missing or reordered")
        extra_headings = len(built.values['headings']) - len(source.values['headings'])
        extra_links = len(built.values['links']) - len(source.values['links'])
        extra_scripts = [item for item in built.values['scripts'] if item not in source.values['scripts']]
        if extra_headings != 7 or extra_links != 5:
            failures.append(f"{source_route}: unexpected enhancement size (extra headings {extra_headings}, links {extra_links})")
        loader_prefix = '/_astro/DarkSkyAdvancedLoader.astro_astro_type_script_'
        if len(extra_scripts) != 1 or not extra_scripts[0].startswith(loader_prefix) or not extra_scripts[0].endswith('.js'):
            failures.append(f"{source_route}: expected exactly the dedicated lazy-loader bundle, got {extra_scripts}")
        built_html = built_path.read_text(encoding='utf-8')
        for required in ['Advanced Tools (optional)', 'darksky-advanced-tools', 'DarkSkySites.com', 'feature-history', 'feature-directions', 'feature-skytrack', 'feature-planner']:
            if required not in built_html:
                failures.append(f"{source_route}: required enhanced Finder content missing: {required}")
    else:
        for key in ['headings', 'links', 'scripts']:
            if source.values[key] != built.values[key]:
                failures.append(f"{source_route}: {key} differ (source {len(source.values[key])}, build {len(built.values[key])})")
    if source.attrs.get('body', {}) != built.attrs.get('body', {}):
        failures.append(f"{source_route}: body attributes differ")

if failures:
    print('\n'.join(f'FAIL {issue}' for issue in failures))
    sys.exit(1)
print(f'PASS: titles, meta attributes, headings, links, images and alt text, scripts, JSON-LD and body attributes match across {len(entries)} source pages.')
, extra_scripts[0]):
            failures.append(f"{source_route}: expected exactly the dedicated lazy-loader bundle, got {extra_scripts}")
        built_html = built_path.read_text(encoding='utf-8')
        for required in ['Advanced Tools (optional)', 'darksky-advanced-tools', 'DarkSkySites.com', 'feature-history', 'feature-directions', 'feature-skytrack', 'feature-planner']:
            if required not in built_html:
                failures.append(f"{source_route}: required enhanced Finder content missing: {required}")
    else:
        for key in ['headings', 'links', 'scripts']:
            if source.values[key] != built.values[key]:
                failures.append(f"{source_route}: {key} differ (source {len(source.values[key])}, build {len(built.values[key])})")
    if source.attrs.get('body', {}) != built.attrs.get('body', {}):
        failures.append(f"{source_route}: body attributes differ")

if failures:
    print('\n'.join(f'FAIL {issue}' for issue in failures))
    sys.exit(1)
print(f'PASS: titles, meta attributes, headings, links, images and alt text, scripts, JSON-LD and body attributes match across {len(entries)} source pages.')
