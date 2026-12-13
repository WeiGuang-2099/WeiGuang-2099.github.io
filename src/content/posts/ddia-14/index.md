---
title: "DDIA 读书笔记 14（番外）：从单机事务到 NewSQL 分布式事务"
description: "补全 DDIA 第 7 章与第 9 章之间的技术断层：现代分布式数据库如何绕开传统 XA/2PC 的阻塞与性能泥潭，通过混合逻辑时钟（HLC）、Percolator 乐观两阶段提交、Calvin 确定性调度以及 Raft ReadIndex/Lease Read 实现高性能分布式事务与线性一致读。"
pubDate: 2026-12-15
category: reading-notes
tags: ["ddia", "distributed-systems", "reading-notes"]
---

读完《数据密集型应用系统设计》（DDIA）第一版后，一个很自然的疑问会浮现出来：[第七篇](/posts/ddia-07/)把单机事务的快照隔离、两阶段锁（2PL）和可串行化快照隔离（SSI）讲得非常透彻；[第九篇](/posts/ddia-09/)在讨论分布式事务时，却大半篇幅在剖析传统 **XA 两阶段提交**（2PC）的种种弊端——协调者单点阻塞、持久持锁拖垮吞吐、跨系统无法检测死锁，甚至在[第十二篇](/posts/ddia-12/)里建议，数据跨越不同系统时，用带幂等写入的异步事件日志代替跨异构系统的分布式事务。

可现实是，过去十年间，以 Google Spanner、CockroachDB、TiDB、YugabyteDB 和 FoundationDB 为代表的 **NewSQL 分布式数据库**已经在不少金融、电商系统里落地，它们在跨机器、跨分区的场景下同时做到了水平扩展与可串行化（Spanner、FoundationDB 是严格可串行化）或快照隔离（TiDB）事务。

这一篇番外专门补全第 7 章与第 9 章之间的这块拼图：现代分布式数据库究竟改动了哪些底层假设，才让分布式事务既不依赖昂贵的原子钟，又不会像传统 XA 那样动辄卡死？

## 为什么传统 2PC 慢，而现代数据库内部 2PC 却能跑得飞快？

在[第九篇](/posts/ddia-09/)里，DDIA 实际上把分布式事务分成了两类：**跨异构系统的事务**（XA）和**数据库内部的分布式事务**（Database-internal distributed transactions）。传统 XA 之所以臭名昭著，在我看来核心原因有三个：

1. **协调者高可用缺失**：传统 XA 的协调者往往是嵌入在应用服务器里的一个本地库（把事务日志写在应用本地盘上），一旦应用进程崩溃，参与者持有的行锁就卡在“存疑”（in doubt）状态，要等应用服务器重启、协调者读回日志才能释放；日志要是丢了，就成了自动了结不了、只能等管理员手动处理的孤儿事务（orphaned in-doubt transactions）。
2. **悲观锁 + 同步网络往返**：传统 2PC 往往搭配悲观两阶段锁（2PL），在 `Prepare` 阶段之前，事务执行过程中每读一行、改一行都要跨网络加锁，锁的持有时间跨越了整个客户端交互周期。
3. **缺少全局时钟定序**：没有统一的全局时间戳，很难在不加全局读锁的情况下实现跨分区的**一致性快照读**（Snapshot Isolation）。

Spanner、CockroachDB、TiDB 这一类数据库并没有推翻 2PC，而是做了**三项手术级改造**：

* **用共识组替代单点节点**：每一个数据分片（Range / Region / Tablet）本身就是一个 **Raft 或 Paxos 复制组**。参与者的数据和事务的提交状态（Spanner 的协调者组、CockroachDB 的事务记录、TiDB 的 Primary 锁）都存在复制组里，只要多数派存活，就不会因为单台机器宕机而丢失——协调者进程挂了，别人也能查明结局，替它收尾。
* **悲观锁退化为“先写缓冲 + 提交时短锁”**：乐观模式下（Percolator、TiDB 的乐观事务），事务执行期间所有修改先缓存在协调者内存里，加锁推迟到提交时的 Prewrite，把持锁时间压缩到几个网络 RTT 以内（v3.0.8 起新建的 TiDB 集群默认是悲观模式，执行时就加锁）。
* **引入全局单调时间戳**（TrueTime / TSO / HLC）：用时间戳取代读锁，让跨分区只读事务直接读取指定时间戳下的多版本数据（MVCC），碰上还没提交的写时仍然要等。

