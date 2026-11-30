import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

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
  source: z.string().optional(),
  title: z.string(),
  description: z.string().default(''),
  canonical: z.string().optional(),
  kind: z.enum(['article', 'review-list', 'tool', 'guide', 'gallery', 'legal', 'landing', 'information', 'page']),
  lang: z.string().default('en-GB'),
  bodyClass: z.string().default(''),
  bodyAttributes: z.record(z.string(), z.union([z.string(), z.boolean()])).default({}),
  headExtrasHtml: z.string().default(''),
  meta: z.array(z.record(z.string(), z.unknown())).default([]),
  headerData: headerSchema.default(null),
  beforeHeaderData: leadingSchema.default({ notice: null, spacerAttributes: null, skipLink: null }),
  footerData: footerSchema.default(null),
  bodyEndHtml: z.string().default(''),
  editorialType: z.enum(['article', 'review', 'interview']).optional(),
  author: z.string().optional(),
  datePublished: z.coerce.date().optional(),
  dateModified: z.coerce.date().optional(),
  heroImage: z.string().optional(),
  heroAlt: z.string().optional(),
  headline: z.string().optional(),
  standfirst: z.string().optional(),
  byline: z.string().optional(),
  pageHeading: z.string().optional(),
  pageIntro: z.string().optional(),
});

const pages = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pages', retainBody: true }),
  schema: pageSchema,
});

export const collections = { pages };
