# 写一篇文章

## 文件放在哪里

文章放在 `src/content/posts/`，支持 Markdown（`.md`）和 MDX（`.mdx`），两种目录结构都可以：

```text
src/content/posts/my-post.md            -> /posts/my-post/
src/content/posts/my-post/index.md      -> /posts/my-post/
src/content/posts/my-post/figure.png       （和文章放在一起的图片）
```

文件名（或文件夹名）就是网址里的 slug，按 GitHub 标题锚点的规则转换：转成小写，空格变成 `-`，大部分标点（`.`、`&`、`(`、`)`、`+` 等）会被删掉，中文保留。例如 `Notes & Ideas v1.2.md` 会变成 `/posts/notes--ideas-v12/`，所以文件名最好只用小写字母、数字和 `-`。frontmatter 里写了 `slug` 时以它为准。有图片的文章建议用文件夹结构，图片和 `index.md` 放在同一个文件夹里，用相对路径引用。

## frontmatter

```yaml
---
title: "文章标题：副标题"
description: "一两句话的摘要，用在列表、RSS 和社交分享卡片里。"
pubDate: 2026-10-03
updatedDate: 2026-10-10
category: reading-notes
tags: ["ddia", "distributed-systems"]
draft: false
lang: zh-CN
---
```

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `title` | string | 必填 | 标题。标题里的冒号（全角“：”或英文“: ”）是换行点，窄屏上会在冒号后面换行。 |
| `description` | string | 必填 | 摘要，同时作为页面的 meta description。 |
| `pubDate` | 日期 | 必填 | 发布日期，写成 `2026-10-03`（同一天有多篇时可以加时间，见表格下面）。 |
| `updatedDate` | 日期 | 无 | 更新日期，填了才会在文章页显示“更新”。内容有实质改动（补充、更正、加图）时写改动那天；只改 frontmatter 或错别字不用写；不晚于 `pubDate` 的不要写。每一次改动都另有记录，见下面的“文章末尾”。 |
| `category` | string | 必填 | 栏目，六选一：`projects`（作品）、`reading-notes`（读书笔记）、`software-design`（软件设计）、`agents`（智能体工程）、`essays`（随笔）、`retrospectives`（复盘）。漏写或写错时构建会报错，见下面的“栏目”。 |
| `tags` | string[] | `[]` | 标签。每个标签都有自己的页面 `/tags/<标签>/`（小写，空格变 `-`，中文保留）。 |
| `draft` | boolean | `false` | 草稿只在 `npm run dev` 里显示，不会出现在正式构建的任何页面、RSS 和 sitemap 里。但文件本身仍在公开仓库里，见下面的“草稿”。 |
| `lang` | string | `zh-CN` | 正文的语言，也决定中文标点和字体的处理方式。`zh-CN` 的文章属于中文版；直接用英文写的文章写 `en`，它属于英文版，发布在 `/en/posts/<slug>/`。 |
| `slug` | string | 无 | 网址里的 slug，不写就由文件名生成（见上面）。 |

- 标题只写在 frontmatter 的 `title` 里，正文从 `##` 开始，不要再写 `#` 一级标题：页面已经把 `title` 显示成唯一的一级标题。Typora、Obsidian 等编辑器习惯在第一行写 `# 标题`，记得删掉。
- 同一天发布的多篇文章按标题排序。想指定先后，就给 `pubDate` 加上时间，例如 `pubDate: 2026-10-05 20:00:00`（不加引号）。时间只用来排序，不要写时区：日期按 UTC 显示，写成 `2026-10-05T07:00:00+08:00` 这样的值会显示成前一天。

## 草稿

还没写完的文章放在 `src/content/drafts/`（文件夹需要自己建），目录结构和 frontmatter 都和 `posts/` 一样：

```text
src/content/drafts/my-post.md           -> /posts/my-post/（只在 npm run dev 里）
src/content/drafts/my-post/index.md     -> /posts/my-post/（只在 npm run dev 里）
```