## 全局定序的三种武器：TrueTime、TSO 与混合逻辑时钟（HLC）

要在跨多台机器的分布式数据库里实现第 7 章的**快照隔离**（Snapshot Isolation），必须回答一个核心问题：**当事务 T2 因果依赖于事务 T1 时，如何保证分配给 T2 的时间戳一定大于 T1（`ts(T2) > ts(T1)`）**？

### 硬件路线：Google Spanner 的 TrueTime 与 Commit Wait

[第八篇](/posts/ddia-08/)提到，Spanner 在每个数据中心部署 GPS 接收器和原子钟，暴露 `TrueTime.now()` 接口，返回一个包含误差边界的时间区间 `[t_earliest, t_latest]`。按 Spanner 论文，误差界 ε（区间宽度的一半）通常在 1ms～7ms 之间，平均约 4ms。

为了保证因果顺序不被时钟偏差破坏，Spanner 引入了著名的**提交等待**（Commit Wait）规则：事务拿到提交时间戳 `s = TT.now().latest` 后，**不能立刻向客户端返回成功**，必须原地等待直到 `TT.now().earliest > s` 才释放锁并对外可见。这样任何后续启动的事务，拿到的时间戳必然严格大于 `s`。

### 中心授时路线：Percolator / TiDB 的 TSO（Timestamp Oracle）

绝大多数公司没有原子钟，TiDB 沿用了 Google Percolator 论文的 **TSO**（全局授时服务）方案：由一个高可用的中心节点（PD 集群，底层靠 Raft 选主和持久化）统一分发单调递增的混合时间戳。

为了避免每次事务都要走一次磁盘 Raft 日志，TSO 每次向持久化存储申请一大段时间窗口（例如未来 3 秒的时间配额），在内存里以 `物理毫秒 + 18位逻辑计数器` 的形式批量分发，单节点每秒可授时数百万次。

### 去中心化纯软件路线：CockroachDB / YugabyteDB 的混合逻辑时钟（HLC）

如果集群跨洲际部署，每次读写都去访问中心 TSO 节点，跨洋 RTT 依然不可接受。2014 年提出的**混合逻辑时钟**（Hybrid Logical Clock, HLC）完美结合了第 8 章的物理时钟（NTP）与第 9 章的 **Lamport 逻辑时钟**。

HLC 的时间戳由两部分组成：`(pt, l)`，其中 `pt` 是目前已知的最大物理时间，`l` 是同一物理毫秒内的逻辑计数器。每次节点发送消息都携带本地的 HLC；接收方收到消息后，取“本地物理时间、本地旧 HLC、消息携带 HLC”三者的最大值推进时钟：

```python
import time

class HybridLogicalClock:
    def __init__(self, node_id: str, max_offset_ms: int = 500):
        self.node_id = node_id
        self.pt = 0  # 物理时间部分 (ms)
        self.l = 0   # 逻辑计数器部分
        self.max_offset_ms = max_offset_ms

    def _physical_now(self) -> int:
        return int(time.time() * 1000)

    def now(self) -> tuple[int, int]:
        """本地事件发生或发送消息时生成时间戳"""
        phys = self._physical_now()
        if phys > self.pt:
            self.pt = phys
            self.l = 0
        else:
            # 物理时钟未前进（或发生回拨），靠逻辑位自增保持单调递增
            self.l += 1
        return (self.pt, self.l)

    def update(self, msg_pt: int, msg_l: int) -> tuple[int, int]:
        """收到远程节点消息时，融合因果关系与物理时间"""
        phys = self._physical_now()
        if msg_pt - phys > self.max_offset_ms:
            raise RuntimeError(f"Clock skew too large: {msg_pt - phys}ms > {self.max_offset_ms}ms")

        prev_pt = self.pt
        self.pt = max(prev_pt, msg_pt, phys)

        if self.pt == prev_pt == msg_pt:
            self.l = max(self.l, msg_l) + 1
        elif self.pt == prev_pt:
            self.l += 1
        elif self.pt == msg_pt:
            self.l = msg_l + 1
        else:
            # 本地物理时间领先于所有已知时钟，逻辑位归零
            self.l = 0
        return (self.pt, self.l)
```

