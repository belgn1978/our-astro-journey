#!/usr/bin/env python3
"""Compare current public production HTML against the checked-out source snapshot."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor, as_completed
import argparse
import os
import re
import sys

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parents[1],
                    help='checked-in static snapshot that represents current production')
parser.add_argument('routes', nargs='*', help='optional route paths relative to --root')
args = parser.parse_args()
ROOT = args.root.resolve()
BASE = 'https://ourastrojourney.co.uk'
BASE = os.environ.get('OAJ_PRODUCTION_BASE', BASE).rstrip('/')
EXCLUDED = {'.git', '.astro', 'dist', 'node_modules', 'src', 'tests', 'docs', 'backend-ionos'}

class PageParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.data = {'title': [], 'meta': [], 'links': [], 'anchors': [], 'images': [], 'scripts': [], 'headings': []}
        self.current = None
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'title': self.current = ('title', '')
        elif re.fullmatch(r'h[1-6]', tag): self.current = ('headings', '')
        elif tag == 'meta': self.data['meta'].append(tuple(sorted((k, v or '') for k, v in attrs.items())))
        elif tag == 'link': self.data['links'].append((attrs.get('rel', ''), attrs.get('href', '')))
        elif tag == 'a': self.data['anchors'].append((attrs.get('href', ''), attrs.get('data-affiliate', '')))
        elif tag == 'img': self.data['images'].append((attrs.get('src', ''), attrs.get('alt', '')))
        elif tag == 'script' and attrs.get('src'): self.data['scripts'].append(attrs['src'])
    def handle_data(self, value):
        if self.current:
            key, prior = self.current
            self.current = (key, prior + value)
    def handle_endtag(self, tag):
        if self.current and ((tag == 'title' and self.current[0] == 'title') or
                             (re.fullmatch(r'h[1-6]', tag) and self.current[0] == 'headings')):
            key, value = self.current
            self.data[key].append(re.sub(r'\s+', ' ', value).strip())
            self.current = None

def files(directory):
    found = []
    for path in directory.iterdir():
        if path.name.startswith('.') or path.name in EXCLUDED: continue
        if path.is_dir(): found.extend(files(path))
        elif path.suffix.lower() == '.html': found.append(path)
    return found

selected_routes = set(args.routes)

def check_page(path):
    route = path.relative_to(ROOT).as_posix()
    expected = PageParser()
    expected.feed(path.read_text(encoding='utf-8'))
    try:
        request = Request(f'{BASE}/{route}', headers={'User-Agent': 'OAJ-Astro-Migration-Validation/1.0'})
        with urlopen(request, timeout=15) as response:
            if response.status != 200: raise RuntimeError(f'HTTP {response.status}')
            actual_html = response.read().decode('utf-8', errors='replace')
    except Exception as error:
        return route, False, f'{route}: production request failed: {error}'
    actual = PageParser()
    actual.feed(actual_html)
    differences = []
    for key in expected.data:
        if expected.data[key] != actual.data[key]:
            differences.append(f'{route}: production {key} differs from current repository source (source {len(expected.data[key])}, live {len(actual.data[key])})')
    return route, True, differences

failures = []
checked = 0
routes = [path for path in sorted(files(ROOT)) if not selected_routes or path.relative_to(ROOT).as_posix() in selected_routes]
with ThreadPoolExecutor(max_workers=6) as pool:
    futures = {pool.submit(check_page, path): path for path in routes}
    for future in as_completed(futures):
        route, succeeded, result = future.result()
        if succeeded: checked += 1
        if isinstance(result, str): failures.append(result)
        else: failures.extend(result)
if failures:
    print('\n'.join(f'FAIL {issue}' for issue in failures))
    sys.exit(1)
print(f'PASS: live production HTML matches the production baseline at {ROOT} for {checked} public pages: titles, meta, canonical/resource links, anchors, images and alt text, scripts and headings.')
