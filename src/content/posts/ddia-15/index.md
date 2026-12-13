---
title: "DDIA 读书笔记 15（番外）：存算分离与湖仓一体——重审第 3、10 章的架构边界"
description: "重审 DDIA 第 3 章、第 4 章与第 10 章在云计算时代的架构边界：当廉价高吞吐的对象存储（S3）取代本地磁盘后，现代数据系统如何从无共享架构走向存算分离；Apache Iceberg 与 Delta Lake 如何在不可变文件上实现 ACID 快照隔离，Iceberg 又如何做到隐式分区与分区演化；以及 DuckDB / DataFusion 如何推动单机向量化计算引擎的复兴。"
pubDate: 2026-12-16
category: reading-notes
tags: ["ddia", "distributed-systems", "reading-notes"]
---

在《数据密集型应用系统设计》（DDIA）第一版出版的 2017 年，书讲分布式数据时明确关注的是**无共享架构**（Shared-Nothing Architecture）（书里说，挑它来讲不是因为它对所有场景都最好，而是因为它最需要应用开发者小心）：每一台服务器节点把自己的 CPU、内存和本地硬盘（HDD/SSD）死死绑定在一起，数据按分片（Shard）存放在各节点的本地盘上。第 10 章讲 MapReduce 时，调度器会尽量把任务放到存有输入数据的机器上（也就是常说的“移动计算而非移动数据”）；不过书在脚注里也提到，对象存储通常把存储和计算分开，如果网络带宽是瓶颈，从本地盘读会有性能优势，但用了纠删码，这个优势也就没了。

无共享架构同时塑造了第一版中两种分析架构（[第三篇](/posts/ddia-03/)与[第十篇](/posts/ddia-10/)），书写作时两者已经在互相靠拢：

1. **企业数据仓库**（MPP 架构）：如 Teradata、Greenplum、Vertica。它们采用列式存储、星型/雪花模式，支持完整的 SQL 与 ACID 事务，分析查询极快；但计算节点与本地存储强耦合，扩容存储必须连带购买昂贵的计算节点，且只能处理高度结构化的清洗后数据。

2. **Hadoop 数据湖**（HDFS + MapReduce/Spark）：直接把任意格式的原始文件（CSV、JSON、Parquet）倾倒进 HDFS，存储成本低廉，适合大规模批处理；但事务和行级更新长期是短板（Hive 0.14 起才能在 ACID 表上 UPDATE、DELETE，而且只支持 ORC、要求分桶），读时模式用不好也容易让数据湖变成“数据沼泽”（这是业界常见的批评，书对读时模式的评价偏正面）。

过去十年间，公有云基础设施发生了一场深刻的重构：**高速数据中心网络**（100GbE/400GbE）与**低成本、高吞吐对象存储**（如 AWS S3、GCS、OSS）彻底改写了硬件性价比曲线。当跨机架读取对象存储的带宽不再是绝对瓶颈时，计算与存储的强耦合就从“性能优化”变成了“弹性枷锁”。

这一篇番外专门重审 DDIA 第 3、4、10 章的架构边界，拆解**存算分离**（Compute-Storage Separation）与**湖仓一体**（Lakehouse）究竟是如何把第 3 章的存储引擎原语搬到对象存储之上的。

## 为什么“移动计算而非移动数据”在云上不再是首选？

DDIA 第 10 章在介绍 HDFS 和 MapReduce 时，讲到一个设计原则：**让计算靠近数据**（putting the computation near the data），把计算发送到数据所在的机器，避免通过网络传输海量数据。这个原则在 2000 年代的物理机房里很有道理：那时机架之间、汇聚层的网络带宽严重超额订阅，成百上千台机器同时跨网络读数据，交换机扛不住。

但到了现代云数据中心，三项物理指标发生了逆转：

