import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

const contentDirectory = new URL('./content/pages/', import.meta.url);
const htmlAttributes = z.record(z.string(), z.union([z.string(), z.boolean()]));
const linkSchema = z.object({
  attributes: htmlAttributes,
  text: z.string(),
  iconAttributes: htmlAttributes.nullable(),
});
const leadingSchema = z.object({
  notice: z.object({ attributes: htmlAttributes, text: z.string() }).nullable(),
  spacerAttributes: htmlAttributes.nullable(),
  skipLink: z.object({ attributes: htmlAttributes, text: z.string() }).nullable(),
});
const headerSchema = z.object({
  attributes: htmlAttributes,
  logoContainerAttributes: htmlAttributes,
  logoLinkAttributes: htmlAttributes,
  logoImageAttributes: htmlAttributes,
  toggleButtonAttributes: htmlAttributes,
  toggleIconAttributes: htmlAttributes.nullable(),
  desktopNavAttributes: htmlAttributes,
  desktopLinks: z.array(linkSchema),
  mobileNavAttributes: htmlAttributes,
  mobileCloseButtonAttributes: htmlAttributes,
  mobileCloseIconAttributes: htmlAttributes.nullable(),
  mobileLinks: z.array(linkSchema),
  backdropAttributes: htmlAttributes.nullable(),
}).nullable();
const footerSchema = z.object({
  type: z.enum(['standard', 'inline']),
  attributes: htmlAttributes,
  footerContentAttributes: htmlAttributes.nullable().optional(),
  socialContainerAttributes: htmlAttributes.nullable().optional(),
  headingAttributes: htmlAttributes.nullable().optional(),
  headingText: z.string().optional(),
  socialLinksContainerAttributes: htmlAttributes.nullable().optional(),
  socialLinks: z.array(linkSchema).optional(),
  legalNavAttributes: htmlAttributes.nullable().optional(),
  legalLinks: z.array(linkSchema).optional(),
  cookieButtonAttributes: htmlAttributes.nullable().optional(),
  cookieButtonText: z.string().optional(),
  copyrightContainerAttributes: htmlAttributes.nullable().optional(),
  copyrightParagraphAttributes: htmlAttributes.nullable().optional(),
  copyrightText: z.string().optional(),
  inlineParts: z.array(z.object({
    type: z.enum(['text', 'a', 'button', 'span']),
    attributes: htmlAttributes.optional(),
    text: z.string(),
  })),
}).nullable();

const pageSchema = z.object({
  route: z.string(),
  source: z.string(),
  title: z.string(),
  description: z.string(),
  canonical: z.string(),
  kind: z.enum(['article', 'review-list', 'tool', 'guide', 'gallery', 'legal', 'landing', 'information', 'page']),
  lang: z.string(),
  bodyClass: z.string(),
  bodyAttributes: z.record(z.string(), z.union([z.string(), z.boolean()])),
  headExtrasHtml: z.string(),
  meta: z.array(z.record(z.string(), z.union([z.string(), z.boolean()]))),
  headerData: headerSchema,
  beforeHeaderData: leadingSchema,
  footerData: footerSchema,
  bodyEndHtml: z.string(),
});

function pageLoader(kind?: string) {
  return {
    name: `oaj-astro-pages${kind ? `-${kind}` : ''}`,
    async load({ store, parseData, renderMarkdown }) {
      store.clear();
      const directory = contentDirectory.pathname;
      const files = (await readdir(directory)).filter((file) => file.endsWith('.md')).sort();
      for (const file of files) {
        const id = file.replace(/\.md$/i, '');
        const source = await readFile(join(directory, file), 'utf8');
        const match = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/.exec(source);
        if (!match) throw new Error(`Invalid Astro content frontmatter: ${file}`);
        const data = parseYaml(match[1]);
        if (kind && data.kind !== kind) continue;
        const filePath = join('src', 'content', 'pages', file);
        const parsed = await parseData({ id, data, filePath });
        const rendered = await renderMarkdown(match[2], { fileURL: new URL(file, contentDirectory) });
        store.set({ id, data: parsed, body: match[2], filePath, rendered, assetImports: rendered.metadata.imagePaths });
      }
    },
  };
}

const pages = defineCollection({ loader: pageLoader(), schema: pageSchema });
const articles = defineCollection({ loader: pageLoader('article'), schema: pageSchema });
const tools = defineCollection({ loader: pageLoader('tool'), schema: pageSchema });
const guides = defineCollection({ loader: pageLoader('guide'), schema: pageSchema });
const legal = defineCollection({ loader: pageLoader('legal'), schema: pageSchema });
const galleries = defineCollection({ loader: pageLoader('gallery'), schema: pageSchema });

export const collections = { pages, articles, tools, guides, legal, galleries };
