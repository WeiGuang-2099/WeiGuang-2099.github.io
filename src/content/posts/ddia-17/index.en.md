---
title: "DDIA Reading Notes 17 (Extra): Quantitative trade-offs and convergent evolution in storage engines (the RUM conjecture, WiscKey, and Bε-trees)"
description: "A deeper look at the mathematical bounds behind the storage engines of DDIA Chapter 3 and at their latest evolution: using the RUM conjecture (read amplification, update amplification, memory/space amplification) to derive the costs of LSM-trees and B-trees quantitatively; analyzing the space-usage formulas of size-tiered and leveled compaction; and unpacking how the key-value-separated store WiscKey (which inspired BlobDB and Titan) and the buffered Bε-tree break down the traditional divide between the two camps."
sourceHash: "d73358114c773edc"
---

In the [third post](/en/posts/ddia-03/) (Chapter 3), Martin Kleppmann gives a rule of thumb for **log-structured storage engines** (LSM-trees) and **page-oriented storage engines** (B-trees): LSM-trees are usually faster for writes, while B-trees are considered faster for reads. He also touches on core concepts such as **write amplification**, **Bloom filters**, and **size-tiered** versus **leveled compaction**.

But if we keep pressing with three quantitative questions while choosing a storage engine or tuning its internals, the book's qualitative descriptions are no longer enough:

1. **Is there a "perfect storage engine" that can write extremely fast, read extremely fast, and waste almost no disk or memory, all at the same time?**
2. **Why do the operations docs of systems like Cassandra often say size-tiered compaction needs about half the disk free (RocksDB docs also warn that universal compaction temporarily doubles disk usage when it does a full merge), while leveled compaction only needs about 10% headroom?**
3. **How do modern storage engines (such as RocksDB BlobDB, TiKV Titan, and WiredTiger) break out of the either-or choice between LSM-trees and B-trees and absorb each other's strengths?**

This extra note sets out to fill in the quantitative bounds behind Chapter 3 and the evolution of hybrid architectures.

## The "impossible triangle" of storage engines: the RUM conjecture and three kinds of amplification

In 2016, Manos Athanassoulis and others at Harvard's Data Systems Laboratory (DASlab) proposed the famous **RUM conjecture**: the design of any storage access method has to trade off three conflicting cost metrics against one another—you can optimize at most two of them at the same time, and always at the cost of making the third worse:

* **R—read amplification** (RA): the ratio of the bytes read from the storage medium to the bytes of logical data the application actually requested.

  `RA = physical bytes read from disk ÷ logical bytes returned by the query`
* **U—update/write amplification** (WA): the ratio of the physical bytes written to the storage medium to the bytes of logical data written to the database (on SSDs this directly determines flash cell endurance).

  `WA = physical bytes written to disk ÷ logical bytes written by the application`
* **M—memory and space amplification** (SA): the ratio of the total disk space the storage engine occupies (or the memory needed to maintain its metadata) to the total size of the live data actually stored.

  `SA = total physical bytes occupied on disk ÷ total logical bytes of live data`

### Where the two traditional camps sit in RUM space

Suppose the database has N key-value pairs, each record is R bytes, the disk page size is B bytes (usually 4KB–16KB), the size ratio of each compaction merge is T (RocksDB defaults to T = 10), and the total number of levels is `L ≈ log_T N`:

