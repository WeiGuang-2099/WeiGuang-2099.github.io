---
title: "DDIA Reading Notes 16 (Extra): \"Unbundling databases\" vs. \"single-database multi-model convergence\"—an architecture retrospective ten years on"
description: "Re-examining the two architectural seeds DDIA plants in Chapters 2 and 12: an in-depth comparison between the loosely coupled \"unbundling databases\" route of Kafka + CDC + stream processing and the wave of single-database multi-model convergence on PostgreSQL, where \"everything is an extension\". With hybrid search code and an idempotent CDC consumer as examples, it maps out the architectural complexity tipping points at different business scales and team sizes."
sourceHash: "a0400c7310dc1b64"
---

When closing the first edition of *Designing Data-Intensive Applications* (DDIA), a careful reader will notice that Martin Kleppmann planted two seemingly opposite architectural predictions at either end of the book:

* **At the end of the section on the relational model and the document model in the [second post](/en/posts/ddia-02/) (Chapter 2)**, while discussing their long-term competition, he astutely points out that relational databases are absorbing nested structures like JSON, while document databases are catching up on joins and declarative querying, and concludes that a hybrid of the relational and document models is a good path for the future of databases.
* **In the [twelfth post](/en/posts/ddia-12/) (Chapter 12)**, he spends an entire section on a more disruptive vision—**unbundling databases** and **database inside-out**—arguing for taking apart the tightly coupled storage, secondary indexes, materialized views, and triggers inside a traditional database, using an immutable event log like Kafka as the bus, and asynchronously gluing together specialized storage systems (OLTP, full-text search, caches, analytics engines) through change data capture (CDC) and stream processors.

From the book's publication in 2017 to today, the industry has gone through an extremely dramatic ten-year cycle on these two routes: in the first five years, microservices and event-driven architectures were all the rage, and many mid-to-large teams built `MySQL/Postgres + Debezium + Kafka + Flink + Elasticsearch + Redis` "unbundling" pipelines; in recent years, however, the wind has shifted sharply the other way—**single-database multi-model convergence**, typified by "**Just Use Postgres**", has made a forceful comeback, and more and more teams are rethinking or even dismantling their sprawling stacks of distributed components, pulling documents, full-text search, time series, queues, and even AI vector search back into a single database kernel.

This extra note does not merely restate the book's views. Instead, from an engineering perspective ten years later, it puts both routes on the same operating table for a thorough dissection. The core concepts here build on the [first](/en/posts/ddia-01/), [second](/en/posts/ddia-02/), [seventh](/en/posts/ddia-07/), [eleventh](/en/posts/ddia-11/), and [twelfth](/en/posts/ddia-12/) posts.

## Dissecting the core of two architectural philosophies

In the [twelfth post](/en/posts/ddia-12/), we used a table to compare the two paths Kleppmann speculated about: **federated databases** (a unified read interface) and **unbundling databases** (unified write synchronization through a log). If we widen the view and bring in **single-database multi-model convergence**, we see that the essence of database architecture evolution is really **the same set of underlying primitives (primary storage + derived indexes + change log) deployed in two different forms: inside a single-process kernel versus across networked distributed systems**:

