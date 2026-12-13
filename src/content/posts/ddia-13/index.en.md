---
title: "DDIA Reading Notes 13 (Extra): The four core threads running through the whole book"
description: "A cross-chapter synthesis of the first edition of Designing Data-Intensive Applications: how the append-only log runs through the whole book, from single-machine storage engines to distributed stream processing; how data locality shapes storage, indexing, partitioning, and joins; how idempotence and end-to-end deduplication tie together network retries and data consistency; and a comparison of transaction isolation levels and distributed consistency models as two orthogonal dimensions."
sourceHash: "6d60c29fb90bb1c3"
---

The previous twelve notes walked through the first edition of *Designing Data-Intensive Applications* (DDIA) in chapter order: the [first](/en/posts/ddia-01/) through [fourth](/en/posts/ddia-04/) posts looked at data systems on a single machine, the [fifth](/en/posts/ddia-05/) through [ninth](/en/posts/ddia-09/) dealt with replication, partitioning, transactions, and consensus across multiple machines, and the [tenth](/en/posts/ddia-10/) through [twelfth](/en/posts/ddia-12/) turned to batch processing, stream processing, and derived data integration.

When reading chapter by chapter, it is easy to treat storage engines, replication logs, partition keys, transaction isolation, and Kafka streams as independent topics. But close the book and look back, and it turns out that Martin Kleppmann keeps reusing the same set of fundamental primitives at different levels of abstraction. This extra note no longer follows the chapter order; instead, it pulls out four core threads that run through the whole book and weaves the concepts scattered across the previous twelve notes into a single web. The English quotations in the text are from the original book; the rest is my own synthesis.

## The four forms of the log and its rise through the levels of abstraction

In DDIA, a **log** has a very plain definition: an ordered sequence of records that can only be appended to and is never modified after being written. One of the most fascinating structural evolutions in the whole book is how this data structure, originally introduced to solve the performance problem of random disk writes on a single machine, rises level by level until it becomes the backbone of an entire distributed data architecture.

### The foundation of persistence and indexing in storage engines (Chapter 3)

The log's first formal appearance in the book is the two-line Bash key-value database at the beginning of [the third post](/en/posts/ddia-03/): every write appends a line to the end of a file. Following this line of thought, the log splits into two roles:

* **As the primary storage structure**: Bitcask stores data as append-only segment files and keeps a hash table in memory mapping each key to its latest offset; **SSTables** and **LSM-trees** further require segments to be sorted by key, relying on continuous background **merging** and **compaction** to clear out overwritten old values and **tombstone** deletion markers.
* **As crash recovery insurance**: LSM-trees keep a separate append-only log on disk, used to rebuild the in-memory memtable after a crash; otherwise the most recent writes would be lost. **B-trees**, which overwrite fixed-size pages in place, also usually append modifications to a **write-ahead log** (WAL) on disk before changing pages; otherwise a power failure halfway through a page split would corrupt the index (copy-on-write B-trees like LMDB do not rely on a WAL).

This layer establishes the log's most fundamental physical advantage: turning random writes into sequential writes, and using immutability to simplify concurrent reads and writes as well as crash recovery.

### The state synchronization channel between leader and followers (Chapter 5)

When data is replicated from one machine to many, the leader's local write sequence naturally evolves into the **replication log** sent to followers. Among the replication log implementations discussed in [the fifth post](/en/posts/ddia-05/), the three recorded by the database itself correspond exactly to three levels of granularity for expressing the log (the fourth, trigger-based replication, moves replication up to the application layer). In essence, they represent a progressive decoupling of abstraction levels:

* **Statement-based replication**: directly forward `INSERT`/`UPDATE` statements, but nondeterministic functions like `NOW()` and `RAND()`, auto-increment or `UPDATE … WHERE` statements that must execute in the same order, or triggers with side effects may cause replicas to diverge.
* **Write-ahead log (WAL) shipping**: send the storage engine's underlying byte-level log to followers unchanged. It is efficient, but it tightly couples replication to the storage engine: if the storage format changes between versions, the leader and followers typically cannot run different versions, and upgrades often require downtime.
* **Logical (row-based) log**: transmit changes as logical records at row granularity (which row was inserted, which row was deleted, what a row was changed to). This frees replication from the coupling to the underlying storage page layout and also makes the database's change stream easier for external systems to read.

### The core of the equivalence between distributed consensus and total order broadcast (Chapter 9)

