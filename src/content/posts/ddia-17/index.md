---
title: "DDIA 读书笔记 17（番外）：存储引擎的定量权衡与融合演进（RUM 猜想、WiscKey 与 Bε-Tree）"
description: "深挖 DDIA 第 3 章存储引擎背后的数学边界与前沿演进：用 RUM 猜想（读放大、更新放大、内存/空间放大）定量推导 LSM 树与 B 树的代价；剖析 Size-Tiered 与 Leveled 压实的空间占用公式；拆解键值分离存储 WiscKey（BlobDB、Titan 的思想来源）与带缓冲区的 Bε-Tree 如何打破传统两派界限。"
pubDate: 2026-12-18
category: reading-notes
tags: ["ddia", "distributed-systems", "reading-notes"]
---

在[第三篇](/posts/ddia-03/)（第 3 章）中，Martin Kleppmann 对**日志结构存储引擎**（LSM-Tree）与**面向页存储引擎**（B-Tree）给出了一个经验法则：LSM 树通常写得更快，B 树则被认为读得更快。同时他在文中点出了**写放大**（Write Amplification）、**布隆过滤器**（Bloom Filter）以及**大小分级**（Size-Tiered）与**分层压实**（Leveled Compaction）等核心概念。

但如果我们在工程选型或内核调优中继续追问三个定量问题，原书的定性描述就不够用了：
1. **是否存在一种“完美存储引擎”，能够同时做到写得极快、读得极快、且几乎不浪费磁盘与内存**？
2. **为什么 Cassandra 等系统的运维文档常说 Size-Tiered 压实要留出约一半磁盘（RocksDB 文档也提醒 Universal 压实做全量合并时磁盘占用会临时翻倍），而 Leveled 压实只需要 10% 左右的余量**？
3. **现代存储引擎（如 RocksDB BlobDB、TiKV Titan、WiredTiger）是如何打破 LSM 树与 B 树的二元对立，吸收对方优势的**？

这一篇番外专门补全第 3 章背后的定量边界与融合架构演进。

## 存储引擎的“不可能三角”：RUM 猜想与三种放大效应

2016 年，哈佛大学数据系统实验室（DASlab）的 Manos Athanassoulis 等人提出了著名的 **RUM 猜想**（The RUM Conjecture）：任何存储访问结构（Access Method）在设计时，都必须在三个相互冲突的开销指标之间做出权衡——你最多只能同时优化其中两项，必然以恶化第三项为代价：

* **R —— 读放大**（Read Amplification, RA）：从存储介质读取的字节数与应用实际请求的逻辑数据字节数之比。

  `RA = 物理磁盘读取字节数 ÷ 逻辑查询返回字节数`
* **U —— 更新/写放大**（Update / Write Amplification, WA）：写入存储介质的物理字节数与写入数据库的逻辑数据字节数之比（在 SSD 上直接决定闪存颗粒擦写寿命）。

  `WA = 物理磁盘写入字节数 ÷ 逻辑应用写入字节数`
* **M —— 内存与空间放大**（Memory / Space Amplification, SA）：存储引擎占用的磁盘总空间（或维护元数据所需的内存空间）与实际有效数据总大小之比。

  `SA = 磁盘物理占用总字节数 ÷ 逻辑有效数据总字节数`

### 传统两派在 RUM 空间中的坐标定位

假设数据库中有 N 条键值对，每条记录大小为 R 字节，磁盘页大小为 B 字节（通常 4KB～16KB），每次压实合并的扇出比（Size Ratio）为 T（RocksDB 默认 T = 10），总层数 `L ≈ log_T N`：