| 维度 | 2010 年代本地机房（HDFS / 传统 MPP） | 2020 年代云原生架构（S3 + 弹性计算） | 架构影响 |
| :--- | :--- | :--- | :--- |
| **网络 vs 磁盘带宽** | 机架间带宽超额订阅，跨机架读数据很贵 | 100GbE~400GbE 网卡，单实例 S3 吞吐可达数 GB/s | 读取远程对象存储与读本地盘的吞吐差距急剧缩小 |
| **波峰波谷弹性** | 算力与存储绑定，夜间批处理闲置浪费 | 计算节点按秒按需拉起/销毁，对象存储按字节计费 | 读写彻底解耦：多个异构引擎可同时直读同一份 S3 数据 |
| **存储语义变化** | 文件系统（MPP 节点的本地文件系统可随机读写；HDFS 文件写一次、只能追加，但目录重命名是原子的） | S3 通用桶这类对象存储（对象只能整体写入，读取可以按字节范围；没有真正的目录） | **无法原地修改文件，也无法原子重命名整个目录** |

最后一个变化——**对象存储的不可变性（Immutability）与缺失原子目录操作**——是所有问题的风暴眼。在 HDFS 上，Spark 作业先把结果写进目标目录下的 `_temporary`，提交时再用 `rename` 挪进目标目录，HDFS 上单次目录 `rename` 是 O(1) 的原子操作；但在 S3 上，目录只是对象键前缀的幻觉，`rename` 实际上是逐个拷贝再删除，既慢又不具备原子性。

要直接在廉价对象存储上实现数据仓库级别的**快照隔离**（Snapshot Isolation）、**时间旅行**（Time Travel）和**行级更新**（Row-level Update/Delete），就不能再依赖文件系统的目录操作，而必须把 [第三篇](/posts/ddia-03/) 存储引擎里不可变段文件加后台合并的思路，和 [第七篇](/posts/ddia-07/) 的 MVCC 快照机制搬到对象存储之上——这就是**开放表格式**（Open Table Formats：Apache Iceberg、Delta Lake、Apache Hudi）诞生的根本原因。

## 湖仓一体的核心：如何在不可变对象存储上实现 MVCC 事务？

如果把数据湖里的 Parquet 文件看作第 3 章里不可变的 **SSTable 段文件**，那么 Iceberg 扮演的角色，就是一份记录“当前哪些 SSTable 有效、哪些已被合并废弃”的 **Manifest**（清单），加上一次原子的指针切换；Delta Lake 则把同样的信息写成只追加的事务日志，每次提交原子地创建下一个编号的日志文件。

### Apache Iceberg 的三层元数据树与乐观并发控制（OCC）

在传统的 Hive 表中，一张表的分区列表存放在中心化的 Hive Metastore 关系数据库里，而具体有哪些文件则靠每次查询时去 S3 上做昂贵的 `LIST` 目录扫描（`O(分区数)` 次网络请求，面对十万级分区动辄耗时数分钟）。

Iceberg 彻底抛弃了基于目录的文件发现机制，转而维护一棵**完全不可变的元数据快照树**：

1. **Catalog**（目录指针层）：仅保存一张表当前最新的 `metadata.json` 文件路径（这是一个极小的字符串指针，支持原子 Compare-And-Swap 更新）。
2. **Metadata File**（`metadata.json`）：记录表的 Schema 定义、分区规范（Partition Spec），以及历史上所有**快照**（Snapshot）的列表和当前快照 ID。
3. **Manifest List**（清单列表文件）：对应某一个特定时间点的快照，列出该快照包含的所有 Manifest 文件，并记录每个 Manifest 覆盖的分区范围统计信息（用于第一层分区裁剪）。
4. **Manifest File**（清单文件）：列出具体的数据文件（Parquet / ORC）路径，以及**每个数据文件内部每一列的最小值、最大值、空值计数**（Min/Max Statistics）。

#### 一次并发写入的原子提交推演

假设计算引擎 A（流式写入）和计算引擎 B（后台压实合并小文件）同时向同一张 Iceberg 表提交变更（下面是简化示意：清单和清单列表合成一步写，省略了完整的表元数据和冲突校验）：

