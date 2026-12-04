---
title: "DFilterForge 复盘 05：固定的 tshark、无 key 的 CI、按需起停的 GPU"
description: "这一篇是 DFilterForge 的工程清单：tshark 固定版本、从源码构建，上游却把源码包挪走了；runner 怎样安全地运行模型写的过滤器；字段目录怎样做到两次导出逐字节相同；CI 怎样不用 key、不联网，把每个已提交的运行重新打一遍分，以及 pytest 撑满 /tmp、连着合并把 CI 取消掉；在 Modal 上按需起停 GPU 时，开放的端点、启动崩溃、缩到零和抢占、熔断器和限流、只拦数据面的网络、等不到 GPU；最后是 Windows 主机和依赖升级。"
pubDate: 2026-12-10
category: retrospectives
tags: ["dfilterforge", "docker", "ci", "modal", "reproducibility", "retrospective"]
---

这是 DFilterForge 复盘的第五篇（系列[总览](/posts/dfilterforge-retro-00/)）。前四篇讲判对错、修复、测量和训练，这一篇整理工程上的事：

- tshark 怎么固定；
- 模型写的东西怎么安全地跑；
- CI 怎样在不用 key 的情况下，把每个数字重算一遍；
- 在 Modal 上按需起停 GPU 时，踩过哪些坑。

网站相关的部分，放在下一篇。

文中的数字都来自仓库里已提交的记录[^1]。

## tshark：固定版本，从源码构建

所有的判分都靠 tshark，所以它的版本必须钉死：

- **构建**：从 Wireshark 4.6.8 的官方源码构建，构建前先校验源码包的 SHA-256。
- **运行**：不联网，不给任何 Linux capability，也不用 root（[Dockerfile](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/Dockerfile)、[compose.yaml](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/compose.yaml)）。

可版本钉死了，下载地址没钉死：

- 10 月 8 日合并 PR #28 时，托管的 CI 在 `docker compose build test` 这一步失败了，PR 上的运行和推到 main 的那次都一样，Pages 的部署也因此被跳过。
- 原因是 Wireshark 发布新版本以后，把 4.6.8 移出了 `download/src/`，旧地址返回 404。所有没有缓存的构建都失败了；本地的构建因为有缓存层，一直是绿的。
- 修法是改从 `download/src/all-versions/` 下载，那里保留每一个发布过的版本。SHA-256 没变，所以构建出来的 tshark 也没变（`add7874`）。

哈希保证的是字节，保证不了地址。而本地的缓存，正好把这个问题藏了起来。

还有一个没修的风险，记在[离线打分的限制](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/decisions/offline-scoring.md)里：

- 基础镜像只按标签 `ubuntu:24.04` 固定，没有按摘要固定。
- 从零构建时，会在这个标签当时指向的镜像上重新编译 tshark、重新冻结字段目录。
- 存档里的字段目录和镜像里的已经不一样了。这个标签一旦指向新的镜像，从零构建出来的 tshark 和字段目录就可能和存档不同，重新打分会成片地报不一致。

## 让 tshark 跑模型写的东西

模型写的过滤器是不可信的输入，而接收它的是一个用 C 写的大型解析器。runner 的核心是下面这两段：

```python title="src/dfilterforge/runner.py（节选）"
output, runtime_ms = self._execute(
    [
        "-n",
        "-r",
        f"/proc/self/fd/{snapshot.fileno()}",
        "-Y",
        display_filter,
        "-T",
        "fields",
        "-e",
        "frame.number",
    ],
    pass_fds=(snapshot.fileno(),),
    frame_limit=self._limits.max_frames,
    classify_exit=True,
)

# ……

environment = {
    "PATH": _SEARCH_PATH,
    "HOME": "/nonexistent",
    "XDG_CONFIG_HOME": "/nonexistent",
    "WIRESHARK_CONFIG_DIR": "/nonexistent",
    "WIRESHARK_PLUGIN_DIR": "/nonexistent",
    "LANG": "C",
    "LC_ALL": "C",
    "TZ": "UTC",
}
# ……
process = subprocess.Popen(
    [str(self.executable_path), *arguments],
    stdin=subprocess.DEVNULL,
    stdout=subprocess.PIPE,
    stderr=subprocess.PIPE,
    shell=False,
    close_fds=True,
    start_new_session=True,
    pass_fds=pass_fds,
    env=environment,
    cwd="/",
)
```

