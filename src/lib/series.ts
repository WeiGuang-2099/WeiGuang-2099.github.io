/**
 * Series (系列): posts meant to be read in order, such as the chapter notes on one book or the
 * retrospectives of one project. Each series lists its posts here by slug, in reading order; a post
 * belongs to at most one. On a post in a series, the previous and next links stay in the series
 * (elsewhere they stay in the post's category), and its attributes name the series and the post's place
 * in it ("7 / 17"), linked to the series page at /series/<id>/ (/en/series/<id>/), which lists the
 * posts in reading order. The order here is the order of the series on the start page (/start/).
 *
 * A slug that matches no published post is left out with a warning in the terminal, so a post can be
 * listed while it is still a draft. Plain data, like categories.ts.
 */
import { localePath, type Locale } from './i18n';

export interface Series {
  name: Record<Locale, string>;
  /** post slugs, in reading order */
  posts: readonly string[];
}

export const SERIES = {
  laishilu: {
    name: { zh: '《来时路》', en: 'The Road We Came' },
    posts: ['laishilu-design', 'laishilu-drift', 'laishilu-engineering'],
  },
  ddia: {
    name: { zh: 'DDIA 读书笔记', en: 'DDIA Reading Notes' },
    posts: [
      'ddia-01', 'ddia-02', 'ddia-03', 'ddia-04', 'ddia-05', 'ddia-06', 'ddia-07', 'ddia-08', 'ddia-09',
      'ddia-10', 'ddia-11', 'ddia-12', 'ddia-13', 'ddia-14', 'ddia-15', 'ddia-16', 'ddia-17',
    ],
  },
  'llm-year': {
    name: {
      zh: '《What We Learned from a Year of Building with LLMs》读书笔记',
      en: 'Reading Notes on What We Learned from a Year of Building with LLMs',
    },
    posts: ['llm-year-01', 'llm-year-02', 'llm-year-03', 'llm-year-04'],
  },
  aposd: {
    name: { zh: 'APOSD 读书笔记', en: 'APOSD Reading Notes' },
    posts: ['aposd-01', 'aposd-02', 'aposd-03'],
  },
  dfilterforge: {
    name: { zh: 'DFilterForge 复盘', en: 'DFilterForge Retrospective' },
    posts: [
      'dfilterforge-retro-00', 'dfilterforge-retro-01', 'dfilterforge-retro-02', 'dfilterforge-retro-03',
      'dfilterforge-retro-04', 'dfilterforge-retro-05', 'dfilterforge-retro-06',
    ],
  },
} as const satisfies Record<string, Series>;

export type SeriesId = keyof typeof SERIES;
export const SERIES_IDS = Object.keys(SERIES) as SeriesId[];

const owner = new Map<string, SeriesId>();
for (const id of SERIES_IDS) {
  for (const slug of SERIES[id].posts) {
    const other = owner.get(slug);
    if (other) throw new Error(`src/lib/series.ts: ${slug} is listed in both ${other} and ${id}; a post belongs to at most one series.`);
    owner.set(slug, id);
  }
}

/** The series a post belongs to, if any. */
export const seriesOf = (slug: string): SeriesId | undefined => owner.get(slug);

export const seriesUrl = (id: SeriesId, locale: Locale) => localePath(locale, `/series/${id}/`);

const warned = new Set<string>();

/**
 * The posts of a series in reading order, taken from an edition's list (src/lib/posts.ts getPosts), so a
 * post that is only in the other language keeps its place. Listed slugs without a post are left out.
 */
export function seriesPosts<T extends { id: string }>(id: SeriesId, posts: readonly T[]): T[] {
  return SERIES[id].posts.flatMap((slug) => {
    const post = posts.find((p) => p.id === slug);
    if (!post && !warned.has(slug)) {
      warned.add(slug);
      console.warn(`[series] ${slug} is listed in the series ${id} (src/lib/series.ts) but is not published; it is left out.`);
    }
    return post ? [post] : [];
  });
}
