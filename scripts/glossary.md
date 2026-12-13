# Glossary for npm run translate

Names and terms with a fixed English form. scripts/translate.ts puts this whole file into its prompts, for
the posts and for the figure labels alike, so both use the same words. When a translation picks a word you
don't want, add a line here and translate the post again.

## Names

- 缉熙: the author's Chinese name, from the Book of Songs. Keep it in Chinese characters; where a post talks about the name itself, add its pinyin once: 缉熙 (jī xī). Everywhere else the author is Dawning.
- 读书笔记 in a title: Reading Notes. "DDIA 读书笔记 01：……" becomes "DDIA Reading Notes 01: ...".
- 番外, the extra DDIA notes 13 to 17 that go past the book's twelve chapters: extra note. "DDIA 读书笔记 13（番外）：……" becomes "DDIA Reading Notes 13 (Extra): ...", with the part after the colon in sentence case: it is the author's own title, not a chapter title of the book. 这一篇番外: this extra note.
- 《数据密集型应用系统设计》: *Designing Data-Intensive Applications* (DDIA), by Martin Kleppmann. 中译本: the Chinese translation of the book.
- 道格拉斯·亚当斯《基本无害》: Douglas Adams, *Mostly Harmless*. 格蕾丝·霍珀: Grace Murray Hopper. Poons 先生 / Cake 太太: Mr. Poons / Mrs. Cake.
- 托马斯·阿奎那《神学大全》: Thomas Aquinas, *Summa Theologica*. 《星球大战》: *Star Wars*.
- 《诗经》: the Book of Songs. 《诗经·周颂·敬之》: "Jing Zhi", in the Hymns of Zhou of the Book of Songs; keep the Chinese title beside it.

## DDIA terms

