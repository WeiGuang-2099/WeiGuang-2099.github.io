---
title: "DFilterForge 复盘 06：每个数字都有出处，手机上还是少了一位"
description: "DFilterForge 的网站不许手写数字：页面上的每个值都带着出处，指回仓库里某个已提交文件的某个位置，再由测试独立重算一遍。这一篇讲这条链是怎么来的，它有过哪几处漏洞：只认 ASCII 数字的检查、只在服务端 HTML 里出现的数字、两个值互换、和页面共用的格式化函数，以及文本全对、像素却错了的那一次：320 px 宽的手机上，一张真实的账单读起来成了 USD 0.2。最后是不可复现的 README 动图，和部署时的几处陷阱。"
pubDate: 2026-12-11
category: retrospectives
tags: ["dfilterforge", "web", "testing", "nextjs", "retrospective"]
---

这是 DFilterForge 复盘的第六篇（系列[总览](/posts/dfilterforge-retro-00/)）。前几篇里的数字，大多也出现在项目的[网站](https://weiguang-2099.github.io/DFilterForge/)上。这个网站最硬的一条规矩是：页面上不许有手写的数字。每个值都要带着出处，指回仓库里某个已提交文件的某个位置，再由测试独立重算一遍。

这一篇先讲这条规矩是怎么来的，再讲它的几处漏洞，以及一次文本全对、像素却错了的事。最后是 README 里的动图和部署。文中的数字大多来自仓库里已提交的记录[^1]，少数几个是从线上页面数出来的，文中会注明。

## 网站是什么样的

网站是静态导出的，在 Docker 里构建，导出数据和 `next build` 这两步都不联网。页眉上写着一句 “Recorded results only. This site never calls a model.”：页面只展示已经提交的运行记录，自己从不调用模型。

![DFilterForge 的 Methodology 页面开头的截图。页眉左边是 DFilterForge、Wireshark display filter benchmark 和 by WeiGuang-2099，右边是导航 Reel、Board、Training、Exhibits、Methodology、Source，下面一行小字 Recorded results only. This site never calls a model.。大标题是 Evidence has a boundary.，下面一段说明。第一节 Prompt conditions 是一张表：C1 和 C2 的答案形式是 display_filter，C3 和 C4 是 typed_ir；C1、C3 不检索字段，C2、C4 用 lexical 检索；表下写着 Field retrieval lists at most 16 catalog fields per request.。第二节 Probe captures 列出 8 个探针 semantic-11 到 semantic-35，每行有 split、role、benchmark frames、all frames，以及截成 12 位的 capture SHA-256。表里的数字都带下划线。最下面一段说第一个探针里有 33 个 witness 包。](./methodology.png "图 1：Methodology 页面的开头。表里每个带下划线的值都是一个链接，指向它读自的那个已提交文件。")

另外几条设计：

- **模型的输出是不可信的内容。** 答案文本最多显示 4,096 个 UTF-8 字节，在字符边界上截断；只作为文本节点插入，lint 按名字禁止 `dangerouslySetInnerHTML`；看不见的码点会被显式标出来。
- **不排名。** 模型按固定的顺序排列，不按成绩排名。
- **颜色。** 冷色的纸底，整站只有一种胭脂红（浅色模式下是 `#b3203e`），用来标被证伪或失败的东西。
- **首页的例子由规则来选。** 首页那条轨迹，是按 10 月 1 日登记的规则 reel-v1 选出来的，登记时还没有任何测试答案。候选是 54 个 C4 silent-wrong 答案，其中只有它的不一致帧一共 3 个，三个计分探针上各一个；其余候选最少也有 4 个（[web-site.md](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/decisions/web-site.md)）。

## 手写的数字会过期

9 月 15 日以前，网站的基准、消融、receipt 和 workbench 几个页面上都是手写的数字。那天的提交把它们全删了，提交信息里说，这些数字 “including a training result that never ran”（`aa3cac8`）。删掉的表里有一行 `SFT + typed IR`，exact 一栏写着 67/80，可那时候还一次训练都没跑过。

同一个提交在 /methodology 上加了一句话：

> No language model has been evaluated or trained yet; the Evaluate page shows hand-written example data until the first committed model run replaces it.

这句话本身也是手写的。9 月 23 日第一次给模型打完分并提交以后，它就不对了。10 月 1 日删掉它的提交写着 “so that sentence is false”（`52c9a37`）。

这件事说明，不只数字会过期。一句描述项目当前状态的话，比如“还没有评测过任何模型”，和一个手写的数字一样会过期，而且更难发现。

## 一条从文件到像素的链

10 月 1 日这一天，网站改成了下面这条链（`3df8722`、`e1272c2`、`fc0ee7e`、`07d91ca`）：

1. **导出器。** 一个 Python 脚本从已提交的记录文件里读出页面要用的每个值。每个值都是一个带出处的节点：字符串是 `{"t": 文本, "src": op}`，数字、布尔值和整数数组是 `{"v": 值, "src": op}`。`op` 说明值从哪些字节、按什么方式读出来，常用的几种是：
   - `ptr`：JSON 文件里的一个 JSON Pointer；
   - `row`：JSONL 里键值匹配的那一行；
   - `count`、`len`、`sum`：计数、数组长度、整数求和；
   - `sha256`：文件本身的哈希。

   导出器靠解析每个值自己的 `src` 拿到这个值，所以值不会和出处走散。设计记录里还有一句：网站从不做除法（[web-site.md](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/decisions/web-site.md)）。
2. **组件。** 页面只能通过 `<Num>`、`<Str>` 这几个组件显示值，组件把出处写进 HTML。图 1 里那个 16，在线上的 HTML 是这样的（属性里的 `&quot;` 换成了单引号，另加了换行）：

   ```html title="Methodology 页面上的 16"
   <a class="num" href="https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/results/dev-qwen3-32b-2026-09-26/prepare.json">
     <data data-fmt="int"
       data-src='["ptr","docs/results/dev-qwen3-32b-2026-09-26/prepare.json","/top_k"]'
       data-v="16" value="16">16</data>
   </a>
   ```

3. **数字 lint。** markup 里只要出现数字就报错，说明文字是：“A digit in markup is a hand-written number.” 带数字的固定名字要经过 `<Term>`，白名单起初只有 `IPv4` 和 `SHA-256` 两个，到 11 月 9 日也只有四个，后来加的是 `repair@1` 和作者的 GitHub 用户名。连 `C4` 都不能直接写，页面上的 “C4” 是从运行记录里读出来的。
4. **一致性测试。** 构建好的网站，每个路由都要打开一遍。页面上每个带 `data-src` 的值，都用一个独立的 TypeScript 解析器从原始文件重算，注释里写着它和 Python 导出器 “shares no code”；页面上任何像数字、却没有出处的文本，测试都会失败。
5. **CI。** 上面这些都进了 CI。

那天晚上，/methodology 上有 138 个带出处的值（`fc0ee7e`），用 Playwright 跑的测试从 2 个变成了 57 个。到 11 月 9 日的版本，从线上的 HTML 数，这个页面上带 `data-src` 的元素有 1,371 个。

## 链上的几处漏洞

这条链建好以后，审查又陆续找出几处漏洞，样子都一样：检查是绿的，页面却可以是错的。这些漏洞多半不是线上真的出过错，而是审查时种下一个错的页面，或者设想一次改动，证明测试拦不住它。

**只认 ASCII 数字。** 当晚的审查发现，lint 和一致性测试的扫描都只认 `[0-9]`，也都不看列表的 `start` 属性。全角数字、罗马数字，或者 `<ol start={56}>`，都能出现在页面上，“with lint, build and all 57 end-to-end tests green”，可文档里写的是，手写的数字两道检查都过不去。两边于是都改成 Unicode 的 `\p{N}`，并把 `start` 属性也算了进来（`3d3342c`）。

**检查器信了页面自己的话。** 模型答案的截断长度，测试原来是按页面上标的 `data-cap` 来比的，所以页面只要标一个对得上的长度，“passed every check”。后来改成从数据约定里取这个上限，不再从页面上读（`28efe20`）。

**只在服务端 HTML 里的数字。** 测试原来是在水合以后扫描页面。如果一个客户端组件在服务端 HTML 里带着一个手写的数字，水合时又把它删掉，扫描就看不到它，可是 “every visitor without JavaScript, every crawler and every first paint saw it”。原来也比较过服务端 HTML 和水合后的 `data-src` 集合，可手写的数字根本没有 `data-src`，集合里不会有它（`5048d0e`）。

修法是每个路由在关掉 JavaScript 的环境里再扫一遍，同样的三项检查全部重跑。测试里种了一个页面：HTML 里写着 “Seventy-eight: 78 runs”，一段脚本在加载后把它删掉。水合后的扫描什么也没找到，关掉 JS 的扫描抓到了它。代价是每个路由的测试时间从 0.7 到 0.9 秒，变成 0.9 到 1.6 秒。

**每个值只和自己的出处比。** 10 月 4 日，/methodology 上有一行写着 “Repair round: not measured yet”，没说是哪个集合的修复轮；开发集的修复轮已经测过了，读者会以为还没测过任何修复轮。修法是给这一行加上 “Test” 或 “Dev”，这个标签本身也从被引用的那个运行记录的 `/split` 里读。做这个修复时，在临时副本上构建了几个变异版本：标签取自另一个运行，或者直接手打一个 “Test repair round”。几个版本全都通过了值检查（`dfeaf11`）。

11 月 9 日的审查又发现了同一类问题，这次是在 /training 上。原话是 “The value checks hold each node to its own pointer only”：每个值只和自己的出处比较，所以把账单放到 GPU 成本的位置上，或者把 silent-wrong 和 invalid 两列互换，数字还是已提交的数字，只是放在了错的说明下面，测试照样是绿的。修法是把位置钉死：成本那一节的导语、段落和注释按顺序读，表格按表头逐格读，各列的表头和它读的键绑在一起。提交里写着，关掉 JS 时，在构建好的页面里把两个值整个互换，新测试会失败，而同样的互换能通过值检查（`69228cc`）。

同一天的另一个提交里，审查在 /training 上又找到三处没有任何测试读过的东西（`d3528f7`）：

- 修复轮的方块、条形各段的宽度、区间刻度的位置，从没和它们所画的计数、端点对过。现在每个送去修复的失败答案画一个方块，修好的先填满；每段条形按它代表的计数加宽；刻度要落在摘要里的端点上；
- 一个区间整个在 0 以上的步骤，就算被读成“变差”，原来的测试也能通过；
- 金额悬停时显示的精确值写在 `title` 属性里，可扫描会跳过带出处的值的属性，所以它从来没和文件比对过。

**和页面共用的格式化函数。** 网站上的值只由 `lib/fmt.ts` 格式化，而且按十进制位舍入，不按二进制浮点数舍入。比如 0.6375，`toFixed` 给的是 0.637，网站显示 0.638（`a0157eb`）。可一致性测试格式化时，用的也是这个 `fmt.ts`。格式化函数错了，测试会跟着一起错。所以舍入对不对，只能靠单元测试里手写的期望值来守。后来给金额加上舍入到分的格式时，提交信息就说，这些手钉的期望值是 “the one guard on the rounding itself”（`90fabb8`）。比率的那一组是这样的：

```ts title="apps/web/tests/fmt.spec.ts"
test('rate rounds the committed decimal to three places, halves away from zero', () => {
  // The cases locked-test-v1.md shows: a summary's six places, rounded on
  // the decimal digits, never on the binary float, which toFixed would.
  expect(fmt(0.6375, 'rate')).toBe('0.638');
  expect(fmt(0.8125, 'rate')).toBe('0.813');
  expect(fmt(-0.0625, 'rate')).toBe('-0.063');
  // …
});
```

## 文本全对，像素错了

标题说的那次，发生在 11 月 9 日晚上，PR #50 合并之前。那天下午，/training 页面新加了讲成本的一节（`4384ff7`），里面有一张表，“Each session's Modal bill”，列出三次在 Modal 上跑模型的会话：日期、请求数、GPU 小时、账单，最后是一列说明文字。三笔账单分别是 USD 0.27、USD 0.27 和 USD 0.61。

第一个提交发现，在手机上这张表根本看不到账单：说明文字那一列排在第二，最小宽度 13rem，把后面的请求数、GPU 小时和账单都挤到了框外，在 320 px 宽的屏幕上，也没有任何迹象提示这张表可以横向滚动。修法是把文字列挪到最后。提交信息里说，这样一来，在 320 px 上，账单被框边切开的那个边缘，本身就能提示“这张表能滚动”（`f22c9c2`）。

13 分钟以后，又一个提交认出了这个“提示”其实是一个错的数：

> With the words column moved last, the four number columns need about 313 px, so on a 320 px phone the bill, the table's last number, was cut mid-digit at the wrapper's edge and read as USD 0.2.

四个数字列大约要 313 px，在 320 px 宽的手机上，账单被框的边缘从数字中间切开，读起来就是 USD 0.2。修法是在 360 px 及以下，把单元格之间的间距从 14 px 收到 8 px（`20ef754`）：

```css title="apps/web/app/_components/training/training.css"
/* On the narrowest phones the cost table's cells sit closer, so the bill,
   its last number, stays whole in view and the words after it scroll. */
@media (max-width: 360px) {
  .tr-cost-table th, .tr-cost-table td {padding-right: 8px;}
}
```

![DFilterForge 的 Training 页面在 320 px 宽时的截图。小标题 What these runs cost，大字 USD 1.03 per thousand requests，下面一段说明：1121 个请求，3 次会话，账单 USD 1.15 等。再往下是表 Each session's Modal bill，列为 Session、Requests、GPU hours、Bill，第五列只露出表头的一个字母 W。三行分别是 2026-10-28、442、0.107335、USD 0.27；2026-10-31、375、0.235382、USD 0.27；2026-11-05、304、0.644036、USD 0.61。第五列的说明文字在右边缘被切断。](./bill.png "图 2：修好以后，320 px 宽时的成本表。三笔账单完整地留在框里，被框边切开的是后面那一列文字。")

这两个修复都在 PR #50 合并之前，所以线上从没这样显示过。可这两次，现有的测试都看不出来：

- 页面的文本是对的。DOM 里写的是 “USD 0.27”，值检查、出处检查都没问题，错的只是用户看到的像素。
- 宽度测试只检查整个页面在 320 和 400 px 下不横向滚动，比较的是整页的 `scrollWidth` 和 `clientWidth`。表格是在自己的框里滚动的，不算页面超宽，所以截断的账单和看不到的账单，它都看不见。
- 修复的提交也没有加测试。

同一类问题还有几处：

- **探针表的哈希。** 图 1 那张探针表，在 390 px 的手机上是一张 438 px 宽的表，装在 358 px 的框里，12 位的哈希只剩四位，也没有任何滚动的提示。后来在窄屏上把哈希单独放一行（`c1f2fd1`）。
- **一个选择器藏掉两个词。** /training 上刻度两端的 “no case exact” 和 “every case exact”，在 760 px 及以下被一个后代选择器一起藏掉了。加一个 `>`，改成只选直接子元素，就修好了（`e5e76e3`）。
- **竖放的 iPad。** 宽度在 761 到 860 px 左右时，INCONCLUSIVE 标签撞上了旁边的 0.088 和 0.100，断点改到了 960 px（`efe727e`）。
- **一个点盖住一个区间。** 手机上，一个 12 px 的圆点盖住了 schema 那一步从 0.000 到 0.063 的整个区间（`ac40550`）。
- **触控尺寸。** 在 390 px 下，页眉的链接文字只有 12 px，点击区域太小、太挤，没通过 axe 的 target-size 检查（WCAG 2.5.8），后来都改成至少 24 px 高（`207d03e`）。这条规则在 axe 里默认是关着的，首页的测试显式带上了 WCAG 2.2 的标签，才查到这一项。
- **重叠的标签。** 首页梯形图的行距是 20 px，标签却要 25 px 左右。行距改成 24 px，箭头的落差也从 12 px 减到 6 px，新测试在旧的几何上找出 26 对重叠的标签（`4fe44f4`）。

## README 里的动图

README 顶上有一张动图，录的是首页，分三段：先是页面顶部；然后 tshark 扫过一份探针，停在证伪那个答案的第 60 帧；最后是修复轮。

最早的录制脚本把页面的时钟暂停了，提交信息说 “one build gives the same frames every run”（`7f4eb33`）。可同一个构建录两次，150 帧里有 81 帧不一样：

1. 扫描的起点，是在暂停的假时钟下读的 `performance.now()`。修法是把时钟锚定在第一帧动画上（`b656bbd`、`d58ca05`）。
2. 时钟修好以后，第二个原因才露出来：旋转的标签，因为栅格化是多线程的，每个颜色通道差一到两级。修法是让 Chromium 只用一个栅格线程，并且关掉 GPU（`d58ca05`）。

之后三次录制，80 帧完全相同。

接着是窗口高度。前面说的梯形图行距加大以后，梯形图有 1,066 px 高，1000 px 的窗口在第 60 帧之前就截断了，于是窗口改成 1100 px（`5994ec7`）。最终的动图有三个场景，135 帧，每秒 10 帧，13.5 秒，800×696，719,785 字节，在 Docker 里用 ffmpeg 7.1 编码（`ccd4093`）。

可复现，不等于是最新的。这张动图 10 月 7 日录完以后就没再动过；之后导航栏加了 Training、Exhibits 和 Source，页眉也加了作者署名，动图第一帧里还是只有 Reel、Board、Methodology 三项的旧导航栏。

## 部署

网站部署在 GitHub Pages 上，路径前缀是 `/DFilterForge`。这里有几处陷阱：

- **fork 也会部署。** 部署原来只要求是推到 main。仓库公开以前，又加了一条：只在这个仓库里跑。否则别人 fork 并同步 main 时，部署任务也会跑起来。当时部署到的还是 Cloudflare Pages，它会在检查密钥那一步失败，或者用 fork 主人自己的密钥，上传到他们的账号（`a87f777`）。换到 GitHub Pages 以后，这条条件留了下来。
- **路径前缀在构建时就写死了。** Next 在构建时内联 `basePath`。给别的前缀构建出来的站点，自己的测试全部通过，上线后每个资源都是 404。所以 CI 会检查 `out/index.html` 里有 `="/DFilterForge/_next/static/`（`81dc7a8`）。这个前缀的默认值写在四个地方，只改模块里的那一处，CI 照样是绿的，原话是 “left CI green on the old prefix”。后来加了一个测试，把另外几处钉成和模块一致（`a9f12d9`）。
- **CDN 的缓存。** Pages 返回的是 `max-age=600`，CDN 还会忽略查询串，所以部署完立刻去看，拿到的可能是旧页面，状态码也是 200。只认 200 的上线检查，会对旧的部署变绿。好在每个页面都把出处链接到它导出时的那个提交，于是上线检查就去找这个提交号：

  ```yaml title=".github/workflows/ci.yml"
  for attempt in $(seq 20); do
    if curl --fail --silent --show-error --output "$page" \
        "$site/DFilterForge/methodology/" \
        && grep -q "/blob/$GITHUB_SHA/" "$page"; then
      break
    fi
    test "$attempt" -lt 20
    sleep 30
  done
  ```

  最多等十分钟，比 600 秒的缓存长；找到以后，再取一个静态资源，确认它能加载。
- **Windows 上的导出。** 在 Next 16.3.4 上看到过：在 Windows 上导出时，嵌套的预取文件路径是用系统的路径函数拼出来的，文件落进了子目录，而客户端请求的是 Linux 上那种扁平的文件名，所以 Windows 上构建的站点，这些请求都是 404。smoke 测试单独豁免了这一种情况，CI 和 Pages 用的都是 Linux 上的构建。
- **输出目录不会自动清空。** Docker 的 `--output type=local` 不会清空目标目录。一次量体积时，旧构建留下了 3 个清单文件，结果是 32 个文件，而不是 29 个。录制动图的脚本，也是先清空帧目录再录。

## 还没守住的

到 11 月 9 日，这条链还有几处已知的空白：

- **散文没有出处。** /methodology 最后一节至今写着 “Benchmark and ablation pages retain failures and inconclusive outcomes.”，可基准和消融页面 9 月 15 日就删掉了。这句话不含数字，也没有出处，lint 和扫描都看不见它。它和开头那句 “No language model has been evaluated” 是同一类问题。
- **设计记录自己列出的盲区。** 一致性测试不扫 CSS 的 `content:`、`<head>` 里的 meta，也不扫 CSS 自动生成的列表序号；金额也没有和 `usd` 这种格式绑定。
- **case 页和 receipt 页还没有建。** 设计记录写的是，Pages 有 1 GB 的上限、没有文件数上限，放得下以后的 receipt 页。

## 小结

- 一句描述项目状态的话，也是一个手写的数字，一样会过期；
- 值和出处对得上，不等于放对了地方。标签、位置和图形，都要单独钉住；
- 检查要从读者能看到的每一种形态去看：关掉 JavaScript 的 HTML、窄屏上的像素；
- 测试和页面共用的代码，测试证明不了它，要另外手写期望值；
- 检查器不能信页面自己的说法，上限、长度这些要从数据约定里取；
- 只认状态码 200 的上线检查，会对旧的部署变绿，要找这次提交的指纹；
- 可复现的产物，也会过期。

系列的总览，以及最值得一读的十个坑，在[第零篇](/posts/dfilterforge-retro-00/)里。

[^1]: 仓库是 [WeiGuang-2099/DFilterForge](https://github.com/WeiGuang-2099/DFilterForge)。文中链接的源码和文档，都固定在 2026 年 11 月 9 日的提交 [09bb537](https://github.com/WeiGuang-2099/DFilterForge/tree/09bb5372a00f91b3536f82185d05dd11100ac0a9) 上。