| Storage architecture | Read amplification (RA) | Write amplification (WA) | Space/memory amplification (SA) | Core bottleneck and physical root cause |
| :--- | :--- | :--- | :--- | :--- |
| **Traditional B-tree** (e.g. InnoDB) | **Low**: `O(log_B N)` (tree height usually 3–4 levels, non-leaf nodes resident in memory, point lookup costs only 1 page I/O) | **High**: `O(B/R)` (even changing just 100 bytes requires rewriting the whole 16KB page to disk, plus WAL and doublewrite buffer) | **Medium**: SA ≈ 1.3–2.0 (random inserts cause page splits; average page fill factor about 67%, producing internal fragmentation) | **Random write amplification and intra-page fragmentation**: in-place update forces whole-page rewrites |
| **Size-tiered LSM** (e.g. Cassandra STCS) | **High**: `O(T·log_T N)` (a level has multiple SSTables with overlapping key ranges; worst case each must be checked) | **Low**: `O(log_T N)` (data at each level only needs to participate in one merge to be promoted to the next level) | **Extremely high**: SA ≥ 2.0 (without overwrites, merging the largest level needs room for both the old and the new full copy of the data at once, so about 50% free space must be reserved; with many overwrites, multiple versions of the same keys are scattered across multiple SSTables, up to `O(T)` in the worst case) | **Space amplification and range-read jitter**: segment files in the same level have overlapping key ranges |
| **Leveled LSM** (e.g. RocksDB / LevelDB) | **Medium-low**: `O(log_T N)` (except L0, each level's key ranges are strictly non-overlapping, so at most 1 file per level is checked) | **Medium-high**: `O(T·log_T N)` (when merging `L_i` into `L_(i+1)`, about T times the overlapping data in the next level must be rewritten) | **Extremely low**: SA ≈ 1.11 (90% of data sits in the bottom level `L_max`; space utilization as high as 90%) | **Compaction write amplification**: repeatedly rewriting cold data to keep key ranges non-overlapping |

### Quantitative derivation: why does leveled compaction need only ~11% redundant space, while size-tiered needs 100% redundancy (i.e., 50% of the disk reserved)?

The upper bound behind this piece of engineering common knowledge follows directly from summing a geometric series:

1. **Leveled compaction**:
   Suppose each level grows exponentially, with adjacent levels differing by a factor of T = 10. When the bottom level `L_max` holds 100GB of live data:
   * `L_(max-1)` has a maximum capacity of 10GB;
   * `L_(max-2)` has a maximum capacity of 1GB, and so on.

   Even if all the data in the upper levels are updates to keys already in the bottom level (so the old versions in the bottom level all become "obsolete garbage"), the maximum space overhead of all the obsolete data combined is only:

   `upper bound on redundant space = (10 + 1 + 0.1 + …) / 100 = 1/(T-1) = 1/9 ≈ 11.1%`

   So space amplification is SA ≈ 1.11, and only about 10%–15% free space needs to be reserved for safe operation. This 11% is the space taken by obsolete versions in steady state. As for temporary space during a merge, leveled compaction usually rewrites only one SSTable from the upper level and about T overlapping ones from the lower level, so the space needed is just the size of those dozen or so files, which does not grow with total data size—that is the real reason it does not need half the disk reserved.

2. **Size-tiered compaction**:
   Suppose the bottom level has accumulated T similarly sized huge SSTables (for example 4 files of 25GB each, 100GB total). When a merge of the largest level (a major compaction) is triggered, the engine must read all 100GB, deduplicate and sort, and write out a brand-new 100GB file; **before the merge completes and the old files are atomically deleted, the disk must hold both the 100GB of old files and the 100GB new file at the same time** (200GB total). So instantaneous space amplification reaches SA = 2.0 (not even counting the multiple versions left by overwrites). Once the remaining space cannot hold the output of this merge, the major compaction cannot proceed (Cassandra first narrows the scope of the merge; if there is still not enough room, it reports insufficient space and gives up), and the obsolete data never gets reclaimed.

## Hybrid architecture one: breaking the RUM boundary with key-value-separated storage (WiscKey)

Look at the LSM-tree write amplification formula above, `WA = O(T·log_T N)`, and you will notice a counterintuitive fact: **the bytes an LSM-tree repeatedly moves around during background compaction are proportional to the size of the value, but what compaction actually needs for sorting is only the key**!

Suppose a record's key is a 16-byte order number, and its value is a 4KB JSON document with the order details. During leveled compaction, in order to keep that 16-byte key sorted, the storage engine may, in the worst case, rewrite that 4KB value dozens of times across 5 levels of compaction (the WiscKey paper estimates that LevelDB's worst case can exceed 50x; measured with 1KB values on a 100GB database, it is about 14x)!

The classic 2016 FAST paper **WiscKey** (RocksDB's **BlobDB** and PingCAP's **Titan** for TiKV both borrow its ideas) proposed an extremely clean solution—**key-value separation**:

* **The LSM-tree stores only keys and pointers**: the memtable and SSTables no longer hold the bulky values, only `(Key, <vLog_offset, value_size>)`. Because each index record is only a few dozen bytes, the whole LSM-tree shrinks a hundredfold or more, nearly all of it can stay resident in memory, and compaction write amplification plummets by two orders of magnitude!
* **Values are appended sequentially to a separate vLog** (value log): a large value is appended sequentially to the `vLog` file on disk only when it is first written; through the countless LSM-tree compactions that follow, **the value does not move at all**.

