# Architecture and compatibility audit

This is a repository audit. Actual collection names/counts, deployed configuration,
backups, server topology and resource measurements are operator-owned evidence.
No production connection was made during implementation.

## Application surface

The frontend is React/TypeScript/Vite, Redux Toolkit and React Router. It includes
student, faculty, HOD, institution, placement, assigned-year coordinator and counsellor
dashboards, global search, achievement review, charts, and spreadsheet/PDF exports.
`frontend/src/utils/api.ts` retains its existing base URL, token handling, academic-year
header, response caching and request de-duplication. No frontend API contract changed.

Express mounts auth, students, achievements, academics, analytics, notifications,
search, scoring, certifications, Cambridge, activities, projects, coding challenges,
leadership, co-curricular, extra-curricular, physical fitness, faculty and counsellor
routes under `/mad`. The proxy-facing frontend default remains `/student_profile/mad`.
See `repository-inventory.json` for every source module's imports, database operation
counts, connection locations and background-job locations, without credential values.

Auth retains bcrypt hashes and password hooks, JWT payload IDs/expiry/refresh behavior,
student roll-number login normalization, employee-code/counsellor login lookup,
role checks, faculty/counsellor compatibility, and assigned-year restrictions.
Student IDs are supplied roll numbers, not a server-side sequence. User email is
derived from the normalized roll number by the existing registration controller.
Registration now commits User, Student and Profile together, with PostgreSQL uniqueness
as the final concurrent-registration guard. Returned IDs remain the same ObjectId strings.

Multer upload limits/types, filenames, local file paths, URL generation and replacement
behavior remain. Files are external to database transactions: an aborted upload can
leave a new unused file, and replacing/removing a proof is not transactionally reversible.
Back up and verify uploads independently. Do not perform file-changing smoke tests
against production while writes are frozen.

Scoring uses nine score stores plus module/year-specific scoring services, a weighted
overall scoring engine, process-local caches and event-triggered recalculation. Stored
scores are copied unchanged. Recalculation events defer until transaction commit;
the underlying module update, score store and notification commit together. Background
overall-score recalculation can still fail separately, as before; its failure is logged
without record contents. Validate stored/recalculated differences in rehearsal.

Some GET endpoints can write: profile retrieval can create a Profile, and score reads
can update Student scores. Freeze all writers, not only POST/PUT/DELETE requests.
Redis is optional with the existing memory fallback; `REDIS_DISABLED=true` disables
connections for isolated tests. Frontend, Redis and process-local caches must be
refreshed at cutover to avoid presenting stale MongoDB-derived data.

No payment ledger, payment-verification model, tournament/draw-sheet model or distinct
event-registration model exists in the audited sources. Scholarships/concessions,
placement drive applicants, activities and achievements do exist. Unknown live
collections are archived but block migration completion until explicitly mapped.

## Data architecture

`backend/database/catalog.js` derives declared fields, references and indexes from all
30 model schemas. `model-inventory.json` contains their exact field/type/reference and
index inventory; `schema.sql` is the generated, reviewable DDL. Both are regenerated
from local models; source document shape is independently inspected by the utility.

Application tables keep scalar fields in typed PostgreSQL columns, with NOT NULL for
declared required fields. Missing/null required fields block migration and remain
recoverable in the archive; they are never silently defaulted. Document views
reconstruct the old response shape; `_present` preserves missing versus explicit
null and `_extra` preserves undeclared metadata. String dates such as date-of-birth
remain strings; actual dates use `timestamptz`. A shared timestamp adapter preserves
supported expanded years and exact BSON millisecond instants across SQL writes,
hydration, date filters and recovery. Unsupported ranges and precision loss fail
preflight with redacted field-level errors. See
[timestamp fix verification](TIMESTAMP_FIX_AND_TEST_REPORT.md).
Existing JS numeric values use double
precision for compatibility; no financial rounding/conversion is silently applied.
Decimal128 or integers outside safe JS numeric range require an explicit mapping.

The existing ObjectId is retained as the application primary key (`text`), rather than
introducing UUID translation into every token, URL and request. New records still get
Mongoose-generated ObjectIds. The source archive maps `(run,collection,canonical BSON
source key)` to the legacy ID. Identical IDs in different collections remain distinct.

| Source models | PostgreSQL mapping and relationships |
| --- | --- |
| User | `app.users`: unique email; six existing roles |
| Student | `app.students`: unique user FK/roll; grouping, personal details, scores and scholarship metadata |
| Profile | `app.profiles`: unique Student FK; bounded nested skills/profile/coding metadata |
| Academic | `app.academics` + ordered `app.academic_subjects`; embedded IDs and unknown child metadata retained |
| Attendance | `app.attendances`: Student FK, semester/subject counters; no invented uniqueness |
| Counsellor | `app.counsellors` + ordered `app.counsellor_assignments`; roll strings and Student FKs remain separate kinds |
| Company | `app.companies` + ordered `app.company_applicants`; Student FK and placement status |
| Achievement | `app.achievements`: Student/verifier FKs and legacy VERIFIED status |
| Certification, CambridgeCertification, ActivityCertification | Separate typed module tables, Student/approver FKs, selected/approved values and proofs |
| Project, CodingChallenge, LeadershipActivity | Separate typed module tables, Student/approver FKs, team/project/event/appointment fields |
| CoCurricularActivity, ExtraCurricularActivity, PhysicalFitnessActivity | Separate typed module tables with their distinct scoring and approval fields |
| ActivityScore, CertificationScore, CommunicationScore, ProjectScore, CodingChallengeScore, LeadershipScore, CoCurricularScore, ExtraCurricularScore, PhysicalFitnessScore | Nine module score tables; each unique on Student/year; retain existing independent score semantics |
| ActivityScoreMap, CambridgeScoreMap | Unique level-to-score tables |
| Notification | User FK, type/message/read state; User/createdAt index |
| AuditLog | Modifier FK; polymorphic model + achievement ID verified independently at migration validation |