| Dimension | Route A: single-database multi-model convergence (typified by the PostgreSQL ecosystem) | Route B: unbundling databases (Kafka + CDC + stream processing + specialized engines) |
| :--- | :--- | :--- |
| **Intellectual tradition** | **Relational database philosophy**: a single integrated kernel, declarative SQL, with storage layout, index maintenance, and query optimization all encapsulated inside a black box | **Unix philosophy**: small tools each doing one thing well (excelling at one kind of search or computation), composed through a uniform, low-level immutable log pipeline |
| **State synchronization primitive** | **Kernel-level synchronous maintenance**: when a single transaction writes the primary table, B-tree, GIN, HNSW, and other indexes are updated synchronously under the same WAL and the same page lock / MVCC snapshot | **Asynchronous event stream derivation**: the system of record assigns a total order to writes, delivers them to Kafka through a logical replication log (CDC) or event sourcing, and downstream consumers update derived views asynchronously |
| **Consistency and visibility** | **Native strong consistency**: after a transaction commits, the relational table, JSON attributes, full-text index, and vector index are immediately visible to subsequent queries on the primary | **Eventual consistency**: subject to replication lag and consumer backlog, freshly written data may be invisible in the search or vector store for a window of milliseconds to seconds |
| **Query capability boundary** | **Cross-model atomic hybrid queries**: a single SQL statement can combine foreign-key joins, permission filtering, JSON path matching, and vector similarity ranking | **Application-level aggregation / federated stitching**: cross-engine queries require querying step by step in application code and then assembling the results; real-time complex joins across multiple systems are hard |
| **Resource isolation and failure domain** | **Shared physical resource pool**: heavy full-text aggregation or vector index building directly grabs memory and CPU and may worsen the tail latency of core transactions | **Physical fault isolation**: when the search cluster goes down or a Flink job's consumption falls behind, the log buffers messages automatically, and core transaction writes are completely unaffected |
| **Schema evolution and recomputation** | **Online DDL / index building**: constrained by single-machine I/O and lock overhead, altering a large table's structure or rebuilding a whole new data model is fairly costly | **Parallel views and replay-based rebuild**: replay from offset 0 of a Kafka topic with log compaction enabled, build the new model side by side, cut over after verification, and every step can be rolled back |
| **Scalability ceiling** | **Limited by the single-writer bottleneck**: reads can scale through read-only replicas, but writes are ultimately bounded by single-machine hardware or the complexity of sharding | **Each component scales horizontally and independently**: the transaction database, message bus, search nodes, and stream compute nodes can each scale out or in according to their own read/write bottlenecks |
| **Organizational and team mapping** | **Small, full-stack product teams**: full-stack/backend engineers need no cross-team coordination; one tool stack covers the whole development and operations cycle | **Large organizations with specialized divisions**: the core transaction team, search and recommendation team, and real-time data warehouse team each iterate independently around the log contract, without blocking one another |

## Real code side by side: how much do the two approaches differ for the same "smart product search" requirement?

Abstract comparisons often feel academic. Let's look at the most typical real scenario in modern applications—**hybrid search with real-time updates for an e-commerce or content platform**:

> **Business requirement**: whenever a merchant lists or modifies a product, the system must guarantee: (1) strict ACID transactions for inventory and price; (2) flexibly extensible product specifications (such as color, size, material); (3) keyword full-text search over title and description; (4) AI semantic similarity search based on product image and text feature vectors. When a user searches from the frontend, the system needs to filter and rank jointly by "in-stock status + brand attribute + keyword + semantic similarity".

### Approach A: single-database multi-model convergence (PostgreSQL single-kernel transactions)

With PostgreSQL's native data types and extension ecosystem (`JSONB` + `tsvector` + `pgvector`), the four data models above can converge in the same table and the same transaction:

