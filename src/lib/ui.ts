/**
 * Interface text for both editions. Short labels live here; the longer prose of the home and About
 * pages is written out in src/views/ for each language. Measured values keep the same notation in
 * both editions: ISO dates, `min` and `s`.
 */
import type { Locale } from './i18n';
import { plural } from './format';

const en = {
  siteName: 'Dawning',
  siteDescription:
    'The blog of Dawning (缉熙): reading notes, design notes and retrospectives on personal projects, and the occasional essay.',
  ogImageAlt: 'Dawning (缉熙): reading notes, design notes and retrospectives on personal projects, and the occasional essay',
  skipLink: 'Skip to content',
  homeLink: 'Dawning, home',
  mainNav: 'Main',
  /** header (archive, about) and footer (tags) links; the categories name themselves */
  nav: { archive: 'Archive', tags: 'Tags', about: 'About', start: 'Start here' },
  theme: { toggle: 'Switch color theme', toDark: 'Switch to dark theme', toLight: 'Switch to light theme' },
  /** the header link to the same page in the other edition; it names the language it leads to */
  switchTo: { label: '中', name: '中文' },
  noTranslation: 'This post has no Chinese version yet',
  /** marks a list entry whose post exists only in the other language */
  otherLanguage: { mark: '中文', prefix: 'In Chinese: ' },
  draft: 'Draft',
  empty: 'Nothing published yet.',
  readingTimeOf: 'Reading time: ',
  categoryOf: 'Category: ',
  tagsLabel: 'Tags',
  listDek: (posts: number, minutes: number, max: number) =>
    `${plural(posts, 'post')}, ${minutes} min of reading. Spans show reading time on a 0 to ${max} min scale.`,
  home: {
    gloss: { ji: 'to continue', xi: 'bright' },
    mix: 'Reading time by category, all posts',
    categoryLegend: (posts: number, minutes: number) => `${plural(posts, 'post')}, ${minutes} min`,
    allInCategory: (name: string, posts: number) => `All ${posts} posts in ${name}`,
    /** under a category announced before its first post; its status comes from src/lib/categories.ts */
    upcomingNote: 'Posts will appear here once they are written.',
  },
  archive: {
    title: 'Archive',
    description: 'Every post on Dawning, newest first, with its reading time.',
    year: (n: number) => plural(n, 'post'),
  },
  tags: {
    title: 'Tags',
    description: 'Posts on Dawning by tag, with the total reading time behind each tag.',
    dek: (tags: number, posts: number) =>
      `${plural(tags, 'tag')} across ${plural(posts, 'post')}. Spans show the total reading time behind each tag, colored by category.`,
    count: (n: number) => plural(n, 'post'),
    totalOf: 'Total reading time: ',
    empty: 'No tags yet.',
  },
  tag: {
    title: (name: string) => `Posts tagged ${name}`,
    description: (name: string) => `Posts on Dawning tagged “${name}”, newest first.`,
  },
  category: {
    kicker: 'Category',
    description: (name: string) => `Posts on Dawning in ${name}, newest first, with their reading time.`,
  },
  series: {
    kicker: 'Series',
    description: (name: string) => `${name}, a series on Dawning, in reading order, with reading times.`,
    dek: (posts: number, minutes: number, max: number) =>
      `${plural(posts, 'post')} in reading order, ${minutes} min of reading. Spans show reading time on a 0 to ${max} min scale.`,
    /** a post's place in its series, said in full; the page shows "7 / 17" */
    position: (index: number, total: number) => `part ${index} of ${total}`,
  },
  start: {
    title: 'Start here',
    description: 'A few posts to start with on Dawning, and every series, each in reading order.',
    dek: (posts: number) =>
      `New here? These ${posts} posts are a good place to start. Posts that form a series are listed after them, each series in reading order.`,
    seriesTitle: 'Series',
    seriesNote: (posts: number, minutes: number) => `${plural(posts, 'post')}, ${minutes} min`,
  },
  /** the footer's line and the feed's <copyright>; quoted material stays with its authors */
  license: {
    before: 'Posts are licensed under ',
    name: 'CC BY-NC 4.0',
    after: ', except quoted material.',
    url: 'https://creativecommons.org/licenses/by-nc/4.0/',
    text: 'Posts are licensed under CC BY-NC 4.0, except quoted material.',
  },
  about: {
    title: 'About',
    description: 'About Dawning (缉熙): where the pen name comes from, and what this blog is about.',
  },
  post: {
    status: 'Status',
    date: 'Date',
    published: 'Published',
    updated: 'Updated',
    tags: 'Tags',
    /** on a translation: where the original is */
    translatedFrom: 'Translated from',
    original: 'the Chinese original',
    contents: 'Contents',
    sections: (n: number) => plural(n, 'section'),
    /** the tooltip of a section's span in the chain under the title */
    segment: (n: number, title: string, duration: string) => `Section ${n}: ${title}, ${duration}`,
    tocNote: 'Each span shows where a section starts in the post and how long it takes to read.',
    /** label of the previous/next links, which stay in the post's category */
    more: (category: string) => `More in ${category}`,
    /** the same links when they stay in the post's series */
    inSeries: (name: string) => `The ${name} series`,
    previous: 'Previous post',
    next: 'Next post',
    series: 'Series',
    /** the posts whose text links to this one (src/lib/routes.ts) */
    backlinks: 'Posts that link here',
    backlinkCount: (n: number) => plural(n, 'post'),
    /** at the foot of the text: two sentences, each around one link */
    erratum: { before: 'Found a mistake? ', link: 'Report it on GitHub', after: '.' },
    history: { before: 'Every change to this post is in its ', link: 'revision history', after: '.' },
    /** what the erratum link fills in on GitHub's new-issue form */
    issue: {
      title: (title: string) => `Erratum: ${title}`,
      body: (url: string) => `Post: ${url}\n\nWhat is wrong (please quote the sentence):\n\nWhat it should say:\n`,
    },
  },
  /**
   * What the copy buttons in code blocks say once clicked; {what} is the button's data-what (the file
   * name, or "Python snippet"). The button's own label is set when the post is rendered
   * (src/plugins/rehype-prose.ts).
   */
  copy: {
    copied: 'Copied',
    selected: 'Text selected',
    announceCopied: 'Copied {what}',
    announceFailed: 'Could not copy {what}. The code is selected.',
  },
};

