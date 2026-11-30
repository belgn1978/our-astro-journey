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


function tagAttributes(openTag) {
  return attributes(openTag.replace(/^<[\w:-]+/i, '').replace(/\/?>$/, ''));
}

function hasClass(openTag, className) {
  const value = /\bclass=["']([^"']*)["']/i.exec(openTag)?.[1] || '';
  return value.split(/\s+/).includes(className);
}

function hasId(openTag, id) {
  return (/\bid=["']([^"']*)["']/i.exec(openTag)?.[1] || '') === id;
}

function findElement(html, tagName, predicate) {
  const opens = new RegExp('<' + tagName + '\\b[^>]*>', 'gi');
  let match;
  while ((match = opens.exec(html))) {
    if (!predicate(match[0])) continue;
    const tokenPattern = new RegExp('<\\/?' + tagName + '\\b[^>]*>', 'gi');
    tokenPattern.lastIndex = opens.lastIndex;
    let depth = 1;
    let token;
    while ((token = tokenPattern.exec(html))) {
      if (/^<\//.test(token[0])) depth -= 1;
      else if (!/\/>$/.test(token[0])) depth += 1;
      if (depth === 0) {
        return { open: match[0], attributes: tagAttributes(match[0]), inner: html.slice(opens.lastIndex, token.index), html: html.slice(match.index, tokenPattern.lastIndex) };
      }
    }
    return { open: match[0], attributes: tagAttributes(match[0]), inner: html.slice(opens.lastIndex), html: html.slice(match.index) };
  }
  return null;
}

function findByClass(html, tagName, className) {
  return findElement(html, tagName, (open) => hasClass(open, className));
}

function findById(html, tagName, id) {
  return findElement(html, tagName, (open) => hasId(open, id));
}

function visibleText(html) {
  return decodeHTML(html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim());
}

function iconAttributes(html) {
  const icon = /<i\b[^>]*>/i.exec(html)?.[0];
  return icon ? tagAttributes(icon) : null;
}

function parseLinks(html) {
  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)].map((match) => ({
    attributes: attributes(match[1]),
    text: visibleText(match[2].replace(/<i\b[^>]*>[\s\S]*?<\/i\s*>/gi, '')),
    iconAttributes: iconAttributes(match[2]),
  }));
}

function inlineParts(html) {
  const parts = [];
  const tokens = /<(a|button|span)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
  let cursor = 0;
  let match;
  while ((match = tokens.exec(html))) {
    if (match.index > cursor) {
      const text = decodeHTML(html.slice(cursor, match.index));
      if (text) parts.push({ type: 'text', text });
    }
    parts.push({ type: match[1].toLowerCase(), attributes: attributes(match[2]), text: visibleText(match[3]) });
    cursor = tokens.lastIndex;
  }
  if (cursor < html.length) {
    const text = decodeHTML(html.slice(cursor));
    if (text) parts.push({ type: 'text', text });
  }
  return parts;
}