| 存储架构 | 读放大（RA） | 写放大（WA） | 空间/内存放大（SA） | 核心瓶颈与物理根源 |
| :--- | :--- | :--- | :--- | :--- |
| **传统 B-Tree**（如 InnoDB） | **低**：`O(log_B N)`（树高通常 3～4 层，非叶子节点常驻内存，点查仅 1 次页 I/O） | **高**：`O(B/R)`（哪怕只改 100 字节，也要把整页 16KB 刷盘，外加 WAL 与 Doublewrite Buffer） | **中**：SA ≈ 1.3～2.0（随机插入导致页分裂，页平均填充率约 67%，产生内部碎片） | **随机写放大与页内碎片**：就地更新（In-place update）迫使整页重写 |
| **Size-Tiered LSM**（如 Cassandra STCS） | **高**：`O(T·log_T N)`（同一层存在多个键范围重叠的 SSTable，最坏需逐个排查） | **低**：`O(log_T N)`（每层数据只需参与一次合并即可晋升到下一层） | **极高**：SA ≥ 2.0（不含覆盖写时，合并最大层要同时容纳新旧两份全量数据，需预留约 50% 空闲空间；覆盖写多时同一批 Key 的多个版本散在多个 SSTable 里，最坏可达 `O(T)`） | **空间放大与范围读抖动**：同层段文件键范围重叠 |
| **Leveled LSM**（如 RocksDB / LevelDB） | **中低**：`O(log_T N)`（除 L0 外每层键范围严格互不重叠，每层至多查 1 个文件） | **中高**：`O(T·log_T N)`（`L_i` 层向 `L_(i+1)` 层合并时，需重写下一层约 T 倍的重叠数据） | **极低**：SA ≈ 1.11（90% 数据集中在最底层 `L_max`，空间利用率高达 90%） | **压实写放大**（Compaction WA）：为维持键范围不重叠而反复重写冷数据 |

### 定量推导：为什么 Leveled 压实只需 ~11% 冗余空间，而 Size-Tiered 需要 100% 冗余（即预留 50% 磁盘）？

这个工程常识可以直接通过等比数列求和得到上限：

1. **Leveled Compaction**（分层压实）：
   假设每层容量呈指数增长，相邻层大小倍数为 T = 10。当最底层 `L_max` 存有 100GB 有效数据时：
   * `L_(max-1)` 最大容量为 10GB；
   * `L_(max-2)` 最大容量为 1GB，以此类推。

   即便上层的数据全都是对最底层已有 Key 的更新（最底层对应的旧版本因此全成了“过期垃圾数据”），过期数据加起来的最大空间开销也不过：

   `冗余空间上限 = (10 + 1 + 0.1 + …) / 100 = 1/(T-1) = 1/9 ≈ 11.1%`

   因此空间放大 SA ≈ 1.11，只需要预留约 10%～15% 的空间余量即可安全运行。这 11% 是稳态时过期版本占的空间。至于合并时的临时空间，Leveled 每次通常只重写上层一个 SSTable 和下层与它重叠的约 T 个，所需空间只是这十来个文件的大小，不随数据总量增长，这才是它不必预留一半磁盘的原因。

2. **Size-Tiered Compaction**（大小分级压实）：
   假设最底层积累了 T 个大小相近的超大 SSTable（例如 4 个各 25GB 的文件，总计 100GB）。当触发最大层合并（Major Compaction）时，引擎必须把这 100GB 全部读出、去重排序并写出一个全新的 100GB 文件；**在合并完成并原子删除旧文件之前，磁盘上必须同时存在这 100GB 旧文件和 100GB 新文件**（共 200GB）。因此瞬时空间放大达到 SA = 2.0（还没算覆盖写留下的多版本）。一旦剩余空间放不下这次合并的输出，大合并就做不下去（Cassandra 会先缩小合并范围，仍不够就报空间不足放弃），过期数据也就一直回收不掉。

## 打破 RUM 边界的融合架构一：键值分离存储（WiscKey）

观察上面 LSM 树的写放大公式 `WA = O(T·log_T N)`，你会发现一个反直觉的事实：**LSM 树在后台压实时反复搬运的字节数，与 Value 的大小成正比，但压实排序真正用到的却只有 Key**！