几个要点：

- **参数**：过滤器作为一个独立的参数跟在 `-Y` 后面，不经过 shell。tshark 只输出每个选中包的帧号。
- **抓包文件**：先以 `O_NOFOLLOW` 打开，确认是普通文件、没超过大小上限，再一边算 SHA-256 一边复制进一个匿名临时文件。tshark 通过 `/proc/self/fd/N` 读的是这份快照，所以它读到的字节，就是算过哈希的那些。
- **环境**：环境变量整个换掉，配置和插件目录都指向不存在的路径，语言和时区固定。
- **进程**：tshark 在新的会话里启动，退出时整个进程组一起被 SIGKILL。
- **上限**：每次调用最多 5 秒；抓包 16 MiB；过滤器 8,192 字节；标准输出 2 MiB；标准错误 64 KiB；100,000 帧。帧号还必须严格递增。
- **容器**：UID 10001，不联网，根文件系统只读，去掉全部 capability；1 个 CPU，512 MiB 内存，最多 128 个进程。
- **tshark 本身**：编译时就没有 Lua 和原生插件。

这些边界，在准确率上看不出任何作用。[消融 001](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/ablations/001-bounded-tshark-runner.md) 拿它和最直接的写法比：同一个二进制、同样的参数、同样的环境和 5 秒超时，只是直接调用 `subprocess.run`，把输出整个读进来。

| | 有上限的 runner | 直接调用 |
| --- | ---: | ---: |
| 选中的帧和标签一致 | 81 / 81 | 81 / 81 |
| 杀死的错误示例 | 27 / 27 | 27 / 27 |
| F1 | 1.0 | 1.0 |
| p95 延迟 | 77.35 ms | 83.21 ms |
| 代码行数 | 366 | 42 |
| 假 tshark 打印 1,000 个帧号 | 以 `output_limit` 停下 | 全部照收 |

只看准确率，两种写法完全一样。区别要用一个假的 tshark 才看得出来。顺带一提，有上限的 runner 的 p95 反而更快。最后留下了它。

还有一处，是 harness 自己的失败。9 月 21 日以前，tshark 的任何非零退出码都记成 `tshark_failed`，也就记在了模型头上。现在按退出码分：

- **退出码 4**：过滤器被拒。如果 tshark 标准错误的第一行是它固定的那句“不是合法的协议或字段”，就记成未知字段。
- **退出码 3 和 14**：抓包读不了。

六个用来验证的输入，以前一个都分不出来，现在六个都能分开。被截断的抓包会先打印两帧再失败，runner 会丢掉这两帧，不返回一个残缺的结果。

原文的说法是：分不清“模型写的过滤器被拒”和“探针抓包读不了”的打分器，会把 harness 的失败算到模型头上。

## 字段目录：冻结，而且不信任

字段目录有两个用处：

- C2 和 C4 要从里面检索字段；
- C3 和 C4 的编译器要拿它核对字段名、类型、运算符和值。

它是从固定版本的 tshark 导出、存进 SQLite 的，有 266,369 行字段记录（协议也算在内，去重后是 266,363 个名字）和 1,709,593 行取值。两次独立导出的结果逐字节相同，都是 299,327,488 字节。要做到这一点，得处理一个细节：

```python title="src/dfilterforge/catalog_runtime.py（节选）"
# tshark registers some value tables in process-dependent hash-map order.
# Sort each indexed group to bound sort memory and preserve duplicates.
names = database.execute(
    "SELECT DISTINCT name FROM staging ORDER BY name COLLATE BINARY"
)
for (name,) in names:
    records = database.execute(
        "SELECT record FROM staging WHERE name = ? "
        "ORDER BY record COLLATE BINARY",
        (name,),
    )
    # ……

# ……
# Never overwrite an existing freeze, including one currently in use.
with output.open("xb"):
    pass
# ……
# Remove staging pages; file bytes depend only on canonical rows.
database.execute("VACUUM")
```

几处处理：

