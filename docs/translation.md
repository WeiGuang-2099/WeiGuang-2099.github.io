# 英文版

站点有两个版本：中文版在原来的网址（`/`、`/posts/<slug>/`），英文版在 `/en/` 下（`/en/`、`/en/posts/<slug>/`）。页眉右上角的语言按钮（中文页上是 `EN`，英文页上是 `中`）在两个版本的同一页面之间切换。界面文字在 `src/lib/ui.ts`，首页介绍和 About 的长段落在 `src/views/` 里，中英文各一份。日期、阅读时长等测量值在两个版本里写法相同（`2026-10-05`、`12 min`）。

## 英文版的文章从哪里来

中文文章的英文版是放在原文旁边的另一个文件，由 `npm run translate` 调用 DeepSeek API 生成，和原文一起提交：

```text
src/content/posts/ddia-03/
  index.md            中文原文
  index.en.md         英文版（脚本生成，可以手改）
  lsm-tree.svg        插图
  lsm-tree.en.svg     插图的英文版（只替换了图里的中文标签）
```

`index.en.md` 的 frontmatter 只有三项：`title`、`description`（英文标题和摘要）和 `sourceHash`（翻译时中文原文的标题、摘要和正文的指纹，用来判断英文版是否过期）。发布日期、标签和草稿状态都跟着中文原文走，不用写两遍。

还没有英文版的文章也会出现在英文版的列表里：标题前有一个“中文”标记，链接指向中文原文，这篇文章页上的语言按钮画成虚线、不能点。英文版的文章信息栏里有一行 “Translated from”，链回中文原文。

直接用英文写的文章（frontmatter 写 `lang: en`）本身就属于英文版，不需要翻译，见 [写一篇文章](writing.md) 里的 frontmatter。

## 配置

在项目根目录建一个 `.env` 文件（已经写在 `.gitignore` 里，不会提交）：

```sh
DEEPSEEK_API_KEY=sk-...
# 可选：
# TRANSLATE_MODEL=deepseek-flash                 默认是 deepseek-v4-pro
# TRANSLATE_BASE_URL=https://api.deepseek.com    换成其他兼容 OpenAI 接口的服务也可以
```

## 翻译

```sh
npm run translate                # 翻译所有还没有英文版的已发布文章，更新英文插图，列出过期的英文版
npm run translate -- ddia-05     # 翻译（或重新翻译）指定的文章，草稿也可以
npm run translate -- --dry-run   # 只列出要翻译什么和大概的费用，不调用 API
npm run translate -- --check     # 手改译文之后，核对每篇英文版的结构是否还和原文一致，不调用 API
npm run translate -- ddia-05 --from <文件>   # 用文件里的译文代替 API 的回复（例如改好的被拒译文），照常核对、写入
```

- 一篇文章整篇一次翻译，前后术语一致。术语表在 `scripts/glossary.md`；翻译规则（Markdown 结构不变、代码原样保留、标题不加编号、括号里给出的英文术语直接用……）写在 `scripts/translate.ts` 的提示词里。哪个词译得不满意，就往术语表里加一行，再重新翻译。
- 写文件之前，脚本会核对标题层级、代码块、脚注、链接、表格行数、段落数和列表项数是否和原文一致；代码块里只有含中文的行（注释、字符串）允许改动。对不上就不写文件，译文存到系统临时目录里，路径会打印出来；改好以后用 `--from` 交回脚本。
- 英文版里指向其他文章的链接会自动改成英文版的地址（`/posts/x/` 变成 `/en/posts/x/`），那篇还没有英文版时保持指向中文。
- 写好以后，脚本列出仍然含有中文的行：引用的古诗可以保留，其余的要看一下。
- 用 `git diff` 审阅译文，可以直接修改，满意了再提交。GitHub Actions 构建时不调用 API，也不需要 key。
- 费用：`deepseek-v4-pro` 翻译一篇一万字左右的文章约 0.5 元；北京时间工作日 9:00 到 12:00、14:00 到 18:00 以外（包括周末和法定节假日）半价。脚本结束时会打印这次的用量和估算费用。

## 中文改过以后

- 中文原文的标题、摘要或正文改过，英文版就过期了：`npm run dev` 和构建会在终端里提示，`npm run translate` 也会列出来。英文版不会被自动覆盖（它可能手改过），需要时运行 `npm run translate -- <slug>` 重新翻译整篇。
- 插图不一样：中文插图改过以后，下一次 `npm run translate` 会重新生成它的英文版，对英文插图的手工调整也会被覆盖。
- 英文标签通常比中文长，可能放不下或者压到别的线条。新生成的英文插图要在浏览器里看一眼，放不下就直接改 `.en.svg`：挪位置，或者换一个更短的说法。

## 草稿

草稿的英文版也放在草稿旁边（`drafts/my-post/index.en.md`），发布时和中文原文一起移到 `posts/`。`npm run translate` 默认不翻译草稿，要翻译时写出它的名字：`npm run translate -- my-post`。