- 这个文件夹写在 `.gitignore` 里，不会被提交，所以草稿永远不会出现在公开的 GitHub 仓库里；
- `npm run dev` 会把草稿和正式文章一起列出来，草稿带 `Draft` 标记，阅读时长线画成虚线；
- `npm run build` 和 GitHub Actions 根本不读这个文件夹；
- 草稿的 frontmatter 也必须完整（必填字段一个都不能少），否则 `npm run dev` 无法启动，错误信息会指出是哪个文件；
- 写完以后，把文件（或整个文件夹）移到 `src/content/posts/` 就是发布，`npm run dev` 开着时也可以直接移动。草稿和正式文章不要用同一个 slug，否则两篇会抢同一个网址；想改写已发布的文章，直接改 `posts/` 里的文件，不要在 `drafts/` 里放同名副本。

另一种做法是把文章留在 `posts/` 里、在 frontmatter 写 `draft: true`。它同样只在 `npm run dev` 里显示（也带 `Draft` 标记），不会出现在任何页面、RSS 和 sitemap 里；**但文件会和其他文章一起提交，任何人都能在公开仓库里读到它**，它引用的图片也仍会被复制进构建结果、随网站一起发布（只是没有页面链接到它们）。不想公开的内容请用 `drafts/` 文件夹。

## 栏目（彩色标记）

每篇文章属于一个栏目，由 frontmatter 的 `category` 决定。栏目定义在 `src/lib/categories.ts`，那里的顺序就是页眉导航和首页的顺序：

| `category` | 栏目 | 英文版 | 颜色 |
| --- | --- | --- | --- |
| `projects` | 作品 | Projects | 赭石 |
| `reading-notes` | 读书笔记 | Reading notes | 石青 |
| `software-design` | 软件设计 | Software design | 汉紫 |
| `agents` | 智能体工程 | Agent engineering | 石黄 |
| `essays` | 随笔 | Essays | 墨灰 |
| `retrospectives` | 复盘 | Retrospectives | 石绿 |

- 首页按栏目分块，每块列出最新的 3 篇，多于 3 篇时下面有“全部 N 篇”的链接。简介下面那条线是各栏目阅读时长的占比，有两个栏目以上才显示。
- 有文章的栏目都有自己的页面 `/<category>/`（英文版 `/en/<category>/`），并出现在页眉导航里。标签页和 RSS 的链接在页脚。
- 栏目颜色用在阅读时长线、文章目录的瀑布图、文章标题下和各个二级标题下的分节线，以及栏目名前的小圆点上。归档页和标签页列出多个栏目的文章，所以每篇下面会写出栏目名，说明颜色的意思。
- `software-design` 和 `retrospectives` 带有 `upcoming`，写的是占位时显示的状态（软件设计是“在读”，复盘是“整理中”）：没有正式文章时，首页给它们各留一块占位，只显示栏目名和状态，没有链接、篇数和标题，也没有栏目页。有了第一篇正式文章，它就和其他栏目一样。`npm run dev` 会把草稿算进去，所以本地看到的是草稿列表，不是占位。
- 加一个栏目：在 `categories.ts` 里加一项（id 会成为网址，不要和 `about`、`archive`、`tags`、`posts`、`en` 重名），再在 `src/styles/global.css` 里给它定义 `--lane-<id>` 颜色（浅色一处，深色两处）。

## 系列

要按顺序读的一组文章（一本书的逐章笔记、一个项目的几篇复盘）是一个系列，定义在 `src/lib/series.ts`：每个系列有中英文名字，和按阅读顺序排好的文章 slug。一篇文章最多属于一个系列，写进两个系列时构建会报错。