```python
from uuid import uuid4

class IcebergCatalogCommitter:
    def __init__(self, catalog_store, object_store):
        self.catalog = catalog_store      # 支持原子提交的 Catalog（如 DynamoDB / JDBC；REST Catalog 由服务端校验并提交）
        self.s3 = object_store            # 不可变对象存储

    def commit_new_snapshot(self, table_name: str, new_data_files: list[str], max_retries: int = 5):
        for attempt in range(max_retries):
            # 1. 读取当前表的最新元数据指针（Base Metadata）
            current_meta_location = self.catalog.get_location(table_name)
            base_meta = self.s3.read_json(current_meta_location)

            # 2. 在对象存储上写出全新的不可变 Manifest 与新 metadata.json
            #    注意：此时只是写入新对象，对其他并发读事务完全不可见！
            #    示意：实际要先为新数据文件写清单，再写包含新旧清单的清单列表，这里合成一步
            new_manifest_loc = self.s3.write_manifest(base_meta.current_snapshot, new_data_files)
            new_snapshot_id = uuid4().int & ((1 << 63) - 1)  # Iceberg 的快照 ID 是随机生成的
            # 文件名带元数据版本号（取自当前元数据文件名）和随机 UUID，并发写者不会互相覆盖
            new_meta_location = f"s3://warehouse/{table_name}/metadata/{base_meta.version + 1:05d}-{uuid4()}.metadata.json"
            # 示意：新 metadata.json 实际是旧表元数据的完整拷贝 + 新快照（模式、分区规范、历史快照都要带上）
            self.s3.write_json(new_meta_location, {
                "snapshot_id": new_snapshot_id,
                "parent_snapshot_id": base_meta.current_snapshot_id,
                "manifest_list": new_manifest_loc
            })

            # 3. 关键一步：通过底层 Catalog 的原子 CAS 操作切换指针
            #    只要 current_meta_location 没被别人改过，提交瞬间原子生效！
            success = self.catalog.compare_and_swap(
                table=table_name,
                expected_location=current_meta_location,
                new_location=new_meta_location
            )
            if success:
                return new_snapshot_id

            # 4. 冲突（别人抢先更新了指针）：重新读取最新元数据，校验本次操作的前提
            #    （如压实要求被重写的文件仍在表里），不满足就放弃，满足则重试（真实实现会复用已写好的清单）；
            #    只有确定提交失败时才清理文件，提交结果未知时什么都不删
            self.s3.delete_if_orphan(new_meta_location)

        raise RuntimeError("Failed to commit Iceberg snapshot after max retries")
```

> **与 DDIA 第 3、7 章的深度呼应**：
> * **天然快照隔离**（Snapshot Isolation）：任何长查询在启动瞬间只需读取当时的 `current_meta_location` 拿到 `snapshot_id`，整个查询过程中看到的永远是那棵不可变的元数据树。哪怕后台正在疯狂做文件压实（Compaction）或新数据写入，读写完全不阻塞、不加锁。
> * **时间旅行**（Time Travel）：因为快照过期（Expire Snapshots）之前，旧快照一直记在当前 `metadata.json` 的快照列表里，它引用的数据文件也都留在 S3 上，查询只需指定 `FOR SYSTEM_TIME AS OF '2026-10-25 08:00:00'`，引擎就能从快照日志里找到当时的快照，以很低的成本实现数据回滚与审计（只是旧文件要多占一段时间的存储）。

### 行级更新与删除：Copy-on-Write vs Merge-on-Read

在不可变的 Parquet 文件里，如何执行一条 `DELETE FROM orders WHERE order_id = 42` 或 `UPDATE` 语句？湖仓表格式直接复刻了第 3 章里 B 树（改一点也要重写整页）与 LSM 树（追加写入、后台合并）的经典权衡，分化出两种策略：