In single-leader replication, if the leader is designated manually by a human, no consensus is needed. But once you want to automatically elect a new leader after the leader fails, while preventing two nodes from both believing they are the leader, who decides what the next log entry should be? [The ninth post](/en/posts/ddia-09/) raises this question to the level of theory: in an asynchronous, unreliable network, reliably maintaining a log whose order is exactly identical across all nodes—that is, **total order broadcast**—is, in a strict mathematical sense, equivalent to **consensus**.

ZooKeeper's Zab, etcd's Raft, and Multi-Paxos look different on the surface, but in essence each of them gets all nodes to agree on the same append-only log, whose delivery order, once fixed, never changes. As long as all replicas start from the same initial state and execute deterministic state transitions one by one in the **total order** laid out in the log, they are bound to end up in exactly the same state—this is **state machine replication**, the idea at the very core of distributed systems.

### The "data integration bus" across heterogeneous systems (Chapters 11 and 12)

By Part III, the log has broken completely out of the boundaries of any single database product and become a uniform interface connecting multiple heterogeneous systems (OLTP databases, Elasticsearch full-text indexes, Redis caches, data warehouses):

* **Replacing dual writes and XA transactions**: an application writing directly to multiple systems via **dual writes** encounters race conditions and partial failures, while **XA two-phase commit** across heterogeneous systems drags down availability because of coordinator blocking and held locks. A better approach is to choose one **system of record** to establish the total order of writes, then deliver the log to a **log-based message broker** (such as Kafka) via **change data capture** (CDC) or **event sourcing**, letting other systems asynchronously derive their own views as consumers.
* **Supporting evolvable reprocessing**: because a log-based message broker retains historical offsets, a derived system can rewind and replay when something goes wrong; when the business needs a new presentation model, it can consume the same event stream from the beginning and build a new view alongside the old one, achieving "unbundling databases" and gradual architectural evolution.

Put the log's evolution across the book's four stages side by side, and the line of development is very clear:

| Stage | Representative mechanisms and systems | Core problem solved | Key supporting mechanisms | Chapter |
| :--- | :--- | :--- | :--- | :--- |
| **Single-machine storage layer** | WAL, Bitcask, SSTable / LSM-tree | Random disk write bottleneck and crash recovery | Tombstones, background compaction, checksums | Chapter 3 |
| **Node replication layer** | Binlog, logical replication log | Leader-follower state synchronization | Catch-up recovery, replication slots and log positions | Chapter 5 |
| **Distributed consensus layer** | Raft / Paxos / Zab logs, total order broadcast | Failover, split brain prevention, ordering across nodes | Epoch numbers, majority quorums | Chapter 9 |
| **System integration layer** | Kafka partitioned logs, CDC, event sourcing | Data synchronization across heterogeneous systems and view evolution | Consumer offsets, log compaction, idempotent replay | Chapters 11, 12 |

## Data locality—the physical constraint from disk tracks to network topology

Software abstractions always try to create an illusion: whether data sits in the CPU cache, on a local SSD, or in a data center across the ocean, the cost of accessing it is the same. But looking back, many of the performance optimizations and data modeling trade-offs in DDIA can be traced back to the same physical principle—**data locality**: putting data that is frequently read or modified together physically close enough to reduce random disk seeks and cross-node network round trips.

### Data model layer: document nesting vs. relational decomposition (Chapter 2)

When [the second post](/en/posts/ddia-02/) discusses the debate between the relational model and the document model, locality is one of the three arguments in favor of the document model:

* A user's résumé contains basic information, several jobs, and educational background—a typical tree-shaped one-to-many structure. Stored as a single JSON document, all of it sits contiguously on disk, and a single primary-key read retrieves all the data, saving the cost of joins across multiple tables in a relational database.
* But document locality is only advantageous when most of the document is needed at the same time. Once many-to-many references appear, or fields duplicated by denormalization need to be updated frequently, locality becomes a maintenance burden, and the relational model's **normalization** is actually cleaner.

### Storage engine and index layer: clustered indexes, covering indexes, and column-store sorting (Chapter 3)

At the level of on-disk data structures, locality directly determines the number of I/O operations and the CPU cache hit rate:

* **Clustered indexes and covering indexes**: in a B-tree, an ordinary **secondary index** stores only primary key values or references to a **heap file**, so after finding the index entry you still have to jump to the heap file for a random read; a **clustered index** stores the entire row directly in the leaf pages of the primary key index, and a **covering index** redundantly stores frequently queried columns in the secondary index so that queries can return without going back to the table.
* **Column-oriented storage and sort keys**: when an OLAP query scans millions of rows, row-oriented storage drags the irrelevant columns through memory bandwidth as well; **column-oriented storage** stores values of the same column contiguously, and combined with sorting by frequently filtered dimensions, it not only lets **run-length encoding** achieve extremely high compression ratios, but also lets compressed blocks be placed directly into CPU L1/L2 caches for **vectorized processing**.

