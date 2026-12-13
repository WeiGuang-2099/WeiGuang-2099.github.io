---
title: "DDIA Reading Notes 15 (Extra): Compute-storage separation and the lakehouse—revisiting the architectural boundaries of Chapters 3 and 10"
description: "Revisiting the architectural boundaries of DDIA Chapters 3, 4, and 10 in the cloud era: when cheap, high-throughput object storage (S3) replaces local disks, how modern data systems move from the shared-nothing architecture to compute-storage separation; how Apache Iceberg and Delta Lake implement ACID snapshot isolation on immutable files, and how Iceberg achieves hidden partitioning and partition evolution; and how DuckDB / DataFusion are driving a revival of single-machine vectorized compute engines."
sourceHash: "57f11583d7b619d2"
---

When the first edition of *Designing Data-Intensive Applications* (DDIA) was published in 2017, the book's treatment of distributed data explicitly focused on the **shared-nothing architecture** (the book says it chose to cover this architecture not because it is best for every scenario, but because it requires the most care from application developers): each server node tightly binds its own CPU, memory, and local disks (HDD/SSD) together, and data is stored in shards on each node's local disks. In Chapter 10's discussion of MapReduce, the scheduler tries to place tasks on the machines that hold the input data (the familiar "move the computation to the data" idea); however, the book also notes in a footnote that object storage usually keeps storage and compute separate, and that if network bandwidth is a bottleneck, reading from a local disk has a performance advantage, but if erasure coding is used, that advantage is lost.

The shared-nothing architecture also shaped the two analytical architectures of the first edition ([the third post](/en/posts/ddia-03/) and [the tenth post](/en/posts/ddia-10/)), which were already converging when the book was written:

1. **Enterprise data warehouses** (MPP architecture): examples include Teradata, Greenplum, and Vertica. They use column-oriented storage and star/snowflake schemas, support full SQL and ACID transactions, and answer analytical queries extremely fast; but compute nodes are tightly coupled to local storage, so scaling storage means buying expensive compute nodes along with it, and they can only handle highly structured, cleaned data.