| 系列 | 名字 | 文章 |
| --- | --- | --- |
| `laishilu` | 《来时路》 | `laishilu-design`、`laishilu-drift`、`laishilu-engineering` |
| `ddia` | DDIA 读书笔记 | `ddia-01` 到 `ddia-17` |
| `llm-year` | 《What We Learned from a Year of Building with LLMs》读书笔记 | `llm-year-01` 到 `llm-year-04` |
| `aposd` | APOSD 读书笔记 | `aposd-01` 到 `aposd-03` |
| `dfilterforge` | DFilterForge 复盘 | `dfilterforge-retro-00` 到 `dfilterforge-retro-06` |

- 系列里的文章，属性行多一项“系列”：系列名链到系列页，后面是它的位置，比如 `7 / 17`。文末的上一篇、下一篇只在系列里走，系列的第一篇没有上一篇，最后一篇没有下一篇。不属于系列的文章，上一篇、下一篇照旧在栏目里走。
- 系列页 `/series/<id>/`（英文版 `/en/series/<id>/`）按阅读顺序列出全部文章。系列里的文章都在同一个栏目时，页眉标出这个栏目。
- 系列写在这里而不是 frontmatter 里，是因为 Hello World 贴着 schema 的原文（见 docs/maintenance.md），加字段要连带重译 Hello World。
- 新文章属于某个系列时，发布前把它的 slug 按阅读顺序加进列表。列表里有、却还没有发布的 slug（比如还是草稿）会被跳过，构建时在终端里提示一行。
- 加一个系列：在 `series.ts` 里加一项。id 会成为网址的一段，那里的顺序也是“从这里开始”页上系列的顺序。

## 文章末尾

正文和脚注之后，每篇文章（草稿除外）都有三样东西，都在构建时生成，写文章时不用管：

- **勘误**：一个链接，打开 GitHub 上新建 issue 的页面，标题和正文已经填好文章的标题和网址。
- **修改记录**：链到这篇文章的文件在 GitHub 上的全部提交。英文版链到 `index.en.md` 的提交。
- **写到这篇的文章**：正文里链接了这篇文章的其他文章，按 `/posts/<slug>/` 或 `/en/posts/<slug>/` 从原文里找，所以文章之间的链接要写成这种站内路径。已经作为上一篇、下一篇出现的不再列；别的栏目的文章排在前面（长笔记页上，先看到由它写成的短随笔），同一栏目的在后，各自按时间倒序。别的栏目的文章会写出栏目名，说明它的线段颜色。

## 从这里开始

`/start/`（英文版 `/en/start/`）给第一次来的读者：先是作者挑的几篇，再是全部系列。篇目写在 `src/lib/site.ts` 的 `START_HERE` 里，按 slug、按显示顺序；首页简介下的链接指向这里。

## 阅读时长和目录

阅读时长在构建时由 `src/plugins/remark-reading-time.ts` 从 Markdown 源文件计算，不需要手填：

- 中文按每分钟 350 字，英文按每分钟 220 词；
- 代码块按每分钟 110 个 token（比正文慢一半）；
- 每张图片加 10 秒，图片说明按正文计算；
- 不计 frontmatter、链接地址、图片路径；脚注算在第一次引用它的位置。

页面上显示四舍五入后的整分钟数（至少 1 分钟）。同一次计算也给出每个 h2 到 h4 小节的起点和长度，文章有两个或更多小标题时，右侧（窄屏时在文章开头）会显示目录瀑布图。

文章里的 h2 到 h4 会自动编号（1、1.1、1.1.1），目录瀑布图用的是同一套编号。所以**标题里不要手写编号**（写 `## 可靠性`，不要写 `## 2. 可靠性`），否则会出现两个编号。h2 像书的章首一样居中，编号写在标题上方的一个田字格里，和首页的“缉熙”同一个画法；h3 和 h4 靠左，宽屏时编号悬挂在正文左侧的页边里。

文章页的开头也居中排：栏目、标题、摘要（`description`），然后是分节线，最后是发布日期和标签。关于页和 404 页不居中。

