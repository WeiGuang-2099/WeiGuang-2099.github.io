---
title: "DDIA Reading Notes 14 (Extra): From single-node transactions to NewSQL distributed transactions"
description: "Filling the technical gap between DDIA Chapters 7 and 9: how modern distributed databases sidestep the blocking and performance pitfalls of traditional XA/2PC, using hybrid logical clocks (HLC), Percolator's optimistic two-phase commit, Calvin's deterministic scheduling, and Raft ReadIndex/lease reads to deliver high-performance distributed transactions and linearizable reads."
sourceHash: "1f3c801eeeca0f8e"
---

Once you have read the first edition of *Designing Data-Intensive Applications* (DDIA), a natural question comes up: [the seventh post](/en/posts/ddia-07/) covers snapshot isolation, two-phase locking (2PL), and serializable snapshot isolation (SSI) for single-node transactions very thoroughly; yet [the ninth post](/en/posts/ddia-09/), when it turns to distributed transactions, spends most of its length dissecting the many drawbacks of traditional **XA two-phase commit** (2PC)—the coordinator as a single point of blocking, long-held locks dragging down throughput, the inability to detect deadlocks across systems—and [the twelfth post](/en/posts/ddia-12/) even suggests that when data spans different systems, an asynchronous event log with idempotent writes should replace heterogeneous distributed transactions.

But the reality is that over the past decade, **NewSQL distributed databases** such as Google Spanner, CockroachDB, TiDB, YugabyteDB, and FoundationDB have gone into production in quite a few financial and e-commerce systems, and across machines and partitions they achieve both horizontal scaling and serializable (Spanner and FoundationDB are strictly serializable) or snapshot isolation (TiDB) transactions.

This extra note is devoted to filling in the missing piece between Chapters 7 and 9: what underlying assumptions did modern distributed databases actually change, so that distributed transactions neither depend on expensive atomic clocks nor get stuck the way traditional XA so often does?

## Why is traditional 2PC slow, while 2PC inside modern databases can run so fast?

In [the ninth post](/en/posts/ddia-09/), DDIA actually divides distributed transactions into two categories: **heterogeneous distributed transactions** (XA) and **database-internal distributed transactions**. In my view, there are three core reasons why traditional XA is so notorious:

