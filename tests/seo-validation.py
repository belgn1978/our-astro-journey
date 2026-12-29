#!/usr/bin/env python3
"""Offline SEO, sitemap, structured-data, and local-link checks for OAJ's static site."""
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse
import json
import re
import sys
import xml.etree.ElementTree as ET
from PIL import Image

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
SITE = 'https://ourastrojourney.co.uk/'
EXCLUDED_SOURCE_DIRS = {'.git', '.astro', 'dist', 'node_modules', 'src', 'tests', 'docs', 'backend-ionos'}
DYNAMIC_CANONICAL = {'target.html', 'target-category.html'}
DYNAMIC_H1 = {'target.html'}
NOINDEX_CANONICAL_EXCEPTIONS = {'scan.html'}
IMAGE_DIMENSION_PAGES = {
    'affiliate-links.html',
    'reviews/entries/draco-first-look.html',
    'reviews/entries/seestar-s30-plus-first-look.html',
    'reviews/entries/death-valley-observatories-interview.html',
    'iss-transit-planner.html',
}

class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title = []
        self.description = []
        self.canonical = []
        self.robots = []
        self.meta_keys = []
        self.invalid_meta_marker = False
        self.h1 = 0
        self.links = []
        self.images = []
        self.jsonld = []
        self._title = False
        self._jsonld = False
        self._jsonbuf = ''
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'title':
            self.title.append(''); self._title = True
        elif tag == 'meta' and a.get('name', '').lower() == 'description':
            self.description.append(a.get('content', '').strip())
        elif tag == 'meta' and a.get('name', '').lower() == 'robots':
            self.robots.append(a.get('content', '').lower())
        if tag == 'meta':
            if 'meta' in a: self.invalid_meta_marker = True
            key = a.get('name', '').lower() or a.get('property', '').lower()
            if key: self.meta_keys.append(key)
        elif tag == 'link' and 'canonical' in a.get('rel', []):
            self.canonical.append(a.get('href', '').strip())
        elif tag == 'h1': self.h1 += 1
        elif tag == 'a' and a.get('href'): self.links.append(a['href'])
        elif tag == 'img': self.images.append(a)
        elif tag == 'script' and a.get('type', '').lower() == 'application/ld+json':
            self._jsonld = True; self._jsonbuf = ''
    def handle_endtag(self, tag):
        if tag == 'title': self._title = False
        elif tag == 'script' and self._jsonld:
            try: self.jsonld.append(json.loads(self._jsonbuf))
            except Exception as e: self.jsonld.append(f'INVALID JSON-LD: {e}')
            self._jsonld = False
    def handle_data(self, data):
        if self._title: self.title[-1] += data
        if self._jsonld: self._jsonbuf += data

errors, warnings = [], []
pages = {}
for f in ROOT.rglob('*.html'):
    if any(part in EXCLUDED_SOURCE_DIRS for part in f.relative_to(ROOT).parts): continue
    page = Page(); page.feed(f.read_text(encoding='utf-8', errors='replace'))
    rel = f.relative_to(ROOT).as_posix(); pages[rel] = page
    noindex = any('noindex' in x for x in page.robots)
    if page.invalid_meta_marker: errors.append(f'{rel}: invalid meta= tag attribute')
    for field, vals in [('title', page.title), ('description', page.description)]:
        if len(vals) != 1 or not vals[0].strip(): errors.append(f'{rel}: expected exactly one non-empty {field}')
    if len(page.canonical) > 1: errors.append(f'{rel}: multiple canonical tags')
    repeated_meta = sorted({k for k in page.meta_keys if page.meta_keys.count(k) > 1})
    if repeated_meta: errors.append(f'{rel}: duplicate meta keys: {', '.join(repeated_meta)}')
    if rel not in DYNAMIC_CANONICAL and rel not in NOINDEX_CANONICAL_EXCEPTIONS and not noindex and len(page.canonical) != 1:
        errors.append(f'{rel}: expected one static canonical')
    if page.h1 != 1 and rel not in DYNAMIC_H1: errors.append(f'{rel}: expected one H1, found {page.h1}')
    for img in page.images:
        if 'alt' not in img: errors.append(f'{rel}: image missing alt: {img.get("src", "(no src)")}')
        src = img.get('src', '')
        if src and not src.startswith(('http:', 'https:', 'data:')):
            u = urlparse(urljoin(urljoin(SITE, rel), src))
            imgpath = unquote(u.path).lstrip('/')
            if not (ROOT / imgpath).exists(): errors.append(f'{rel}: missing local image {src} -> {imgpath}')
            elif rel in IMAGE_DIMENSION_PAGES and imgpath.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')):
                try:
                    with Image.open(ROOT / imgpath) as image:
                        actual = image.size
                    declared = (int(img.get('width', 0)), int(img.get('height', 0)))
                    if declared != actual:
                        errors.append(f'{rel}: image dimensions {declared} do not match {src} ({actual})')
                except (ValueError, OSError) as e:
                    errors.append(f'{rel}: invalid image dimensions for {src}: {e}')
    for schema in page.jsonld:
        if isinstance(schema, str): errors.append(f'{rel}: {schema}')
    if rel not in DYNAMIC_CANONICAL and page.canonical:
        url = urlparse(page.canonical[0])
        if url.scheme != 'https' or url.netloc != 'ourastrojourney.co.uk': errors.append(f'{rel}: non-canonical host/scheme {page.canonical[0]}')