### WiscKey's core code logic and the garbage collection (GC) challenge

Key-value separation drives write amplification down about as far as it can go, but it introduces a new problem: when a key is updated or deleted, the old value in the `vLog` becomes invalid garbage—how is its space reclaimed? WiscKey uses **tail-scanning GC in a circular-queue style**: each time, it reads a batch of records from the oldest end of the `vLog`, the `tail`, and checks the LSM-tree to confirm whether each pointer is still valid; a valid record is appended again at the `head` end and its pointer updated, and an invalid one is simply dropped.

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
    Demonstrates WiscKey-style key-value separation and tail-scanning GC (RocksDB BlobDB / TiKV Titan borrowed key-value separation, but their GC works differently).
    - lsm_index: simulates the compact underlying LSM-tree that stores only Key -> ValuePointer
    - vlog_segments: simulates the set of append-only value log files
    """
    def __init__(self, blob_threshold_bytes: int = 1024):
        self.threshold = blob_threshold_bytes
        self.lsm_index: dict[bytes, tuple[str, bytes]] = {}  # key -> ('INLINE'|'BLOB', payload)
        self.vlog_segments: dict[int, bytearray] = {1: bytearray()}
        self.active_file_id = 1

    def put(self, key: bytes, value: bytes):
        # 1. Small values are inlined directly in the LSM-tree (avoids an extra disk seek on point lookups and preserves locality for range scans)
        if len(value) < self.threshold:
            self.lsm_index[key] = ("INLINE", value)
            return

        # 2. Large values are appended to the vLog and the LSM-tree keeps only a 16-byte pointer: zero rewrite overhead during compaction
        buf = self.vlog_segments[self.active_file_id]
        offset = len(buf)
        # Record format: [key_len(4B)][val_len(4B)][key][value] (used to verify validity in reverse during GC)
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

        # Pointer jump: one extra random read (extremely cheap with concurrent random reads on modern NVMe SSDs)
        ptr = ValuePointer.decode(payload)
        raw = self.vlog_segments[ptr.file_id][ptr.offset : ptr.offset + ptr.size]
        k_len, v_len = struct.unpack(">II", raw[:8])
        return bytes(raw[8 + k_len : 8 + k_len + v_len])

    def garbage_collect_segment(self, target_file_id: int):
        """
        Reclaims an old vLog segment: scans records sequentially and checks the LSM-tree to see whether the pointer still points to the current position.
        """
        raw_seg = self.vlog_segments.get(target_file_id)
        if not raw_seg:
            return 0

        # If reclaiming the active segment, switch to a new one first; otherwise valid records would be appended back into the very segment being scanned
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

            # Check the LSM-tree to confirm whether this record is still the latest valid version
            current = self.lsm_index.get(key)
            if current and current[0] == "BLOB":
                cur_ptr = ValuePointer.decode(current[1])
                if cur_ptr.file_id == target_file_id and cur_ptr.offset == cursor:
                    # Still valid: rewrite it to the head of the currently active vLog and update the LSM pointer
                    self.put(key, val)
                else:
                    reclaimed_bytes += rec_size
            else:
                reclaimed_bytes += rec_size

            cursor += rec_size

        del self.vlog_segments[target_file_id]
        return reclaimed_bytes
```

> **Reflecting on the engineering trade-off** (WiscKey's weak spots):
> Key-value separation is not without cost. In a traditional LSM-tree, key and value physically sit next to each other in the same SSTable data block, so a `SCAN` range query is one continuous sequential disk read; in WiscKey, a range scan must do a random offset read in the `vLog` for every key it encounters (losing **value locality**), and must rely on the high queue depth of NVMe SSDs with parallel prefetching to compensate. This is why key-value separation is generally used only for values above a threshold: RocksDB BlobDB uses `min_blob_size` for the threshold (default 0, meaning everything is separated once it is enabled; you have to raise it yourself), and TiKV Titan's `min-blob-size` defaults to 32KiB (1KiB before v7.6.0); values below the threshold remain inlined in SSTables.

## Hybrid architecture two: breaking the RUM boundary by giving the B-tree a write buffer (Bε-tree)

WiscKey takes the path of "building on the LSM-tree to improve reads and writes"; the other path is "building on the B-tree to absorb the advantage of sequential writes"—and its representative structure is the **Bε-tree** (B-epsilon tree) (the fractal tree mentioned in Chapter 3 of the book, which is the structure TokuDB uses, belongs to this family; Percona Server 8.0 has not supported TokuDB since 2022; the research filesystem BetrFS is also based on the Bε-tree, and SplinterDB inside VMware vSAN 8 uses a variant of it).

### Why are random writes slow in a traditional B-tree?
In a traditional B-tree, each insert must **immediately walk all the way down the tree from the root to the target leaf page, read the whole 16KB leaf page into memory, modify it, and write it back to disk**. When the data size far exceeds memory, every randomly inserted record triggers a random disk I/O (write amplification as high as `O(B/R)`).

### The core change in Bε-trees: every internal node has its own "message buffer"
The Bε-tree keeps the B-tree's ordered tree structure (a point lookup still only needs to follow a single path down, without checking multiple overlapping SSTables as in an LSM-tree), but cleverly adjusts the space allocation of **internal nodes** (parameter ε ∈ (0, 1)):

* Each internal node, which is likewise of size B (this section follows the notation of Bender et al.: here B is the number of records a node can hold, not the page size in bytes used earlier), sets aside only a small portion of its space (`B^ε` slots) for pivot keys and child pointers;
* The rest of the space, the vast majority of it (`B - B^ε`), is turned into an **append-only message buffer**!

When a write, update, or delete arrives:

1. **Batching**: the operation is wrapped into a message (for example `INSERT(k=42, v=...)` or `DELETE(k=99)`), **appended directly to the root node's buffer, and success is returned immediately**—it never travels down to the leaf node at all!
2. **Lazy flushing**: only when an internal node's buffer fills up does the engine group the buffered messages by child routing range and **flush them down in a batch** into the child nodes' buffers; only when a leaf node's buffer at the bottom fills up are the dozens or hundreds of accumulated modifications merged and applied to the leaf page at once.

```text
Traditional B-tree (each single record goes straight through to the leaf page):
  Write(k=42) ──> [Root] ──> [Internal] ──> [Leaf Page: immediate random read-modify-write of 16KB!]

Bε-tree (messages accumulate level by level in internal nodes and are pushed down sequentially in full batches):
  Write(k=42) ──> [Root: Pivots | Buffer: (+42, ...)]  <-- returns as soon as it is appended to the buffer!
                                    │ (pushed down in a batch when the buffer fills)
                                    ▼
                        [Internal: Pivots | Buffer: (+42, +18, -7...)]
                                                 │ (the whole batch is flushed to the leaf page, amortizing I/O)
                                                 ▼
                                         [Leaf Page: batched merge update]
```

### The asymptotic complexity advantage of Bε-trees
Mathematically, the Bε-tree reduces the amortized I/O complexity of random inserts from the traditional B-tree's `O(log_B N)` to:

`O(log_B N / (ε·B^(1-ε)))`

With ε = 1/2 and a node holding about B = 1024 records (say, a 64KB node with records of about 64 bytes each), the amortized disk I/O cost of a single write is **about 1/16 of a traditional B-tree's** (`ε·B^(1-ε) = 16`); real systems make nodes MB-sized, and inserts can get faster still (approaching LSM-tree write throughput). At the same time, a query only needs to walk down a single tree path, collecting the relevant messages from the buffers along the way and merging them with the leaf page's records, so **the I/O count of point lookups and range scans is of the same order as in a B-tree** (at most about 2x when ε = 1/2), and there is no need to check multiple SSTables one by one as in an LSM-tree; batched flushing, however, takes up background I/O too.

*(Note: MongoDB's default storage engine **WiredTiger** uses a similar idea at the in-memory layer of its underlying B-tree—it maintains a lock-free append-only modification list on in-memory B-tree nodes, and background threads periodically reconcile and merge the in-memory modification lists in batches and flush them with copy-on-write, greatly improving write throughput while keeping B-tree read performance. However, it still has to read a page into cache before modifying it, unlike the Bε-tree, which avoids reading the leaf page.)*

## Choosing a modern storage engine: the whole landscape compared

Put the classic engines and the modern hybrid engines side by side, and we get a clear map of how storage engines have evolved and converged since DDIA Chapter 3:

| Storage engine / representative system | Core data structure | Key optimization | Best-fit workload | Typical cost / pitfalls |
| :--- | :--- | :--- | :--- | :--- |
| **Traditional B-tree**<br>(MySQL InnoDB) | In-place-update B+ tree + WAL | Buffer pool, adaptive hash index, doublewrite | Read-heavy, complex transactions, a balance of point lookups and range scans | Random inserts into large tables cause page splits and high write amplification; low whole-table compression ratio |
| **Standard leveled LSM**<br>(RocksDB / Pebble) | Memtable + leveled SSTables | Bloom filters, prefix compression, multithreaded background compaction | Write-intensive workloads (time series, logs, KV stores), high space utilization requirements | Severe compaction write amplification with large values; background compaction steals I/O and causes P99 spikes |
| **Key-value-separated LSM**<br>(RocksDB BlobDB / TiKV Titan) | Compact LSM index + append-only vLog | Separating keys from large values; blob file GC alongside compaction | **Large values (>1KB) with high-concurrency writes**: object metadata, document stores | Loses value locality; a large-range `SCAN` needs concurrent random reads; blob file GC consumes extra I/O |
| **Write-optimized B-tree**<br>(Bε-tree) | B-tree with message buffers | Batched message pushdown in internal nodes | Mixed workloads requiring both high-concurrency random writes and stable low-latency point lookups | Extremely high implementation complexity for node structure and crash recovery; reads must merge buffered messages along the path |
| **Modern column-oriented analytical storage**<br>(Parquet / DuckDB / ClickHouse MergeTree) | Column blocks + sparse primary key index | Dictionary/run-length compression, Min/Max statistics pruning, SIMD vectorization | Aggregate analytics over massive data (OLAP), append-only bulk writes | Single-row in-place updates and deletes are extremely expensive (must rely on merge-on-read delete markers) |

## Summary

Revisiting DDIA Chapter 3 and following it on to the industry's frontier, we arrive at three highly instructive lessons for storage system design:

1. **There is no free lunch, only precise cost shifting**: the RUM conjecture points out that read amplification, write amplification, and space amplification trade off against one another. Any new engine that claims to be "good at both reads and writes" is essentially exploiting **a specific skew in the workload** (for example only a few hot keys being updated, or values being much larger than keys, or hardware changing from HDDs to high-concurrency NVMe SSDs) to redistribute the weights of the three;
2. **The blending of data structures far outweighs the rivalry between camps**: today's best production engines have long since stopped being pure textbook B-trees or LSM-trees—RocksDB borrows heap-file key-value separation through BlobDB, WiredTiger borrows LSM-style append buffering through its in-memory modification chain, and ClickHouse's MergeTree brings the LSM idea of background merging into column-oriented analytical storage;
3. **The essence of tuning is matching physical characteristics**: once we understand the geometric-series formula for compaction space and the key-value separation threshold, we no longer blindly copy parameter templates when configuring RocksDB or InnoDB in production, but make precise quantitative decisions based on the application's average key/value byte ratio, read/write ratio, and disk redundancy budget.

## Glossary

| English | Chinese | Meaning |
| :--- | :--- | :--- |
| RUM conjecture | RUM 猜想 | The conjecture that a storage structure cannot simultaneously minimize read amplification (R), update amplification (U), and space/memory amplification (M) |
| read / space amplification | 读放大 / 空间放大 | The ratio of actual disk bytes read to logical bytes returned / the ratio of actual disk occupancy to logical live data |
| key-value separation | 键值分离 | Keeping the smaller key in the LSM-tree for sorted indexing, and appending the larger value separately to a vLog to eliminate compaction rewrites |
| vLog (value log) | 值日志 | The log file in the WiscKey architecture dedicated to sequentially appending large values |
| Bε-tree | Bε 树 | A write-optimized tree structure that carves a message buffer out of B-tree internal nodes to buffer writes in batches and push them down lazily |
| message buffer | 消息缓冲区 | The region in a Bε-tree internal node for staging inserts, updates, and deletes to amortize random disk I/O |
| blob threshold | 大对象分离阈值 | The byte-size cutoff a storage engine uses to decide whether to inline a value in the index or strip it out to a separate log file |