假设一条记录的 Key 是 16 字节的订单号，而 Value 是 4KB 的订单详情 JSON。在 Leveled 压实过程中，为了把这 16 字节的 Key 排好序，存储引擎在 5 层压实中最坏可能把那 4KB 的 Value 来回重写几十遍（WiscKey 论文估算 LevelDB 最坏可超过 50 倍，用 1KB Value 实测 100GB 的库约 14 倍）！

2016 年 FAST 会议上的经典论文 **WiscKey**（RocksDB 的 **BlobDB** 和 PingCAP 为 TiKV 开发的 **Titan** 都借鉴了它的思路）提出了一个极其干净的解法——**键值分离**（Key-Value Separation）：

* **LSM 树只存 Key 和指针**：MemTable 和 SSTable 里不再存放庞大的 Value，而是只存 `(Key, <vLog_offset, value_size>)`。因为每条索引记录只有几十字节，整个 LSM 树体积缩小了上百倍，几乎可以全量常驻内存，压实写放大也骤降了两个数量级！
* **Value 顺序追加进独立的 vLog**（Value Log）：大 Value 只在首次写入时顺序追加进磁盘上的 `vLog` 文件，在随后的无数次 LSM 树压实过程中，**Value 纹丝不动**。

### WiscKey 的核心代码逻辑与垃圾回收（GC）挑战

键值分离虽然把写放大压到了极致，但也引入了一个新问题：当 Key 被更新或删除后，`vLog` 里的旧 Value 变成了无效垃圾，如何回收空间？WiscKey 采用**环形队列式的尾部扫描 GC**：每次从 `vLog` 最老的 `tail` 端读出一批记录，回查 LSM 树确认指针是否仍然有效；有效则重新追加到 `head` 端并更新指针，无效则直接丢弃。

```python
import struct
from dataclasses import dataclass
from typing import Optional

@dataclass
class ValuePointer:
    file_id: int
    offset: int
    size: int

    def encode(self) -> bytes:
        return struct.pack(">IQI", self.file_id, self.offset, self.size)

    @classmethod
    def decode(cls, data: bytes) -> "ValuePointer":
        file_id, offset, size = struct.unpack(">IQI", data)
        return cls(file_id, offset, size)

class WiscKeyEngine:
    """
    演示 WiscKey 式键值分离与尾部扫描 GC（RocksDB BlobDB / TiKV Titan 借鉴了键值分离，GC 做法不同）。
    - lsm_index: 模拟底层仅存储 Key -> ValuePointer 的紧凑型 LSM 树
    - vlog_segments: 模拟只追加的 Value 日志文件集合
    """
    def __init__(self, blob_threshold_bytes: int = 1024):
        self.threshold = blob_threshold_bytes
        self.lsm_index: dict[bytes, tuple[str, bytes]] = {}  # key -> ('INLINE'|'BLOB', payload)
        self.vlog_segments: dict[int, bytearray] = {1: bytearray()}
        self.active_file_id = 1

    def put(self, key: bytes, value: bytes):
        # 1. 小 Value 直接内联在 LSM 树中（避免点查多一次磁盘寻道，兼顾范围扫描局部性）
        if len(value) < self.threshold:
            self.lsm_index[key] = ("INLINE", value)
            return

        # 2. 大 Value 追加写入 vLog，LSM 树仅保存 16 字节指针，压实期间零重写开销
        buf = self.vlog_segments[self.active_file_id]
        offset = len(buf)
        # 记录格式: [key_len(4B)][val_len(4B)][key][value]（用于 GC 时反向校验有效性）
        record = struct.pack(">II", len(key), len(value)) + key + value
        buf.extend(record)

        ptr = ValuePointer(self.active_file_id, offset, len(record))
        self.lsm_index[key] = ("BLOB", ptr.encode())

    def get(self, key: bytes) -> Optional[bytes]:
        entry = self.lsm_index.get(key)
        if entry is None:
            return None
        tag, payload = entry
        if tag == "INLINE":
            return payload

        # 指针跳转：一次额外随机读（在现代 NVMe SSD 并发随机读下代价极低）
        ptr = ValuePointer.decode(payload)
        raw = self.vlog_segments[ptr.file_id][ptr.offset : ptr.offset + ptr.size]
        k_len, v_len = struct.unpack(">II", raw[:8])
        return bytes(raw[8 + k_len : 8 + k_len + v_len])

    def garbage_collect_segment(self, target_file_id: int):
        """
        回收旧 vLog 段：顺序扫描记录，回查 LSM 树判断指针是否仍指向当前位置。
        """
        raw_seg = self.vlog_segments.get(target_file_id)
        if not raw_seg:
            return 0

        # 回收的正是活跃段时先切到新段，否则有效记录会被追加回正在扫描的这一段
        if target_file_id == self.active_file_id:
            self.active_file_id += 1
            self.vlog_segments[self.active_file_id] = bytearray()

        cursor = 0
        reclaimed_bytes = 0
        while cursor < len(raw_seg):
            k_len, v_len = struct.unpack(">II", raw_seg[cursor : cursor + 8])
            rec_size = 8 + k_len + v_len
            key = bytes(raw_seg[cursor + 8 : cursor + 8 + k_len])
            val = bytes(raw_seg[cursor + 8 + k_len : cursor + rec_size])

            # 回查 LSM 树确认该记录是否依然是最新有效版本
            current = self.lsm_index.get(key)
            if current and current[0] == "BLOB":
                cur_ptr = ValuePointer.decode(current[1])
                if cur_ptr.file_id == target_file_id and cur_ptr.offset == cursor:
                    # 仍然有效：重写到当前活跃 vLog 头部并更新 LSM 指针
                    self.put(key, val)
                else:
                    reclaimed_bytes += rec_size
            else:
                reclaimed_bytes += rec_size

            cursor += rec_size

        del self.vlog_segments[target_file_id]
        return reclaimed_bytes
```