> **HLC 的工程妙处**：
> 1. 只要消息在节点间传递，HLC 就能像 Lamport 时钟一样严格捕捉**因果顺序**（happens-before）；
> 2. 它的数值紧贴真实物理时间，支持 `AS OF SYSTEM TIME '2026-10-22 10:00:00'` 这类按人类时间点回溯的快照查询；
> 3. 如果读请求在节点 B 上遇到一个时间戳落在 uncertainty 窗口 `[t_read, t_read + max_offset]` 内的版本（不确定它究竟发生在读之前还是读之后），CockroachDB 会把读事务的时间戳推到这个值之上再重读（**uncertainty restart**），从而在不依赖原子钟的前提下保证单个键上读不到旧值；CockroachDB 保证可串行化，但不保证 Spanner 那样的严格可串行化（Spanner 叫外部一致性），两个读写的数据互不重叠的事务，时间戳顺序仍可能和真实先后相反。

## Percolator 模型：把两阶段提交“去中心化”

传统 2PC 需要一个独立的事务管理器来持久化协调状态。Google 在 2010 年发表的 **Percolator** 论文（也是 TiDB 分布式事务的直接原型）提出了一个天才想法：**既然底层存储（Bigtable / TiKV）已经支持单行原子修改和多版本（MVCC），为什么不直接把 2PC 的锁状态和提交状态写进存储引擎的列族里**？

在 Percolator 中，每一行数据在底层存储里都被拆成三列（三个 Column Family）：

* `data` 列：存放多版本实际数据，Key 为 `(user_key, start_ts)`；
* `lock` 列：存放事务锁标记，只有未提交的事务才会有值。其中**随机选出一个 Key 作为主键**（Primary Key），其余所有涉及修改的 Key（Secondary Keys）在 `lock` 列里都只记录一个指针——指向那个 Primary Key！
* `write` 列：存放已提交的版本索引，Key 为 `(user_key, commit_ts)`，Value 记录该版本对应的 `start_ts`。

### 完整的分布式转账推演（A 账户扣 100，B 账户加 100）

假设事务 T1 开始时向 TSO 申请到 `start_ts = 10`，准备修改 `Account:A`（选为 **Primary Key**）和 `Account:B`（作为 **Secondary Key**）：

1. **阶段一：Prewrite**（预写）
   * 向 `Account:A` 所在分片发送 Prewrite：检查 `write` 列是否有 `commit_ts >= 10` 的新提交（防写写冲突），检查 `lock` 列是否有其他事务锁。通过后，写入 `data(A, 10) = 900`，并在 `lock(A, 10)` 写入 `{type: Primary}`。
   * 向 `Account:B` 所在分片发送 Prewrite：同样校验冲突后，写入 `data(B, 10) = 1100`，并在 `lock(B, 10)` 写入 `{type: Secondary, primary: "Account:A"}`。
2. **阶段二：Commit**（提交）
   * 向 TSO 申请 `commit_ts = 15`；在 `Account:A` 上确认 `lock(A, 10)` 还在，原子地写入 `write(A, 15) = 10` 并删掉 `lock(A)`。
   * 只有当 **Primary Key**（`Account:A`）的提交成功落盘（经 Raft 多数派确认），整个分布式事务在逻辑上就已经**不可逆转地成功提交**了！
   * 随后，协调者异步清理 `Account:B` 的 `lock` 列并写入 `write(B, 15) = 10`（这一步就算协调者崩溃没做完也没关系）。

