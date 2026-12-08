// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { unified } from '@astrojs/markdown-remark';

import remarkReadingTime from './src/plugins/remark-reading-time.ts';
import remarkFigure from './src/plugins/remark-figure.ts';
import { rehypeBlockquoteAttribution, rehypeTableWrap, rehypeLatinApostrophe, rehypeChromeLanguage, rehypeSeal } from './src/plugins/rehype-prose.ts';
import rehypeSectionSpans from './src/plugins/rehype-section-spans.ts';
import { SITE } from './src/lib/site.ts';
import { traceLight, traceDark, transformerCodeBlock } from './src/plugins/shiki-trace.ts';
import { thrift, avdl } from './src/plugins/shiki-langs.ts';

// Fontsource lists a .woff fallback after every .woff2. Every browser the site supports takes the
// .woff2, so the fallback is dropped and the build no longer emits about 300 unused .woff files.
/** @type {import('postcss').Plugin} */
const woff2Only = {
  postcssPlugin: 'woff2-only',
  AtRule: {
    'font-face'(rule) {
      rule.walkDecls('src', (decl) => {
        decl.value = decl.value.replace(/,\s*url\([^)]*\.woff\)\s*format\(["']woff["']\)/g, '');
      });
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: 'https://weiguang-2099.github.io',
  integrations: [
    mdx(),
    // pairs /posts/x/ with /en/posts/x/ (and every other page with its /en/ twin) as hreflang alternates
    sitemap({ i18n: { defaultLocale: 'zh', locales: { zh: 'zh-CN', en: 'en' } } }),
  ],
  vite: {
    css: { postcss: { plugins: [woff2Only] } },
    // Font slices stay files: a unicode-range slice must only load on a page that uses its characters,
    // never travel inside the stylesheet as a data: URI.
    build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
  },
  image: {
    // Images in posts get a srcset, so a phone downloads a version near its screen size
    // instead of the original photo (the reading column is at most about 720px wide).
    layout: 'constrained',
    breakpoints: [640, 750, 828, 1080, 1280, 1440],
  },
  markdown: {
    // remark/rehype pipeline (@astrojs/markdown-remark); .mdx files inherit it through the MDX integration.
    processor: unified({
      remarkPlugins: [remarkReadingTime, remarkFigure],
      rehypePlugins: [rehypeBlockquoteAttribution, rehypeTableWrap, rehypeLatinApostrophe, rehypeChromeLanguage, rehypeSectionSpans, [rehypeSeal, { text: SITE.nameZh }]],
      remarkRehype: {
        // U+21A9 + VS15: the back-reference arrow in text presentation, never as an emoji
        footnoteBackContent: '↩︎',
        footnoteLabel: 'Footnotes',
      },
    }),
    shikiConfig: {
      themes: { light: traceLight, dark: traceDark },
      // Datalog has no grammar of its own; its syntax is a subset of Prolog's.
      langAlias: { datalog: 'prolog' },
      // Thrift and Avro IDL are not bundled with Shiki: small grammars of our own
      langs: [thrift, avdl],
      defaultColor: false,
      transformers: [transformerCodeBlock()],
    },
  },
});