1. **No high availability for the coordinator**: in traditional XA, the coordinator is often a local library embedded in the application server (writing its transaction log to the application's local disk). If the application process crashes, the row locks held by participants are stuck in the "in doubt" state, and they cannot be released until the application server restarts and the coordinator reads its log back. If the log is lost, what is left are orphaned in-doubt transactions, which cannot be resolved automatically and can only wait for an administrator to handle them manually.
2. **Pessimistic locks plus synchronous network round trips**: traditional 2PC is often paired with pessimistic two-phase locking (2PL). Before the `Prepare` phase, every row read or written during transaction execution means taking a lock over the network, and locks are held across the entire client interaction cycle.
3. **No global clock for ordering**: without a unified global timestamp, it is very hard to implement cross-partition **consistent snapshot reads** (snapshot isolation) without taking global read locks.

Databases like Spanner, CockroachDB, and TiDB did not overturn 2PC; instead, they made **three surgical changes**:

* **Replace single-point nodes with consensus groups**: every data shard (Range / Region / Tablet) is itself a **Raft or Paxos replication group**. Participant data and transaction commit state (Spanner's coordinator group, CockroachDB's transaction record, TiDB's primary lock) all live in replication groups. As long as a majority survives, nothing is lost when a single machine goes down—if the coordinator process dies, others can find out the outcome and finish the job on its behalf.
* **Pessimistic locks give way to "buffer writes first, lock briefly at commit"**: in optimistic mode (Percolator, TiDB's optimistic transactions), all modifications during transaction execution are buffered in the coordinator's memory, and locking is deferred to the prewrite at commit time, compressing lock hold time to within a few network RTTs (TiDB clusters newly created on v3.0.8 or later default to pessimistic mode, which takes locks during execution).
* **Introduce globally monotonic timestamps** (TrueTime / TSO / HLC): timestamps replace read locks, letting cross-partition read-only transactions directly read multi-versioned data (MVCC) at a specified timestamp; they still have to wait when they encounter writes that have not yet committed.

## Three weapons for global ordering: TrueTime, TSO, and the hybrid logical clock (HLC)

To implement the **snapshot isolation** of Chapter 7 in a distributed database spanning many machines, one core question must be answered: **when transaction T2 causally depends on transaction T1, how do we guarantee that the timestamp assigned to T2 is greater than T1's (`ts(T2) > ts(T1)`)?**

### The hardware route: Google Spanner's TrueTime and commit wait

[The eighth post](/en/posts/ddia-08/) mentioned that Spanner deploys GPS receivers and atomic clocks in every data center, exposing a `TrueTime.now()` interface that returns a time interval with an error bound, `[t_earliest, t_latest]`. According to the Spanner paper, the error bound ε (half the interval width) is usually between 1ms and 7ms, averaging about 4ms.

To keep causal order from being broken by clock skew, Spanner introduced the famous **commit wait** rule: after a transaction obtains its commit timestamp `s = TT.now().latest`, it **cannot return success to the client immediately**. It must wait in place until `TT.now().earliest > s` before releasing locks and becoming visible. This way, any transaction that starts afterward is guaranteed to get a timestamp strictly greater than `s`.

### The centralized time service route: Percolator / TiDB's TSO (timestamp oracle)

The vast majority of companies do not have atomic clocks. TiDB follows the **TSO** scheme from the Google Percolator paper: a highly available central node (the PD cluster, backed by Raft leader election and persistence) hands out monotonically increasing hybrid timestamps.

To avoid going through the on-disk Raft log for every transaction, the TSO requests a large time window from persistent storage at a time (say, a quota of 3 seconds into the future), then hands out timestamps in batches from memory in the form `physical milliseconds + 18-bit logical counter`. A single node can issue millions of timestamps per second.

### The decentralized pure-software route: CockroachDB / YugabyteDB's hybrid logical clock (HLC)

If a cluster is deployed across continents and every read and write goes to a central TSO node, the cross-ocean RTT is still unacceptable. The **hybrid logical clock** (HLC), proposed in 2014, is a perfect blend of the physical clocks (NTP) of Chapter 8 and the **Lamport clock** of Chapter 9.

An HLC timestamp has two parts: `(pt, l)`, where `pt` is the largest physical time known so far and `l` is a logical counter within the same physical millisecond. Every message a node sends carries its local HLC; on receiving a message, the receiver advances its clock by taking the maximum of three values: its local physical time, its old local HLC, and the HLC carried by the message:

```python
import time

class HybridLogicalClock:
    def __init__(self, node_id: str, max_offset_ms: int = 500):
        self.node_id = node_id
        self.pt = 0  # physical time part (ms)
        self.l = 0   # logical counter part
        self.max_offset_ms = max_offset_ms

    def _physical_now(self) -> int:
        return int(time.time() * 1000)

    def now(self) -> tuple[int, int]:
        """Generate a timestamp when a local event happens or a message is sent"""
        phys = self._physical_now()
        if phys > self.pt:
            self.pt = phys
            self.l = 0
        else:
            # The physical clock has not advanced (or has jumped backward); increment the logical bits to keep the timestamp monotonically increasing
            self.l += 1
        return (self.pt, self.l)

    def update(self, msg_pt: int, msg_l: int) -> tuple[int, int]:
        """Merge causality and physical time when receiving a message from a remote node"""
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
            # Local physical time is ahead of all known clocks; reset the logical bits to zero
            self.l = 0
        return (self.pt, self.l)
```

> **The engineering beauty of HLC**:
> 1. As long as messages pass between nodes, HLC captures **causal order** (happens-before) strictly, just like a Lamport clock;
> 2. Its values stay close to real physical time, so it supports snapshot queries that look back to a human-readable point in time, such as `AS OF SYSTEM TIME '2026-10-22 10:00:00'`;
> 3. If a read request on node B encounters a version whose timestamp falls inside the uncertainty window `[t_read, t_read + max_offset]` (it is uncertain whether that version actually came before or after the read), CockroachDB pushes the read transaction's timestamp above that value and reads again (**uncertainty restart**), thereby guaranteeing, without relying on atomic clocks, that reads of a single key never see a stale value. CockroachDB guarantees serializability, but not the strict serializability that Spanner offers (Spanner calls it external consistency): for two transactions whose read and write sets do not overlap, the order of their timestamps may still be the reverse of the order in which they actually happened.

## The Percolator model: decentralizing two-phase commit

Traditional 2PC needs a separate transaction manager to persist coordination state. The **Percolator** paper published by Google in 2010 (also the direct prototype for TiDB's distributed transactions) proposed a brilliant idea: **since the underlying storage (Bigtable / TiKV) already supports atomic single-row modifications and multi-versioning (MVCC), why not write 2PC's lock state and commit state directly into the storage engine's column families?**

In Percolator, each row of data is split into three columns (three column families) in the underlying storage:

* The `data` column: holds the multi-versioned actual data, keyed by `(user_key, start_ts)`;
* The `lock` column: holds the transaction lock marker; only uncommitted transactions have a value here. **One key is chosen at random as the primary key**, and all the other modified keys (secondary keys) record only a pointer in their `lock` column—pointing to that primary key!
* The `write` column: holds the committed version index, keyed by `(user_key, commit_ts)`, with the value recording the `start_ts` of that version.

### A full walkthrough of a distributed transfer (debit 100 from account A, credit 100 to account B)

Suppose transaction T1 obtains `start_ts = 10` from the TSO when it starts, and plans to modify `Account:A` (chosen as the **primary key**) and `Account:B` (as a **secondary key**):

1. **Phase one: prewrite**
   * Send a prewrite request to the shard holding `Account:A`: check the `write` column for any newer commit with `commit_ts >= 10` (to prevent write-write conflicts), and check the `lock` column for locks held by other transactions. If the checks pass, write `data(A, 10) = 900`, and write `{type: Primary}` into `lock(A, 10)`.
   * Send a prewrite request to the shard holding `Account:B`: after the same conflict checks, write `data(B, 10) = 1100`, and write `{type: Secondary, primary: "Account:A"}` into `lock(B, 10)`.
2. **Phase two: commit**
   * Request `commit_ts = 15` from the TSO; confirm on `Account:A` that `lock(A, 10)` is still there, then atomically write `write(A, 15) = 10` and delete `lock(A)`.
   * Only when the commit on the **primary key** (`Account:A`) has been durably written (confirmed by a Raft majority) is the whole distributed transaction logically **committed irreversibly**!
   * Afterward, the coordinator asynchronously cleans up the `lock` column of `Account:B` and writes `write(B, 15) = 10` (it does not matter if the coordinator crashes before finishing this step).

### The "self-healing" magic of crash recovery

If the coordinator suddenly crashes after committing `Account:A`, leaving `Account:B` still holding `lock(B, 10)`, what happens when another transaction T2 comes along and reads `Account:B`?

```python
# When read transaction T2, while reading key="Account:B", runs into a lock(B, start_ts=10) that was never cleaned up
def resolve_lock_on_read(storage, key_b, lock_info):
    primary_key = lock_info.primary  # follow the trail to "Account:A"
    start_ts = lock_info.start_ts    # 10

    # 1. Check the primary key's state (the single source of truth): first the lock, then the write record
    #    (in TiKV, the check on the primary, together with the rollback below, is a single CheckTxnStatus command executed atomically)
    primary_lock = storage.get_lock_record(primary_key, start_ts=start_ts)
    if primary_lock is not None:
        # Case B: the primary key's lock is still there, and T1 has not reached the commit point yet; check whether the lease (TTL) has expired
        #   (this is how the original Percolator protocol decides; with async commit, a transaction whose lock is still there may already have committed, and TiKV has to check the locks of all the secondaries)
        if primary_lock.is_expired():
            # Atomically delete the lock on the primary and leave a rollback record, then clean up B's lock (roll back)
            # If T1 happens to commit at this very moment, only one of the two can succeed
            storage.rollback_primary_and_secondary(primary_key, key_b, start_ts)
            return "ABORTED"
        else:
            # T1 is still executing normally; T2 backs off briefly and waits
            return "WAIT"

    # 2. The lock is gone and the outcome is settled; now look at the write record (a rollback record does not count as a commit)
    primary_write = storage.get_write_record(primary_key, start_ts=start_ts)
    if primary_write is not None and not primary_write.is_rollback:
        # Case A: the primary key already has a write record, meaning T1 committed successfully long ago!
        # T2 helps T1 out in passing, pushing the lock on secondary key B forward to the committed state (roll forward)
        commit_ts = primary_write.commit_ts
        storage.commit_secondary(key_b, start_ts, commit_ts)
        return "COMMITTED"
    else:
        # Case C: the primary key has neither a lock nor a commit record: T1 has rolled back (or the primary's prewrite has not arrived yet)
        # Leave a rollback record on the primary to block a late prewrite, then clean up B's lock
        storage.rollback_primary_and_secondary(primary_key, key_b, start_ts)
        return "ABORTED"
```

By making the **atomic single-row state of the primary key** the sole decision point for the whole distributed transaction, Percolator completely does away with traditional 2PC's independent coordinator log and the stalemate of orphaned in-doubt transactions—any client that later runs into a leftover lock while reading or writing can find out the truth for itself and carry out the "roll forward" or "roll back".

## Another disruptive route: Calvin's deterministic transaction scheduling

Both Spanner and Percolator essentially follow the pattern of "**execute concurrently first, then resolve contention at commit time with 2PC plus locks/conflict detection**". Whenever a transaction spans multiple partitions, it has to go through two rounds of cross-partition communication (prepare + commit), even when the second round is moved to the background, as in TiDB's async commit or CockroachDB's parallel commits. And if concurrent debits hit a hot account, deadlock detection and conflict retries still cause severe tail latency.

The **Calvin** architecture proposed at Yale in 2012 (later adopted by systems such as FaunaDB) turns this order completely upside down—it echoes the **actual serial execution** mentioned in [the seventh post](/en/posts/ddia-07/), reversing the steps: **first fix a global order through a consensus log before execution, then let each partition execute deterministically in parallel**!

### Calvin's three-layer pipeline architecture

1. **Sequencing layer**: all transaction requests (usually packaged as stored procedures or with declared read/write sets) first enter a **total order broadcast log** (Paxos/Raft) organized into time slices (for example, one epoch per 10ms). Once the log reaches consensus, the global serial order of all transactions is completely locked in.
2. **Scheduling layer**: each partition's scheduling thread scans transactions in global log order and, **strictly following the log order**, acquires the locks each transaction needs in local memory.
   * **Why can there never be a deadlock?** Because all partitions acquire locks in exactly the same global sequence; a circular wait of "partition 1 locks A then waits for B, partition 2 locks B then waits for A" is impossible!
3. **Storage & execution layer**: suppose a transaction involves partition 1 (reads A only) and partition 2 (reads B, updates B). Once locks are assigned, partition 1 reads the value of A and sends it directly to partition 2 via a one-way message; partition 2 receives it, finishes the computation locally, and persists the result—**no final two-phase commit confirmation is needed at all**! Because all partitions execute the same input sequence with the same deterministic logic, even if a node crashes, there are replicas executing the same inputs, and the crashed node only needs to replay the input log after it recovers; the execution results of all partitions are guaranteed to agree (either all succeed, or all roll back together because a business validation failed).

| Dimension | Traditional XA / 2PC | Percolator / TiDB | Google Spanner | Calvin deterministic scheduling |
| :--- | :--- | :--- | :--- | :--- |
| **Core idea** | Pessimistic locks + synchronous commit via a central coordinator | Decentralized 2PC + TSO (Percolator is optimistic; TiDB defaults to pessimistic locks, optimistic optional) | Mixed pessimistic/optimistic + TrueTime atomic clocks | Consensus ordering first, then coordination-free deterministic execution |
| **Cross-partition commit RTT** | ≥ 2 synchronous round trips (with locks held) | 2 rounds (prewrite + primary commit; new TiDB clusters created on v5.0 or later default to async commit, and the client waits only for the prewrite round) | 2 rounds + commit wait (2ε) | **0 rounds of commit coordination** (only the consensus log + one-way read forwarding) |
| **Deadlock risk** | High (deadlocks across systems cannot be detected) | Low (optimistic commit has no deadlocks; pessimistic mode does) | Yes (needs deadlock detection and priority preemption) | **Zero deadlocks** (locks acquired strictly in global log order) |
| **Programming model constraints** | Any interactive SQL | Any interactive SQL | Any interactive SQL | Must know the read/write set in advance (or analyze dependencies via a trial run) |

> **Calvin's cost**: it requires a transaction to know which keys it will read and write before entering the sequencing layer (if a SQL `WHERE` clause depends on a secondary index, a lock-free "reconnaissance read" is needed first to find the set of primary keys; if the set found by reconnaissance turns out to have changed by the time of actual execution, the transaction retries automatically). Therefore, interactive transactions that go back and forth over multiple rounds are better suited to Spanner/TiDB, while high-concurrency short transactions can achieve extremely high cross-partition throughput under Calvin.

## Addendum: how does Raft implement "linearizable reads" efficiently?

[The ninth post](/en/posts/ddia-09/) mentioned that a node may mistakenly believe it is still the leader; its footnote also says that writes in ZooKeeper and etcd are linearizable, but reads may be stale (the book is talking about etcd v2; in v3, reads are linearizable by default). For systems like etcd and CockroachDB built on Raft consensus groups, writes must go through the Raft log to commit, so they are naturally **linearizable**; but **a read served directly from the leader's local memory may violate linearizability**—because the leader may have been network-partitioned, with the other side having elected a new leader and written new values, while the old leader is still in the dark.

If every read request also wrote an empty log entry and went through the full Raft process, it would be absolutely safe, but it would bring huge overhead in disk persistence (`fsync`) and log bloat. Modern engineering implementations usually use the following two optimizations, the second going a step further than the first:

1. **ReadIndex** (log-free heartbeat confirmation):
   * When the leader receives a linearizable read request (the precondition is that it has already committed a log entry from its current term: Raft has a new leader first commit an empty no-op entry upon taking office), it records the current `commitIndex` (call it `readIndex`);
   * The leader sends a round of lightweight heartbeats to all followers (without writing to the disk log). Confirmation from a majority is enough to prove that it is still the legitimate leader at this moment (no new leader has been elected);
   * It waits until the local state machine has applied at least up to `readIndex`, then reads local memory directly and returns the result.
2. **Lease read** (clock-lease reads—buying lower latency with Chapter 8's clocks):
   * ReadIndex still waits one network heartbeat RTT per read. To save even the heartbeat, within a **lease period** after receiving majority heartbeat confirmation (assumed to be shorter than the election timeout `election_timeout`), the leader concludes that the other nodes cannot possibly start an election and elect a new leader;
   * Within the lease period, the leader reads local memory directly and returns the result with **zero network overhead**!
   * **Echoing Chapter 8**: the safety of lease reads depends heavily on one premise—**the clock drift rate of each node's physical clock must have a strict upper bound, and the leader must not suffer a GC pause longer than the lease**. If a virtual machine is suspended or the clock jumps, lease reads will return stale data. Therefore, systems extremely sensitive to safety (such as etcd's default configuration) still prefer ReadIndex, while TiKV uses lease reads by default: the lease is a bit shorter than the election timeout (9 seconds versus 10 seconds), timed with a monotonic clock, and when the lease expires it falls back to ReadIndex.

## Summary

Once single-node transactions (Chapter 7) and consensus algorithms (Chapter 9) are joined up, distributed transactions are no longer the dilemma of "either settle for XA, slow as a snail, or give up transactions entirely and turn to eventual consistency":

1. **Consensus groups replace single machines**: Raft/Paxos replication groups hold data and commit state, eliminating the single-point failure risk of coordinators and participants, so 2PC no longer gets stuck on orphaned in-doubt transactions;
2. **Timestamps replace global read locks**: whether it is Spanner's atomic clocks plus commit wait, TiDB's central TSO, or CockroachDB's hybrid logical clock (HLC), the core is using monotonic causal timestamps to support distributed snapshot reads without read locks;
3. **Three routes engineering has converged on**: interactive general-purpose SQL has moved toward **Percolator/Spanner-style decentralized 2PC + MVCC**; high-concurrency scenarios with known read/write sets have moved toward **Calvin-style ordering first, then deterministic execution**; and for business processes spanning microservices and heterogeneous storage, Chapter 12's **event log + end-to-end idempotent deduplication** still applies.

## Glossary

| English | Chinese | Meaning |
| :--- | :--- | :--- |
| NewSQL | 新型分布式关系数据库 | Systems that combine NoSQL-style horizontal scaling with the ACID transaction guarantees of traditional relational databases |
| hybrid logical clock (HLC) | 混合逻辑时钟 | A clock algorithm combining physical clocks with a Lamport logical counter, offering both causal ordering and near-physical-time semantics |
| timestamp oracle (TSO) | 全局授时服务 | A highly available service that hands out globally monotonic hybrid timestamps (such as TiDB's PD) |
| commit wait | 提交等待 | Spanner's practice of deliberately waiting out the TrueTime error interval when committing a transaction, to keep causal order consistent with physical time |
| Percolator | Percolator 事务模型 | A decentralized protocol that embeds 2PC's lock column and commit column directly into the underlying multi-versioned storage, using a single-row primary key to decide transaction state |
| deterministic database | 确定性数据库 | A database architecture that first fixes transaction order via total order broadcast, then executes deterministically in parallel across partitions without coordination (such as Calvin) |
| ReadIndex | 读索引优化 | A linearizable read optimization where the Raft leader records the current commitIndex, confirms its legitimacy with one round of lightweight heartbeats, waits for the state machine to apply up to that point, then reads the local state machine |
| lease read | 租约读 | An optimization where the Raft leader serves linearizable reads directly without heartbeats while its clock lease is valid (relies on an upper bound on clock drift) |
