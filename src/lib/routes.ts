/**
 * getStaticPaths for the dynamic routes, shared by the Chinese pages (src/pages/) and the English ones
 * (src/pages/en/). Each route file only names its edition.
 */
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getPosts, listAxis, postUrl, summarize, type Post } from './posts';
import { groupByCategory } from './categories';
import { SERIES_IDS, seriesOf, seriesPosts, type SeriesId } from './series';
import { groupByTag } from './tags';
import { LANG, localePath, type Locale } from './i18n';
import { SITE } from './site';
import { UI } from './ui';

/** Where a post stands in its series: 1-based, as the post page shows it ("7 / 17"). */
export interface SeriesPlace {
  id: SeriesId;
  index: number;
  total: number;
}

/**
 * Which posts link to which: for each slug, the slugs of the posts whose text links to it. Read from the
 * originals' Markdown, so both editions of a post share one set; a link to /posts/x/ or /en/posts/x/
 * anywhere in the text counts, with or without a #fragment.
 */
function inboundLinks(posts: Post[]): Map<string, Set<string>> {
  const inbound = new Map<string, Set<string>>();
  for (const post of posts) {
    for (const [, target] of (post.original.body ?? '').matchAll(/\/posts\/([a-z0-9-]+)\//g)) {
      if (target === post.id) continue;
      if (!inbound.has(target)) inbound.set(target, new Set());
      inbound.get(target)!.add(post.id);
    }
  }
  return inbound;
}

/**
 * One page per post that exists in the edition. A post in a series (src/lib/series.ts) gets its previous
 * and next part in the series; any other post, its neighbours in its category. Both follow the edition's
 * list, which also holds the posts that are only in the other language; the first and the last post (and
 * the only one) have no link on that side.
 * Backlinks are the posts that link to this one, minus the previous and the next, which are shown anyway:
 * posts from other categories first (on a long note, the short essay written from it is the one to see),
 * then the rest, each group newest first.
 */
export async function postPaths(locale: Locale) {
  const posts = await getPosts(locale);
  const axisMax = listAxis((await summarize(posts)).map((s) => s.minutes)).max;
  const inbound = inboundLinks(posts);
  return posts.flatMap((post) => {
    if (post.locale !== locale) return [];
    const id = seriesOf(post.id);
    const run = id ? seriesPosts(id, posts) : [];
    const i = run.indexOf(post);
    let prev: Post | undefined;
    let next: Post | undefined;
    let series: SeriesPlace | undefined;
    if (id && i !== -1) {
      [prev, next] = [run[i - 1], run[i + 1]];
      series = { id, index: i + 1, total: run.length };
    } else {
      // the list is newest first: the previous post is the older one
      const category = posts.filter((other) => other.data.category === post.data.category);
      const j = category.indexOf(post);
      [prev, next] = [category[j + 1], category[j - 1]];
    }
    const sources = inbound.get(post.id) ?? new Set<string>();
    const elsewhere = (other: Post) => (other.data.category === post.data.category ? 1 : 0);
    const backlinks = posts
      .filter((other) => sources.has(other.id) && other !== prev && other !== next)
      .sort((a, b) => elsewhere(a) - elsewhere(b));
    return [{ params: { slug: post.id }, props: { locale, post, prev, next, series, backlinks, axisMax } }];
  });
}

/**
 * One page per series that has posts in the edition (/series/ddia/, /en/series/ddia/ ...), its posts in
 * reading order, on the same scale as every other list.
 */
export async function seriesPaths(locale: Locale) {
  const all = await summarize(await getPosts(locale));
  const axis = listAxis(all.map((s) => s.minutes));
  const byId = new Map(all.map((s) => [s.post.id, s]));
  return SERIES_IDS.flatMap((id) => {
    const items = seriesPosts(id, all.map((s) => s.post)).map((post) => byId.get(post.id)!);
    if (items.length === 0) return [];
    const minutes = items.reduce((sum, item) => sum + item.minutes, 0);
    return [{ params: { series: id }, props: { locale, id, items, minutes, axis } }];
  });
}

/** One page per tag, on the same scale as the home page and the archive, so a bar means the same everywhere. */
export async function tagPaths(locale: Locale) {
  const all = await summarize(await getPosts(locale));
  const axis = listAxis(all.map((s) => s.minutes));
  return groupByTag(all).map((group) => ({ params: { tag: group.slug }, props: { locale, group, axis } }));
}

/**
 * One page per category that has posts in the edition (/projects/, /en/projects/ ...), on the same
 * scale as every other list. A category announced before its first post has no page yet.
 */
export async function categoryPaths(locale: Locale) {
  const all = await summarize(await getPosts(locale));
  const axis = listAxis(all.map((s) => s.minutes));
  return groupByCategory(all).map((group) => ({ params: { category: group.id }, props: { locale, group, axis } }));
}

/** The edition's feed: /rss.xml in Chinese, /en/rss.xml in English. */
export async function feed(context: APIContext, locale: Locale) {
  const site = context.site ?? SITE.url;
  const self = new URL(localePath(locale, '/rss.xml'), site).href;
  return rss({
    title: UI[locale].siteName,
    description: UI[locale].siteDescription,
    site,
    items: (await getPosts(locale)).map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.pubDate,
      link: postUrl(post),
      categories: post.data.tags,
    })),
    // atom:link gives the feed's own address
    xmlns: { atom: 'http://www.w3.org/2005/Atom' },
    customData:
      `<language>${LANG[locale]}</language><copyright>${UI[locale].license.text}</copyright>` +
      `<atom:link href="${self}" rel="self" type="application/rss+xml"/>`,
    trailingSlash: true,
  });
}