```sql
-- 1. Enable the vector extension, and fuse relational fields, JSONB documents, full-text tokens, and AI vectors in one table
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE products (
    product_id   BIGINT PRIMARY KEY,
    seller_id    BIGINT NOT NULL,
    price_cents  INT NOT NULL CHECK (price_cents >= 0),
    stock        INT NOT NULL CHECK (stock >= 0),
    status       TEXT NOT NULL DEFAULT 'ACTIVE',
    -- Document model: flexibly stores unstructured specs for different categories
    attrs        JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- Full-text model: automatically generated and persisted token vector
    title        TEXT NOT NULL,
    description  TEXT NOT NULL,
    search_tsv   TSVECTOR GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(description, '')), 'B')
    ) STORED,
    -- Vector model: 1536-dimensional semantic embedding
    embedding    VECTOR(1536),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Declare three kinds of specialized indexes in the same kernel (the same WAL guarantees crash recovery and atomic updates underneath)
CREATE INDEX idx_products_attrs_gin ON products USING GIN (attrs);
CREATE INDEX idx_products_tsv_gin   ON products USING GIN (search_tsv);
CREATE INDEX idx_products_emb_hnsw  ON products USING HNSW (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- 3. Write path: a single ACID transaction atomically updates the primary record and all three indexes, eliminating dual-write inconsistency entirely
BEGIN;
UPDATE products
SET price_cents = 19900,
    stock       = stock - 1,
    attrs       = attrs || '{"color": "Space Black", "warranty_months": 24}'::jsonb,
    updated_at  = now()
WHERE product_id = 10086 AND stock >= 1;
COMMIT;

-- 4. Read path: a single declarative SQL statement does "relational filter + JSON match + full-text + vector" hybrid reranking
--    Note: ordering by an expression cannot use HNSW, so this reranks exactly over the candidates the keywords matched;
--    for semantic retrieval, write a separate query with ORDER BY embedding <=> q LIMIT k and then fuse its results with the keyword results
WITH query_ctx AS (
    SELECT
        websearch_to_tsquery('english', 'noise cancelling headphones') AS tsq,
        '[0.012, -0.045, ...]'::vector(1536) AS q_vec
)
SELECT
    p.product_id,
    p.title,
    p.price_cents,
    p.attrs->>'color' AS color,
    (
        -- The two scores have different scales: option 32 squeezes ts_rank to between 0 and 1, and the weights should be tuned to your data; you can also fuse by rank with RRF
        0.4 * ts_rank(p.search_tsv, q.tsq, 32) +
        0.6 * (1 - (p.embedding <=> q.q_vec))
    ) AS hybrid_score
FROM products p, query_ctx q
WHERE p.status = 'ACTIVE'
  AND p.stock > 0                              -- Real-time stock filter (reads the latest committed stock; overselling is prevented by the conditional update on the write path)
  AND p.attrs @> '{"brand": "Sony"}'::jsonb    -- Document attribute filter accelerated by the GIN index
  AND p.search_tsv @@ q.tsq                    -- Keyword retrieval via the GIN inverted index
ORDER BY hybrid_score DESC NULLS LAST          -- Products whose vector has not been computed yet (embedding is NULL) go last
LIMIT 20;
```

**The core advantage of Approach A is obvious at a glance**: there is no cross-network serialization overhead, no window where "the database deducted the stock but the search index still shows it in stock", and even permission control (such as multi-tenant `seller_id` isolation) can be enforced precisely under the same MVCC snapshot. Vectors are the exception, though: embeddings require calling an external model, and if they are computed asynchronously after the transaction commits, the vector side has the same kind of inconsistency window.

### Approach B: unbundling databases (Postgres system of record + Debezium CDC + Kafka + stream consumers)

When products number in the hundreds of millions, searches run in the tens of thousands per second, and you need complex pinyin correction, synonym expansion, and heavy vector reranking, a single database will be crushed by search traffic. At that point, following DDIA Chapter 12, we **unbundle the database**: PostgreSQL retreats to being a pure **system of record**, responsible only for transactional writes and primary-key lookups, no longer serving search traffic; Debezium parses the PostgreSQL logical replication log (WAL) and pushes it to Kafka, and stream consumers asynchronously derive an Elasticsearch full-text view and a Qdrant vector view.

To guarantee the **eventual consistency and idempotence** of the asynchronously derived views (echoing the log compaction and idempotent replay in the [eleventh post](/en/posts/ddia-11/)), the consumer code must rigorously handle three details: **physical positions (LSN) to prevent out-of-order overwrites**, **delete events** (`op == 'd'`), and **Kafka tombstones** (`value is None`):