export type UIStrings = typeof en;

const zh: UIStrings = {
  siteName: '缉熙',
  siteDescription: '缉熙（Dawning）的博客：读书笔记、自己项目的设计和复盘，偶尔写随笔。',
  ogImageAlt: '缉熙（Dawning）：读书笔记、自己项目的设计和复盘，偶尔写随笔',
  skipLink: '跳到正文',
  homeLink: '缉熙，首页',
  mainNav: '主导航',
  nav: { archive: '归档', tags: '标签', about: '关于', start: '从这里开始' },
  theme: { toggle: '切换配色', toDark: '切换到深色主题', toLight: '切换到浅色主题' },
  switchTo: { label: 'EN', name: 'English' },
  noTranslation: '这篇文章还没有英文版',
  otherLanguage: { mark: 'English', prefix: '英文：' },
  draft: '草稿',
  empty: '还没有发布文章。',
  readingTimeOf: '阅读时长：',
  categoryOf: '栏目：',
  tagsLabel: '标签',
  listDek: (posts, minutes, max) => `${posts} 篇，读完约需 ${minutes} min。线段表示阅读时长，刻度 0 到 ${max} min。`,
  home: {
    gloss: { ji: '接续', xi: '光明' },
    mix: '各栏目的阅读时长（全部文章）',
    categoryLegend: (posts, minutes) => `${posts} 篇，共 ${minutes} min`,
    allInCategory: (name, posts) => `${name}全部 ${posts} 篇`,
    upcomingNote: '写好后放在这里。',
  },
  archive: {
    title: '归档',
    description: '缉熙的全部文章，按时间倒序排列，附阅读时长。',
    year: (n) => `${n} 篇`,
  },
  tags: {
    title: '标签',
    description: '缉熙的文章按标签归类，附每个标签下的总阅读时长。',
    dek: (tags, posts) => `${tags} 个标签，${posts} 篇文章。线段表示每个标签下文章的总阅读时长，颜色表示栏目。`,
    count: (n) => `${n} 篇`,
    totalOf: '总阅读时长：',
    empty: '还没有标签。',
  },
  tag: {
    title: (name) => `标签：${name}`,
    description: (name) => `缉熙带有“${name}”标签的文章，按时间倒序排列。`,
  },
  category: {
    kicker: '栏目',
    description: (name) => `缉熙“${name}”栏目的文章，按时间倒序排列，附阅读时长。`,
  },
  series: {
    kicker: '系列',
    description: (name) => `${name}，缉熙的系列文章，按阅读顺序排列，附阅读时长。`,
    dek: (posts, minutes, max) => `${posts} 篇，按阅读顺序排列，读完约需 ${minutes} min。线段表示阅读时长，刻度 0 到 ${max} min。`,
    position: (index, total) => `第 ${index} 篇，共 ${total} 篇`,
  },
  start: {
    title: '从这里开始',
    description: '第一次来缉熙，可以先读这几篇；各个系列也列在这里，按阅读顺序排好。',
    dek: (posts) => `第一次来，可以先从这 ${posts} 篇读起。成系列的文章列在后面，每个系列都按阅读顺序排好了。`,
    seriesTitle: '系列',
    seriesNote: (posts, minutes) => `${posts} 篇，共 ${minutes} min`,
  },
  license: {
    before: '文章采用 ',
    name: 'CC BY-NC 4.0',
    after: ' 许可，引文除外。',
    url: 'https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans',
    text: '文章采用 CC BY-NC 4.0 许可，引文除外。',
  },
  about: {
    title: '关于',
    description: '关于缉熙（Dawning）：这个笔名的由来，以及这里写些什么。',
  },
  post: {
    status: '状态',
    date: '日期',
    published: '发布',
    updated: '更新',
    tags: '标签',
    translatedFrom: '译自',
    original: '英文原文',
    contents: '目录',
    sections: (n) => `${n} 节`,
    segment: (n, title, duration) => `第 ${n} 节：${title}，${duration}`,
    tocNote: '每条线段表示一节从文章的哪里开始、读完要多久。',
    more: (category) => `更多${category}`,
    inSeries: (name) => `${name}系列`,
    previous: '上一篇',
    next: '下一篇',
    series: '系列',
    backlinks: '写到这篇的文章',
    backlinkCount: (n) => `${n} 篇`,
    erratum: { before: '读到错误，欢迎', link: '在 GitHub 上提交勘误', after: '。' },
    history: { before: '这篇文章改过的地方，都在它的', link: '修改记录', after: '里。' },
    issue: {
      title: (title) => `勘误：${title}`,
      body: (url) => `文章：${url}\n\n哪里有误（请引用原句）：\n\n应该怎么改：\n`,
    },
  },
  copy: {
    copied: '已复制',
    selected: '已选中',
    announceCopied: '已复制 {what}',
    announceFailed: '无法复制 {what}，代码已选中，可以手动复制。',
  },
};

export const UI: Record<Locale, UIStrings> = { zh, en };