文章页上还有两处用的是同一次计算：

- 标题下面那条线是整篇文章，按 h2 分成几段，每段的长度是这一节的阅读时长，段上标着节号；鼠标指向某一段会显示节名，点一下跳到那一节。数字放不下的短段不标号。
- 每个 h2 下面再画一次这条线，只把这一节那一段画出来，右边写这一节的阅读时长。往下读，画出来的那一段会从左往右移。数据由 `src/plugins/rehype-section-spans.ts` 在构建时写到 h2 上。

正文最后（脚注之前）居中盖一方“缉熙”印章，由 `src/plugins/rehype-prose.ts` 里的 `rehypeSeal` 加上；草稿的印章只画虚线框，表示还没定稿。

## 代码块

用三个反引号加语言名，`title="..."` 会显示成代码块顶部的文件名：

````md
```python title="rrf.py"
print("hello")
```
````

超过一行的代码块会自动加行号；每个代码块都有 Copy 按钮。高亮用 Astro 内置的 Shiki 和本站自己的两套主题（浅色、深色），跟随主题切换。

## 图片和图注

单独占一段的图片，如果写了标题（引号里的部分），会变成带图注的 figure：

```md
![给读屏软件的替代文字](./figure.png "图 1：图注写在这里。")
```

普通图片（png、jpg、webp 等）由 Astro 自动压缩并生成宽高，还会生成几种宽度的版本（srcset），手机只下载接近屏幕宽度的那一张。照片提交前最好先把长边缩到 2000px 以内：原图会进仓库，原尺寸的那一版也会随网站发布。没有标题的图片保持普通 `<img>`。

## SVG 插图（内联）

和文章放在一起的本地 SVG（相对路径，例如 `./dawn.svg`），如果是专门为本站画的，会在构建时直接内联进页面，而不是用 `<img>` 引用。这样 SVG 可以使用站点的 CSS 变量和字体，跟随深色模式和手动切换。只有同时满足下面三个条件的 SVG 才会内联：

- 至少用到一个 CSS 变量（文件里出现 `var(--`）；
- 没有 `<style>` 元素（内联以后它会影响整个页面的样式）；
- 没有 `id`（同一页面里的多张图会互相冲突）。

其余的 SVG，比如 Illustrator、draw.io、matplotlib 导出的图，按普通图片显示。写了图注的会放进白底的 figure，深浅色模式下都和导出时一样，所以导出的图最好写上图注。

写可以内联的 SVG 时请注意：

- 颜色用 CSS 变量，并给出浅色模式的兜底值，例如 `style="fill: var(--ink, #1B222B)"`；可用的变量见 `src/styles/global.css` 顶部（`--ink`、`--muted`、`--rule-strong`、`--sky-1` 到 `--sky-3` 等）；
- 不要用渐变；
- 替代文字写在 Markdown 的 `![...]` 里，会成为 SVG 的 `aria-label`；
- 文字字号保持在 12px 以上，确保手机上可读。可以参考 `src/content/posts/hello-world/dawn.svg`：它没有 viewBox，横向位置用百分比，所以文字不会随宽度缩小。带 viewBox 的 SVG 会按比例整体缩放，文字也跟着变小。

修改 SVG 后，构建和开发服务器都会重新渲染文章（见 `src/lib/inlined-svgs.ts`）。如果在 `.mdx` 文章里内联 SVG，开发服务器需要重启才能看到改动。

## MDX

`.mdx` 文章和 `.md` 使用同一套插件，可以在正文里使用组件或 JSX。

构建 `.mdx` 文章时，终端里可能出现一条 `[MODULE_LEVEL_DIRECTIVE] "use astro:head-inject" ... may not be preserved` 警告。它来自 Astro 自身，不影响页面（组件的样式照常进入 `<head>`），可以忽略。

## 英文版

写好的文章用 `npm run translate` 生成英文版，见 [英文版](translation.md)。