> **工程权衡反思**（WiscKey 的短板）：
> 键值分离并非没有代价。在传统 LSM 树里，Key 和 Value 物理上紧挨在同一个 SSTable 数据块里，执行 `SCAN` 范围查询时是一次连续的顺序盘读取；而在 WiscKey 中，范围扫描每扫到一个 Key 都要去 `vLog` 里做一次随机偏移量读取（失去了**值局部性**），必须依赖 NVMe SSD 的高并发队列深度（Queue Depth）并行预取才能弥补。因此，键值分离一般只用于超过阈值的大 Value：RocksDB BlobDB 用 `min_blob_size` 设阈值（默认 0，即开启后全部分离，需要自己调大），TiKV Titan 的 `min-blob-size` 默认 32KiB（v7.6.0 之前是 1KiB），低于阈值的小 Value 依然内联在 SSTable 中。

## 打破 RUM 边界的融合架构二：给 B 树装上写缓冲区（Bε-Tree）

WiscKey 是“在 LSM 树的基础上改进读写”，而另一条路径则是“在 B 树的基础上吸收顺序写优势”——代表结构是 **Bε-Tree**（B-epsilon Tree）（原书第 3 章提到的分形树，也就是 TokuDB 用的结构，就属于这一类；Percona Server 8.0 自 2022 年起已不再支持 TokuDB，研究型文件系统 BetrFS 也基于它，VMware vSAN 8 内部的 SplinterDB 用的是它的变体）。

### 传统 B 树为什么随机写慢？
在传统 B 树中，每次插入一条记录都必须**立刻沿着树高从根节点一路向下找到目标叶子页，把整个 16KB 叶子页读入内存、修改后再刷回磁盘**。当数据量远超内存时，随机插入的每条记录都会触发一次随机磁盘 I/O（写放大高达 `O(B/R)`）。

### Bε-Tree 的核心改造：每个内部节点自带“消息缓冲区”
Bε-Tree 保留了 B 树的有序树形结构（点查依然只需沿单条路径向下，无需像 LSM 树那样排查多个重叠的 SSTable），但巧妙地调整了**内部节点**（Internal Node）的空间分配（参数 ε ∈ (0, 1)）：