- **排序**：tshark 注册部分取值表的顺序，取决于进程里哈希表的顺序，每次运行都可能不同。所以按名字分组、逐组排序。
- **VACUUM**：最后执行一次，让文件字节只取决于排好序的数据行。
- **不覆盖**：导出时用 `xb` 模式打开文件，已经存在的文件永远不会被覆盖。
- **只读**：使用时以 `mode=ro&immutable=1` 打开，并关掉 `trusted_schema`。

[消融 002](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/docs/ablations/002-frozen-field-catalog.md) 比较了一个简单得多的做法：只核对 tshark 的版本号。

- 在 27 个合法样本上，两种做法结果完全一样，简单的做法还快一些，p95 低 5.335%。
- 但在 10 个专门构造的危险输入上，差别就出来了。这些输入包括类型写错的布尔比较、错的 profile、错的字段目录、过期的字段清单、被篡改的字段类型。完整的做法在任何抓包运行之前，就把 10 个全部拒绝；简单的做法只拦下 2 个，另外 8 个都走到了抓包执行。

还有一个小坑：同一个 IR，编译时带不带字段目录，结果不一样。

- 不带字段目录时，IPv4、IPv6 和字节串的字面量会加引号；带的时候不加。
- 离线评估走的是不带的那条路，重放时却按带字段目录的路重新编译，再比较文本。
- 于是，只要记录里含这种谓词，就永远重放不了。

后来离线评估也改成绑定字段目录（`32ff957`）。

## CI：不用 key，也不联网

每个模型答案都原样提交进了仓库。CI 在不联网、不用任何 API key 的容器里做这些事（[README](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/README.md)、[ci.yml](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/.github/workflows/ci.yml)）：

- 把每个已提交的运行重新打一遍分，和提交的分数比对；
- 从这些分数重建 SFT 的头条数字、基线阶梯和评审的表格，从运行记录和账单重建会话成本；
- 把每一轮修复，以及跨模型的汇总（pool），都重新推一遍。

几个细节：

- **零个也是失败。** 重新打分的循环会数自己检查了几个目录，一个都没检查到就失败。这样，哪天目录结构变了、循环什么都没检查到，CI 也不会显示通过。
- **挂载必须真的在。** 在测试容器里需要读 `docs/` 的步骤，都以只读方式挂载它，并且以 `test -d` 开头。挂载缺失时这一步失败，而不是被跳过（第三篇讲过，被跳过的那次是怎么回事）。
- **pytest 撑满了 `/tmp`。** Compose 给测试容器的 `/tmp` 是 128 MB 的 tmpfs，而 pytest 会把每个测试的临时目录一直留到整个会话结束。到第 892 个测试（共 1,005 个）时它满了：21 个测试因为 ENOSPC 失败，覆盖率数据也写不进去。原文说，`bb037b8` 以后代码没有改过，可见这套测试早就走在边缘上了。改成只保留失败测试的临时目录以后，`/tmp` 只用到 1%（`b3fa85f`）。
- **连着合并，会把 CI 取消掉。** CI 按 ref 分组，同组里新的运行会取消旧的。PR #42 比 #41 晚 20 秒合进 main，`89184f6` 上的那次运行被取消，main 上只在 `407d383` 跑完。PR #37 则是在自己的 CI 开跑 7 秒后就合并了，那次 PR 上的运行被取消，main 上的那次成了唯一的记录。
- **不 rebase。** 修复轮的冒烟测试，清单里记着当时分支头的提交号，所以 repair-arms 分支从不 rebase，用 merge commit 合并，免得这个提交号变成孤儿。实际上，合进 main 的 46 个 PR 都是 merge commit。

## Modal：按需起停的 GPU