function buildLeadingData(fragment) {
  const skip = /<a\b([^>]*\bclass=["'][^"']*\bskip-link\b[^"']*["'][^>]*)>([\s\S]*?)<\/a\s*>/i.exec(fragment);
  const divs = [...fragment.matchAll(/<div\b([^>]*)>([\s\S]*?)<\/div\s*>/gi)];
  return {
    notice: divs[0] ? { attributes: attributes(divs[0][1]), text: visibleText(divs[0][2]) } : null,
    spacerAttributes: divs[1] ? attributes(divs[1][1]) : null,
    skipLink: skip ? { attributes: attributes(skip[1]), text: visibleText(skip[2]) } : null,
  };
}

function buildHeaderData(header, backdrop) {
  if (!header) return null;
  const logoContainer = findByClass(header, 'div', 'logo-container');
  const logoMatch = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/i.exec(logoContainer?.inner || '');
  const imageMatch = /<img\b([^>]*)>/i.exec(logoMatch?.[2] || '');
  const toggleMatch = /<button\b([^>]*)>([\s\S]*?)<\/button\s*>/i.exec(header);
  const buttons = [...header.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button\s*>/gi)];
  const desktop = findById(header, 'nav', 'navigation-main');
  const mobile = findById(header, 'nav', 'mobile-navigation-main');
  return {
    attributes: tagAttributes(/^<header\b[^>]*>/i.exec(header)?.[0] || ''),
    logoContainerAttributes: logoContainer?.attributes || {},
    logoLinkAttributes: logoMatch ? attributes(logoMatch[1]) : {},
    logoImageAttributes: imageMatch ? attributes(imageMatch[1]) : {},
    toggleButtonAttributes: toggleMatch ? attributes(toggleMatch[1]) : {},
    toggleIconAttributes: iconAttributes(toggleMatch?.[2] || ''),
    desktopNavAttributes: desktop?.attributes || {},
    desktopLinks: desktop ? parseLinks(desktop.inner) : [],
    mobileNavAttributes: mobile?.attributes || {},
    mobileCloseButtonAttributes: buttons[1] ? attributes(buttons[1][1]) : {},
    mobileCloseIconAttributes: buttons[1] ? iconAttributes(buttons[1][2]) : null,
    mobileLinks: mobile ? parseLinks(mobile.inner) : [],
    backdropAttributes: backdrop ? tagAttributes(/^<div\b[^>]*>/i.exec(backdrop)?.[0] || '') : null,
  };
}

function buildFooterData(footer) {
  if (!footer) return null;
  const footerOpen = /^<footer\b[^>]*>/i.exec(footer)?.[0] || '';
  const footerAttributes = tagAttributes(footerOpen);
  const content = findByClass(footer, 'div', 'footer-content');
  if (!content) return { type: 'inline', attributes: footerAttributes, inlineParts: inlineParts(footer.replace(/^<footer\b[^>]*>/i, '').replace(/<\/footer\s*>$/i, '')) };
  const social = findByClass(content.inner, 'div', 'social-container');
  const heading = social ? findByClass(social.inner, 'p', 'footer-heading') : null;
  const socialLinks = social ? findByClass(social.inner, 'div', 'social-links') : null;
  const legal = findByClass(content.inner, 'nav', 'footer-legal');
  const cookie = legal ? /<button\b([^>]*)>([\s\S]*?)<\/button\s*>/i.exec(legal.inner) : null;
  const copyright = findByClass(content.inner, 'div', 'copyright-container');
  const copyrightParagraph = copyright ? findElement(copyright.inner, 'p', () => true) : null;
  return {
    type: 'standard',
    attributes: footerAttributes,
    footerContentAttributes: content.attributes,
    socialContainerAttributes: social?.attributes || null,
    headingAttributes: heading?.attributes || null,
    headingText: heading ? visibleText(heading.inner) : '',
    socialLinksContainerAttributes: socialLinks?.attributes || null,
    socialLinks: socialLinks ? parseLinks(socialLinks.inner) : [],
    legalNavAttributes: legal?.attributes || null,
    legalLinks: legal ? parseLinks(legal.inner) : [],
    cookieButtonAttributes: cookie ? attributes(cookie[1]) : null,
    cookieButtonText: cookie ? visibleText(cookie[2]) : '',
    copyrightContainerAttributes: copyright?.attributes || null,
    copyrightParagraphAttributes: copyrightParagraph?.attributes || null,
    copyrightText: copyrightParagraph ? visibleText(copyrightParagraph.inner) : '',
    inlineParts: [],
  };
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
  const beforeHeaderData = buildLeadingData(beforeHeaderHtml);
  const headerData = buildHeaderData(header, backdrop);
  const footerData = buildFooterData(footer);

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
    headerData,
    beforeHeaderData,
    mainHtml,
    footerData,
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