* 每个大小同样为 B 的内部节点（这一节沿用 Bender 等人的记法，B 按一个节点能放下的记录条数计，不是前文的页字节数），只拿出一小部分空间（`B^ε` 个槽位）存放路由键（Pivot Keys）和子节点指针；
* 剩下的绝大部分空间（`B - B^ε`），被改造成了一个**只追加的消息缓冲区**（Message Buffer）！

当一条写入、更新或删除操作到达时：
1. **批量缓冲**（Batching）：操作被封装成一条消息（例如 `INSERT(k=42, v=...)` 或 `DELETE(k=99)`），**直接追加进根节点的缓冲区就立刻返回成功**，根本不向下穿透到叶子节点！
2. **懒惰下推**（Lazy Flushing）：只有当某个内部节点的缓冲区写满时，引擎才把缓冲区里的消息按子节点路由区间分组，**整批向下刷入**子节点的缓冲区中；直到最底层的叶子节点缓冲区满时，才一次性把几十上百条积攒的修改合并应用到叶子页上。

```text
传统 B 树（单条记录立刻穿透至叶子页）：
  Write(k=42) ──> [Root] ──> [Internal] ──> [Leaf Page: 立刻随机读改写 16KB!]

Bε-Tree（消息在内部节点逐层积攒，满批后顺序下推）：
  Write(k=42) ──> [Root: Pivots | Buffer: (+42, ...)]  <-- 追加进缓冲区即返回！
                                    │ (缓冲区满时批量下推)
                                    ▼
                        [Internal: Pivots | Buffer: (+42, +18, -7...)]
                                                 │ (整批刷新叶子页，摊薄 I/O)
                                                 ▼
                                         [Leaf Page: 批量合并更新]
```

### Bε-Tree 的渐近复杂度优势
在数学上，Bε-Tree 把随机插入的平摊 I/O 复杂度从传统 B 树的 `O(log_B N)` 降低到了：

`O(log_B N / (ε·B^(1-ε)))`

当取 ε = 1/2、一个节点约放 B = 1024 条记录（比如 64KB 节点、每条约 64 字节）时，单次写入摊销的磁盘 I/O 成本**约为传统 B 树的 1/16**（`ε·B^(1-ε) = 16`）；实际系统把节点做到 MB 级，插入还能快得更多（接近 LSM 树的写入吞吐）。与此同时，查询操作只需要沿着单条树路径向下收集沿途缓冲区里的相关消息并合并叶子页记录，**点查与范围扫描的 I/O 次数与 B 树同阶**（ε = 1/2 时最多约两倍），也不必像 LSM 树那样逐个排查多个 SSTable；不过批量下推同样要占用后台 I/O。

*(注：MongoDB 默认存储引擎 **WiredTiger** 的底层 B-Tree 在内存这一层用了相近的思路——它在内存中的 B-Tree 节点上维护了无锁的追加修改列表，后台线程定期将内存修改列表批量对账合并并写时复制刷盘，从而在保持 B 树读性能的同时大幅改善了写入吞吐。不过它要先把页读进缓存才能修改，并不像 Bε 树那样免去读取叶子页。)*

## 现代存储引擎选型全景对比

把经典引擎与现代融合引擎放在一起，我们可以清晰地看到 DDIA 第 3 章之后存储引擎的演化收敛图谱：