Separate module score tables intentionally preserve independent store/index behavior.
There is no speculative courses, departments, payments or tournament framework. Branch,
department and section strings are not silently merged into guessed canonical entities.

```mermaid
erDiagram
    users ||--o| students : identifies
    users ||--o| counsellors : identifies
    students ||--o| profiles : has
    students ||--o{ academics : has
    academics ||--o{ academic_subjects : contains
    students ||--o{ attendances : has
    counsellors ||--o{ counsellor_assignments : assigns
    students ||--o{ counsellor_assignments : references
    companies ||--o{ company_applicants : receives
    students ||--o{ company_applicants : applies
    students ||--o{ module_submissions : submits
    users ||--o{ module_submissions : approves
    students ||--o{ module_year_scores : earns
    users ||--o{ notifications : receives
    users ||--o{ auditlogs : modifies
```

`module_submissions` and `module_year_scores` summarize their separate module tables.
AuditLog's polymorphic references are checked by the validator, not a misleading FK
to one guessed achievement table. Source orphans/duplicates are never repaired in MongoDB.

## Storage interface

All 30 models use `src/persistence/model.ts`. Mongoose remains a local casting,
validation, hydration, population and password-hook layer. In PostgreSQL mode its
collection methods issue parameterized SQL through a bounded pool; there is no MongoDB
connection. Scalar predicates target typed columns; metadata paths are bound parameters.
`find`, projection, sort, skip/limit, count, distinct, insert/save, update/upsert and
soft deletion support the audited controller/service calls. Population uses Mongoose's
batched reference queries. The two existing aggregation shapes use explicit SQL joins
and grouping, including lateral aggregates for institution KPI hydration.

Unknown query/update/aggregation operators fail explicitly. Do not assume this adapter
implements arbitrary MongoDB features or third-party plugins. Legacy standalone bulk
import scripts using native connections or `bulkWrite` have not been converted into
operator-approved PostgreSQL import tools and must not be run. Normal marks/attendance
HTTP workflows use the SQL path. New feature queries require regression tests.

Every API request uses a PostgreSQL transaction, including GET requests that may write.
Successful responses are sent after commit; error responses roll back. Upserts serialize
per collection with transaction advisory locks to avoid predicate races. This favors
safety over maximum throughput; benchmark contention with representative concurrency.
Normal application deletion marks a row deleted and records its before-image. Repeated
child-array updates retain inactive historical rows. Migration code never deletes rows.

## Migration integrity and operational risks

The native source client uses only read commands and verifies authenticated effective
privileges against a conservative read-only allowlist. It disables BSON value promotion
so the archive retains original numeric types. Documents are stored as canonical
Extended JSON and SHA-256 hashes. No production URI, credentials or document values
are printed. Reports and recovery files are private and excluded from Git.

Copy order is Users, Students, other entities, then AuditLog. Typed FKs are deferred
within each batch; an orphan or cross-entity inconsistency fails rather than silently
dropping data. Checkpoints commit with records. Failed batches remain archived and
traceable without checkpoint advancement. No destructive conflict resolution exists.

Only one migration run/source snapshot owns a destination database. A changed snapshot
requires another database, not clearing the first one. Resume assumes a maintained
source freeze. Validation detects changes after a checkpoint but cannot make an active
source globally consistent. Change streams/dual writes are not enabled or assumed.

The original repository includes native MongoDB seed/import/cleanup/restore/sync scripts.
The Atlas sync drops destination collections and is not an independent immutable backup.
Direct execution of 63 native-connection legacy utilities is blocked by entry guards.
Automatic grade synchronization was removed from the deployment workflow, and push
deployment changed to manual dispatch. Startup automatic legacy imports now fail closed.
Runtime JWT fallbacks and embedded Compose credential defaults were removed. Credential
rotation and historical/legacy-script secrets remain an operator-controlled remediation
item; no values appear in this audit. Preserve live JWT secrets for session
compatibility while planning their independent rotation.

Indexes derive from declared uniqueness/queries plus justified Student grouping,
Academic semester, Attendance subject, Notification chronology and child-reference
indexes. Existing Academic/Attendance duplicate natural keys are not auto-deduplicated.
Unique indexes use PostgreSQL 15+ NULLS NOT DISTINCT. Review actual source indexes,
collations, sparse/partial/TTL behavior before production rehearsal; unsupported source
semantics require explicit work, never guessed translations.

Local embedded PostgreSQL tests cover all model mappings and key workflows. They do
not establish compatibility with unobserved production documents, a full VPS service
restart/reconnection, production performance, or a real MongoDB recovery restore.
Some analytics still load full cohorts because the frontend expects whole-cohort
statistics; existing paginated endpoints retain their pagination. Large-cohort memory
and end-to-end analytics timings require operator benchmarks before cutover.