1.7B 模型的推理，跑在 Modal 上（[serve_vllm.py](https://github.com/WeiGuang-2099/DFilterForge/blob/09bb5372a00f91b3536f82185d05dd11100ac0a9/modal/serve_vllm.py)、`self-served-runs.md`）：

- 一块 L4，跑 vLLM 0.21.0；
- 最多一个容器，空闲 5 分钟缩到零，启动最多等 15 分钟；
- 第一次冷启动，从部署到拿到第一个答案大约 6 分钟，其中 vLLM 引擎启动用了 249 秒；
- 每次会话的最后一条命令都是 `modal app stop`，会话之间不留任何部署着的 app。

这里踩过的坑最多。

**开放的端点会拉起 GPU**（`e2d813f`）。最初的设计是 Modal 代理不鉴权，由 vLLM 自己检查 key。可 vLLM 的 key 只保护 `/v1`，请求 `/health`、`/version`、`/metrics`，或者不带 key 请求 `/v1`，都会把一块 L4 拉起来。而这个地址并不难找：

- 仓库是公开的，写着 app 和类的名字；
- 每份已发布的运行清单都记着服务的主机名。

原文估算，一个爬虫每隔几分钟探一次，就能让 GPU 一直热着，每小时约 1 美元，直到 10 美元的预算烧完。这个问题是在第一次部署之前发现的。改成用 Modal 的代理鉴权令牌：没带令牌的请求，在任何容器启动之前就被代理以 401 拒绝。

**vLLM 启动时崩溃，会占着 L4 15 分钟**（`65318fb`）：

- 启动函数在启动进程以后立刻返回，从不检查 vLLM 还活着没有；
- 而 Modal 要等端口开始监听才认为容器就绪。所以 vLLM 一旦在启动时崩掉，就会一直占着 L4，直到 15 分钟的启动超时，每次约 0.25 美元；
- 改成一直等到端口能连上，进程一旦退出就立刻报错。这个问题也是在第一次部署之前发现的。

**缩到零和抢占，会烧掉重试次数。** 10 月 8 日那两次会话：

- 第一次，开发集种子 17 的第一遍发出去时，服务已经停了，每个条目都拿到 503；种子 42 的开发集也有 26 个 C1 条目拿到 503。
- 第二次，跑测试集种子 17 的时候，Modal 抢占了容器。替补的容器起来 11 秒后又停了，又过了六七分钟，下一个才就绪。
- 这几段空档里，每个请求都拿到 503 或 502，每次都用掉一个条目三次机会中的一次。种子 42 那 26 个开发集 C1 条目在续跑时又失败了两次，三次机会用完，记为 `provider_failed`；370 个测试条目只剩两次机会。

修法分了三步：

1. 10 月 18 日补跑时，在 PowerShell 里套了一个看门狗，出现第一个失败的答案就停。那 370 个条目全部第一次就拿到了答案，这次会话账单 0.26 美元。
2. 当天会话结束后，在操作手册里加了一条：每次调用之前都先唤醒服务（`3f0eeb5`）。
3. 10 月 25 日，再把熔断写进调用代码本身：遇到第一个 5xx、408、429、超时或断连，就结束这一遍。这样一次停机只花掉一个条目的一次机会（`8b4b3b0`）。其中的 429 后来又拿掉了，见下一条。

**熔断器差点把托管模型的运行困死**（`9e577c1`）。第一版熔断器遇到 HTTP 429 也会停，问题在于：

- 托管模型那边，只会失败在 429：deepseek 测试集那次运行分三遍跑完，1,202 次尝试里有 776 次是 429；
- 运行清单最多只记录 32 遍（invocation），而每遇到一次 429 就结束一遍，靠下一遍去补；
- 按已提交运行的节奏推算，第 33 次续跑会被拒绝，已经付了钱的答案就发布不了。

自建服务那边，失败全是成串的 5xx。两种故障要分开处理：429 不再结束这一遍，留给下一遍重试；5xx、408、超时和断连照样停。这个改动在第一版之后 18 分钟就提交了，没有带着问题合并。

**只拦数据面的网络。** 10 月 18 日在某个网络上部署时，部署本身成功了，因为 `api.modal.com` 能连上；可所有到 `*.modal.direct` 的 TLS 连接都被重置，一个请求也到不了服务。好在没发出请求，没起容器，也没花钱。操作手册里加了一条：

- 部署之前，先不带令牌请求一次 `/v1/models`，必须拿到一个 HTTP 状态码（Modal 的代理自己会回 401）；
- 连接被重置或者超时，说明这个网络拦着服务；
- PowerShell 和 Python 的 `http.client` 都要查一遍，因为后者是调用代码实际用的传输层，而且不走 Windows 的代理设置；
- 两边有一边拿不到状态码，就换一个网络，比如手机热点。

**等不到 L4**（`240d4df`）。10 月 27 日的一次会话，15 分钟里一直是 503，日志里只说函数在等一个 GPU_L4 的 worker：Modal 那时没有 L4 可给，没起容器，也没计费。规则是：结束这次会话，换一天再来；永远不换 GPU 类型，因为每一行都要跑在同一套 L4 上。

**在 Windows 上部署。** 项目的 CI 跑在 Linux 上，可部署是从 Windows 发起的：

- **路径**：服务端代码里的缓存路径用了 `Path`，在 Windows 上它是 `WindowsPath`，镜像里于是写进了 `ENV HF_HOME='\cache\hf'`，构建报 “error unescaping string”。Linux 上的 CI 看不到这个问题。改成 `PurePosixPath`（`90247a1`）。
- **停服务**：`modal app stop` 会问 y/N，直接回车是 no，服务其实没停。手册里每一条停止命令都加上 `-y`（`0198bfc`）。
- **下载**：`modal volume get` 下载到一个不存在的目录时，会把所有文件写到同一个路径上，然后失败。手册改成先建目录。
- **地址**：配置文件里的服务地址只写过一次，而每次会话手敲的 `$url` 可能不一样，付费运行就可能打到错的主机上。改成每次会话从自己的 `$url` 重新写配置。
- **唤醒循环**：原来会吞掉所有错误，每 15 秒静默重试一次，永不停止；带错了 key，就一直拿 401。改成每次失败都打印出来，遇到 401、403、404 立即停，最多等 15 分钟。这一处是在第一次部署之前，用本地的替身服务查出来的（`72d47c5`）。

还有两件事，原文的限制里写着“没有在线上观察到”：不带令牌的请求应该拿到 401；服务应该会自己缩到零（因为每次会话都是手动停的）。这条限制写于 10 月 8 日晚上，之后没有再改过。

## Windows 主机

开发机是 Windows，代码却要在 Linux 容器里跑，又踩到几处：

- **路径参数**：Git Bash 会改写传给 Docker 的路径参数，所以每条 Docker 命令前都要加 `MSYS_NO_PATHCONV=1`。
- **换行符**：本地模拟 CI 的脚本把命令写成了 CRLF 换行，每条命令的最后一个 pytest 参数都多了一个回车，于是三个挂载 `docs/` 的步骤都以退出码 4 失败，报错是找不到文件。
- **只在主机上失败的测试**：创建符号链接的测试在主机上被拒（WinError 1314），在容器里能过；pyright 要加 `--pythonplatform Linux`，才不会对 POSIX 专有的接口报错。

## 依赖

Next.js 升到 16.4.1 那次，三个安全告警在静态导出的网站上都触及不到，可还是升级了。原文的理由是：升级很便宜，“让告警关掉，而不是驳回”（`c1a1978`）。

## 小结

- 固定版本，要连下载地址一起考虑。哈希保证的是字节，保证不了地址，本地缓存还会把问题藏起来；
- 不可信的输入，交给有边界的 runner。这些边界在准确率上看不出来，要用专门构造的输入去触发；
- 要求逐字节复现的导出，得排除所有不确定的来源，比如哈希表的顺序、数据库里的残页；
- 重新打分的循环要数清自己检查了几个目录，零个也算失败；
- 记录里记着提交号，分支就不要 rebase；
- 按需起停的 GPU，先把门关好，也就是鉴权，再考虑怎么省钱；
- 停机和限流是两种故障，熔断的规则要分开写；
- 在 Windows 上部署、在 Linux 上测试，路径和换行都可能出问题。

下一篇讲网站：一个不许手写数字的网站，为什么还是在手机上显示错了一个数。

[^1]: 仓库是 [WeiGuang-2099/DFilterForge](https://github.com/WeiGuang-2099/DFilterForge)。文中链接的源码和文档，都固定在 2026 年 11 月 9 日的提交 [09bb537](https://github.com/WeiGuang-2099/DFilterForge/tree/09bb5372a00f91b3536f82185d05dd11100ac0a9) 上。