### 崩溃恢复的“自愈”魔法

如果协调者在提交了 `Account:A` 之后突然宕机，留下 `Account:B` 还挂着 `lock(B, 10)`，此时另一个事务 T2 来读取 `Account:B` 会发生什么？

```python
# 当读事务 T2 在读取 key="Account:B" 时遇到未清理的 lock(B, start_ts=10)
def resolve_lock_on_read(storage, key_b, lock_info):
    primary_key = lock_info.primary  # 顺藤摸瓜找到 "Account:A"
    start_ts = lock_info.start_ts    # 10

    # 1. 去查询 Primary Key 的状态（唯一真相源）：先看锁，再看 write 记录
    #    （TiKV 里对 Primary 的检查连同下面的回滚是同一条原子执行的 CheckTxnStatus）
    primary_lock = storage.get_lock_record(primary_key, start_ts=start_ts)
    if primary_lock is not None:
        # 情况 B：Primary Key 的锁还在，T1 还没走到提交点，检查租约（TTL）是否过期
        #   （这是 Percolator 原协议的判断；async commit 的事务锁还在也可能已提交，TiKV 要查齐所有 Secondary 的锁）
        if primary_lock.is_expired():
            # 在 Primary 上原子地删锁并留回滚记录，再清理 B 的锁（Roll-backward）
            # T1 若恰好此刻提交，二者只有一个能成功
            storage.rollback_primary_and_secondary(primary_key, key_b, start_ts)
            return "ABORTED"
        else:
            # T1 仍在正常执行中，T2 短暂退避等待
            return "WAIT"

    # 2. 锁已经不在，结局已定，再看 write 记录（回滚记录不算提交）
    primary_write = storage.get_write_record(primary_key, start_ts=start_ts)
    if primary_write is not None and not primary_write.is_rollback:
        # 情况 A：Primary Key 已经写出了 write 记录，说明事务 T1 早就提交成功了！
        # T2 顺手帮 T1 把 Secondary Key B 的锁推进为已提交状态（Roll-forward）
        commit_ts = primary_write.commit_ts
        storage.commit_secondary(key_b, start_ts, commit_ts)
        return "COMMITTED"
    else:
        # 情况 C：Primary Key 既无 lock 也无提交记录：T1 已回滚（或 Primary 的 Prewrite 还没到）
        # 在 Primary 上留一条回滚记录，挡住迟到的 Prewrite，再清理 B 的锁
        storage.rollback_primary_and_secondary(primary_key, key_b, start_ts)
        return "ABORTED"
```

通过把**单行原子的 Primary Key 状态**作为整个分布式事务的唯一裁决点，Percolator 彻底消灭了传统 2PC 的独立协调者日志和孤儿事务僵局——任何后来读写到残留锁的客户端，都能自己查明真相并完成“前滚（Roll-forward）”或“回滚（Roll-backward）”。

## 另一条颠覆路线：Calvin 的确定性事务调度

无论是 Spanner 还是 Percolator，本质上都属于“**先并发执行，提交时再靠 2PC + 锁/冲突检测解决竞争**”。只要一个事务跨越多个分区，就要经历两轮跨分区通信（Prepare + Commit），哪怕像 TiDB 的 async commit、CockroachDB 的 parallel commits 那样把第二轮挪到后台；如果遇到热点账户并发扣款，死锁检测和冲突重试依然会带来严重的尾部延迟。

2012 年耶鲁大学提出的 **Calvin** 架构（后来被 FaunaDB 等系统采用）彻底颠覆了这个顺序——它呼应了[第七篇](/posts/ddia-07/)提到的**实际串行执行**（Actual Serial Execution），把步骤反了过来：**先在执行之前通过共识日志排定全局顺序，再让各分区确定性地并行执行**！

### Calvin 的三层流水线架构

