# Dawning

缉熙（Dawning）的个人博客：读书笔记、自己项目的设计和复盘，偶尔写随笔。文章用中文写，英文版用 DeepSeek 翻译。

- 线上地址：<https://weiguang-2099.github.io>（英文版：<https://weiguang-2099.github.io/en/>）
- 源码：<https://github.com/WeiGuang-2099/WeiGuang-2099.github.io>

站点用 Astro 构建，从官方 minimal 模板起步，页面、布局和样式都是手写的，没有用博客主题、UI 组件库和前端框架。排版参照中文书：正文用衬线体（思源宋体、Source Serif），日期、阅读时长、编号和代码用等宽体。每篇文章的阅读时长画成一条线；文章页像书的章首一样居中开篇，标题下把这条线按小节分段，每个二级标题下再画一次、标出这一节的位置；小标题多的文章还有一张目录图，各节按起点和阅读时长排开。页面只用墨色和纸色，彩色只用来区分栏目，朱红印章是唯一的例外：首页的题款和每篇文章的末尾各盖一方。

## 本地运行

需要 Node.js 22.12 或更高版本（CI 用 Node 24）。

```sh
npm install        # 安装依赖（package-lock.json 需要提交，CI 里 withastro/action 按它安装依赖）
npm run dev        # 本地预览，默认 http://localhost:4321 ，草稿也会显示
npm run build      # 生成静态站点到 dist/（先停掉 dev）
npm run preview    # 预览 dist/ 里的构建结果
npm run check      # 类型检查（astro check，同样先停掉 dev）
npm run translate  # 用 DeepSeek 把还没有英文版的文章翻译成英文，见 docs/translation.md
```

想严格按 `package-lock.json` 安装（和提交的版本完全一致）可以用 `npm ci`。

`npm run dev` 运行时不要同时执行 `npm run build` 或 `npm run check`：它们和 dev 共用 `.astro/` 里的生成文件，会把草稿从中去掉，dev 里会出现 500 错误（有 `.mdx` 草稿时）或草稿图片丢失。先按 Ctrl+C 停掉 dev 再构建；已经出错时重新运行 `npm run dev` 即可。

## 文档

- [写一篇文章](docs/writing.md)：文件放在哪里、frontmatter、草稿、栏目、系列、文章末尾、从这里开始、阅读时长和目录、代码块、图片和 SVG 插图、MDX
- [英文版](docs/translation.md)：英文版从哪里来、DeepSeek 的配置、翻译和核对、中文改过以后
- [维护](docs/maintenance.md)：部署、访问统计、站点介绍和分享图、字体、渲染缓存

## 目录结构

```text
.github/workflows/deploy.yml   GitHub Pages 部署
docs/                          写文章、英文版和维护的说明
public/                        原样复制的文件：favicon、apple-touch-icon、og.png（社交分享图）、robots.txt
scripts/translate.ts           npm run translate：调用 DeepSeek 生成英文版
scripts/glossary.md            翻译用的术语表
src/content.config.ts          文章集合（posts）、英文版集合（translations）的定义和 frontmatter schema
src/content/posts/             文章（英文版 index.en.md 放在原文旁边）
src/content/drafts/            草稿（不进仓库，只在 npm run dev 里显示，需要时自己建）
src/pages/                     路由：中文版的首页、文章、栏目、系列、从这里开始、归档、标签、About、404、RSS
src/pages/en/                  路由：英文版的同一套页面
src/views/                     页面内容：每个页面只写一份，中文和英文路由共用
src/layouts/BaseLayout.astro   页面骨架：<head>（SEO、Open Graph、hreflang、字体）、页眉、页脚、主题切换、访问统计脚本
src/components/                页眉（语言切换）、文章列表、目录瀑布图、标签等组件
src/lib/                       数据整理：文章和它的英文版、栏目（categories.ts）、系列（series.ts）、阅读时长、坐标轴、日期格式；界面文字（ui.ts）
src/plugins/                   Markdown 插件和代码高亮主题（构建时运行）
src/styles/global.css          全部样式（颜色变量、排版、布局、组件、深色模式）
```

## 许可

文章采用 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.zh-hans) 许可：署名、非商业使用，可以转载、翻译和改编；文中引用的书籍和他人文字除外，版权归原作者。网站源码不在此列。