1. **写时复制**（Copy-on-Write, CoW）：
   * **做法**：找到包含 `order_id = 42` 的整个 Parquet 文件（假设 256MB），把整个文件读进内存，过滤/修改掉这一行，写出一份全新的 256MB Parquet 文件，并在新快照中用新文件替换旧文件。
   * **权衡**：查询读取时零额外开销（读放大极低），但哪怕只改一行也要重写整个大文件，**写放大（Write Amplification）极高**，适合读多写少、批量更新的场景。
2. **读时合并**（Merge-on-Read, MoR）：
   * **做法**：完全不重写原 Parquet 数据文件，而是像 LSM 树的**墓碑**（Tombstone）一样，额外追加一个极小的**删除文件**（Delete File，记录被删行的文件路径 + 行号偏移量 `Position Delete`，或记录被删主键 `Equality Delete`）。查询引擎在读取数据文件时，顺带加载对应的 Delete File 在内存中过滤掉已删除的行，后台再定期运行压实任务合并清理。
   * **权衡**：流式实时更新/删除（CDC 同步）延迟极低、写放大极小，代价是查询时需要做反连接（Anti-Join）过滤，**读放大略有增加**——这与第 3 章 LSM 树和 B 树的 trade-off 如出一辙。

### 隐式分区与分区演化

传统 Hive 表的最大痛点之一是**物理目录绑定分区逻辑**。如果最初按 `event_date` 建表，SQL 查询必须显式加上 `WHERE event_date = '2026-10-25'` 才能触发分区裁剪；如果只写 `WHERE event_ts >= '2026-10-25 00:00:00'`，Hive 就会傻傻地全表扫描！更糟糕的是，半年后业务量暴增，想把按“天”分区改成按“小时”分区，必须新建一张表并把历史数据全量重写迁移。

Iceberg 引入了**隐式分区**（Hidden Partitioning）与**分区演化**（Partition Evolution）：

* 表元数据记录了转换函数（例如 `days(event_ts)`），查询引擎解析到 `WHERE event_ts >= ...` 时，会自动推导出对应的分区值并完成裁剪，业务 SQL 无需感知物理分区列。
* 当需要从按天分区升级为按小时分区时，只需更新 `metadata.json` 中的分区规则版本。**旧数据依然留在按天组织的旧分区文件里，新写入的数据自动按小时组织**，查询引擎在生成执行计划时，按每个清单文件所用的分区规范分别裁剪。这和 [第四篇](/posts/ddia-04/) 讲的道理一样：把数据重写成新的模式，在大数据集上代价很高，大多数数据库会尽量避免。

## 算力侧的逆袭：单机向量化引擎与 COST 原则的回归

存算分离不仅重塑了存储层，也在计算层引发了一场静悄悄的革命。

在 DDIA 第二部分的引言、第 8 章小结和第 10 章讲图处理的地方，Martin Kleppmann 都引用过一篇经典论文——Frank McSherry 等人的 *《Scalability! But at What COST?》*（Configuration that Outperforms a Single Thread，即**一个分布式系统至少需要多少个 CPU 核心，才能跑赢一台单线程单机程序**）。论文指出，当时不少图计算系统要动用上百个 CPU 核，才能跑赢一台 2014 年笔记本上写得好的单线程程序，有的怎么加核都跑不赢，原因包括序列化、网络和垃圾回收等实现上的开销。

过去几年，随着单台云服务器轻松配备 128 核 CPU 和 1TB 内存，加上对象存储可以直接被任意节点高带宽直读，**新一代嵌入式/单机分析引擎**（以 DuckDB、Apache DataFusion、Polars 为代表）全面崛起。它们把 [第三篇](/posts/ddia-03/) 提到的**列式存储**与**向量化处理**（Vectorized Execution）推向了极致。

### 火山模型（Volcano Model）为什么喂不饱现代 CPU？