### Encoding and schema evolution layer: self-describing records vs. external schemas (Chapter 4)

The byte-level encodings in [the fourth post](/en/posts/ddia-04/) also make locality trade-offs:

* JSON and MessagePack encode field names directly into every record, making each record fully self-contained (the strongest per-record locality), at the cost of the field names being repeated over and over, which takes up a lot of space.
* Avro pulls field names and type definitions out into an external **writer's schema**; an **object container file** stores the schema only once in the file header, followed by a pure sequence of binary field values, trading away per-record self-descriptiveness for extreme storage density.

### Distributed partitioning layer: compound primary keys and the local/global secondary index debate (Chapter 6)

Once data is spread across multiple machines, network hops replace disk seeks as the new bottleneck:

* **Compound primary key**: in wide-column stores like Cassandra, setting the primary key to `(user_id, update_timestamp)` makes the first part, `user_id`, determine partition placement (ensuring all of one user's updates land on the same node, achieving node locality), while the second part, `update_timestamp`, determines the sort order within the partition (ensuring sequential disk reads when scanning by time range, achieving disk locality).
* **Secondary indexes torn between read and write locality**: a **document-partitioned index** (local index) only indexes the data in its own partition, so writes only need to update the local node (good write locality), but querying the secondary index requires sending requests to all partitions and merging the results (**scatter/gather**, poor read locality); a **term-partitioned index** (global index) concentrates index entries for the same term in one partition, so reading a particular term only needs to touch a single node (good read locality), but a single document write may need to update indexes on multiple nodes asynchronously or in a distributed fashion (poor write locality).

### Batch and stream processing join layer: pulling state onto the local machine (Chapters 10 and 11)

In compute engines, the essence of a join is bringing data with the same join key to the same machine's memory or local disk:

* In batch processing, a **partitioned hash join** requires both input tables to be partitioned in advance on the same key into the same number of partitions, so that each task only needs to read its corresponding partition locally to complete the join, eliminating the shuffle across the network entirely.
* In stream processing, if a **stream-table join** queried the user database remotely for every click event, it would most likely be slow and could easily overwhelm the database. An alternative is to subscribe to the user table's change stream via CDC and maintain a full copy of the user profiles inside the stream processor (for example, in an embedded local RocksDB), turning a cross-network query into a local state lookup.

| Architectural layer | Means of pursuing locality | What is brought together | Cost / trade-off |
| :--- | :--- | :--- | :--- |
| **Data model** (Chapter 2) | Document model nesting, denormalization | The same entity and its one-to-many child records | Cross-document references are hard; updating redundant data is prone to inconsistency |
| **Storage engine** (Chapter 3) | Clustered indexes, covering indexes, column-store sorting | Primary key and full row, query columns, adjacent values of the same column | Writes must maintain redundant indexes; column stores pay a high cost for random updates |
| **Data encoding** (Chapter 4) | JSON self-description vs. Avro container file header | Record data and field metadata | Self-description is bulky; external schemas require maintaining a schema registry |
| **Distributed partitioning** (Chapter 6) | Compound primary keys, local secondary indexes | Ordered records of the same partition key, indexes within the same partition | Hot key risk; local index queries require scatter/gather |
| **Compute engine** (Chapters 10, 11) | Co-partitioned joins, CDC local state replicas | Records from both sides of a join with the same join key | Requires upstream partitions to match; stream processors must manage local state |

## Idempotence and the end-to-end deduplication chain

[The eighth post](/en/posts/ddia-08/) sets a tone that runs through distributed systems engineering: "In distributed systems, suspicion, pessimism, and paranoia pay off." In an environment where network packets can be lost or delayed, and processes may pause for tens of seconds at any moment because of garbage collection (GC), **timeout and retry** is the most common way to avoid losing data; but once retries are allowed, the same request or message may be delivered multiple times. So if we string together the mechanisms scattered across the chapters, from storage merging at the lowest level to user requests at the highest, they can be linked into an interlocking line of defense made of **idempotence** and deduplication.

### The root of retries: "silence cannot be explained" in asynchronous networks (Chapters 4 and 8)

In an **asynchronous packet network**, when a client sends a request and receives no response, it has no way at all of telling whether the request was lost on the way, the server is still processing it, the server is stuck in a stop-the-world pause, or the response was lost on the way back. The client usually has no choice but to wait until the timeout and then retry. If the server's processing logic is not **idempotent** (running it once has the same effect as running it many times), retries will cause duplicate charges or corrupted state.

### Deterministic recomputation in the storage and batch processing layers (Chapters 3 and 10)

In the underlying infrastructure, idempotence is often achieved through "immutable inputs + pure function transformations":

* **LSM-tree compaction**: when multiple immutable SSTables are merged, the latest version is kept by timestamp or sequence number and old versions are discarded. Even if compaction is interrupted by a crash, restarting and re-merging the same set of input files produces exactly the same result.
* **Batch processing fault tolerance**: MapReduce and Spark/Flink dataflow engines assume that operators have no externally visible side effects and are preferably deterministic. When a task fails or is preempted by a higher-priority task, the framework simply discards the failed task's partial output and reruns it; since the upstream inputs are unchanged and the operator is deterministic, the output of the rerun is exactly the same as that of a single successful run.

### Fencing off zombie nodes: leases and fencing tokens (Chapters 8 and 9)

Idempotence has to guard not only against "the same client sending duplicate requests," but also against "a stale node that thinks it is still alive sending outdated requests." Suppose node A acquires a distributed lock (a **lease**) and then falls into a long **stop-the-world** GC pause; when A wakes up, the lease has long since expired and node B has already acquired the new lock and updated the data, but A has no idea and keeps sending stale write requests to the storage layer.

Having the client check its own lease is useless: clocks are not necessarily synchronized, and even if the clock is accurate, the process could be paused between the check and the actual write. The real defense must be built on the resource side: every time a coordination service (such as ZooKeeper) grants a lock or elects a new leader, it increments a monotonic **fencing token** (for example, `zxid`), and the storage service checks the token number when accepting writes, rejecting outright any request with a token smaller than the one already processed.

### "Effectively-once" in stream processing (Chapter 11)

[The eleventh post](/en/posts/ddia-11/) explained that the book considers **effectively-once** a more accurate term than "exactly once": when a failure leads to retries, records may actually be processed several times, but the final result looks as if each record was processed only once. It stands on two pillars:

* **Atomic commit of internal state and offsets**: the stream processing framework packages the advancement of the input stream's consumer offsets, the updates to the operator's local state, and the messages sent downstream into the same transaction or distributed checkpoint, so that on failure they are all rolled back and redone together.
* **Idempotent writes based on deterministic identifiers**: when results need to be written to an external database, use the message's `(topic, partition, offset)`, which is fixed within the input partition, as a unique primary key or deduplication key. Even if the same segment of the log is replayed, the overwriting writes produce exactly the same result (provided the replay has the same message order, the processing is deterministic, and no other node is concurrently updating the same value).

### The end-to-end argument and a request ID carried through the whole chain (Chapter 12)

In [the twelfth post](/en/posts/ddia-12/), the book puts the last piece of the puzzle in place by citing the classic **end-to-end argument**: duplicate suppression in the underlying network (TCP) only works within a single connection, and database transactions only protect execution inside the database. If a user with a poor signal on the subway clicks "resubmit" after the form submission times out, to the web server and the database these are two completely independent requests; even with the strongest isolation level, serializable, enabled in the database, the money will still be transferred twice.

True correctness must run end to end across the entire chain:

1. The client generates a globally unique **request ID** when initiating the operation;
2. The request is first appended atomically to the event log as a single-object write (single-object writes are atomic in almost all systems);
3. The downstream stream processor deterministically derives the debit instruction for the payer and the credit instruction for the payee from the request ID, and performs **duplicate suppression** by `request_id` when finally updating the account balances.

This way, even if any step along the way crashes and is retried, and even when the transfer spans multiple partitions, the whole transfer is still guaranteed to take effect exactly once, without expensive two-phase commit.

| Defense layer | Duplication / reordering threat faced | Core defense mechanism | Key invariant | Chapter |
| :--- | :--- | :--- | :--- | :--- |
| **Storage and compute layer** | Compaction interruption, task preemption and rerun | Immutable inputs + deterministic recomputation with pure functions | When operators are deterministic, the same input yields the same output | Chapters 3, 10 |
| **Distributed locks and leader-follower** | Node recovering after GC pause, stale leader writes after split brain | Lease + monotonically increasing **fencing token** | Token numbers strictly increase; stale tokens are always rejected | Chapters 8, 9 |
| **Stream processing engine** | Partition log replayed after a consumer crash | Atomic checkpoint commit + partition offset as idempotence key | State updates and offset advances succeed or fail together | Chapter 11 |
| **End-to-end application layer** | Network timeout retries, users clicking submit repeatedly | Client-generated **request ID** passed all the way through to storage for deduplication | The same request ID takes effect only once | Chapters 4, 12 |

## Transaction isolation levels and distributed consistency models: a matrix of two orthogonal dimensions

When you read Part II of DDIA, the pair of concepts most easily confused is the **transaction isolation levels** of [the seventh post](/en/posts/ddia-07/) and the **distributed consistency models** of the [fifth](/en/posts/ddia-05/) and [ninth posts](/en/posts/ddia-09/). Both use words like "consistency" and "serializability," and they are often even conflated in technology choices, but the book says that although the two overlap somewhat, they are by and large independent classes of problems and can be seen as **two largely orthogonal dimensions**:

* **Transaction isolation levels** (horizontal: multi-object concurrency control): concerned with how concurrently executing transactions reading and writing **multiple objects** avoid interfering with each other (even if all the data is on one machine with no replication lag at all). It addresses race conditions such as dirty reads, read skew, lost updates, write skew, and phantoms.
* **Distributed consistency models** (vertical: single-object replica recency): concerned with how **multiple replicas** of the same data coordinate in the face of network delays, asynchronous replication, and network partitions, usually defining rules only for reads and writes of a **single register** (a single key), without bundling multiple operations into a transaction.

Putting these two orthogonal dimensions into a single two-dimensional matrix makes it clear what each combination guarantees, what it misses, and which cell each real database falls into:

| Distributed consistency (vertical: replicas and recency) \ Transaction isolation (horizontal: multi-object concurrency) | **Weak isolation: read committed / snapshot isolation** (SI) (both prevent dirty reads; snapshot isolation also prevents read skew; but both may still suffer **write skew** and **phantoms**) | **Strong isolation: serializability** (multi-object transaction results are equivalent to **some** serial execution, fully preventing write skew) |
| :--- | :--- | :--- |
| **Eventual consistency / reading asynchronous followers** (replicas converge but with lag; may violate monotonic reads and read-after-write) | **Typical implementation**: default MySQL / PostgreSQL read-write splitting under leader-follower asynchronous replication.<br>**Risk**: may read a stale replica (violating recency), and concurrent writes to multiple rows may still suffer write skew. | **Typical implementation**: a single-machine serializable primary + asynchronous read-only followers (when reads go to followers).<br>**Characteristics**: transactions on the primary are equivalent to some serial order, but the snapshots read from followers lag behind the primary and do not satisfy recency; moreover, serializable protection does not necessarily extend to followers (Serializable is not yet available on PostgreSQL hot standbys). |
| **Causal consistency** (operations with causal dependencies appear in the same order everywhere; no requirement is placed on concurrent operations without a causal relationship) | **Typical implementation**: MongoDB (with causally consistent sessions + majority read/write concerns and multi-document snapshot transactions).<br>**Characteristics**: causal consistency itself need not be slowed down by network delays and can remain available during partitions; but MongoDB must be configured with majority read/write concerns for causal consistency to hold during network partitions as well, and majority writes must wait for confirmation from a majority of nodes, so the minority side cannot write during a partition. Cross-object business invariants still need protection against write skew. | **Typical implementation**: **serializable snapshot isolation** (SSI) (such as single-machine PostgreSQL `SERIALIZABLE`).<br>**Characteristics**: transactions execute on a consistent snapshot from the past, and read-write dependency cycles are detected at commit time; logically fully serializable, but the read snapshot itself does not guarantee seeing the latest real-time writes. |
| **Linearizability** (single-object recency guarantee: once a write completes, all subsequent reads must see the new value) | **Typical implementation**: single-key reads and writes and single-key CAS operations in etcd v3 and ZooKeeper (with `sync()`).<br>**Characteristics**: a single key is absolutely up to date in real time, but single-key operations **do not bundle multiple keys into a transaction**; if two clients read two keys at the same time and then each modifies its own, write skew will still occur (etcd's Txn and ZooKeeper's multi can combine the checking and modification of multiple keys into one atomic operation). | **Strict serializability**<br>**Typical implementation**: Google Spanner, FoundationDB, VoltDB with single-threaded serial execution.<br>**Characteristics**: **the ultimate guarantee**—it guarantees both that multi-object transactions are serializable and that the serial order strictly matches the order of events in real time. |

### Three insights from this matrix for system design

1. **Why can't linearizability alone prevent write skew?**
   Many developers think that using etcd or ZooKeeper solves everything. But linearizability is only a recency guarantee for a single **register**: if two doctors query the on-call roster at the same time (two independent keys), each confirms that someone is still on duty, and then each changes their own status to "on leave," every single-key operation is linearizable, yet together they still cause **write skew**, leaving nobody on duty. To protect cross-object invariants, you must introduce horizontal transaction isolation (in etcd, that means using a single Txn to compare the versions of both keys at once; or, by **materializing conflicts**, concentrating the multi-object check on a single key).
2. **Why is SSI serializable but not linearizable?**
   **Serializable snapshot isolation** (SSI) allows a transaction to read from a slightly earlier consistent snapshot; as long as a check at commit time confirms that no conflicting concurrent modifications were made since the snapshot, the transaction can commit successfully. Its final result is equivalent to a serial order in which "the transaction had already finished executing at the time of the snapshot," but if other transactions updated the data after the snapshot and before the commit, what it read was not the "latest value" in physical time. Therefore it is serializable but not linearizable.
3. **Use "integrity vs. timeliness" to guide where to relax guarantees**
   [The twelfth post](/en/posts/ddia-12/) points out that the "consistency" we casually talk about actually mixes **timeliness** (seeing the latest state, corresponding to linearizability) and **integrity** (data not lost, not corrupted, not violating business invariants, corresponding to the C in ACID, with atomicity and durability as the tools that maintain it). Global **strict serializability** is both slow and vulnerable to network partitions; in engineering practice, the two should be separated: use asynchronous logs and idempotent processing to guarantee **integrity** at high throughput, and reserve expensive synchronous coordination for leader election, distributed locks, and operations that must be rejected on the spot and cannot be remedied afterward (the twelfth post says that many uniqueness constraints can in fact be handled after the fact with an apology and compensation).

## Summary

Layer the four threads on top of one another, and the architectural philosophy of the whole of DDIA can be condensed into four sentences:

* **Use immutable logs to unify state evolution**: from the WAL on disk to Kafka across data centers, turning "in-place overwrites of mutable state" into "ordered appends of immutable events" simultaneously gives you crash recovery, replica synchronization, consensus ordering, and view recomputation;
* **Use data locality to fight physical latency**: whether choosing a document model or a relational model, building a clustered index or sorting a column store, designing a compound primary key or maintaining local state in stream processing, the essence is putting data that is accessed together on the same disk track, the same memory page, or the same network node;
* **Use end-to-end idempotence to absorb network uncertainty**: timeouts and retries are unavoidable in asynchronous networks; rather than fantasizing that messages are delivered only once, carry a deterministic `Request ID` and a monotonically increasing fencing token all the way through to the storage layer, turning duplicate execution into a harmless operation;
* **Distinguish multi-object isolation from single-replica recency**: transaction isolation resolves logical conflicts between concurrent transactions, while distributed consistency resolves synchronization lag between replicas; only by seeing clearly whether the business truly needs **integrity** or **timeliness** can you avoid paying too high a price in latency and availability for strict serializability you don't need.

## Glossary

| English | Chinese | Meaning |
| :--- | :--- | :--- |
| state machine replication | 状态机复制 | All replicas start from the same initial state and execute a deterministic log in the same total order to stay consistent |
| system of record | 记录系统 | The source system holding the authoritative version of the data (source of truth), from which all derived data is generated |
| data locality | 数据局部性 | Placing data that is frequently read or written together physically close in storage or network topology to reduce latency |
| scatter/gather | 分散/聚集 | The pattern of broadcasting a query to all partitions and aggregating the results when the index has no locality |
| idempotence | 幂等性 | Executing the same operation once or many times produces exactly the same final state |
| fencing token | 防护令牌 | A number that increases monotonically each time a lock is granted or a leader is elected, used to reject writes from stale nodes |
| effectively-once | 有效一次 | Using atomic checkpoints and idempotent output to make the result after failures and retries equivalent to processing only once |
| end-to-end argument | 端到端论证 | Some correctness guarantees (such as deduplication across the whole chain) can only be fully realized with the application taking part at both ends |
| strict serializability | 严格可串行化 | Satisfying both serializable transaction isolation and linearizable single-object reads and writes |
| timeliness / integrity | 及时性 / 完整性 | Timeliness means reading the real-time latest value; integrity means data is uncorrupted and does not violate business invariants |