```python
# Precondition: ALTER TABLE products REPLICA IDENTITY FULL has been run on the source table;
# otherwise Debezium's before field holds only the primary key, and unchanged large columns (TOAST) also turn into the placeholder __debezium_unavailable_value
import json
from dataclasses import dataclass
from typing import Optional

from elasticsearch import ConflictError, NotFoundError

@dataclass
class DebeziumEvent:
    product_id: int
    op: Optional[str]          # 'c'(create), 'u'(update), 'd'(delete), 'r'(snapshot), None(tombstone)
    lsn: int                   # PostgreSQL log sequence number (monotonically increasing, a natural total order)
    after: Optional[dict]      # the full row after the change

class DerivedSearchProjector:
    """
    Corresponds to DDIA Chapters 11/12: deterministically projects the CDC change stream onto downstream derived stores (ES + vector store).
    Key design points:
    1. Idempotence: on the ES side, use the source database's monotonically increasing LSN as the external version number (version_type=external),
       so even if the consumer crashes and replays, or a network request is retried, an old event cannot overwrite a newer state, and duplicate events are skipped as version conflicts.
    2. Closing the lifecycle loop: handle delete events, and the tombstones that Debezium emits after delete events for Kafka log compaction.
    3. Offsets: turn off auto-commit, and commit the offset only after both ES and the vector store have been written successfully.
    """
    def __init__(self, es_client, vector_client, embedding_model):
        self.es = es_client
        self.vec = vector_client
        self.embed = embedding_model

    def handle_message(self, raw_key: bytes, raw_value: Optional[bytes]):
        key_obj = json.loads(raw_key.decode("utf-8"))
        product_id = key_obj["payload"]["product_id"]   # like value, the key also has a payload layer when a schema is present

        # 1. The tombstone (value is null) that Debezium emits after a delete event, so that log compaction can clear this key's old messages.
        #    The delete was already handled by the earlier d event, so skip it here; when the topic has log compaction enabled, use min.compaction.lag.ms
        #    to give the d event time to be consumed (longer than the longest time a consumer may fall behind), or a lagging consumer may find only the tombstone and miss the delete
        if raw_value is None:
            return

        payload = json.loads(raw_value.decode("utf-8"))["payload"]
        op = payload["op"]
        lsn = payload["source"]["lsn"]

        # 2. Handle source delete events: clean up all derived views synchronously
        if op == "d":
            try:
                self.es.delete(index="products", id=product_id, version=lsn, version_type="external")
            except (ConflictError, NotFoundError):
                pass  # duplicate delete (409), or the document was not there in the first place (404)
            self.vec.delete(collection="products", points=[product_id])
            return

        row = payload["after"]

        # 3. Derive the full-text search document (strictly idempotent writes via external version)
        es_doc = {
            "product_id": product_id,
            "title": row["title"],
            "description": row["description"],
            "price_cents": row["price_cents"],
            "in_stock": row["stock"] > 0,
            "attrs": json.loads(row["attrs"]),
        }
        try:
            self.es.index(
                index="products",
                id=product_id,
                document=es_doc,
                version=lsn,              # write only if lsn > the document's current version in ES
                version_type="external"
            )
        except ConflictError:
            pass  # version not higher than the stored one (409): this event was already processed; treat as success

        # 4. Derive the vector index (recompute the expensive embedding only when the text content has really changed)
        #    The vector store has no external version number: this side relies on events with the same primary key being consumed in order within one partition, and last write wins;
        #    to guard against reordering, you can store the lsn in the payload and use Qdrant's update_filter to update only points with a smaller lsn (this does not work for new inserts and deletes)
        before = payload.get("before") or {}
        point_payload = {"in_stock": row["stock"] > 0, "price_cents": row["price_cents"]}
        if op in ("c", "r") or before.get("title") != row["title"] or before.get("description") != row["description"]:
            vector = self.embed.encode(f"{row['title']} {row['description']}")
            self.vec.upsert(
                collection="products",
                point_id=product_id,
                vector=vector,
                payload=point_payload
            )
        else:
            # The text has not changed: update only stock and price, so that in_stock in the vector store does not go stale;
            # select the point with a has_id filter: on replay it may already have been deleted by a later delete event, and selecting by ID would fail with No point with id … found
            self.vec.set_payload(collection="products", filter={"must": [{"has_id": [product_id]}]}, payload=point_payload)
```

