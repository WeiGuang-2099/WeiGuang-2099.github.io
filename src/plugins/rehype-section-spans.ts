/**
 * rehype-section-spans: each h2 of a post carries its section's span, for the rule drawn under it.
 *
 * The chain under the title (src/views/Post.astro) draws the whole post on its own scale, cut where its
 * top-level sections start. Each h2 repeats that chain as a rule with its own piece drawn in: where the
 * section starts in the post, how much of it the section takes, and how long it reads. The numbers come
 * from the same measurement as everything else (remark-reading-time, run earlier on the same file):
 *
 *   style="--start: 12.3%; --len: 20.1%"   where the piece starts and how long it is, as shares of the post
 *   data-span="13.8 min"                    the section's reading time, written like the contents rail
 *
 * Headings are paired with the measured sections in order, by their text (as in matchSections in
 * src/lib/posts.ts), so a heading the measurement did not see is left plain instead of shifting the rest.
 * The footnotes heading is not a section. Global.css draws the rule (.numbered h2[data-span]).
 */
import type { Root, Element } from 'hast';
import { toString } from 'hast-util-to-string';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';
import type { ReadingData } from './remark-reading-time';
import { pct, sectionDuration } from '../lib/format';

const normalize = (text: string) => text.normalize('NFKC').replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase();

export default function rehypeSectionSpans() {
  return function (tree: Root, file: VFile) {
    const reading = (file.data as { astro?: { frontmatter?: { reading?: ReadingData } } }).astro?.frontmatter?.reading;
    if (!reading || reading.seconds <= 0) return;
    const sections = reading.sections.filter((section) => section.depth === 2);
    // the post's displayed length, so a section's duration is a share of the minutes in the header
    const shown = Math.max(1, Math.round(reading.seconds / 60)) * 60;
    let cursor = 0;
    visit(tree, 'element', (node: Element) => {
      if (node.tagName !== 'h2' || node.properties.id === 'footnote-label') return;
      const key = normalize(toString(node));
      const index = sections.findIndex((section, i) => i >= cursor && normalize(section.text) === key);
      if (index === -1) return;
      cursor = index + 1;
      const { start, span } = sections[index];
      node.properties.style = `--start: ${pct(start, reading.seconds)}; --len: ${pct(span, reading.seconds)}`;
      node.properties.dataSpan = sectionDuration((span / reading.seconds) * shown);
    });
  };
}