2. **Hadoop data lakes** (HDFS + MapReduce/Spark): raw files in any format (CSV, JSON, Parquet) are dumped directly into HDFS. Storage is cheap, and the setup suits large-scale batch processing; but transactions and row-level updates were long a weakness (only from Hive 0.14 on could you UPDATE and DELETE on ACID tables, and those tables supported only ORC and required bucketing), and schema-on-read, used poorly, easily turns a data lake into a "data swamp" (a common industry criticism; the book's assessment of schema-on-read leans positive).

Over the past decade, public cloud infrastructure has undergone a profound restructuring: **high-speed data center networks** (100GbE/400GbE) and **low-cost, high-throughput object storage** (such as AWS S3, GCS, and OSS) have completely rewritten the hardware cost-performance curve. When reading object storage across racks is no longer an absolute bandwidth bottleneck, the tight coupling of compute and storage shifts from a "performance optimization" to an "elasticity straitjacket."

This extra note is devoted to revisiting the architectural boundaries of DDIA Chapters 3, 4, and 10, and to taking apart exactly how **compute-storage separation** and the **lakehouse** move the storage engine primitives of Chapter 3 onto object storage.

## Why is "move the computation to the data" no longer the first choice in the cloud?

When DDIA Chapter 10 introduces HDFS and MapReduce, it discusses a design principle: **putting the computation near the data**, that is, sending the computation to the machines where the data lives, to avoid shipping massive amounts of data over the network. This principle made a lot of sense in the physical machine rooms of the 2000s: back then, network bandwidth between racks and at the aggregation layer was heavily oversubscribed, and when hundreds or thousands of machines read across the network at the same time, the switches could not keep up.

But in modern cloud data centers, three physical metrics have reversed:

| Dimension | 2010s on-premises machine room (HDFS / traditional MPP) | 2020s cloud-native architecture (S3 + elastic compute) | Architectural impact |
| :--- | :--- | :--- | :--- |
| **Network vs. disk bandwidth** | Inter-rack bandwidth oversubscribed; reading across racks is expensive | 100GbE–400GbE NICs; a single instance can pull several GB/s from S3 | The throughput gap between reading remote object storage and reading local disks has shrunk dramatically |
| **Peak/valley elasticity** | Compute and storage bound together; batch jobs at night leave capacity idle | Compute nodes spun up and torn down on demand, by the second; object storage billed by the byte | Reads and writes fully decoupled: multiple heterogeneous engines can read the same S3 data directly at the same time |
| **Change in storage semantics** | Filesystems (an MPP node's local filesystem supports random reads and writes; HDFS files are written once and can only be appended to, but directory renames are atomic) | Object storage such as S3 general-purpose buckets (objects can only be written whole, while reads can fetch byte ranges; there are no real directories) | **No in-place file modification, and no atomic rename of an entire directory** |

The last change—**the immutability of object storage and the absence of atomic directory operations**—is at the heart of all these problems. On HDFS, a Spark job writes its results into a `_temporary` directory under the target directory, then uses `rename` to move them into place on commit; a single directory `rename` on HDFS is an O(1) atomic operation. But on S3, a directory is just an illusion created by object key prefixes, and `rename` is actually a copy-then-delete of each object, which is both slow and non-atomic.

To achieve data-warehouse-grade **snapshot isolation**, **time travel**, and **row-level updates/deletes** directly on cheap object storage, you can no longer rely on filesystem directory operations. Instead, you must move two things onto object storage: the idea of immutable segment files plus background merging from the storage engines in [the third post](/en/posts/ddia-03/), and the MVCC snapshot mechanism from [the seventh post](/en/posts/ddia-07/). This is the fundamental reason **open table formats** (Apache Iceberg, Delta Lake, Apache Hudi) came into being.

## The core of the lakehouse: how do you implement MVCC transactions on immutable object storage?

If you think of the Parquet files in a data lake as the immutable **SSTable segment files** of Chapter 3, then Iceberg plays the role of a **manifest** recording "which SSTables are currently valid and which have been merged away," plus a single atomic pointer switch; Delta Lake writes the same information as an append-only transaction log, where each commit atomically creates the next numbered log file.

### Apache Iceberg's three-level metadata tree and optimistic concurrency control (OCC)

In a traditional Hive table, the list of a table's partitions lives in the centralized Hive Metastore relational database, while the specific files are discovered by an expensive `LIST` directory scan on S3 at query time (`O(number of partitions)` network requests, which can easily take several minutes with hundreds of thousands of partitions).

Iceberg abandons directory-based file discovery entirely and instead maintains a **fully immutable metadata snapshot tree**:

1. **Catalog** (the pointer layer): stores only the path of a table's current latest `metadata.json` file (a tiny string pointer that supports atomic compare-and-swap updates).
2. **Metadata file** (`metadata.json`): records the table's schema definition, partition spec, the list of all historical **snapshots**, and the current snapshot ID.
3. **Manifest list**: corresponds to a snapshot at a particular point in time, listing all the manifest files that snapshot contains, and recording, for each manifest, statistics on the range of partitions it covers (used for the first level of partition pruning).
4. **Manifest file**: lists the paths of the actual data files (Parquet / ORC), along with **min/max values and null counts for every column inside each data file** (min/max statistics).

#### A walkthrough of an atomic commit under concurrent writes

Suppose compute engine A (streaming writes) and compute engine B (background compaction merging small files) commit changes to the same Iceberg table at the same time (the following is a simplified sketch: the manifest and manifest list are written in one step, and the full table metadata and conflict checks are omitted):

```python
from uuid import uuid4

class IcebergCatalogCommitter:
    def __init__(self, catalog_store, object_store):
        self.catalog = catalog_store      # A catalog that supports atomic commits (e.g. DynamoDB / JDBC; a REST Catalog validates and commits on the server side)
        self.s3 = object_store            # Immutable object storage

    def commit_new_snapshot(self, table_name: str, new_data_files: list[str], max_retries: int = 5):
        for attempt in range(max_retries):
            # 1. Read the table's current latest metadata pointer (base metadata)
            current_meta_location = self.catalog.get_location(table_name)
            base_meta = self.s3.read_json(current_meta_location)

            # 2. Write a brand-new immutable manifest and a new metadata.json to object storage
            #    Note: at this point we are only writing new objects, which are completely invisible to other concurrent read transactions!
            #    Sketch: in reality you first write a manifest for the new data files, then a manifest list containing the old and new manifests; here the two are combined into one step
            new_manifest_loc = self.s3.write_manifest(base_meta.current_snapshot, new_data_files)
            new_snapshot_id = uuid4().int & ((1 << 63) - 1)  # Iceberg snapshot IDs are generated randomly
            # The file name carries the metadata version number (taken from the current metadata file name) and a random UUID, so concurrent writers do not overwrite each other
            new_meta_location = f"s3://warehouse/{table_name}/metadata/{base_meta.version + 1:05d}-{uuid4()}.metadata.json"
            # Sketch: the new metadata.json is actually a full copy of the old table metadata plus the new snapshot (the schema, partition spec, and historical snapshots must all be carried over)
            self.s3.write_json(new_meta_location, {
                "snapshot_id": new_snapshot_id,
                "parent_snapshot_id": base_meta.current_snapshot_id,
                "manifest_list": new_manifest_loc
            })

            # 3. The critical step: switch the pointer via an atomic CAS operation on the underlying catalog
            #    As long as current_meta_location hasn't been changed by anyone else, the commit takes effect atomically, in an instant!
            success = self.catalog.compare_and_swap(
                table=table_name,
                expected_location=current_meta_location,
                new_location=new_meta_location
            )
            if success:
                return new_snapshot_id

            # 4. Conflict (someone else updated the pointer first): re-read the latest metadata and check this operation's preconditions
            #    (for example, compaction requires that the files it rewrote are still in the table); give up if they no longer hold, retry if they do (a real implementation reuses the manifests it has already written);
            #    clean up files only when the commit has definitely failed; when the outcome is unknown, delete nothing
            self.s3.delete_if_orphan(new_meta_location)

        raise RuntimeError("Failed to commit Iceberg snapshot after max retries")
```

> **Deep echoes of DDIA Chapters 3 and 7**:
> * **Snapshot isolation for free**: at the moment it starts, any long-running query only needs to read the then-current `current_meta_location` to get a `snapshot_id`, and for the entire query it always sees that same immutable metadata tree. Even if compaction is running frantically in the background or new data is being written, reads and writes never block and never take locks.
> * **Time travel**: because, until snapshot expiration (Expire Snapshots), old snapshots remain in the snapshot list of the current `metadata.json`, and the data files they reference remain on S3, a query only needs to specify `FOR SYSTEM_TIME AS OF '2026-10-25 08:00:00'` and the engine can find the snapshot from that time in the snapshot log, achieving data rollback and auditing at very low cost (the old files just occupy storage for a while longer).

### Row-level updates and deletes: copy-on-write vs. merge-on-read

In an immutable Parquet file, how do you execute a `DELETE FROM orders WHERE order_id = 42` or an `UPDATE` statement? Lakehouse table formats directly reproduce the classic trade-off of Chapter 3 between B-trees (changing a little still rewrites a whole page) and LSM-trees (append writes, merge in the background), splitting into two strategies:

1. **Copy-on-write** (CoW):
   * **How it works**: find the whole Parquet file containing `order_id = 42` (say 256MB), read the entire file into memory, filter out or modify that row, write out a brand-new 256MB Parquet file, and replace the old file with the new one in the new snapshot.
   * **Trade-off**: zero extra cost at query time (very low read amplification), but even changing a single row rewrites the entire large file, so **write amplification is extremely high**. Suited to read-heavy, write-light, batch-update scenarios.
2. **Merge-on-read** (MoR):
   * **How it works**: do not rewrite the original Parquet data file at all. Instead, like an LSM-tree **tombstone**, append an extremely small **delete file** (recording either the file path plus row offsets of the deleted rows, as a `Position Delete`, or the deleted primary keys, as an `Equality Delete`). When the query engine reads the data file, it also loads the corresponding delete file and filters out the deleted rows in memory; a background compaction task periodically merges and cleans up.
   * **Trade-off**: streaming real-time updates/deletes (CDC sync) have extremely low latency and minimal write amplification, at the cost of an anti-join filter at query time, which **slightly increases read amplification**—exactly the same trade-off as between LSM-trees and B-trees in Chapter 3.

### Hidden partitioning and partition evolution

One of the biggest pain points of traditional Hive tables is **physical directories bound to partition logic**. If a table was originally partitioned by `event_date`, a SQL query must explicitly add `WHERE event_date = '2026-10-25'` to trigger partition pruning; if you only write `WHERE event_ts >= '2026-10-25 00:00:00'`, Hive will stupidly scan the whole table! Worse, if business volume explodes six months later and you want to change from daily to hourly partitioning, you must create a new table and rewrite and migrate all the historical data.

Iceberg introduces **hidden partitioning** and **partition evolution**:

* The table metadata records the transform function (for example `days(event_ts)`), and when the query engine parses `WHERE event_ts >= ...`, it automatically derives the corresponding partition values and prunes accordingly; business SQL never needs to know about physical partition columns.
* When you need to upgrade from daily to hourly partitioning, you only update the partition rule version in `metadata.json`. **Old data stays in the old partition files organized by day, while newly written data is automatically organized by hour**, and when building the execution plan, the query engine prunes each manifest file separately, according to the partition spec that manifest uses. This is the same principle as in [the fourth post](/en/posts/ddia-04/): rewriting data into a new schema is expensive on large datasets, and most databases try to avoid it.

## A comeback on the compute side: the return of single-machine vectorized engines and the COST principle

Compute-storage separation has not only reshaped the storage layer; it has also set off a quiet revolution in the compute layer.

In the introduction to Part II of DDIA, in the summary of Chapter 8, and in Chapter 10's discussion of graph processing, Martin Kleppmann cites a classic paper: *Scalability! But at What COST?* by Frank McSherry and others (COST: Configuration that Outperforms a Single Thread, i.e. **how many CPU cores a distributed system needs at minimum to beat a single-threaded program on one machine**). The paper points out that many graph processing systems of the time needed more than a hundred CPU cores to beat a well-written single-threaded program on a 2014 laptop, and some could not beat it no matter how many cores were added; the causes include implementation overheads such as serialization, networking, and garbage collection.

In the past few years, as a single cloud server easily comes with 128 CPU cores and 1TB of memory, and object storage can be read directly at high bandwidth by any node, **a new generation of embedded/single-machine analytical engines** (typified by DuckDB, Apache DataFusion, and Polars) has risen across the board. They push the **column-oriented storage** and **vectorized processing** mentioned in [the third post](/en/posts/ddia-03/) to the extreme.

### Why can't the Volcano model feed a modern CPU?

Traditional row-oriented databases (such as PostgreSQL and MySQL) use the classic **iterator/Volcano model** (tuple-at-a-time): each operator (scan, filter, aggregate) implements a `next()` method, and each call pulls **one row** (tuple) from upstream.

On a modern CPU, the Volcano model has three performance killers:

* **Virtual function call overhead**: to process a billion rows, each operator executes a billion virtual function jumps, and the CPU branch predictor frequently mispredicts.
* **Terrible cache locality**: a row contains dozens of columns, and fetching one row at a time stuffs unneeded columns into the CPU L1/L2 cache, crowding out precious cache lines.
* **SIMD instructions never fire**: modern CPU instruction sets (AVX2 / AVX-512 / ARM NEON) support single instruction, multiple data (one CPU instruction adds or compares 8 or 16 integers at once), and row-by-row processing cannot exploit this hardware parallelism at all.

### How vectorized execution works

Modern analytical engines such as DuckDB use a **vectorized execution model** (vector-at-a-time): operators pass not one row at a time, but a fixed-size **data chunk** (DataChunk, usually 2048 rows), and each column within the chunk is a contiguous array of a single type (a `Vector`).

```python
import numpy as np

# Comparison: Volcano model vs. vectorized execution (simulating SELECT SUM(price) FROM orders WHERE quantity > 5)
BATCH_SIZE = 2048

def vectorized_filter_and_sum(price_column: np.ndarray, qty_column: np.ndarray) -> float:
    total = 0.0
    n = len(price_column)
    # Each iteration processes 2048 contiguous elements; the arrays stay entirely in the CPU's L1/L2 cache
    for start in range(0, n, BATCH_SIZE):
        end = min(start + BATCH_SIZE, n)
        qty_vec = qty_column[start:end]
        price_vec = price_column[start:end]

        # Under the hood this maps directly to the CPU's SIMD vector-compare and masked-accumulate instructions, with no per-row virtual function branches
        selection_mask = qty_vec > 5
        total += np.sum(price_vec[selection_mask])
    return total
```

Furthermore, by using object storage's **HTTP range requests**, DuckDB does not need to download the whole file locally at all when it queries a 10GB Parquet file on S3:

1. First issue a tiny tail range request to read the Parquet footer (metadata);
2. Based on the column offsets and row group statistics (min/max) in the footer, skip the row groups that do not satisfy the `WHERE` condition (**predicate pushdown**);
3. Issue concurrent range requests only for the specific byte ranges of the target columns (**projection pushdown**), stream the data into memory, run the vectorized computation, and release it immediately.

As a result, many small-to-medium analytical tasks that used to require a Spark cluster can now be completed on a single cloud VM with DuckDB; the less data that needs to be read after column pruning and statistics filtering, the greater the single-machine advantage. This also confirms the reminder in the summary of DDIA Chapter 8: problems that can be solved on one machine are usually worth keeping on one machine (see [the eighth post](/en/posts/ddia-08/)).

## A panoramic comparison: traditional warehouses, early data lakes, and the modern lakehouse

Putting the classic architectures of DDIA Chapters 3 and 10 on the same axes as the modern lakehouse makes it clear how the technology has evolved to capture the strengths of both while eliminating their weaknesses:

| Architectural dimension | Traditional MPP data warehouse (2010s) | Early Hadoop data lake (2010s) | Modern lakehouse (2020s) |
| :--- | :--- | :--- | :--- |
| **Storage medium and architecture** | Local disks + shared-nothing | HDFS local disks + semi-coupled compute and storage | Object storage (S3) + full compute-storage separation |
| **Openness and format lock-in** | Proprietary closed formats; external engines cannot read or write directly | Open file formats (Parquet/ORC), but no unified table semantics | Open file formats + open table formats (Iceberg / Delta Lake) |
| **Transactions and concurrency control** | Full ACID transactions (2PL / MVCC) | Essentially no transactions (Hive ACID tables have many restrictions); relies on directory `rename` to overwrite | **MVCC snapshot isolation** based on an immutable metadata tree |
| **Fine-grained updates/deletes** | Standard SQL `UPDATE` / `DELETE` supported | Extremely hard; usually requires rewriting an entire partition directory | Copy-on-write and merge-on-read (delete files) supported |
| **Schema and partition evolution** | Altering table structure is costly; changing the partition key requires reloading data | Schema-on-read; easily degrades into a dirty data swamp | Strong schema validation + **hidden partitioning** |
| **Compute engine ecosystem** | Bound to the single database's built-in query engine | Multiple engines share files on HDFS (MapReduce, Hive, Impala, Spark), but without unified table semantics | **Multiple engines share the same data** (Spark / Flink / Trino / DuckDB) |

## Summary

This note revisits DDIA Chapters 3 and 10 not because the book's underlying principles are outdated—quite the opposite: **changes in hardware boundaries have forced engineers to lift the data structures originally hidden inside single-machine storage engines (SSTables, tombstones, compaction, MVCC snapshots, columnar vectorization) wholesale up to the architectural layer of distributed object storage**:

1. **The storage medium changed, but the underlying primitives did not**: object storage does not support in-place modification, so Iceberg/Delta Lake treat Parquet files as immutable SSTables; Iceberg uses a manifest metadata tree plus an atomic CAS pointer switch, and Delta Lake uses an append-only transaction log, to implement cloud MVCC and time travel;
2. **Data locality shifts from "node-local disks" to "network bandwidth + columnar pruning"**: when data center network bandwidth catches up with disk throughput, compute and storage can scale independently; locality optimization no longer relies only on scheduling computation onto the machines that hold the data, but relies more on **column-oriented storage, partition pruning, row group statistics filtering, and on-demand HTTP range reads**, plus caches local to the compute nodes;
3. **Re-examine the default assumptions of distributed systems**: as DDIA Chapter 1 reminds us, taking a stateful data system from a single node to a distributed setup can introduce a lot of additional complexity. When compute-storage separation lets even a single node directly churn through massive amounts of data in object storage, the revival of single-machine vectorized engines like DuckDB reminds us: **before deciding to distribute computation across multiple machines, first see how far a single modern server with a vectorized execution engine can go**.

## Glossary

| English | Chinese | Meaning |
| :--- | :--- | :--- |
| compute-storage separation | 存算分离 | An architecture where compute nodes are stateless and can scale independently, while persistent data is managed centrally in shared object storage |
| lakehouse | 湖仓一体 | A new data architecture that builds ACID transactions, schema governance, and high-performance analytics directly on cheap, open object storage |
| open table format | 开放表格式 | A specification that defines snapshots, transaction commits, and partition metadata on top of files such as Parquet/ORC (e.g. Iceberg, Delta Lake) |
| hidden partitioning | 隐式分区 | The table format automatically maintains the mapping from fields such as timestamps to physical partitions, so queries can prune without explicitly filtering on partition columns |
| copy-on-write (CoW) | 写时复制 | Updating or deleting records rewrites the entire affected data file; zero read overhead but higher write amplification |
| merge-on-read (MoR) | 读时合并 | Updating or deleting only appends small delta/delete files; queries merge and filter dynamically at read time; fast writes but slightly higher read overhead |
| vectorized execution | 向量化执行 | Query operators pass batches (DataChunk) holding thousands of rows as contiguous per-column arrays, making full use of CPU caches and SIMD instructions |
| predicate / projection pushdown | 谓词下推 / 投影下推 | Pushing filter conditions and required column information down to the storage scan layer, skipping I/O on irrelevant data blocks and columns |