Putting these two pieces of code side by side immediately makes the **engineering cost paid by "unbundling databases"** concrete: you must not only maintain PostgreSQL but also operate Debezium connectors, a Kafka cluster, a Schema Registry, an Elasticsearch cluster, a vector database, and a set of consumer processes with dead-letter queues and monitoring alerts; and any cross-system query (such as "vector retrieval after real-time filtering by stock") must carefully handle the replication lag between the primary database and the derived views.

## Why has "single-database multi-model convergence" come back so strongly ten years later?

If DDIA Chapter 12 paints "unbundling databases" so elegantly, why has the industry in recent years instead seen a vigorous wave of "dropping Kafka / dropping microservices / single-database convergence"? The book actually warns in the same section that running multiple pieces of infrastructure is itself complex, and that if one technology can meet all your needs, you are most likely best off simply using it (see the [twelfth post](/en/posts/ddia-12/)). Looking back, three reasons drive this comeback:

### The single-machine hardware dividend and the renewed payoff of the COST principle
In the [first post](/en/posts/ddia-01/) we mentioned the tug of war between scaling up and scaling out. Over the past decade, the specs of a single cloud server have kept rising: today a high-end cloud instance can have **128 vCPUs, 1 TB of memory, and local NVMe SSDs with millions of IOPS**.
By contrast, the "**distributed tax**" in an unbundled architecture has not decreased at all—data is encoded into WAL in PostgreSQL, parsed into JSON/Avro by Debezium, written over the network into Kafka and replicated into three copies, then deserialized by Flink/Python, copied in memory, re-serialized, and sent to Elasticsearch and the vector store. For a great many internet and enterprise applications, a single-machine PostgreSQL with sensible indexes and read-only replicas can easily swallow the entire load; forcing an unbundled architecture on them just burns considerable compute on serialization and network round trips.

### The "missing Unix shell" leading to glue code and an operational quagmire
In the "unbundling databases" section of Chapter 12, Kleppmann was very candid about one shortcoming of the unbundling route: the unbundled database world does not yet have its own Unix shell. He would very much like to be able to simply declare `mysql | elasticsearch` and have all the documents in MySQL indexed into Elasticsearch, with subsequent changes applied continuously and automatically, without writing custom code.
Ten years later, although we have Kafka Connect, Debezium, and Flink SQL, we are still far from the Unix pipe ideal of "zero configuration, natural backpressure". In real production environments, a single `ALTER TABLE` changing a column type in the source database, CDC slot backlog filling up the disk, a downstream ES mapping conflict stalling the entire consumption chain, and rate limiting during a full backfill—each of these needs senior data engineers keeping watch over the long term. By contrast, typing `CREATE INDEX CONCURRENTLY` in a single database, with the database kernel handling snapshot scans and incremental catch-up, is a much smaller mental burden (on failure it leaves behind an invalid index; drop it and rebuild).

### The AI era's hard requirement for data locality and transactional consistency in hybrid search
The most direct catalyst for this round of single-database convergence is generative AI (RAG and agents). In early AI applications it was popular to store text chunks in specialized vector databases (Pinecone/Milvus) and business metadata in a relational database. But engineers soon hit two walls:
* **The real-time difficulty of permission and state synchronization**: in enterprise knowledge bases or e-commerce scenarios, if a confidential document was just set by an administrator to "executives only", or a product just sold out, even a 500-millisecond asynchronous CDC delay causes the vector store to return unauthorized data or invalid products;
* **The cross-network dilemma of pre-filtering**: if a user wants the vector Top-5 among only the 500 documents that are "from the past 7 days, status approved, and belonging to the current team", an unbundled architecture has to shuttle ID sets back and forth between the relational database and the vector store, or redundantly store many volatile business fields in the vector store; whereas in PostgreSQL, the relational conditions, JSONB tags, and HNSW vector index live in the same shared memory buffer pool, and the query optimizer can dynamically choose the optimal filtering path.

