# 维护

## 部署

站点部署在 GitHub Pages，仓库名是 `WeiGuang-2099.github.io`，所以 `astro.config.mjs` 里只设置了 `site: 'https://weiguang-2099.github.io'`，没有 `base`。

1. 在仓库的 Settings -> Pages 里，把 Source 设为 **GitHub Actions**。
2. 推送到 `main` 分支后，`.github/workflows/deploy.yml` 会用官方的 `withastro/action` 安装依赖、构建并发布。也可以在 Actions 页面手动运行。

每个页面都带有标题、描述、canonical 地址和 Open Graph 信息；RSS 在 `/rss.xml`，sitemap 在 `/sitemap-index.xml`。

## 访问统计

访问数用 [GoatCounter](https://www.goatcounter.com/) 统计，它不用 cookie，也不收集个人信息。统计页是 <https://weiguang2099.goatcounter.com>，要登录才能看；页面上不显示任何数字。

- 站点代码 `weiguang2099` 写在 `src/lib/site.ts` 的 `SITE.goatcounter` 里，改成空字符串就不再加载统计脚本。
- 只有构建出来的站点加载统计脚本，`npm run dev`（会显示草稿）不加载；GoatCounter 的脚本在 localhost 上也不计数，所以 `npm run preview` 不会留下记录。
- 每页记的是它 canonical 地址的路径：中文版 `/posts/x/` 和英文版 `/en/posts/x/` 分开记，不存在的地址都记成 `/404.html`。
- 想让自己的浏览器不计入，打开一次 <https://weiguang-2099.github.io/#toggle-goatcounter>，提示里写着 DISABLED 就好了；再打开一次恢复计数。这个开关存在浏览器里，换浏览器或清掉网站数据后要重新开。
- 开了广告拦截的读者不会被计入，数字适合看趋势、比较文章之间的高低，不等于实际人数。
- 脚本固定用 `count.v5.js`，带完整性校验（SRI）：地址上的文件一旦被换掉，浏览器就拒绝执行。要换新版本时，从 GoatCounter 的 [count.js 版本说明](https://www.goatcounter.com/help/countjs-versions) 里同时换文件名和 hash（在 `src/layouts/BaseLayout.astro`）。

## 站点介绍和分享图

“这里写什么”的那句介绍写在好几处，改的时候要一起改，中英文各一份：

- 首页的介绍：`src/views/Home.astro`；
- About 第一段：`src/views/About.astro`；
- `src/lib/ui.ts` 里的 `siteDescription`（默认的网页描述，也是 RSS 的频道描述）和 `ogImageAlt`（分享图的替代文字）；
- 分享图 `public/og.png`（1200×630）：右边那句英文是画在图上的，介绍改了就要重画这张图；
- README 开头。

## 许可协议

文章采用 CC BY-NC 4.0，引文除外（2026-12-19 定）。这句话写在三处，改协议时要一起改，中英文各一份：

- 页脚：`src/lib/ui.ts` 里的 `license`（文字和协议页的链接，中文版链到简体中文的协议页），由 `src/components/SiteFooter.astro` 显示；
- RSS 频道的 `<copyright>`：同一个 `license.text`，见 `src/lib/routes.ts`；
- README 末尾的“许可”。

## 字体

字体全部自托管（`@fontsource`），不依赖 Google Fonts，国内访问也能正常加载：

- Source Serif 4（可变字体，带 optical size 轴）：英文正文和标题，标题按字号自动换成更精细的 display 字形；
- Noto Serif SC（400、600）：中文，也就是思源宋体，按 unicode-range 分片，页面只下载用到的分片；
- IBM Plex Mono（400、500、600）：日期、阅读时长等测量值，以及代码；
- 楷体：中文引文和首页的题款按“正文宋体、引文楷体”的习惯用楷体，取读者系统自带的楷体（macOS 的 Kaiti SC、Windows 的 KaiTi），不额外下载；没有楷体的系统显示宋体。

只发布 woff2 格式：`astro.config.mjs` 去掉了 @fontsource 附带的 woff 备用文件，并且不把字体分片内联进 CSS。

Source Serif 4 能显示任意字重；Noto Serif SC 只有 400 和 600 两档，CSS 的 500 会落到 400、700 会落到 600，所以同一个字重下中英文的粗细总是成对的。中文段落里的引号、破折号、省略号和间隔号使用 Noto Serif SC 的全角字形（`SC Punct` 字体，定义在 `BaseLayout.astro`）。

## 渲染缓存

渲染好的文章缓存在 `node_modules/.astro/` 里（CI 里 withastro/action 也会恢复这份缓存），Astro 只在文章本身的 Markdown 改动时才重新渲染它。为此 `src/lib/inlined-svgs.ts` 会在 `src/plugins/`、`astro.config.mjs`、`package-lock.json` 或文章目录里的 SVG 改动后，让所有文章在下一次构建时自动重新渲染；开发服务器要重启才会用上改过的插件。如果别处的改动也影响文章的渲染结果，先删除 `node_modules/.astro/` 再构建。

## Hello World 里的代码

Hello World 一文里的 `src/content.config.ts` 代码块是这个文件的原样拷贝，修改 schema 时请同步更新（之后 Hello World 的英文版会过期，用 `npm run translate -- hello-world` 重新翻译）。
