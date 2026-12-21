# Admin and counsellor dashboard performance review

Repository-only review, 2026-12-19. Operator reports roughly two minutes for admin
loading. No production endpoint/database, VPS resource reading or live query plan
was accessed, and no speedup has been measured or implemented by this review.

## Observed code paths

- `src/controllers/analyticsController.ts`: institution overview and HOD handlers
  fetch students and full records across around twenty related datasets, then
  compute summaries/maps in JavaScript. Broad filters can include the roughly
  149,000 attendance records in the migration inventory. This is more data than
  a metrics card requires, even though the response may contain only summaries.
- `src/controllers/counsellorController.ts`: dashboard loads ten complete
  submission modules, with populated student/user data. It repeatedly filters
  submissions and attendance/academics inside per-student loops. All history is
  loaded even before its tab is used.
- `database/filter.js`: scalar Mongo-style $in compiles to one OR comparison per
  value. Institution student filters can therefore produce thousands of clauses,
  repeated across many queries. Homogeneous scalar ID filters can instead use
  typed ANY arrays or a SQL join to filtered students. Preserve mixed/null/array
  semantics in other compatibility cases.
- `src/server.ts` mounts databaseTransaction for /mad; the middleware acquires a
  connection/transaction for the whole request. `database/pool.js` directs every
  query in that request to that one client. Promise.all in a handler consequently
  does not provide independent query connections. Waiting for Redis or doing
  JavaScript work also keeps the database connection occupied. Cache hits happen
  after acquiring that connection.
- `frontend/src/pages/CounsellorAdminDuplicateDashboard.tsx` fetches institution
  overview and then registry data sequentially before finishing loading.
- Backend Redis and memory fallback already exist. Analytics handlers already
  use cache keys and TTLs, and frontend api.ts caches/deduplicates requests. Cold
  work, cache hit rates, concurrent misses, correct filter/scope keys and mutation
  invalidation need measurement; installing another cache is not the first fix.
- Models and generated schema already contain several student/academicYear,
  attendance and student-filter indexes. An index is not proven absent or useful
  without inspecting the actual server catalog and plans.

## Recommended implementation order

1. Add opt-in redacted timings: route, total time, pool wait, query count/total SQL
   time, handler/serialization time, response bytes and cache hit/miss. Never log
   SQL parameter values, URLs containing credentials, authorization headers,
   student records or passwords. Measure cold/warm and concurrent requests using
   the same filters and role. Browser Network timings distinguish server wait,
   transfer and rendering; request names/timings/sizes are enough to share.
2. Add native PostgreSQL summary queries for institution/HOD analytics. Compute
   counts, approved totals, attendance sums and CGPA groupings in SQL using typed
   columns and pre-aggregations keyed by student. Avoid fan-out joins that multiply
   counts. Select only summary fields, not complete JSON document views/rawItems.
   Preserve every existing rule for zero/missing grades, semesters, active rows,
   authorization, academic year and department/section filters.
3. Separate summary, registry, charts and history loading. Paginate lists and
   history (for example 25–50 records); fetch proof/details on demand and use
   stable ordering/cursor pagination. Render summary immediately and load other
   tabs separately. Charts must aggregate the complete authorized dataset, not
   merely the current page. Keep CSV/full exports separate and preferably streamed.
4. Optimize homogeneous scalar ID filters to typed arrays/SQL joins with semantic
   regression tests. Replace repeated per-student Array.filter scans with grouped
   maps where SQL aggregation is not yet available.
5. Audit each GET route before changing transaction behavior: some existing reads
   may trigger score/profile writes. Pure reads should not hold a write-style
   request transaction across Redis/network/CPU work. Use short explicit read
   snapshots where consistency is needed; retain atomic transactions for all
   mutations, audit entries and notifications. Bound parallel queries to measured
   pool capacity; do not turn twenty queries into an uncontrolled pool fan-out.
6. Measure existing Redis hits and miss storms. Cache authorized filter-specific
   summaries with short TTLs and single-flight cold computation, with explicit
   invalidation for imports and business writes. Cache scope must include the
   effective role/data scope and academic/filter dimensions. Neither adding TTL
   alone nor increasing Nginx request timeouts fixes a slow cold query.
7. Inspect SELECT plans and index usage. Use EXPLAIN first; selectively use EXPLAIN
   (ANALYZE, BUFFERS) on known read-only SELECTs, since ANALYZE executes the query
   and adds overhead. Check statistics freshness and actual existing indexes before
   adding targeted filter/join indexes. No blanket index creation or PostgreSQL
   RAM/connection changes are justified by this repository review.

Keep the current small pool initially; total connections multiply across PM2
workers. Tune only after measuring CPU, memory, disk latency, pool waits and query
costs, accounting for the shared PostgreSQL instance, MongoDB, Redis and Node.js.
Do not re-migrate data, recreate accounts, disable authorization or change mapped
storage representations as a performance shortcut. Performance-only controller,
read-query and frontend changes can normally preserve the current migration
fingerprint; changes to hashed schema/storage/codec files need separate review.

## Validation and practical goals

Compare old/new metrics and account/student scope on the same fixtures, including
all filter combinations, missing/null data, legacy references and soft-deleted
rows. Test response compatibility, proof URLs, pagination/export completeness,
authorization and mutation rollback. Benchmark cold/warm and concurrent loads
with a dataset representative of the real row counts. Unit tests alone cannot
establish a production latency result.

An initial engineering goal is a usable first summary within 2–3 seconds and
cached summaries under one second under representative load. These are proposed
targets, not measured guarantees. Record p50/p95, payload size and SQL work before
and after. No tests were run for this documentation-only review.

PostgreSQL references:

- https://www.postgresql.org/docs/16/using-explain.html
- https://www.postgresql.org/docs/16/sql-explain.html
- https://www.postgresql.org/docs/16/pgstatstatements.html

Use pg_stat_statements if already enabled. Enabling shared_preload_libraries may
require a restart; do not install/enable it or restart the shared instance as part
of initial diagnosis without the operator's separate server plan.