1. **定序层**（Sequencing Layer）：所有事务请求（通常打包成存储过程或声明好读写集）先进入一个按时间片（例如每 10ms 一个 Epoch）组织的**全序广播日志**（Paxos/Raft）。一旦日志达成共识，所有事务的全局串行顺序就已经被彻底锁定。
2. **调度层**（Scheduling Layer）：每个分区的调度线程按全局日志顺序扫描事务，**严格按照日志顺序**在本地内存里为事务申请所需的锁。
   * **为什么绝不会死锁**？因为所有分区都严格按照一模一样的全局序列加锁，不可能出现“分区 1 先锁 A 再等 B，分区 2 先锁 B 再等 A”的循环等待！
3. **执行层**（Storage & Execution Layer）：假设事务涉及分区 1（只读 A）和分区 2（读 B、更新 B）。一旦锁分配完毕，分区 1 读出 A 的值，直接通过单向消息发送给分区 2；分区 2 收到后本地完成计算并落盘，**完全不需要最终的两阶段提交确认**！因为所有分区都按照相同的确定性逻辑执行相同的输入序列，即使某个节点宕机，也有副本在按同样的输入执行，宕机的节点恢复后重放输入日志即可，所有分区的执行结果必然一致（要么全成功，要么一起因业务校验失败而回滚）。

| 对比维度 | 传统 XA / 2PC | Percolator / TiDB | Google Spanner | Calvin 确定性调度 |
| :--- | :--- | :--- | :--- | :--- |
| **核心思想** | 悲观锁 + 中心协调者同步提交 | 去中心化 2PC + TSO（Percolator 乐观；TiDB 默认悲观锁，可选乐观） | 悲观/乐观混合 + TrueTime 原子钟 | 先共识定序，后无协调确定性执行 |
| **跨分区提交 RTT** | ≥ 2 轮同步往返（含持锁） | 2 轮（Prewrite + Primary Commit；TiDB v5.0 起新集群默认 async commit，客户端只等 Prewrite 一轮） | 2 轮 + Commit Wait（2ε） | **0 轮提交协调**（仅共识日志 + 单向读转发） |
| **死锁风险** | 高（跨系统无法检测死锁） | 低（乐观提交无死锁；悲观模式有） | 有（需死锁检测与优先级抢占） | **零死锁**（严格按全局日志序加锁） |
| **编程模型限制** | 任意交互式 SQL | 任意交互式 SQL | 任意交互式 SQL | 需预先知道读写集（或试运行分析依赖） |

> **Calvin 的代价**：它要求事务在进入定序层之前，必须能确定自己要读写哪些 Key（如果 SQL 的 `WHERE` 条件依赖二级索引，就需要先做一轮无锁的“侦察读（Reconnaissance Read）”找出主键集合，如果在真正执行时发现侦察到的主键集合已经变化，则自动重试）。因此，交互式多轮对话事务更适合 Spanner/TiDB，而高并发短事务在 Calvin 下能跑出极高的跨分区吞吐量。

## 细节补遗：Raft 如何高效实现“线性一致读”？

[第九篇](/posts/ddia-09/)提到，一个节点可能误以为自己还是领导者；它的脚注还说，ZooKeeper 和 etcd 的写是线性一致的，读却可能是陈旧的（书里说的是 etcd v2；v3 的读默认就是线性一致的）。像 etcd 和 CockroachDB 这样底层依赖 Raft 共识组的系统，写操作必须走一遍 Raft 日志才能提交，因此天然具备**线性一致性**（Linearizability）；但**读操作如果直接读 Leader 本地内存，却可能违反线性一致性**——因为 Leader 可能已经发生网络分区，另一边选出了新 Leader 并写入了新值，旧 Leader 却还蒙在鼓里。

如果每次读请求也写一条空日志走完整 Raft 流程，虽然绝对安全，但会带来磁盘持久化（`fsync`）和日志膨胀的巨大开销。现代工程实现通常采用以下两种递进优化：