- 可靠性 / 可扩展性 / 可维护性: reliability / scalability / maintainability
- 故障 / 失效: fault / failure. A fault is one component deviating from its spec; a failure is the system as a whole no longer providing its service.
- 负载参数: load parameters; 扇出: fan-out
- 响应时间 / 延迟: response time / latency; 百分位数: percentiles; 中位数: median; 尾部延迟: tail latency; 尾部延迟放大: tail latency amplification
- 垂直扩展 / 水平扩展: scaling up / scaling out
- 可操作性 / 简单性 / 可演化性: operability / simplicity / evolvability
- 阻抗失配: impedance mismatch; 规范化: normalization
- 一对多 / 多对一 / 多对多: one-to-many / many-to-one / many-to-many
- 声明式 / 命令式: declarative / imperative
- 属性图 / 三元组存储: property graph / triple-store
- 日志结构: log-structured; 只追加: append-only; 段: segment; 合并: merging; 压实: compaction; 墓碑: tombstone
- 预写日志: write-ahead log (WAL); 内存表: memtable; 稀疏索引: sparse index; 布隆过滤器: Bloom filter
- 页: page; 分支因子: branching factor; 写放大: write amplification; 崩溃恢复: crash recovery
- 二级索引: secondary index; 覆盖索引: covering index
- 列式存储: column-oriented storage; 位图: bitmap
- 星型模式 / 雪花模式: star schema / snowflake schema; 事实表 / 维度表: fact table / dimension table
- 物化视图: materialized view; 数据立方体: data cube
- 编码 / 解码: encoding / decoding; 字段标签: field tag; 标签号: tag number
- 写者模式 / 读者模式: writer's schema / reader's schema; 模式演化: schema evolution
- 数据流: dataflow; 消息代理: message broker; 滚动升级: rolling upgrade
- 共享内存 / 共享磁盘 / 无共享架构: shared-memory / shared-disk / shared-nothing architecture
- 领导者 / 追随者: leader / follower; 副本: replica; 复制日志: replication log; 变更流: change stream
- 同步复制 / 异步复制 / 半同步: synchronous / asynchronous replication / semi-synchronous
- 故障转移: failover; 脑裂: split brain; 追赶恢复: catch-up recovery; 共识: consensus
- 隔离 has two senses. In DDIA notes 05, shutting down the second leader after a split brain: fencing. Everywhere else it is isolation: 隔离性 / 隔离级别 / 事务隔离: isolation / isolation level / transaction isolation. 防护 / 防护令牌: fencing / fencing token
- 复制延迟: replication lag (never "replication latency"); 最终一致性: eventual consistency
- 写后读一致性 / 读己之写: read-after-write consistency / read-your-writes; 单调读: monotonic reads; 一致前缀读: consistent prefix reads
- 多领导者 / 无领导者复制: multi-leader / leaderless replication; 写冲突: write conflict; 最后写入胜出: last write wins (LWW)
- 法定人数: quorum; 宽松的法定人数: sloppy quorum; 提示移交: hinted handoff; 读修复: read repair; 反熵: anti-entropy
- 先于: happens before; 并发: concurrent; 兄弟值: siblings; 版本向量 / 点版本向量: version vector / dotted version vector; 因果上下文: causal context
- 分区（名词）: partition; 分区（做法）: partitioning; 分片: sharding; 再平衡: rebalancing; 偏斜: skew; 热点: hot spot
- 按键范围分区 / 按哈希分区: partitioning by key range / partitioning by hash of key; 复合主键: compound primary key; 联合索引: concatenated index
- 本地索引 / 全局索引: local index / global index; 按文档分区 / 按词条分区: document-partitioned / term-partitioned; 词条: term; 分散/聚集: scatter/gather
- 请求路由: request routing; 路由层: routing tier; 服务发现: service discovery; 协调服务: coordination service; 流言协议: gossip protocol
- 事务: transaction; 提交 / 中止 / 回滚: commit / abort / rollback; 安全保证: safety guarantees; 可中止性: abortability; 不变式: invariants; 多对象事务: multi-object transaction; 比较并设置: compare-and-set; 竞态条件: race condition
- 读已提交 / 读未提交: read committed / read uncommitted; 脏读 / 脏写: dirty read / dirty write; 快照隔离: snapshot isolation; 可重复读: repeatable read; 读偏斜 / 不可重复读: read skew / nonrepeatable read; 一致性快照: consistent snapshot; 多版本并发控制: multi-version concurrency control (MVCC); 可见性规则: visibility rules
- 丢失更新: lost update; 读取-修改-写回循环: read-modify-write cycle; 冲掉: clobber; 原子写操作: atomic write operation; 游标稳定性: cursor stability; 写偏斜: write skew; 幻读: phantom (not "phantom read", except in the summary row 幻读: phantom reads); 物化冲突: materializing conflicts
- 可串行化: serializability (the property), serializable (the isolation level); 真正的串行执行: actual serial execution; 存储过程: stored procedure; 两阶段锁: two-phase locking (2PL); 共享锁 / 排他锁: shared / exclusive lock; 谓词锁: predicate lock; 索引范围锁: index-range locking; 可串行化快照隔离: serializable snapshot isolation (SSI); 悲观 / 乐观并发控制: pessimistic / optimistic concurrency control; 前提: premise; 绊线: tripwire
- 部分失效: partial failure; 异步分组网络: asynchronous packet network; 网络故障: network fault; 级联失效: cascading failure; 无界延迟 / 有界延迟: unbounded delay / bounded delay; 吵闹的邻居: noisy neighbor; 电路交换 / 分组交换: circuit switching / packet switching; 突发流量: bursty traffic
- 日历时钟: time-of-day clock; 挂钟时间: wall-clock time; 单调时钟: monotonic clock; 时钟漂移 / 时钟偏差: clock drift / clock skew; 调速: slewing; 抹平（闰秒）: smearing; 逻辑时钟 / 物理时钟: logical clock / physical clock; 置信区间: confidence interval; 进程暂停: process pause; 租约: lease; 全局停顿: stop-the-world; 窃取时间: steal time; 颠簸: thrashing; 硬实时: hard real-time
- 系统模型: system model; 拜占庭故障: Byzantine fault; 拜占庭将军问题 / 两将军问题: Byzantine Generals Problem / Two Generals Problem; 同步 / 部分同步 / 异步模型: synchronous / partially synchronous / asynchronous model; 崩溃-停止 / 崩溃-恢复故障: crash-stop / crash-recovery faults; 稳定存储: stable storage; 安全性 / 活性: safety / liveness
- 线性一致性: linearizability (线性一致的: linearizable); 新近性保证: recency guarantee; 寄存器: register; 严格可串行化: strict serializability; 跨信道的时序依赖: cross-channel timing dependencies; 内存屏障: memory barrier
- 因果关系: causality; 因果依赖: causal dependency; 因果一致: causally consistent; 全序 / 偏序: total order / partial order; 序列号: sequence number; 全序广播 / 原子广播: total order broadcast / atomic broadcast; 可靠交付 / 全序交付: reliable delivery / totally ordered delivery; 状态机复制: state machine replication; 顺序一致性: sequential consistency; 自增并读取: increment-and-get
- 原子提交: atomic commit; FLP 结论: the FLP result; 两阶段提交 / 三阶段提交: two-phase commit (2PC) / three-phase commit (3PC); 协调者: coordinator; 事务管理器: transaction manager; 参与者: participant; 准备: prepare; 提交点: commit point; 存疑: in doubt; 补偿事务: compensating transaction; 恰好一次: exactly once; 孤立的存疑事务: orphaned in-doubt transaction; 启发式决策: heuristic decision
- 一致同意 / 完整性 / 有效性 / 终止: uniform agreement / integrity / validity / termination; 提议 / 决定（共识）: propose / decide; 视图戳复制: Viewstamped Replication; 纪元编号 / 选票编号 / 视图编号 / 任期号: epoch number / ballot number / view number / term number; 动态成员: dynamic membership; 成员服务: membership service; 临时节点: ephemeral node
- 记录系统: system of record; 派生数据 / 派生数据系统: derived data / derived data system; 批处理 / 流处理: batch processing / stream processing; 在线系统 / 离线系统 / 近实时系统: online / offline / near-real-time system; 吞吐量: throughput
- 工作集: working set; 统一接口: uniform interface; 逻辑与布线分离: separation of logic and wiring; 分布式文件系统: distributed filesystem; 纠删码: erasure coding; 让计算靠近数据: putting the computation near the data; mapper / reducer stay in English; 混洗: the shuffle; 工作流 / 工作流调度器: workflow / workflow scheduler
- 排序合并连接: sort-merge join; 二次排序: secondary sort; 分组: grouping; 会话化: sessionization; 热键: hot key; reduce 端连接 / map 端连接: reduce-side join / map-side join; 广播哈希连接: broadcast hash join; 分区哈希连接: partitioned hash join; map 端合并连接: map-side merge join
- 批量加载: bulk loading; 最小化不可逆性: minimizing irreversibility; 大规模并行处理: massively parallel processing (MPP); 数据湖: data lake; 寿司原则: the sushi principle; 读时模式 / 写时模式: schema-on-read / schema-on-write
- 中间状态: intermediate state; 物化（把中间状态写下来）: materialization; 数据流引擎: dataflow engine; 算子: operator; 血缘: lineage; 检查点: checkpoint; 确定性的: deterministic; 批量同步并行: bulk synchronous parallel (BSP); 向量化处理: vectorized processing; 有界 / 无界: bounded / unbounded
- 事件: event; 生产者 / 消费者: producer / consumer; 主题: topic; 背压: backpressure; 负载均衡: load balancing; 确认: acknowledgment; 重新投递: redelivery; 基于日志的消息代理: log-based message broker; 偏移量: offset; 消费者组: consumer group; 重放: replay
- 双写: dual writes; 变更数据捕获: change data capture (CDC); 日志压实: log compaction; 事件溯源: event sourcing; 命令（事件溯源）: command; 命令查询职责分离: command query responsibility segregation (CQRS)
- 复杂事件处理: complex event processing (CEP); 流分析: stream analytics; 事件时间 / 处理时间: event time / processing time; 掉队者: straggler; 滚动窗口 / 跳跃窗口 / 滑动窗口 / 会话窗口: tumbling / hopping / sliding / session window; 流-流连接 / 流-表连接 / 表-表连接: stream-stream / stream-table / table-table join; 扩充: enrichment; 缓慢变化维度: slowly changing dimension (SCD)
- 恰好一次语义: exactly-once semantics; 有效一次: effectively-once; 微批: microbatching; 屏障: barrier; 幂等性 / 幂等的: idempotence / idempotent
- 数据集成: data integration; 重新处理: reprocessing; Lambda 架构: lambda architecture; 拆解数据库: unbundling databases; 联邦数据库: federated database; 把数据库里外翻过来: database inside-out; 写路径 / 读路径: write path / read path; 离线优先: offline-first; 本地优先软件: local-first software
- 端到端论证: the end-to-end argument; 重复抑制: duplicate suppression; 请求 ID: request ID; 唯一性约束: uniqueness constraint; 及时性 / 完整性: timeliness / integrity; 避免协调: coordination-avoiding; 审计: auditing; Merkle 树: Merkle tree; 证书透明度: Certificate Transparency
- 监控 has two senses. In the last section of DDIA notes 12 (做正确的事, about privacy and tracking) it is surveillance: 监控基础设施: surveillance infrastructure, and the thought experiment that swaps 数据 for 监控 swaps "data" for "surveillance" (监控驱动的组织: surveillance-driven organization; 监控流 / 监控仓库: surveillance stream / surveillance warehouse). Everywhere else (监控作业, 监控消费者落后了多少) it is monitoring.
- 预测分析: predictive analytics; 算法监狱: algorithmic prison; 偏见的洗钱: money laundering for bias; 道德想象力: moral imagination; 系统思维: systems thinking; 数据尾气: data exhaust; 有毒资产: toxic asset; 《通用数据保护条例》: the General Data Protection Regulation (GDPR)
- 暗线 (the threads DDIA notes 13 follows through the whole book): thread; 数据局部性: data locality; 聚簇索引: clustered index; 堆文件: heap file; 排序键: sort key; 游程编码: run-length encoding; 对象容器文件: object container file; 基于语句的复制: statement-based replication; 传输预写日志: write-ahead log (WAL) shipping; 逻辑日志（基于行）: logical (row-based) log; 去重: deduplication; 因果一致性: causal consistency
- LSM 树 / B 树 / B+ 树: LSM-tree / B-tree / B+ tree; Bε 树: Bε-tree; RUM 猜想: the RUM conjecture; 读放大 / 写放大 / 更新放大 / 空间放大 / 内存放大: read / write / update / space / memory amplification; 大小分级压实 / 分层压实: size-tiered / leveled compaction; 键值分离: key-value separation; 值日志: value log (vLog); 内部节点 / 叶子节点: internal node / leaf node; 消息缓冲区: message buffer
- 数据库内部的分布式事务 / 跨异构系统的事务: database-internal / heterogeneous distributed transactions; 孤儿事务: orphaned in-doubt transaction; 混合逻辑时钟: hybrid logical clock (HLC); 全局授时服务: timestamp oracle (TSO); 误差界: error bound; 提交等待: commit wait; Lamport 逻辑时钟: Lamport clock; 预写 (Percolator's first phase): prewrite; 前滚 / 回滚 (resolving a leftover lock): roll forward / roll back; 实际串行执行: actual serial execution; 确定性数据库: deterministic database; 定序层 / 调度层: sequencing layer / scheduling layer; 侦察读: reconnaissance read; 线性一致读: linearizable read; 租约读: lease read
- 存算分离: compute-storage separation; 湖仓一体: the lakehouse; 对象存储: object storage; 开放表格式: open table format; 元数据文件 / 清单列表 / 清单 (Iceberg): metadata file / manifest list / manifest; 写时复制 / 读时合并: copy-on-write (CoW) / merge-on-read (MoR); 删除文件: delete file; 隐式分区 / 分区演化: hidden partitioning / partition evolution; 时间旅行: time travel; 火山模型 / 迭代器模型: the Volcano model / the iterator model; 向量化执行: vectorized execution; 弹性: elasticity
- 单库多模收敛: single-database multi-model convergence; 拐点 / 复杂度拐点: tipping point / complexity tipping point; 共享命运: fate sharing; 事务性发件箱: transactional outbox; 墓碑消息: tombstone; 向量检索 / 向量索引: vector search / vector index; 倒排索引: inverted index; 全文检索: full-text search; 混合检索: hybrid search

Rules for the DDIA posts:

- Keep the author's hedges (通常 usually, 往往 often, 可能 may, 大多 mostly, 几乎 almost, 之一 one of, 有些 some) and the line between what the book says (书里说, 书中提到, 原书) and the author's own view (在我看来, 我的理解). Never make a claim stronger than the Chinese.

## LLM-year terms

The llm-year posts are reading notes on *What We Learned from a Year of Building with LLMs* (O'Reilly, July 2024), by Eugene Yan, Bryan Bischof, Charles Frye, Hamel Husain, Jason Liu and Shreya Shankar. Its free online edition is applied-llms.org. Where a Chinese term renders one of the book's own headings or terms, use the book's English. This edition spells it fine-tune / fine-tuning.

- 【原文】 / 【扩展】, the markers in front of paragraphs: [Book] / [Extension]. [Book] marks the author's summary of the book; [Extension] marks the author's own additions. In the reflection post, 【事实】 / 【观点】 / 【我的判断】: [Fact] / [Opinion] / [My judgment].
- 第 N 章读书笔记 in a title: Chapter N Reading Notes. 反思笔记 in a title: Reflection.
- 战术 / 运营 / 战略: tactics / operations / strategy (the book's three chapters: Tactics, Operations, Strategy)
- 提示 / Prompt 工程: prompting / prompt engineering; 思维链: chain-of-thought (CoT); n-shot 提示: n-shot prompting; 上下文学习: in-context learning; 预填: prefill; 精雕上下文: crafting the context (the book: "Craft Your Context Tokens")
- 关键词检索: keyword search; 混合检索: hybrid search; 重排: reranking; 相关性 / 信息密度 / 细节程度: relevance / information density / level of detail
- 确定性工作流: deterministic workflow; 多步流程: multi-step flow; 前缀缓存: prefix caching; 精确缓存 / 语义缓存: exact cache / semantic cache
- 评测: evals (an eval); 断言 / 断言式单元测试: assertion / assertion-based unit tests; 成对比较: pairwise comparison; 实习生测试: the intern test; 护栏: guardrails; 无参考评测: reference-free evals; 大海捞针: needle in a haystack (NIAH); 错误分析: error analysis; 幻觉: hallucination; 事实不一致: factual inconsistency
- 开发—生产偏差: development-prod skew; 结构性偏差 / 内容性偏差: structural skew / content-based skew; 标准漂移: criteria drift; 现地现物: genchi genbutsu; 固定版本: pinning model versions; 影子流水线: shadow pipeline
- 人在回路: human-in-the-loop (HITL); 人在环上: human on the loop; 最小可爱好产品: minimum lovable product; 待完成的任务: jobs to be done; 偶然复杂度 / 本质复杂度: accidental / essential complexity
- 门槛 / 预算 / 增益, the author's three kinds of product requirements: gates / budgets / nice-to-haves
- AI 工程师: AI engineer; 派驻式工程师 / FDE: forward-deployed engineer (FDE); 解决方案工程师: solutions engineer
- PMF: product-market fit (PMF); 套壳: a thin wrapper; 评测底盘: evaluation chassis; 数据飞轮: data flywheel; 战略性拖延: strategic procrastination; 牦牛 (the book's yak shaving): the yaks that model providers will shave
- 半人马: centaur; 低成本认知: low-cost cognition; 能力过剩: capability overhang; 杰文斯悖论: Jevons paradox
- 推理模型: reasoning model; 思考 token: thinking tokens; 上下文工程: context engineering; 自主性调节器: autonomy slider; 模型退役 / 弃用: model retirement / deprecation

Rules for the llm-year posts:

- The [Book] paragraphs are the author's Chinese summary of the book. Translate that Chinese. Do not restore the book's original sentences from memory, apart from the few English quotes the post already gives in English, which stay exactly as they are.

## APOSD terms

The aposd posts are reading notes on *A Philosophy of Software Design*, 2nd edition (2021), by John Ousterhout, called APOSD in the posts. Where a Chinese term renders one of the book's own terms or section titles, use the book's English.

- APOSD 读书笔记 0N：…… in a title: "APOSD Reading Notes 0N: ...".
- 原书要点, the bold label before the author's summary of the book: From the book. 解读: My reading. 原书 X.Y 节: section X.Y of the book. 原文勘误: Erratum.
- 一句话总览: The chapter in brief; 论证链: The line of argument; 逐段精读 / 逐节精读: Argument by argument / Section by section; 实践清单: Checklist; 关键术语表: Key terms; 自测思考题: Questions to think about; 下一篇: Next; 参考来源: Sources.
- 复杂性: complexity; 变更放大: change amplification; 认知负荷: cognitive load; 未知的未知: unknown unknowns; 依赖 / 晦涩: dependency / obscurity (the two causes of complexity); 明显 / 明显的系统: obvious / an obvious system; 复杂性是增量式的: complexity is incremental; 零容忍: zero tolerance
- 消除复杂性 / 封装复杂性: eliminating complexity / encapsulating complexity; 模块化设计: modular design; 深模块 / 浅模块: deep module / shallow module; 信息隐藏 / 信息泄漏: information hiding / information leakage; 时序分解: temporal decomposition; 过度暴露: overexposure; 直通方法: pass-through method; 分派器: dispatcher; 有点通用: somewhat general-purpose; 把错误定义到不存在: define errors out of existence; 把复杂性往下拉: pull complexity downwards; 设计两次: design it twice
- 红旗: red flag. The book's red flags keep their capitalized English names (Shallow Module, Information Leakage, Vague Name, Nonobvious Code).
- 战术编程 / 战略编程: tactical programming / strategic programming; 战术龙卷风: tactical tornado; 投资心态: investment mindset; 主动投资 / 被动投资: proactive / reactive investments; 能跑的代码还不够: working code isn't enough; 技术债: technical debt; 交叉点: crossover point; 回本: payback; 滑坡: slippery slope; 赶工期: a crunch; kludge stays kludge
- 瀑布模型: waterfall model; 增量开发: incremental development; 可塑性: malleability; 持续再设计: continuous redesign
- 本质复杂性 / 偶然复杂性: essential / accidental complexity (Brooks); 同生性: connascence; 童子军规则: the Boy Scout Rule; 技术债象限: Technical Debt Quadrant; 聪明的混蛋: brilliant jerks

Rules for the aposd posts:

- The English the post already quotes from the book (the blockquotes and a few short phrases) stays exactly as it is.
- Keep the author's hedges: 往往 often, 大概 probably, 多半 most likely, 之一 one of, 有些 some, 未必 not necessarily. Each was checked against the book; dropping one changes what the book is said to claim.

## DFilterForge terms

The dfilterforge-retro posts look back on the author's project DFilterForge: an LLM writes a Wireshark display filter from a plain-English request, and a pinned tshark 4.6.8 checks it on synthetic captures. The project's repository, README and site are in English, and the posts render its terms in Chinese. Use the project's own English for them; these entries override the senses given for other posts above.

- DFilterForge 复盘 0N：…… in a title: "DFilterForge Retrospective 0N: ...". 总览: Overview. 复盘系列: the retrospective series; 工程清单篇: the engineering checklist post.
- 显示过滤器: display filter; 抓包 / 合成的抓包: capture / synthetic captures; 探针 / 探针抓包: probe / probe capture; 帧: frame; 包: packet; witness 包: witness packets; 标签: labels; 验证器: verifier; 打分 / 打分器: scoring / the scorer; 固定版本的 tshark: a pinned tshark.
- 证伪: disprove, the project's own word (its Disproof Reel); 证伪它的包 / 帧: the packet / frame that disproves it. Never "falsify". 和标签不一致的帧 / 不一致帧: frames that disagree with the labels.
- strong exact, silent-wrong, invalid, shortcut, ready and runner stay in English, as the posts write them.
- 变异体: mutant; 单点变异 / 单点变异体: single-site mutation / single-site mutant; 近似错误: near miss; 存活: survive (a survivor); 豁免: waiver; 门禁: gate (the CI check); 门槛 / 比例门槛: threshold / a ratio threshold.
- 意图结构 / 带类型的意图结构: typed intent (the answer form, also called typed intent IR), never "intent structure"; 标准 IR / 标准写法的 IR: the canonical IR; 基准: the benchmark (the case suite; 基线 is the baseline, the hosted-model test run); 基准帧: benchmark frames; 直接写过滤器: writing the filter directly; 答案形式: answer form; 字段目录: field catalog; 字段检索: field retrieval; 条件 C1–C4: conditions; 托管模型: hosted model; 基座模型: base model; 前沿模型: frontier model; 槽位: slot.
- 修复轮: repair round; 反例 / 反例卡片 / 卡片: counterexample / counterexample card / card; 臂: arm. The three arms: 附反例: counterexample; 只说“错了”: bare (the model is told only that its filter was wrong); 原样重发: resample (the same prompt sent again).
- 开发集 / 测试集 / 训练集: dev split / test split / training set; 冻结: freeze, frozen; 冻结记录: freeze record; 清单 of a prompt set or a run: manifest (工程清单 is the engineering checklist); 登记 / 登记过的: register / registered; 读法: reading (按登记的读法: by the registered rule); 主比较: primary comparison; 事后: post hoc; 头条数字: headline numbers; 消融: ablation.
- 区间: interval; 区间排除 0: the interval excludes 0; 不一致的 case: discordant cases; 按 case 配对 / 合并: paired by case / pooled by case; 有结论: conclusive; 读不出（结论 / 差别）: inconclusive, no difference reads; 增益: a gain (a registered reading); 显著: significant.
- 评测: evaluation (评测协议: evaluation protocol); 限流: rate limiting; 裁判: judge (让 LLM 当裁判: LLM as a judge); 种子: seed; 出处: provenance (每个数字都有出处: every number has a source).
- 熔断器: circuit breaker; 缩到零: scale to zero; 抢占: preemption; 数据面: data plane; 逐字节相同: byte-identical.
- 按需起停 (GPUs): on demand, starting and stopping GPUs on demand; it is not 缩到零. 翻转的 case: flipped cases. 基准模型 (qwen3-32b in the bake-off): the anchor model; 对比赛: the bake-off. 评审 / LLM 评审: the judge / the LLM judge. 训练目标, what each training row teaches: training targets (not the loss).

Rules for the dfilterforge-retro posts:

- Keep every number, interval, count, date, model name, item id (mei-1038), condition (C1–C4), file name, error code and commit hash exactly as written. Amounts stay in USD.
- Keep the author's hedges (多半 most likely, 大概 probably, 几乎 almost, 之一 one of, 有些 some) and never make a claim stronger than the Chinese.
- Text the posts quote from the English site or repository (page titles, labels, the lines of a card) stays exactly as it is.

## Agent-engineering terms

The building-effective-agents posts are notes on Anthropic's *Building effective agents* (December 19, 2024, by Erik S. and Barry Zhang) and on Anthropic's later articles about agents. The multi-agent-research-system post is a note on Anthropic's *How we built our multi-agent research system* (June 13, 2025, by Jeremy Hadfield and others), read against Cognition's posts and several papers. Where a Chinese term renders one of those articles' own terms, use the articles' English; these entries override the senses given for other posts above.

- 智能体工程, the category: Agent engineering. 《Building effective agents》: *Building effective agents*, in italics and with the article's own capitalization (no italics inside a title).
- 智能体 / 自主智能体 / 智能体系统: agent / autonomous agent / agentic system; 工作流: workflow; 增强型 LLM: the augmented LLM; 构建块: building block; 单次调用: a single LLM call.
- 提示词链: prompt chaining; 门 / 代码检查点: gate / programmatic check; 路由: routing; 并行化: parallelization; 分段: sectioning; 投票: voting; 协调者-工作者: orchestrator-workers; 协调者 / 工作者 / 综合者: orchestrator / worker / synthesizer; 评估者-优化者: evaluator-optimizer; 生成器 / 评估者: generator / evaluator.
- 智能体-计算机接口: agent-computer interface (ACI); 人机界面: human-computer interface (HCI); 防呆: poka-yoke; 护栏: guardrails; 沙箱: sandbox; 环境客观事实 / 真实反馈 / Ground Truth: ground truth (from the environment); 终止条件: stopping condition; 检查点: checkpoint; 错误累积: compounding errors; 透明: transparency.
- 会话: session; harness stays harness; 大脑 / 手: the brain / the hands; 牲畜 / 宠物: cattle / pets; 上下文焦虑: context anxiety; 首字延迟: time to first token (TTFT); 凭证: credentials; 保险库: vault; 代理 (in front of MCP calls): proxy.
- 子智能体: subagent; 主循环 / 主智能体循环: the main agent loop; 把子智能体折叠回主循环: fold subagents into the main agent loop; 技能: skills; 上下文膨胀: context bloat; 传话游戏: the telephone game; 康威定律: Conway's law; 黄金样例: golden examples; 工具搜索 / 延迟加载: tool search / deferred loading; 写操作闸门 / 审批闸门: write gates / approval gates; 轮数和成本预算: turn and cost budgets.
- 单人游戏 / 多人游戏: single-player / multiplayer; 渐进式信任授权: earned autonomy; 认知带宽: cognitive bandwidth.
- 前沿部署工程师 / FDE: forward deployed engineer (FDE), spelled as Anthropic spells it; Dev Eng / 核心研发工程师: development engineer (Dev Eng); “智能体形状”的: agent-shaped; 影子模式: production shadow mode; 爬坡: hillclimbing; 验收标准: acceptance criteria; 签字: sign-off; 领域专家: subject-matter expert (SME).
- 原文, the article a post discusses: the article (原文说: the article says). 【事实】 / 【观点】 / 【我的判断】: [Fact] / [Opinion] / [My judgment], as in the llm-year reflection.
- Labels in the figure patterns.svg, kept short for phones: 输入 / 输出: In / Out; 门: Gate; 路由: Router; 聚合: Aggregate; 只选一条: picks one; 运行时拆分: split at run time; 合格: pass; 不合格，附反馈: fail, with feedback; 不通过，退出: fail: exit; 人: Human; 环境: Environment; 行动 / 反馈: action / feedback; 完成: done; 结束: End.
- Terms of *How we built our multi-agent research system*: 编排者-工作者: orchestrator-worker; 编排者: orchestrator; 主导研究智能体 / LeadResearcher: the lead research agent (LeadResearcher); 主智能体: the lead agent; 主协调者: the main coordinator; 协调者瓶颈: coordinator bottleneck; 引用智能体 / CitationAgent: the citation agent (CitationAgent); 引用归属: citation attribution; 智能过滤器: intelligent filters; 扩展思考 / 交错思考: extended thinking / interleaved thinking; 缩放规则: scaling rules; 先宽后窄: start wide, then narrow down; 工具测试智能体: tool-testing agent; 工具人体工学: tool ergonomics; 并行工具调用: parallel tool calling; LLM 裁判: LLM judge; 评分标准: rubric; 事实准确性 / 引用准确性 / 完整性 / 信源质量 / 工具效率: factual accuracy / citation accuracy / completeness / source quality / tool efficiency; 彩虹部署: rainbow deployments; 同步阻塞 / 同步执行: synchronous execution; 拖尾智能体: straggler; 制品: artifact; 终态评估: end-state evaluation; 长程对话管理: long-horizon conversation management.
- Terms of the sources that post compares: 只读子智能体: read-only subagents; Cognition's own words stay as they are (writes stay single-threaded; contribute intelligence rather than actions); MAST's names: 系统设计与规范缺陷: specification and system design issues, 智能体间对齐失败: inter-agent misalignment, 验证机制缺失或肤浅: task verification failures, 步骤死循环重复: step repetition, 不知道何时终止任务: unaware of termination conditions, 违背任务约束: disobey task specification, 推理与行动不匹配: reasoning-action mismatch, 任务脱轨: task derailment, 遇到歧义不主动向协调者提问: fail to ask for clarification; 心智理论: theory of mind; 独立式 / 集中式 (architectures in *Towards a Science of Scaling Agent Systems*): independent / centralized; 地盘战: turf war; 自我偏好偏差: self-preference bias; 竞态条件: race condition; 幻读: phantom read.

Rules for the building-effective-agents posts and the multi-agent-research-system post:

- Keep every number, percentage, date, model name (Claude Opus 4, Claude Sonnet 4.5 and so on) and article title exactly as written; article titles stay in italics as given.
- Keep the author's hedges and the line between what an article says (原文说, 文中说) and what the author thinks (我的看法, 我的理解, 我的判断, 我的补充). Never make a claim stronger than the Chinese.
- English phrases the posts quote from the articles, such as "we delegate goals, not tasks", stay exactly as they are.
- Post 1's DFilterForge section uses the DFilterForge terms above.
- 设想 / 假设 / 设想一个……: a hypothetical ("Imagine ...", "A hypothetical ..."). Keep it hypothetical: never turn an imagined case into a real one, and add no numbers to it.

## Other

- 天文晨光 / 航海晨光 / 民用晨光: astronomical twilight / nautical twilight / civil twilight
- 检索增强生成: retrieval-augmented generation (RAG); 多智能体编排: multi-agent orchestration
- 多路召回: several retrievers (the results of several retrieval methods, e.g. BM25 and vector search); 召回率: recall

## 来时路 (The Road We Came)

The laishilu posts are about the author's browser game 《来时路》. Its English version, *The Road We Came*, was rewritten rather than translated word for word. Use the English game's own words:

- 《来时路》: *The Road We Came*, in italics like a book title. Two things keep the Chinese: the cinnabar seal on the scroll, which reads 来时路 in both versions, and the link-preview card title, which is literally "来时路 · The Road We Came".
- 设计篇 / 转述篇 / 工程篇, the series' own names for its three posts: the design post / the retelling post / the engineering post.
- Places: 茶寮 the Teahouse; 驿站 the Waystation; 桥头 the Stone Bridge; 渡口 the Ferry; 山门 the Mountain Gate; 山顶 the Summit. People: 老板娘 the woman who keeps the teahouse; 掌柜 the keeper; 孩子 the child; 船夫 the ferryman; 扫地的老人 the old man sweeping the steps; 守经的人 the keeper of the scrolls. 经卷 / 一卷经: the scroll.
- Buttons and screen text: 开始: Begin. 继续上路: Carry on. 重新出发: Start afresh. 抹去走过的路: Forget the roads behind. 出发 (the button): Set out. 是这样: That's right. 不是这样的: That's not it. 继续: Go on. 再走一次: Walk it again. 打开声音 / 关闭声音: Sound on / Sound off. 大约五分钟。找个安静的时候。: About five minutes. Best somewhere quiet. 出发之前，写下你为什么要走这一趟。: Before you set out, write down why you're making this journey. 一句话就好，写真的理由。: One sentence will do. Make it the real reason. 这句话，路上的人会替你记着。: The people along the road will remember it for you. 凭记忆写: Write it from memory. 再多写几个字。: A few more words.
- The six verdicts: 一字不差。你还记得。: Word for word. You still remember. 你记得大半。有几个字，留在了路上。: Most of it is still with you. A few words fell by the wayside. 你记得大半。可有的字，已经换成了路上的说法。: Most of it is still yours. But some of the words now belong to the road. 你记住的，是路上的人说的那一句。: What you remember is what the people on the road told you. 你只记得一点。剩下的，路替你改了。: Only a little of it is left. The road rewrote the rest. 你忘了。可你还是走到了这里。: You forgot. And still, you made it here.
- 当你的旅程抵达终点后，你还会记得你为何而出发吗？: At the end of the road, will you still know why you began? 上一次，你写的也是这一句。: Last time, you wrote those very same words.
- 原句: the original; 路上那句 / 一路传下来的那句: the road's version; 记得的那句: the remembered version; 转述: retell, retelling; 走样: drift; 换说法: rephrasing; 丢字: dropping a character; 丢词: dropping a word; 听岔: mishearing; 对调字母: swapping letters; 评语: verdict; 种子: seed; 霞鹜文楷: LXGW WenKai.
- 字: in the Chinese version the unit is the character (the ferryman takes one character); the English version works in words.

Rules for the laishilu posts:

- They discuss Chinese text character by character: a player's sentence and the versions it turned into (想去看看母亲常说的那片海, 想看妈妈说的片湖), and characters or words picked out of them (常, 的, 那, 母亲 → 妈妈, 海 → 湖). Keep that Chinese exactly as it is, in running text, tables, image alt text and captions alike, and put its English meaning in parentheses after it, as in 母亲 (mother) → 妈妈 (mom); for a character that is only grammar, give its role, as in 的 (a possessive particle). Never replace it with English. Dialogue and narration from the game are translated.
- Their code blocks are exact copies of the game's source. Copy every line of them unchanged, Chinese strings included: those strings are the game's data, such as '看海' or ['回', ['去']]. Only a Chinese title="..." on the fence line is translated.
- The screenshots show the Chinese version of the game. An image's alt text says so once ("In the Chinese version: ..."), keeps the player's sentences in Chinese with their English meaning in parentheses, and translates the rest.
- Never put a double quote inside an image title (the quoted caption after the image path): quote with single quotes there.