传统的行式数据库（如 PostgreSQL、MySQL）采用经典的**迭代器/火山模型**（Tuple-at-a-time）：每个算子（Scan、Filter、Aggregate）实现一个 `next()` 方法，每次调用向上游索取**一行**（Tuple）数据。

在现代 CPU 上，火山模型有三大性能杀手：

* **虚函数调用开销**：处理 10 亿行数据，每个算子就要执行 10 亿次虚函数跳转，CPU 分支预测器频繁失误。
* **缓存局部性极差**：一行数据包含几十个列，每次只取一行会把不需要的列也塞进 CPU L1/L2 Cache，挤占宝贵的缓存行（Cache Line）。
* **无法触发 SIMD 指令**：CPU 现代指令集（AVX2 / AVX-512 / ARM NEON）支持单指令多数据流（一条 CPU 指令同时对 8 个或 16 个整数做加法或比较），逐行处理完全无法利用硬件并行能力。

### 向量化执行（Vectorized Execution）的工作原理

以 DuckDB 为代表的现代分析引擎采用**向量化执行模型**（Vector-at-a-time）：算子之间每次传递的不是一行，而是一个固定大小的**数据块**（DataChunk，通常包含 2048 行），且块内每一列都是类型相同的连续数组（`Vector`）。

```python
import numpy as np

# 对比：火山模型 vs 向量化执行（模拟 SELECT SUM(price) FROM orders WHERE quantity > 5）
BATCH_SIZE = 2048

def vectorized_filter_and_sum(price_column: np.ndarray, qty_column: np.ndarray) -> float:
    total = 0.0
    n = len(price_column)
    # 每次循环处理 2048 个连续元素，数组完全驻留在 CPU L1/L2 缓存内
    for start in range(0, n, BATCH_SIZE):
        end = min(start + BATCH_SIZE, n)
        qty_vec = qty_column[start:end]
        price_vec = price_column[start:end]

        # 底层直接映射为 CPU 的 SIMD 向量比较与掩码累加指令，无逐行虚函数分支
        selection_mask = qty_vec > 5
        total += np.sum(price_vec[selection_mask])
    return total
```

此外，结合对象存储的 **HTTP Range Request**（字节范围请求），DuckDB 在查询 S3 上一个 10GB 的 Parquet 文件时，根本不需要把整个文件下载到本地：

1. 先发起一次极小的尾部 Range 请求读取 Parquet Footer（元数据）；
2. 根据 Footer 里的列偏移量和 Row Group 统计信息（Min/Max），跳过不满足 `WHERE` 条件的 Row Group（**谓词下推，Predicate Pushdown**）；
3. 只发起针对目标列（**投影下推，Projection Pushdown**）特定字节区间的并发 Range 请求，流式拉入内存向量化计算后立即释放。

这使得不少过去要动用 Spark 集群的中小规模分析任务，如今在单台云虚拟机上用 DuckDB 就能跑完；列裁剪和统计信息过滤后要读的数据越少，单机的优势越明显。这也印证了 DDIA 第 8 章小结的提醒：能用一台机器解决的问题，通常就值得留在一台机器上（见[第八篇](/posts/ddia-08/)）。

## 全景对比：传统数仓、早期数据湖与现代湖仓一体

把 DDIA 第 3 章、第 10 章的经典架构与现代湖仓一体放在同一张坐标轴下对比，可以清楚地看到技术演进是如何兼顾两者的优势并消除各自短板的：