| 存储引擎 / 代表系统 | 核心数据结构 | 关键优化手段 | 最佳适用负载 | 典型代价 / 避坑点 |
| :--- | :--- | :--- | :--- | :--- |
| **传统 B-Tree**<br>（MySQL InnoDB） | 就地更新 B+Tree + WAL | 缓冲池、自适应哈希索引、Doublewrite | 读多写少、复杂事务、点查与范围扫描均衡 | 大表随机插入引发页分裂与高写放大；全表压缩率较低 |
| **标准 Leveled LSM**<br>（RocksDB / Pebble） | MemTable + 分层 SSTable | 布隆过滤器、前缀压缩、多线程后台压实 | 写密集型负载（时序、日志、KV 存储）、高空间利用率要求 | 大 Value 场景下压实写放大严重；后台压实抢占 I/O 引发 P99 毛刺 |
| **键值分离 LSM**<br>（RocksDB BlobDB / TiKV Titan） | 紧凑 LSM 索引 + 追加 vLog | Key 与大 Value 分离存储、随压实进行的 blob 文件 GC | **大 Value（>1KB）且高并发写入**的对象元数据、文档存储 | 失去值局部性，大范围 `SCAN` 需并发随机读；blob 文件 GC 占用额外 I/O |
| **写优化 B 树**<br>（Bε-Tree） | 带消息缓冲区的 B-Tree | 内部节点消息批处理下推 | 既要求高并发随机写入、又要求稳定低延迟点查的混合负载 | 节点结构与崩溃恢复实现复杂度极高；读取需合并沿途缓冲区消息 |
| **现代列式分析存储**<br>（Parquet / DuckDB / ClickHouse MergeTree） | 列存块 + 稀疏主键索引 | 字典/游程压缩、Min/Max 统计裁剪、SIMD 向量化 | 海量数据聚合分析（OLAP）、只追加批量写入 | 单行原地更新与删除代价极高（需依赖 Merge-on-Read 删除标记） |

## 小结

重温 DDIA 第 3 章并顺着工业界前沿往下走，我们能得到三条极具指导意义的存储系统设计启示：

1. **没有免费的午餐，只有精准的代价转移**：RUM 猜想指出了读放大、写放大与空间放大之间此消彼长的关系。任何宣称“读写全能”的新引擎，本质上都是在利用**工作负载的特定倾斜**（例如只有少量 Key 热点更新、或者 Value 远大于 Key、或者硬件从 HDD 变成了高并发 NVMe SSD）来重新分配三者的权重；
2. **数据结构的融合远大于门派之争**：今天最优秀的生产级引擎早已不再是纯粹的教科书 B 树或 LSM 树——RocksDB 通过 BlobDB 借用了堆文件的键值分离，WiredTiger 通过内存修改链借用了 LSM 的追加缓冲，而 ClickHouse 的 MergeTree 则把 LSM 的后台合并思想搬进了列式分析存储；
3. **调优的本质是匹配物理特征**：理解了等比数列压实空间公式与键值分离阈值，我们在生产环境配置 RocksDB 或 InnoDB 时，就不再是盲目抄写参数模板，而是能根据业务的平均 Key/Value 字节比、读写比例和磁盘冗余预算做出精确的定量决策。

## 术语表

| 英文 | 中文 | 含义 |
| :--- | :--- | :--- |
| RUM conjecture | RUM 猜想 | 存储结构无法同时将读放大（R）、更新放大（U）和空间/内存放大（M）降至最低的权衡猜想 |
| read / space amplification | 读放大 / 空间放大 | 实际读取磁盘字节与逻辑返回字节之比 / 实际磁盘占用与逻辑有效数据之比 |
| key-value separation | 键值分离 | 将较小的 Key 留在 LSM 树中排序索引，将较大的 Value 独立追加到 vLog 以消除压实重写 |
| vLog (value log) | 值日志 | WiscKey 架构中专门用于顺序追加存储大 Value 的日志文件 |
| Bε-Tree | Bε 树 | 在 B 树内部节点划分消息缓冲区以批量缓冲写入、懒惰下推的写优化树结构 |
| message buffer | 消息缓冲区 | Bε 树内部节点中用于暂存插入、更新和删除操作以摊薄磁盘随机 I/O 的区域 |
| blob threshold | 大对象分离阈值 | 存储引擎决定将 Value 内联在索引中还是剥离到独立日志文件的字节大小临界值 |