# Search result metadata must be unique (within the static source set).
for field in ('title', 'description'):
    values = defaultdict(list)
    for rel, p in pages.items():
        for value in getattr(p, field): values[re.sub(r'\s+', ' ', value.strip().lower())].append(rel)
    for val, rels in values.items():
        if val and len(rels) > 1: errors.append(f'duplicate {field} {val!r}: {", ".join(rels)}')

# Validate local link targets using browser URL normalization (including .. clamping at site root).
for rel, p in pages.items():
    base = urljoin(SITE, rel)
    for href in p.links:
        url = urlparse(urljoin(base, href))
        if url.netloc != 'ourastrojourney.co.uk' or url.scheme not in ('http', 'https'): continue
        path = unquote(url.path).lstrip('/') or 'index.html'
        target = (ROOT / path).resolve()
        if ROOT.resolve() not in target.parents and target != ROOT.resolve():
            errors.append(f'{rel}: path escapes site root: {href}'); continue
        if not target.exists(): errors.append(f'{rel}: broken local link {href} -> {path}')
        elif url.fragment and target.suffix == '.html':
            content = target.read_text(encoding='utf-8', errors='replace')
            if f'id="{url.fragment}"' not in content and f"id='{url.fragment}'" not in content:
                # Some target IDs are intentionally rendered from catalogue data.
                if target.name not in DYNAMIC_H1: errors.append(f'{rel}: missing fragment {href}')
        elif target.is_dir() and not (target / 'index.html').exists():
            errors.append(f'{rel}: directory link lacks index.html: {href}')

# Sitemap format, host and source coverage; query-string targets resolve to their static shell.
sitemap = ROOT / 'sitemap.xml'
try:
    root = ET.parse(sitemap).getroot()
    locs = [e.text.strip() for e in root.iter() if e.tag.endswith('loc') and e.text]
    if len(locs) != len(set(locs)): errors.append('sitemap.xml: duplicate loc entries')
    for loc in locs:
        u = urlparse(loc)
        if u.scheme != 'https' or u.netloc != 'ourastrojourney.co.uk': errors.append(f'sitemap.xml: invalid host/scheme: {loc}'); continue
        path = unquote(u.path).lstrip('/') or 'index.html'
        if not (ROOT / path).exists(): errors.append(f'sitemap.xml: missing source for {loc}')
except Exception as e: errors.append(f'sitemap.xml: invalid XML: {e}')
# Source contains the sitemap template. Check the complete generated catalogue in release builds.
guides = {rel: p for rel, p in pages.items() if rel.startswith('targets/') and rel.endswith('/index.html')}
if ROOT.name in ('dist', 'pages-site') and (ROOT / 'targets').is_dir() and not guides:
    errors.append('Generated target directory has no guides')
if guides:
    expected = set()
    for rel, guide in guides.items():
        url = urljoin(SITE, rel.removesuffix('index.html'))
        expected.add(url)
        if guide.canonical != [url]: errors.append(f'{rel}: incorrect static canonical')
    listed = {loc for loc in locs if '/targets/' in loc}
    if expected != listed or any('target.html?id=' in loc for loc in locs):
        errors.append('Guide sitemap does not match generated pages')
# Category filters and the legacy query URL still use the browser renderer.
catalogue_js = (ROOT / 'assets/js/target-catalogue.js').read_text(encoding='utf-8')
# The locked rollback snapshot predates the migration to static guides.
legacy_snapshot = ROOT.name in ('oaj-production-snapshot', 'pages-site') and not guides and any('target.html?id=' in loc for loc in locs)
target_tokens = ('target.html?id=${encodeURIComponent(target.id)}',) if legacy_snapshot else ('guidePath(target.id)', 'location.replace(path')
for token in ('function updateMetadata(title, description, canonicalPath)', *target_tokens, 'target-category.html?category=${encodeURIComponent(categoryKey)}'):
    if token not in catalogue_js: errors.append(f'target catalogue: dynamic canonical handling missing: {token}')
review_js = (ROOT / 'assets/js/reviews.js').read_text(encoding='utf-8')
for page in ('draco-first-look.html', 'seestar-s30-plus-first-look.html'):
    if page not in review_js: errors.append(f'reviews.js: missing internal card for {page}')

robots = (ROOT / 'robots.txt').read_text(encoding='utf-8')
if 'Sitemap: https://ourastrojourney.co.uk/sitemap.xml' not in robots: errors.append('robots.txt: canonical sitemap declaration missing')
if 'Disallow: /backend-ionos/' not in robots: warnings.append('robots.txt: backend-ionos disallow missing')

print(f'HTML pages checked: {len(pages)}')
print(f'Sitemap URLs checked: {len(locs) if "locs" in globals() else 0}')
print(f'Structured data blocks parsed: {sum(len(p.jsonld) for p in pages.values())}')
print(f'Images with alt checked: {sum(len(p.images) for p in pages.values())}')
print(f'Errors: {len(errors)}; warnings: {len(warnings)}')
for msg in errors: print('ERROR:', msg)
for msg in warnings: print('WARNING:', msg)
sys.exit(bool(errors))