## The irreplaceability of unbundling databases: where is its real home turf?

Affirming the pragmatic value of single-database convergence by no means implies that DDIA Chapter 12's insights are outdated. Quite the opposite: **unbundling databases is not meant to replace a single database for routine CRUD, but to break through the physical ceiling of a single-machine kernel in "isolation, computation shape, and organizational scale"**. When a business crosses a certain threshold, single-database multi-model convergence collapses quickly, and only then does the power of an unbundled architecture truly show:

### Resource isolation under extreme load and the "noisy neighbor" disaster
The biggest hidden danger of the single-database multi-model approach is **fate sharing**. Complex wildcard aggregations in full-text search, high-dimensional floating-point distance computations in vector indexes, and scheduled analytical reports are all classic CPU and memory bandwidth hogs; core order and payment transactions, on the other hand, require sub-millisecond, extremely stable tail latency (see the tail latency amplification effect in the [first post](/en/posts/ddia-01/)).
Cramming all models into the same PostgreSQL instance is like putting heavy trucks and an ambulance on the same one-way street: the moment someone on the operations team runs a `JSONB` aggregation query that misses its index and occupies the CPU and disk bandwidth for a long time, the site's core ordering endpoint slows down with it. An unbundled architecture erects a physical firewall between systems through the **asynchronous event log**—even if the downstream search cluster or analytics engine maxes out its CPU or goes down entirely, messages simply pile up quietly in Kafka's disk queue, and the core transaction database remains rock solid.

### Derived state needs "complex stateful stream computation", not simple indexes
What a single-database kernel can maintain for you is essentially a **mechanical mapping of individual rows** (B-trees, inverted indexes, and vector indexes are all transformations of single-row fields). But modern data-intensive applications rely heavily on **state aggregations across time and across multiple records** (see the [eleventh post](/en/posts/ddia-11/) for details):
* A real-time risk control system needs to count "the number of failed logins for the same device fingerprint in a sliding window over the past 5 minutes";
* An ad billing system needs to join the "impression stream" with the late-arriving "click stream" by session window (a stream-stream join);
* A recommendation system needs to update feature vectors in real time based on the user's last 20 clicks.

If this kind of logic is forced into database triggers or stored procedures, it not only locks up write throughput but also turns version control, dependency management, and rolling upgrades into a nightmare (as DDIA Chapter 12 points out in its critique, a database has never been an ideal environment for running general application code). At that point, handing the immutable event stream to dedicated stream processors like Flink or Kafka Streams—which maintain state locally (often in RocksDB) and can recover state after a failure (Flink via checkpoint snapshots, Kafka Streams via changelog topics)—is the more appropriate choice.