1. **ReadIndex**（无日志心跳确认）：
   * Leader 收到线性一致读请求时（前提是它已经提交过一条本任期的日志：Raft 让新 Leader 上任时先提交一条空的 no-op 日志），记录下当前的 `commitIndex`（记为 `readIndex`）；
   * Leader 向所有 Follower 发送一轮轻量级心跳（不写磁盘日志），只要收到多数派确认，就证明自己在这一刻依然是合法的 Leader（没有新 Leader 被选出）；
   * 等待本地状态机应用（Apply）至少推进到 `readIndex` 后，直接读取本地内存返回结果。
2. **Lease Read**（时钟租约读——用第 8 章的时钟换延迟）：
   * ReadIndex 每次读依然要等一轮网络心跳 RTT。为了连心跳都省掉，Leader 在收到多数派心跳确认后的一个**租约期**（Lease Period）内（假设小于选举超时时间 `election_timeout`），认定其他节点绝不可能发起选举并选出新 Leader；
   * 在租约期内，Leader **零网络开销**直接读取本地内存返回！
   * **与第 8 章的呼应**：Lease Read 的安全性高度依赖一个前提——**各个节点的物理时钟漂移速度（Clock Drift）必须有严格上界，且 Leader 不能发生超出租约长度的 GC 停顿**。一旦虚拟机挂起或时钟发生跳变，租约读就会出现陈旧读取。因此，对极致安全敏感的系统（如 etcd 默认配置）依然首选 ReadIndex，而 TiKV 默认就用 Lease Read：租约比选举超时短一截（9 秒对 10 秒），用单调时钟计时，租约过期就退回 ReadIndex。

## 小结

把单机事务（第 7 章）与共识算法（第 9 章）打通后，分布式事务不再是“只能选慢如蜗牛的 XA，或者彻底放弃事务转向最终一致性”的二选一难题：

1. **共识组取代单机节点**：用 Raft/Paxos 复制组保存数据和提交状态，消除协调者和参与者的单点宕机风险，让 2PC 不再卡死在孤儿事务上；
2. **时间戳取代全局读锁**：无论是 Spanner 的原子钟 + Commit Wait、TiDB 的中心 TSO，还是 CockroachDB 的混合逻辑时钟（HLC），核心都是用单调因果时间戳支撑不加读锁的分布式快照读；
3. **三条工程收敛路线**：交互式通用 SQL 走向了 **Percolator/Spanner 式的去中心化 2PC + MVCC**；高并发已知读写集场景走向了 **Calvin 式的先定序后确定性执行**；而跨微服务、跨异构存储的业务流程，则依然适用第 12 章的**事件日志 + 端到端幂等去重**。

## 术语表

| 英文 | 中文 | 含义 |
| :--- | :--- | :--- |
| NewSQL | 新型分布式关系数据库 | 兼具 NoSQL 水平扩展能力与传统关系型数据库 ACID 事务保证的系统 |
| Hybrid Logical Clock (HLC) | 混合逻辑时钟 | 融合物理时钟与 Lamport 逻辑计数器的时钟算法，兼具因果保序与近似物理时间语义 |
| Timestamp Oracle (TSO) | 全局授时服务 | 统一分发全局单调递增混合时间戳的高可用服务（如 TiDB PD） |
| Commit Wait | 提交等待 | Spanner 在提交事务时主动等待 TrueTime 误差区间流逝，以确保因果顺序与物理时间一致 |
| Percolator | Percolator 事务模型 | 将 2PC 的锁列与提交列直接嵌入底层多版本存储、以单行 Primary Key 裁决事务状态的去中心化协议 |
| deterministic database | 确定性数据库 | 先通过全序广播锁定事务顺序、再在各分区无协调确定性并行执行的数据库架构（如 Calvin） |
| ReadIndex | 读索引优化 | Raft Leader 记下当前 commitIndex，用一轮轻量心跳确认自身合法性，等状态机应用到这个位置再读本地状态机的线性一致读优化 |
| Lease Read | 租约读 | Raft Leader 在时钟租约有效期内免除心跳直接服务线性一致读的优化（依赖时钟漂移上界） |