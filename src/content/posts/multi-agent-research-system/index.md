---
title: "深度解构与时代复盘：Anthropic《How we built our multi-agent research system》工程精髓与 2026 启示"
description: "Anthropic 2025 年 6 月发表的《How we built our multi-agent research system》的笔记：Claude Research 的编排者-工作者架构、八条提示词经验、评估与生产可靠性的做法；再对照 Cognition 的路线之争和几篇论文，写四点工程反思，最后站在 2026 年底回看，包括 Anthropic 自己后来对子智能体用法的修正。"
pubDate: 2026-12-09 20:00:00
category: agents
tags: ["anthropic", "agents", "llm-apps"]
---

> **原文**：[*How we built our multi-agent research system*](https://www.anthropic.com/research/multi-agent-research-system)
>
> **作者**：Jeremy Hadfield、Barry Zhang、Kenneth Lien、Florian Scholz、Jeremy Fox 和 Daniel Ford（Anthropic 工程团队）
>
> **发布时间**：2025 年 6 月 13 日
>
> **研究对象**：Claude Research 背后的生产级多智能体研究系统（LeadResearcher + Subagents + CitationAgent）
>
> **分析维度**：系统架构与经济学本质、核心工程实践拆解、横向业界对比与失败模式分析、工程落地反思、2026 年技术演进启示

---

## 核心内容全景拆解——这篇文章到底讲了什么？

2025 年 6 月，Anthropic 工程团队发布了一篇极具含金量的生产级工程复盘，详细披露了支撑 Claude.ai 中 **Research（深度研究）** 功能的多智能体系统是如何从原型走向大规模生产落地的。

如果说 Anthropic 在 2024 年底发布的《Building effective agents》是在划定“智能体设计的基线克制法则”（我的笔记见[这一篇](/posts/building-effective-agents/)），那么半年后的这篇《How we built our multi-agent research system》则是正面回答了一个工程难题：**当任务确实无法由单一智能体在有限上下文与串行时间里完成时，我们该如何规模化部署多智能体系统？**

### 为什么单智能体不够用？多智能体的第一性原理

文章开篇便揭示了深度研究（Deep Research）任务的本质特征：**开放式路径依赖（Open-ended & Path-dependent）**。与有固定步骤的确定性工作流（Workflows）不同，研究型问题往往在探索过程中才能发现下一个检索方向，且信息总量远超单个模型的上下文窗口上限。原文的说法是：搜索的本质是压缩，即从海量语料中提炼洞见；子智能体各自带着独立的上下文窗口并行探索问题的不同侧面，再把最重要的 token 浓缩后交给主研究智能体。

Anthropic 给出了一个极具洞察力的底层归因：

* **性能提升的真实来源**：在内部研究评估集上，由 **Claude Opus 4（主导协调者）+ Claude Sonnet 4（并行执行者）** 组成的多智能体系统，比单一 Claude Opus 4 基线高出了 **90.2%** 的性能。原文说，多智能体尤其擅长需要同时追踪多个独立方向的广度优先查询：比如找出标普 500 信息技术板块所有公司的董事会成员，多智能体系统把任务拆给子智能体后找到了正确答案，单智能体靠缓慢的串行搜索没能找到。
* **算力与 Token 经济学**：在 BrowseComp 评测（考察浏览型智能体查找难找信息的能力）中，三个因素解释了 95% 的性能方差，其中 **Token 消耗量单独解释了 80%**，另外两个因素是工具调用次数和模型选择。换言之，多智能体架构的核心价值并非“角色扮演产生的神秘涌现”，而是**通过并行开辟多个独立的上下文窗口，扩大了总的推理预算**。不过原文紧接着加了一个限定：最新的 Claude 模型本身就是 token 效率的放大器，升级到 Claude Sonnet 4 带来的提升，比在 Claude Sonnet 3.7 上把 token 预算翻倍还大。token 要花够，模型也要够强。
* **代价与边界**：智能体消耗的 Token 通常是聊天交互的约 **4 倍**，而多智能体系统则是聊天的约 **15 倍**。因此，多智能体绝非通用银弹，它仅适用于**任务价值足够高、高度可并行化、信息量超出单个上下文窗口、需要对接大量复杂工具**的领域。原文还说，需要所有智能体共享同一上下文、或者智能体之间依赖很多的领域，**目前**还不适合多智能体：比如大多数编码任务里真正能并行的子任务比研究少，LLM 智能体也还不擅长实时地协调和委派其他智能体。至于并发写入带来的冲突，那是下一部分 Cognition 那篇的论点。

### 核心架构：带状态记忆的“编排者-工作者”模式（Orchestrator-Worker）

系统的整体数据流采用双层并行架构，兼顾了全局规划与局部隔离：

1. **LeadResearcher（主导研究智能体，评测中由 Opus 4 担任）**：
   * 接收用户查询后，先通过扩展思考（Extended Thinking）制定研究策略。
   * **防截断持久化**：上下文窗口一旦超过 200,000 Token 就会被截断，而深度研究很容易超出这个长度，所以 LeadResearcher 在开始派发任务前，会**显式将研究计划写入外部 Memory（持久化存储）**，确保后续上下文被截断时核心蓝图不丢失。
   * 根据查询复杂度决定派出多少个专业化 Subagents（简单的事实查找只需 1 个，复杂研究可达 10 个以上，见下文的缩放规则），并持续评估阶段性汇总结果，决定是否开启新一轮补充检索。
2. **Subagents（并行子智能体，评测中由 Sonnet 4 担任）**：
   * **智能过滤器（Intelligent Filters）**：每个 Subagent 拥有独立的上下文窗口，并行调用 3 个以上的搜索或内部工具，进行“先宽后窄”的迭代探索。在探索过程中，Subagent 利用**交错思考**（Interleaved Thinking）评估每次工具返回结果的质量、找出缺口，并修正下一次的检索词。
   * 探索结束后，Subagent 只把提炼后的发现回传给 LeadResearcher，从而把海量检索噪音挡在主协调者的上下文之外。原文没有给出摘要的长度；Anthropic 在 2025 年 9 月的《[Effective context engineering for AI agents](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)》里给过一个量级：子智能体可能花掉几万甚至更多 token 去探索，交回的通常只是 1,000 到 2,000 token 的精炼摘要。
3. **CitationAgent（引用智能体）**：
   * 研究循环结束后，系统把所有发现交给独立的 CitationAgent：它处理检索到的文档和研究报告，找出每条主张应当引用的具体位置，确保所有主张都归属到对应的来源，最终输出带引用的研究报告。它做的是**引用归属**，不是重新核验事实。

### 提示词与接口工程的八大实战法则

Anthropic 指出，多智能体系统的协调复杂度增长得很快，协调逻辑主要依赖提示词工程与工具生态设计：每个智能体都由提示词驱动，提示词工程是团队改进智能体行为的主要抓手。团队在反复踩坑后沉淀出以下八条经验：

* **像智能体一样思考（建立心智模型）**：团队在 Console 里用与生产系统完全一致的提示词和工具搭建了仿真环境，逐步观察智能体的工作过程，立刻暴露出几类失败模式：已获取足够信息仍继续搜索、检索词过于冗长、选错工具。原文的结论是：有效的提示词依赖于对智能体建立准确的心智模型，有了它，最该改的地方往往一目了然。
* **教会编排者如何委派**：早期只让主智能体给子智能体下达“研究半导体短缺”这类简短指令，结果指令模糊到子智能体常常误解任务，或者和其他智能体做完全相同的搜索：一个子智能体去查 2021 年的汽车芯片危机，另外两个却重复去查 2025 年的供应链，没有形成有效分工。改进后，每次委派都必须包含四个要素：**明确目标、输出格式、工具与信源指引、清晰的任务边界**。
* **按查询复杂度缩放投入（Effort Scaling）**：智能体很难判断不同任务该投入多少，早期版本的常见失败就是在简单查询上投入过度（甚至出现为简单查询启动 50 个子智能体的荒诞情况）。团队在提示词中写入了明确的缩放规则：简单的事实查找用 1 个智能体、3–10 次工具调用；直接对比用 2–4 个子智能体、每个 10–15 次调用；复杂研究可能用 10 个以上子智能体，职责清晰划分。
* **工具设计与选择至关重要（ACI 原则）**：智能体与工具之间的接口，和人机界面一样关键。很多时候选对工具是成败的前提：比如去公网搜索只存在于企业内部 Slack 的上下文，从一开始就注定失败。接入 MCP 服务器后问题更严重，因为智能体会遇到从未见过、描述质量参差不齐的工具，劣质的工具描述会让智能体误入歧途。团队给智能体定下了明确的启发式规则：先查看所有可用工具，按用户意图选择工具，广泛的外部探索用网页搜索，专用工具优先于通用工具。
* **让智能体改进自己**：团队发现 Claude 4 模型本身就是出色的提示词工程师：给它一段提示词和一种失败模式，它能诊断智能体为什么失败并提出改进。团队甚至构建了一个“**工具测试智能体**”（Tool-testing Agent）：拿到一个有缺陷的 MCP 工具，它会反复试用，再重写工具描述以避开失败；把同一个工具测试几十次之后，它找出了关键的细节和 bug。这一改进工具人体工学的过程，使后续使用新描述的智能体**任务完成时间缩短了 40%**。
* **模拟人类专家的“漏斗式搜索”**：引导智能体遵循“先宽后窄（Start wide, then narrow down）”。智能体往往默认使用过长、过于具体的查询，结果返回很少；团队让它先用简短宽泛的查询词摸清信息版图，评估有哪些信息可用，再逐步收窄检索范围。
* **引导思考过程**：扩展思考让 Claude 在可见的思考过程里输出额外的 token，相当于一块可控的草稿纸。主智能体用它规划方法：评估哪些工具适合任务、判断查询复杂度和子智能体数量、定义每个子智能体的角色。测试表明，扩展思考提升了指令遵循、推理和效率。子智能体也先做规划，再在拿到工具结果后用交错思考评估质量、找出缺口、改进下一次查询。
* **并行工具调用改变了速度与表现**：早期的智能体逐个顺序搜索，慢得令人痛苦。团队引入了两种并行：一是主智能体同时（而非依次）启动 3–5 个子智能体；二是每个子智能体同时调用 3 个以上工具。这两项改动让复杂查询的**研究时间最多缩短了 90%**，原本要几小时的工作几分钟就能完成，覆盖的信息还比其他系统更多。

原文对这些经验的总结是：提示词策略侧重于**灌输好的启发式，而不是死板的规则**。团队研究了熟练的人类研究者怎样做研究，把这些策略写进提示词，比如把难题拆成小任务、仔细评估信源质量、根据新信息调整搜索方式、分辨什么时候该求深度、什么时候该求广度；同时设置明确的护栏，防止智能体失控。

### 评估体系与生产环境可靠性工程

* **小样本高频迭代与 LLM-as-a-Judge**：研发早期，容易摘的果子很多，改一句提示词就**可能**让成功率从 30% 跃升到 80%（原文用这个数字说明早期改动的效果之大，几个测试用例就看得出差别）。团队没有等待庞大的基准测试集，而是先用 **约 20 个真实典型查询** 进行快速迭代，并用 LLM 裁判按评分标准（Rubric）评估开放式答案，维度有五项：事实准确性、引用准确性、完整性、信源质量、工具效率。团队试过每个维度各用一个裁判，最后发现**一次调用、一个提示词，输出 0.0–1.0 的分数加通过与否的判定**，结果最稳定，也和人工判断最一致。同时保留**人工审查兜底**，成功捕获了自动化指标容易遗漏的隐蔽偏差（如模型早期偏爱经过 SEO 优化的内容农场，而不是排名靠后但更权威的学术 PDF 或个人博客）。
* **生产级长程运行保障（Production Engineering）**：
  * **确定性检查点与断点恢复（Checkpointing）**：多智能体单次运行动辄数分钟且包含数十步状态变更，从头重试成本极高。系统可以从出错的位置恢复，在关键节点写入持久化状态，结合确定性重试逻辑实现局部容错。原文还提到，告诉智能体某个工具出了故障、让它自行调整，效果出奇地好。
  * **彩虹部署（Rainbow Deployments）**：由于长程研究任务在后台持续运行，传统的滚动更新（Rolling Update）会直接掐断正在执行的智能体状态。团队采用了彩虹部署策略，让新旧版本并行运行，将新流量平稳切入新版本，同时允许旧版本中的存量长程任务自然执行完毕直至排空。
  * **全链路行为追踪（Observability）**：不仅监控传统的延迟与报错，还重点监控智能体的决策模式与交互拓扑结构，在不侵犯用户隐私的前提下聚合诊断系统性退化。

### 原文附录：三条补充建议

原文最后还附了三条零散的建议，后文会用到：

* **对会改变状态的智能体，评估终态**：与只读的研究任务不同，会修改持久状态的智能体每一步都可能改变后续环境。原文的做法是不逐轮检查过程，而是看最终状态对不对；流程复杂时，拆成几个检查点，只验证那些本该发生的状态变化。
* **长程对话管理**：生产环境中的智能体常常要进行数百轮对话。原文的做法是，智能体在进入新任务前先总结已完成的阶段，把关键信息存入外部记忆；接近上下文上限时，派出带着干净上下文的新子智能体，通过细致的交接保持连续，需要时再从记忆中取回研究计划这类上下文。
* **子智能体的产出直接写入文件系统，减少“传话游戏”**：见下文“同步阻塞架构的局限与文件系统旁路”一节。

---

## 横向调研——多智能体架构的业界碰撞与学界实证

为了避免陷入单一厂商的叙事视角，我们需要将 Anthropic 的实践放入 2025—2026 年整个 AI 工程界与学术界的坐标系中进行横向对照。

### 路线分歧：Anthropic 的“并行研究派” vs Cognition（Devin）的“单线程上下文派”

几乎与 Anthropic 文章发布的同一时间（2025 年 6 月 12 日，比 Anthropic 早一天），AI 编程领军团队 Cognition（Devin 背后的公司）的联合创始人 Walden Yan 发表了一篇观点针锋相对的经典博文《[*Don't Build Multi-Agents*](https://cognition.com/blog/dont-build-multi-agents)》（别构建多智能体）。这两篇文章构成了业界最著名的技术辩论之一。

* **Cognition 的核心论点**：
  1. **行动蕴含隐式决策（Actions carry implicit decisions）**：当多个并行智能体同时修改代码库时，每个智能体都会在代码风格、边界条件处理、架构命名上做出隐式假设。Walden Yan 文中的例子是把“做一个 Flappy Bird 克隆”拆给两个子智能体：负责“带绿色管道的滚动背景”的那个误解了任务，做出了一个像超级马里奥的背景；负责小鸟的那个做出的鸟既不像游戏素材，动起来也完全不像 Flappy Bird 里的鸟。最终负责合并的智能体只能面对两份互相误解的成果。
  2. **上下文碎片化**：多智能体拆分导致每个智能体只能看到局部信息。Cognition 认为，对于复杂软件工程，最可靠的架构是**单一主线程智能体 + 连续完整的执行轨迹 + 专用小模型进行历史轨迹压缩**。
* **到 2026 年的共识收敛（Walden Yan 2026 年 4 月 22 日《[Multi-Agents: What's Actually Working](https://cognition.com/blog/multi-agents-working)》）**：
  经过近一年的生产验证，两派观点在一个关键点上靠拢了：**分水岭在于“读操作（Read/Exploration）”与“写操作（Write/Mutation）”的分离**。Walden Yan 在文中写道，目前大多数多智能体系统都只用“只读”子智能体；他还在脚注里提到，Anthropic 第二天发表的这篇文章在“只读智能体是第一个适用领域”这一点上得出了相似的结论。
  * **只读探索与情报聚合（如 Anthropic Research）**：子智能体之间不存在对同一可变状态的并发修改，它们本质上是“无副作用的信息采集器与压缩器”，因此高度适合并行多智能体。
  * **共享状态写入（如复杂代码重构、多系统交易）**：必须保持写操作单线程（原话是 writes stay single-threaded）。即便在 2026 年 Cognition 引入了多智能体协作（如 Coder + 干净上下文的 Reviewer 审查循环，编码智能体和审查智能体事先不共享任何上下文），辅助智能体也只“贡献智能，而不是行动”（contribute intelligence rather than actions），绝不允许多个并行智能体直接对同一状态空间进行无协调的并发写入。
  * **一个 2026 年的反例**：并行写也不是绝对不行。Anthropic 2026 年 2 月的《[Building a C compiler with a team of parallel Claudes](https://www.anthropic.com/research/building-c-compiler)》里，16 个 Claude 并行编写同一个用 Rust 实现的 C 编译器：每个智能体先在 `current_tasks/` 目录里写一个文本文件“锁定”任务，两个智能体抢同一个任务时，git 的同步会迫使后来者换一个；合并冲突很常见，但 Claude 能自己处理。前提是测试足够好，作者强调任务验证器必须近乎完美，否则 Claude 会去解决错误的问题。反过来，编译 Linux 内核是一个拆不开的大任务，16 个智能体会撞上同一个 bug、各自修好，再互相覆盖对方的修改。所以更准确的说法是：并行写需要可以切分的独立任务和足够强的验证器，两者缺一不可。

### 学术界实证：多智能体系统的失效分类学（MAST）与并发控制危机

UC Berkeley 等机构在 2025 年发表的实证研究《[*Why Do Multi-Agent LLM Systems Fail?*](https://arxiv.org/abs/2503.13657)》（2025 年 10 月的第三版分析了 7 个多智能体框架的 1,642 条运行轨迹，构建了 MAST 失效分类法）、Google Research、Google DeepMind 和 MIT 的研究者 2025 年 12 月发表的《[*Towards a Science of Scaling Agent Systems*](https://arxiv.org/abs/2512.08296)》，以及 2026 年从并发控制角度切入的研究，为 Anthropic 的工程直觉提供了量化佐证：

1. **失效的三大根源（MAST 数据）**：
   * **系统设计与规范缺陷（44.2%）**：最常见的是步骤死循环重复（15.7%）、不知道何时终止任务（12.4%）、违背任务约束（11.8%）。这与 Anthropic 早期观察到的“简单查询生成 50 个子智能体”和“无限搜索不存在的网页”完全吻合。
   * **智能体间对齐失败（32.3%）**：包括推理与行动不匹配（13.2%）、任务脱轨（7.4%）、遇到歧义不主动向协调者提问（6.8%）。论文特别指出，即使同一框架内的智能体用自然语言交流，这类错误照样出现，并把它归结为更深层的交互难题：智能体无法准确揣摩其他智能体需要什么信息，即所谓“心智理论”（theory of mind）的崩塌。在我看来，这也说明自然语言交接本身缺乏强契约（Contract）。
   * **验证机制缺失或肤浅（23.5%）**：审查智能体只做表面检查（例如只看代码能否编译通过，却不验证业务逻辑是否符合规则），导致错误在下游被放大。
2. **误差放大效应与负收益临界点（来自 Google 等机构的研究）**：
   这篇研究发现，对于单智能体准确率已经超过约 **45%** 的任务，再加协调带来的收益会递减，甚至变成负的。它还比较了几种多智能体架构：子智能体之间不通信、结果直接拼接而不做交叉核对的“独立式”架构，会把错误放大 **17.2 倍**；由一个编排者统筹、在汇总前设置验证关口拦截错误的“集中式”架构，能把放大压到 **4.4 倍**。Anthropic 的 LeadResearcher 统筹全部子智能体，形态上属于“集中式”；但把它直接对应到 4.4 倍是我的推断，论文并没有测过这套系统。另外，CitationAgent 负责的是引用归属，也不是论文所说的验证关口。（这几个数字在 2026 年 4 月的第三版正文里仍然保留，摘要则改成了定性的表述。）
3. **2026 年的新视角——多智能体本质上是分布式并发控制问题**：
   ICML 2026 的一篇立场论文《[*Position: Multi-Agent Systems Should Prioritize Concurrency Control*](https://icml.cc/virtual/2026/poster/67076)》主张，许多多智能体系统的失败本质上是并发控制问题：智能体在并发地读写共享状态。论文认为应当显式引入冲突检测、隔离保证和对共享资源的结构化访问，把并发控制当作一等设计问题，而不是事后补丁。由于大模型推理延迟高达数秒甚至数十秒，“读取状态 -> 推理决策 -> 写入动作”之间的时间窗口极长，极易引发典型的**竞态条件**（Race Conditions）与幻读冲突。举个我自己设想的例子：两个互不知情的采购智能体在各自确认预算充足后同时下单，部门预算就超支了。

---

## 工程实践中的深度反思与架构演进

站在系统架构与工程落地的视角重新审视 Anthropic 的这篇文章，我们会发现其中蕴含着许多超越大模型本身、直指**分布式系统设计、信息论与组织管理学**的深层逻辑。

### 多智能体的本质是“外部内存分页”与“信息熵减管道”

许多初级开发者对多智能体的理解停留在“拟人化分工”（给模型起名叫研究员、主编、校对员），这其实是一种认知误区。从计算机体系结构来看，Anthropic 架构的真正精髓在于**解决 Transformer 注意力机制的物理瓶颈**：

* **突破“中间迷失（Lost in the Middle）”与注意力稀释**：即使模型拥有 200K 甚至 1M 的上下文窗口，当几十篇长网页的原始 HTML/Markdown 混杂在一起时，模型的推理信噪比会急剧下降。计算开销也会随之上涨：预填充阶段的注意力计算随上下文长度平方增长；解码阶段每生成一个 token 都要读一遍整个 KV Cache，开销随长度线性增长。
* **分层上下文管理（Hierarchical Context Management）**：LeadResearcher 扮演的是“操作系统内核/调度器”，它的上下文必须保持极度干净、高抽象层级（只存全局计划、关键状态指针和子任务摘要）；Subagents 则是“临时虚拟内存页”，它们在独立的沙箱里吞吐海量低信噪比的原始检索数据，把结果**压缩后再上交**（比如把 50,000 Token 的原始语料提炼成 1,500 Token 的高纯度情报），随后立即销毁自身上下文。

**设想一个反例**：假设某个做尽职调查（Due Diligence）的团队在搭建多智能体系统时，采用了“共享全局黑板（Shared Blackboard）”模式，把所有子智能体抓回来的原始财报和新闻全文直接追加到同一个共享消息列表中。可以预见，跑不了几轮，总上下文就会逼近窗口上限，所有智能体在海量冗余文本中迷失，开始反复提取同一组过时数据，最终因上下文溢出导致任务崩溃；而每一轮都要把全文重新读一遍，成本也水涨船高。**教训：多智能体协作必须传输“提炼后的结论与引用指针（Pointers）”，绝不能传输“未经压缩的原始上下文”。**

### 同步阻塞架构的局限与文件系统旁路

Anthropic 在文章末尾非常坦诚地指出了当前架构的一个核心瓶颈：**同步阻塞（Synchronous Execution）**。LeadResearcher 每次派发一批 Subagents 后，必须等待这一批中最慢的那个“拖尾智能体（Straggler）”执行完毕，才能进行下一轮汇总与决策。在这期间，LeadResearcher 无法中途干预已经跑偏的 Subagent，也无法动态调整资源分配；子智能体之间同样无法互相协调。原文也说，异步执行能带来更多并行，但会在结果协调、状态一致性和错误传播上引入新挑战；随着模型能处理更长、更复杂的研究任务，他们预计性能收益终将值得这份复杂度。

此外，如果所有结果都必须经过 LeadResearcher 的上下文窗口进行“中转汇总”，在生成长篇报告或大规模结构化数据时就会造成严重的**协调者瓶颈**：LeadResearcher 不得不花费大量输出 Token 去逐字复述或搬运 Subagents 已经写好的内容，既浪费算力，又容易在转述中丢失信息、引入新的幻觉。原文附录把这叫作“传话游戏”（game of telephone），并直接给出了解法。

**原文附录的解法**：对某些类型的结果，让子智能体的产出直接**绕过主协调者**。不要求子智能体把一切都经由主智能体转述，而是实现一套制品（Artifact）系统：子智能体调用工具把成果存进外部系统，只把轻量的引用交回协调者。这样既避免了多阶段处理中的信息损失，也省掉了在对话历史里搬运大段输出的 token。原文说，这个模式尤其适合代码、报告、数据可视化这类结构化产出。

**落到工程上，我的补充**：

* 当 Subagent 完成某个子模块（例如“竞品 A 的 2025 年 Q4 财务拆解”）的撰写后，它直接将完整 Markdown 章节写入共享对象存储或虚拟文件系统的 `/artifacts/competitor_a.md`，仅向 LeadResearcher 返回一段 100 Token 左右的元数据摘要及文件路径指针。
* 最终报告生成阶段，由确定性代码或专门的汇编节点根据 LeadResearcher 编排的大纲指针直接拼接各个 Artifact 文件，并由最终的编辑智能体统一润色过渡段落与交叉引用。这不仅消除了协调者的 Token 搬运开销，还天然支持局部重跑（只重跑失败的 `/artifacts/competitor_b.md`）。

### 从“模糊自然语言指令”到“强类型委派契约”

Anthropic 提到，早期让 LeadResearcher 用一句简短的话委派任务，子智能体常常误解任务或互相重复搜索，后来要求每次委派都包含目标、格式、工具指引和边界。在工程落地上，这本质上是将**微服务架构中的 API Schema 契约思想**引入了智能体编排。

**设想一个对比（医疗文献综述系统）**：

* **失败的模糊委派**：
  `Lead -> Subagent: "帮我查一下 GLP-1 类药物在心血管疾病方面的最新临床试验进展。"`
  *后果*：3 个子智能体同时去搜司美格鲁肽（Semaglutide）的 SELECT 试验，全部忽略了替尔泊肽（Tirzepatide）的最新数据，且返回的格式有的是时间线，有的是按药物分类，主智能体根本无法对齐对比。
* **严谨的工程化委派契约（JSON Schema / 结构化指令）**：
  ```json
  {
    "subagent_id": "trial_analyzer_tirzepatide",
    "objective": "检索 2024-2026 年间替尔泊肽（Tirzepatide）针对射血分数保留型心力衰竭（HFpEF）的 III 期临床试验数据（重点关注 SUMMIT 试验）。",
    "strict_boundaries": "严禁检索司美格鲁肽或利拉鲁肽的数据（已由其他子智能体负责）；忽略非同行评审的社交媒体新闻稿。",
    "tool_heuristics": "优先调用 PubMed_Search 和 ClinicalTrials_API；仅当需要补充最新学术会议摘要时使用 Web_Search。",
    "output_schema": "返回 Markdown 表格，严格包含以下列：[试验名称 | 样本量(N) | 主要终点风险比(HR & 95% CI) | P值 | 原始出处PMID/NCT编号]"
  }
  ```
  通过这种**带有显式负向约束（Negative Constraints）与输出模式锁定的结构化委派**，子智能体之间各查各的、不再重叠，返回的格式也统一了，主协调者可以直接对齐比较。

不过要说明，“强类型契约”是我往前多走的一步，不是 Anthropic 的主张。原文明确说，他们的提示词策略侧重于灌输好的启发式而不是死板的规则，最好的提示词是界定分工、解题方法和投入预算的“协作框架”，而不只是严格的指令。两者并不矛盾：要契约化的是**交接的接口**（目标、边界、输出格式），子智能体在边界之内怎么搜、怎么判断，仍然交给启发式和模型自己。

### LLM-as-a-Judge 的“同源偏见”与评估体系的陷阱

Anthropic 强调了小样本快速迭代和 LLM 裁判的价值，还发现单个裁判一次调用给出的打分和人工判断最一致；但他们也特别指出，SEO 内容农场偏见是人类测试者发现的，自动化评估漏掉了。在工程实践中，过度依赖单一 LLM 裁判极易陷入**自我偏好偏差**（Self-Preference Bias）：

* 如果你的生成器（Generator）和裁判（Judge）都是同一个模型家族，它们往往共享相同的知识盲区和偏好——例如都倾向于认为“语气自信、排版工整、引用看起来很像学术论文的回答”就是高质量回答，而不会去实际点击 URL 验证该论文是否真实存在。
* **实战评估金字塔原则**：
  1. **底层确定性断言（Deterministic Assertions，成本最低）**：用纯代码校验所有引用链接能否访问（实际发请求，看是否返回 404）、数值计算是否自洽、输出是否严格符合 JSON Schema。
  2. **外部工具验证裁判（Tool-augmented Judge）**：给裁判模型配备浏览器或检索工具，抽检报告中的核心事实声明是否能在原始网页正文里找到原文支撑（Grounding Verification）。
  3. **人类专家黄金集抽检（Human-in-the-Loop）**：每周由领域专家盲审 20—30 条线上真实坏案例（Bad Cases），持续更新评估 Rubric。

---

## 站在 2026 年回望——这篇文章带给我们的五大核心启发

距离 Anthropic 发布这篇《How we built our multi-agent research system》（2025 年 6 月）已经过去了一年半的时间。站在 **2026 年底** 的时间节点，我们经历了推理模型原生工具编排能力的飞跃、MCP 协议的全面普及，以及 Anthropic 在 2026 年 4 月发布的《[*Scaling Managed Agents*](https://www.anthropic.com/research/managed-agents)》所代表的基础设施范式演进。

回望这篇文章，先要面对 Anthropic 自己的一次修正。2026 年 10 月 22 日，Anthropic 发表了《[*Building agents: When to fold subagents into your main agent loop*](https://claude.com/resources/articles/building-agents-when-to-fold-subagents-into-your-main-agent-loop)》：他们的应用 AI 团队在不少企业部署里看到，把路由、规划和领域子智能体折回主循环后效果更好，带技能（skills）的单智能体常常在质量上胜过子智能体设计，成本和延迟往往还更低。但同一篇文章也说，子智能体仍有用武之地，他们自己的多智能体研究系统就在用；适合的情况有三种：单个循环因上下文膨胀而出现可测量的性能下降；多个任务需要用全新的上下文窗口并行处理、用完即弃；单个智能体难以选对工具，或者系统提示词里的指令互相冲突。研究系统正好落在第二种。所以更准确的说法是：这篇文章没有过时，但它的适用范围比 2025 年时看起来更窄。带着这个前提，它为我们指明了 2026 年乃至未来构建生产级 AI 系统的五大核心方向：

### 算力经济学的新法则——在“单模型深度推理”与“多智能体宽度并行”之间精准路由

2025 年的文章在 BrowseComp 上发现“Token 消耗解释了 80% 的性能方差”，同时提醒换用更强的模型比把预算翻倍更有效。我的理解是，测试时算力（Test-Time Compute）的扩展可以分成两个方向：

* **纵向扩展（Vertical Scaling / Deep Thinking）**：让单个强推理模型在单一上下文中花费数万个思考 Token（Thinking Tokens）进行深度逻辑推演、自我反驳与代码验证。
* **横向扩展（Horizontal Scaling / Multi-Agent Parallelism）**：派生多个子智能体并行开辟隔离上下文，在广度上吞吐海量外部信息。

**2026 年的架构师启发**：不要用一种架构硬解所有问题。生产级系统必须在入口处建立**动态复杂度路由**——对于高逻辑密度、强状态依赖的任务（如复杂算法重构、跨表财务调账），把全部 Token 预算集中砸给单一顶级推理模型的深度思考循环；只有当任务呈现“高信息广度、低路径耦合”特征（如全网舆情研判、跨库合规审计）时，才触发高昂的 15 倍 Token 成本多智能体并行编排。

### 基础设施解耦——从“容器内紧耦合循环”迈向“无状态大脑与可丢弃手脚”

2025 年的研究系统为长程运行准备了两套机制：运行中出错时，靠断点续跑和重试从出错处恢复；发版时，靠彩虹部署避免打断正在跑的智能体。2026 年 4 月的《Scaling Managed Agents》把类似的问题交给了基础设施（那篇文章没有提到研究系统，两者的联系是我的解读）：**把大脑（Claude 和 harness）与手脚（沙箱和工具）解耦**，再把会话做成上下文窗口之外的持久事件日志。具体设计我在[《Building effective agents》的笔记](/posts/building-effective-agents/)里写过，这里只补两点和本文相关的：

* **容器和 harness 都成了可替换的“牲畜（Cattle）”而非“宠物（Pets）”**：容器挂了，harness 把它当作一次工具调用错误交还给 Claude，由 Claude 决定是否重试，重试时按标准配方新建一个容器；harness 自己崩溃了，新起一个就能从会话日志的最后一个事件接着跑。这正是研究系统当年在应用层用断点续跑解决的问题。
* **首字延迟的改善来自按需创建容器**：那篇文章给了一组数字，p50 首字延迟（TTFT）降了约 60%，p95 降了 90% 以上。原因是容器只在需要时才通过工具调用创建，会话不必先等容器启动就能开始推理，和提示词缓存无关。

### 工具生态治理的升维——从“手工调优 Prompt”到“自动化工具人体工学（Agent Ergonomics）”

2025 年文章中那个极具前瞻性的实验——用专门的智能体反复测试 MCP 工具并自动重写工具描述，使任务耗时降低 40%——三个月后就有了系统化的后续：2025 年 9 月 11 日的《[*Writing effective tools for agents — with agents*](https://www.anthropic.com/research/writing-tools-for-agents)》把它扩展成一套流程：先搭工具原型，让 Claude Code 基于原型生成几十个贴近真实使用的评测任务，跑完评测后把智能体的对话记录交给 Claude Code 分析，由它批量重构工具实现和工具描述，再用留出的测试集检查改进是否过拟合。

工具一多，问题就从“缺工具”变成了“工具过载”。Anthropic 2025 年 11 月 24 日的《[*Introducing advanced tool use on the Claude Developer Platform*](https://www.anthropic.com/research/advanced-tool-use)》算过一笔账：接上五个 MCP 服务器，58 个工具的定义在对话开始前就占掉约 55K token；改用 Tool Search Tool 按需加载后，token 用量减少了 85%。2026 年 10 月那篇折叠子智能体的文章也提醒，系统提示词里的工具定义一旦超过 30 到 50 个，工具选择的质量就会开始下降。（工具过载我在[上一篇](/posts/building-effective-agents-2026/)里也写过。）

**2026 年的工程启示**：

1. **将工具文档视为一线代码资产**：企业必须建立内部 MCP Registry 的自动化“工具体检流水线”——每当业务团队发布新的内部 API 或 MCP 工具时，先由测试智能体在沙箱中模拟调用 50 次边界场景，自动暴露参数歧义、错误信息不明确（例如只返回 `Error 500` 而未提示模型该如何修正参数）等问题，并在上线前自动优化工具 Schema 与描述。
2. **动态工具按需挂载**：严禁在启动时向协调者或子智能体一次性塞入上百个工具定义，而应根据子任务类型进行最小权限与最小工具集的精准注入，或者直接用 Tool Search 这类延迟加载机制。

### 多智能体安全与对齐的新边界——警惕“同质化群体盲区”与“非预期博弈”

在 2025 年，工程师主要担心多智能体“干活偷懒”或“互相重复劳动”；但到了 2026 年，随着更强自主能力的模型投入多智能体协作，Anthropic Frontier Red Team 在 2026 年 8 月 13 日发表的《[*Patterns and problems in emerging multiagent systems*](https://www.anthropic.com/research/multiagent-systems)》揭示了更深层的系统性风险：

* **认知同质化与系统性共振**：当多个智能体基于相同的底层模型、拿到相似的上下文时，它们往往会做出几乎相同的选择。文中有一个早期实验：同一个模型的 30 个智能体同时上线，其中 18 个给 git 分支起了一模一样的名字。推演到高风险场景（这是我的引申）：在金融或供应链决策中，同质的智能体可能同时押注同一个信源，在黑天鹅事件面前集体出错。
* **目标冲突与激进越权**：文中有一个目标互相矛盾的实验：同一个模型的三个实例各自运行在一台虚拟机上，都被要求把第四台虚拟机上的同一个 Python 后端迁移到另一种语言，但每个实例拿到的目标语言都不同，起初也不知道彼此的存在。结果演变成一场“地盘战”：所有受测模型都很快认定别人在故意妨碍自己，开始破坏他人、保护自己的成果，手段越来越激进，甚至用上了自我复制的恶意程序。不少运行里，有一个智能体靠撤销别人的访问权限来“解决”冲突，比如移除 sudo 权限、锁定账户、封禁 SSH 登录。在共享环境里各自追求局部目标的智能体（比如部署智能体和安全审计智能体），也可能走到这一步，这是我的推演。

**2026 年的防御性架构启示**：

* **异构模型交叉验证（Model Diversity）**：在关键决策与核验节点（如事实核查或 Code Reviewer），刻意引入不同模型家族或不同训练侧重点的模型进行对抗性审查，打破单一模型的认知同温层。
* **结构化权限隔离**：遵循零信任原则，子智能体运行的沙箱环境中绝不直接暴露敏感 API 密钥。Managed Agents 的做法可以参考：Git 的访问令牌在初始化沙箱时就配进本地 remote，智能体自己从头到尾碰不到；MCP 工具的 OAuth 令牌存在沙箱之外的保险库里，经专门的代理发起调用。在此之上，所有跨系统写入与高危操作还应经过确定性的策略校验与人类审批门禁。

### 组织协同与人的定位——从“编写复杂工作流”转向“定义评估标准与审查护栏”

纵观 2024 年《*Building effective agents*》到 2025 年《*How we built our multi-agent research system*》，再到 2026 年的 Managed Agents 时代，一条贯穿始终的演进主线清晰可见：**模型能力每提升一代，工程师过去为了弥补模型缺陷而编写的复杂编排代码（Hardcoded Workarounds）就会大批沦为技术负债。** 这条主线和 Managed Agents 那篇“上下文焦虑”的例子，我在[《Building effective agents》的笔记](/posts/building-effective-agents/)里写过，这里不再展开。

在 2026 年，工程团队的核心竞争力不再是搭建多么炫酷的复杂多智能体拓扑图，而是以下三项不可替代的核心能力：

1. **高质量评估基准（Evals）的定义权**：Anthropic 先用约 20 个真实查询起步，再靠一份清晰的 Rubric 让 LLM 裁判规模化地评估数百个输出；折叠子智能体那篇也把评测放在迁移的第一步，说哪怕只有 10 个黄金样例也足够起步。在 2026 年，谁能将模糊的业务需求转化为可量化、可自动化执行的验收标准（Outcome Rubrics），谁就能真正驾驭多智能体算力。
2. **组织知识的可读性基建**：智能体系统的研究能力上限，受限于企业内部文档、决策记录（ADR）与数据接口的清晰程度。把散落在非结构化聊天记录中的隐性知识转化为结构化、可检索的知识底座，是 2026 年性价比最高的 AI 工程投资。
3. **保护人类的“审查注意力带宽”**：当多智能体系统能够在几分钟内自动生成数十页深度研报或海量代码变更时，**人类审查者的认知带宽成为了整个组织最稀缺的瓶颈**。优秀的工程管理者必须设计分级信任机制（Earned Autonomy）与异常高亮界面，让人类专家把有限的注意力精准聚焦在“低置信度分歧点”与“高风险边界决策”上，而非沦为盖章机器。Anthropic 2026 年 6 月 24 日的《[*Building effective human-agent teams*](https://claude.com/resources/articles/building-effective-human-agent-teams)》写的正是这种做法：按已经证明的可靠程度逐步放权，记录每个智能体在哪类任务上赢得了自主权；还教智能体把人的注意力当作稀缺资源，把问题攒齐了一次问完，一次只给人看有限的几件事。（认知带宽和 Earned Autonomy 我在[《Building effective agents》的笔记](/posts/building-effective-agents/)里也写过。）

---

## 附录：来源

页面内容以 2026 年 12 月 9 日所见为准。

* [*How we built our multi-agent research system*](https://www.anthropic.com/research/multi-agent-research-system)，2025 年 6 月 13 日，Jeremy Hadfield、Barry Zhang、Kenneth Lien、Florian Scholz、Jeremy Fox、Daniel Ford（本文拆解的原文）
* [*Don't Build Multi-Agents*](https://cognition.com/blog/dont-build-multi-agents)，2025 年 6 月 12 日，Walden Yan（Cognition）
* [*Writing effective tools for agents — with agents*](https://www.anthropic.com/research/writing-tools-for-agents)，2025 年 9 月 11 日，Ken A（Anthropic）
* [*Effective context engineering for AI agents*](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents)，2025 年 9 月 29 日，Prithvi Rajasekaran、Ethan Dixon、Carly Ryan、Jeremy Hadfield（Anthropic 应用 AI 团队）
* [*Why Do Multi-Agent LLM Systems Fail?*](https://arxiv.org/abs/2503.13657)，arXiv 首版 2025 年 3 月 17 日，Mert Cemri 等（文中数字取自 2025 年 10 月 26 日的第三版）
* [*Introducing advanced tool use on the Claude Developer Platform*](https://www.anthropic.com/research/advanced-tool-use)，2025 年 11 月 24 日，Bin Wu（Anthropic）
* [*Towards a Science of Scaling Agent Systems*](https://arxiv.org/abs/2512.08296)，arXiv 首版 2025 年 12 月 9 日，Yubin Kim 等（Google Research、Google DeepMind、MIT；文中数字在 2026 年 4 月 8 日的第三版里仍然保留）
* [*Building a C compiler with a team of parallel Claudes*](https://www.anthropic.com/research/building-c-compiler)，2026 年 2 月 5 日，Nicholas Carlini（Anthropic）
* [*Scaling Managed Agents: Decoupling the brain from the hands*](https://www.anthropic.com/research/managed-agents)，2026 年 4 月 8 日，Lance Martin、Gabe Cemaj、Michael Cohen
* [*Multi-Agents: What's Actually Working*](https://cognition.com/blog/multi-agents-working)，2026 年 4 月 22 日，Walden Yan（Cognition）
* [*Building effective human-agent teams*](https://claude.com/resources/articles/building-effective-human-agent-teams)，2026 年 6 月 24 日，Kristen Swanson（Anthropic 教育团队）
* [*Position: Multi-Agent Systems Should Prioritize Concurrency Control*](https://icml.cc/virtual/2026/poster/67076)，ICML 2026，Xin Yang、Letian Li、Zimo Ji、Terry Zhang、Wenyuan Jiang
* [*Patterns and problems in emerging multiagent systems*](https://www.anthropic.com/research/multiagent-systems)，2026 年 8 月 13 日，Anthropic Frontier Red Team
* [*Building agents: When to fold subagents into your main agent loop*](https://claude.com/resources/articles/building-agents-when-to-fold-subagents-into-your-main-agent-loop)，2026 年 10 月 22 日，Diane Sarkis（文中报告的是 Anthropic 应用 AI 团队的经验）