| 架构维度 | 传统 MPP 数据仓库（2010s） | 早期 Hadoop 数据湖（2010s） | 现代湖仓一体 Lakehouse（2020s） |
| :--- | :--- | :--- | :--- |
| **存储介质与架构** | 本地磁盘 + 无共享（Shared-Nothing） | HDFS 本地盘 + 存算半耦合 | 对象存储（S3）+ 彻底存算分离 |
| **开放性与格式锁定** | 专有封闭格式，外部引擎无法直接读写 | 开放文件格式（Parquet/ORC），但无统一表语义 | 开放文件格式 + 开放表格式（Iceberg / Delta Lake） |
| **事务与并发控制** | 完整 ACID 事务（2PL / MVCC） | 基本没有事务（Hive ACID 表限制很多），依赖目录 `rename` 覆盖 | 基于不可变元数据树的 **MVCC 快照隔离** |
| **细粒度更新/删除** | 支持标准 SQL `UPDATE` / `DELETE` | 极难实现，通常需重写整个分区目录 | 支持 Copy-on-Write 与 Merge-on-Read（Delete Files） |
| **模式与分区演化** | 改表结构代价高，修改分区键需重导数据 | Schema-on-read，易退化为脏数据沼泽 | 强 Schema 校验 + **隐式分区**（Hidden Partitioning）|
| **计算引擎生态** | 绑定单一数据库自带查询引擎 | 多种引擎共用 HDFS 上的文件（MapReduce、Hive、Impala、Spark），但没有统一的表语义 | **多引擎共享同一份数据**（Spark / Flink / Trino / DuckDB） |

## 小结

重审 DDIA 第 3 章与第 10 章，并不是因为书里的底层原理过时了，恰恰相反——**硬件边界的变化，迫使工程师把原本藏在单机存储引擎内部的数据结构（SSTable、墓碑、压实、MVCC 快照、列式向量化）整体提升到了分布式对象存储的架构层**：

1. **存储介质变了，底层原语没变**：对象存储不支持原地修改，于是 Iceberg/Delta Lake 把 Parquet 文件当成不可变的 SSTable，Iceberg 用 Manifest 元数据树加原子 CAS 指针切换、Delta Lake 用只追加的事务日志，实现了云端 MVCC 与时间旅行；
2. **数据局部性从“节点本地盘”转向“网络带宽 + 列式裁剪”**：当数据中心网络带宽追上磁盘吞吐，计算与存储可以分开扩缩；局部性优化不再只靠把计算调度到存数据的机器，更多依靠**列式存储、分区裁剪、Row Group 统计信息过滤和 HTTP Range 按需拉取**，以及计算节点本地的缓存；
3. **重审分布式系统的默认假设**：正如 DDIA 第 1 章提醒的，把有状态的数据系统从单节点改成分布式，可能带来大量额外的复杂性。当存算分离让单机节点也能直接吞吐海量对象存储数据时，DuckDB 这类单机向量化引擎的复兴提醒我们——**在决定把计算分布到多台机器之前，先看看一台配备向量化执行引擎的现代服务器能走多远**。

## 术语表

| 英文 | 中文 | 含义 |
| :--- | :--- | :--- |
| compute-storage separation | 存算分离 | 计算节点无状态且可独立扩缩容，持久化数据统一托管在共享对象存储中的架构 |
| Lakehouse | 湖仓一体 | 在廉价开放对象存储之上直接构建 ACID 事务、模式治理与高性能分析能力的新型数据架构 |
| Open Table Format | 开放表格式 | 在 Parquet/ORC 等文件之上定义快照、事务提交与分区元数据的规范（如 Iceberg、Delta Lake） |
| Hidden Partitioning | 隐式分区 | 表格式自动维护时间戳等字段到物理分区的映射转换，查询无需显式过滤分区列即可裁剪 |
| Copy-on-Write (CoW) | 写时复制 | 更新或删除记录时重写整个受影响的数据文件，读零开销但写放大较高 |
| Merge-on-Read (MoR) | 读时合并 | 更新或删除时仅追加小型增量/删除文件，查询读取时动态合并过滤，写快但略增读开销 |
| vectorized execution | 向量化执行 | 查询算子每次传递包含数千行同列连续数组的批次（DataChunk），充分利用 CPU 缓存与 SIMD 指令 |
| predicate / projection pushdown | 谓词下推 / 投影下推 | 将过滤条件与所需列信息下推到存储扫描层，跳过无关数据块与无关列的 I/O 读取 |