### Fan-out from one source and reversible architectural evolution
When a company's data must simultaneously serve **online search, a real-time data warehouse (Iceberg/ClickHouse), a machine learning feature platform, financial reconciliation, and compliance auditing**—five completely different downstream consumers—you cannot mount eight kinds of extension indexes on the OLTP primary, or open eight logical replication slots reading the primary's WAL directly (a replication slot backlog will fill the primary's disk outright).
At that point, a Kafka-centered log bus demonstrates the architectural multiplier effect of "**write once, consume independently in many places**": the system of record only needs to output one standard change stream to the bus, and each downstream team can consume at its own pace, build the storage engine best suited to its query patterns, and even, when it needs to restructure its data, start a new consumer group and replay the full dataset from the beginning of a topic with log compaction enabled—achieving risk-controlled, incremental evolution.

## An architecture decision framework: finding your "complexity tipping point"

There is no silver bullet in engineering. The core skill of a good architect is **recognizing the current stage, and never paying today's distributed complexity in advance for a scale that may not arrive even three years from now**. We can use the following three-stage evolution path and the "complexity tipping point checklist" to guide actual decisions:

### A three-stage progressive evolution path
1. **Stage 1: single-database multi-model convergence** (0 → growth phase)
   * **Architecture**: a single highly available PostgreSQL deployment (one primary, multiple replicas), with native relational tables for core transactions, `JSONB` for fast-iterating business attributes, `GIN` full-text search and `pgvector` for early search and AI needs, and even `FOR UPDATE SKIP LOCKED` as a lightweight task queue.
   * **Core benefit**: fastest development speed, strong consistency holds naturally (when reads go to the primary), zero distributed glue code.
2. **Stage 2: partial decoupling via transactional outbox** (growth → scaling phase)
   * **Architecture**: when specific heavy loads (such as high-traffic full-text search, slow asynchronous notifications, external system synchronization) start to interfere with the primary's latency, **do not rush to rewrite the whole architecture**. Instead, introduce a **transactional outbox table** in the primary, and use Debezium to deliver changes asynchronously to a separate Elasticsearch or cache cluster.
   * **Core benefit**: preserves the local ACID atomicity of primary writes, while peeling off the heaviest read traffic into a separate failure domain.
3. **Stage 3: full unbundling around the event stream** (very large scale / multi-team collaboration)
   * **Architecture**: when write throughput breaks the single-machine limit, downstream derived systems exceed 3–4, and complex multi-stream window computations appear, formally establish the dataflow architecture of "immutable event log (Kafka) + dedicated stream processors (Flink) + heterogeneous derived stores".

### Architecture tipping point checklist (when to move from "single-database convergence" to "unbundling"?)
Before deciding to introduce a new external storage or stream processing component, go through the following five questions one by one—**if more than three of the answers are "no", staying with the single-database multi-model approach is usually the wiser choice**:

* **Throughput and capacity tipping point**: has a single table exceeded hundreds of millions of rows / several TB, or has peak write throughput approached the single machine's write limit?
* **Latency and isolation tipping point**: have non-core search or analytical queries materially degraded the P99 tail latency of core transaction endpoints?
* **Computation shape tipping point**: does the derived view depend on time-window aggregations across multiple events, multi-stream joins, or external model inference (rather than index mappings of individual rows)?
* **Downstream reuse tipping point**: does the same data change need to drive three or more downstream systems that are independent of one another and update at different frequencies?
* **Team size tipping point**: do you have a dedicated infrastructure/data platform team that can maintain the monitoring, disaster recovery, and schema evolution of CDC, message queues, and stream jobs over the long term?

## Glossary

| English | Chinese | Meaning |
| :--- | :--- | :--- |
| unbundling databases | 拆解数据库 | Taking apart the indexes, materialized views, and triggers built into a database, and composing multiple specialized systems with an event log |
| database inside-out | 把数据库里外翻过来 | An architectural pattern centered on dataflow, composing storage systems with application code and stream processors |
| multi-model database | 多模数据库 | Supporting relational, document, full-text, graph, vector, and other data models simultaneously in a single database kernel |
| polyglot persistence | 多语言持久化 | Combining multiple specialized data storage systems in one application for different data workloads |
| system of record | 记录系统 | The source database holding the authoritative truth of the data; all other derived views are generated from its change stream |
| transactional outbox | 事务性发件箱 | A pattern where a message table is written synchronously in the local business transaction, and an asynchronous relay delivers it to a message broker |
| fate sharing | 共享命运 | Multiple components deployed in the same process or physical resource pool, where one component's overload or crash drags down the others |
| hybrid search | 混合检索 | Combining scalar filtering, keyword full-text matching, and high-dimensional vector similarity for joint ranking in a single query |

Returning to the book's overall perspective, **"unbundling databases" and "single-database multi-model convergence" have never been an either-or holy war; they are the eternal pendulum of data systems between "depth of integration" and "breadth of composition"**. When single-machine hardware and single-kernel indexes can cover the scope of your business, convergence brings unmatched simplicity and certainty; and when data scale, computational complexity, and the organizational division of labor burst through the bounds of a single machine, the unbundling philosophy built on the spine of an immutable log remains our foremost guide for building large-scale reliable systems.
