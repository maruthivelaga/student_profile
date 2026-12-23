'use strict';
const { catalog, q, table, sqlType, normalizedArrays } = require('./catalog');

function schemaSQL() {
  const statements = [
    'CREATE SCHEMA IF NOT EXISTS app', 'CREATE SCHEMA IF NOT EXISTS migration',
    `CREATE TABLE IF NOT EXISTS migration.runs (
      id text PRIMARY KEY, source_identity text NOT NULL, mapping_version text NOT NULL,
      status text NOT NULL DEFAULT 'copying', created_at timestamptz NOT NULL DEFAULT now(),
      validated_at timestamptz, source_manifest jsonb NOT NULL DEFAULT '{}'::jsonb)`,
    `CREATE TABLE IF NOT EXISTS migration.source_documents (
      run_id text NOT NULL REFERENCES migration.runs(id), collection text NOT NULL, source_key text NOT NULL,
      legacy_id text, document jsonb NOT NULL, source_hash text NOT NULL, PRIMARY KEY(run_id,collection,source_key))`,
    `CREATE TABLE IF NOT EXISTS migration.checkpoints (
      run_id text NOT NULL REFERENCES migration.runs(id), collection text NOT NULL,
      last_key jsonb, copied bigint NOT NULL DEFAULT 0, complete boolean NOT NULL DEFAULT false,
      PRIMARY KEY(run_id,collection))`,
    `CREATE TABLE IF NOT EXISTS migration.failures (
      run_id text NOT NULL REFERENCES migration.runs(id), collection text NOT NULL, source_key text NOT NULL,
      error_code text NOT NULL, resolved boolean NOT NULL DEFAULT false, PRIMARY KEY(run_id,collection,source_key))`,
    `CREATE TABLE IF NOT EXISTS migration.approvals (
      singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), run_id text NOT NULL REFERENCES migration.runs(id),
      approved_at timestamptz NOT NULL DEFAULT now())`,
    `CREATE TABLE IF NOT EXISTS migration.validation_seen (
      validation_id text NOT NULL,collection text NOT NULL,source_key text NOT NULL,
      PRIMARY KEY(validation_id,collection,source_key))`,
    `CREATE TABLE IF NOT EXISTS migration.validation_issues (
      validation_id text NOT NULL,run_id text NOT NULL REFERENCES migration.runs(id),collection text NOT NULL,
      source_key text NOT NULL,issue_code text NOT NULL,PRIMARY KEY(validation_id,collection,source_key,issue_code))`,
    `CREATE TABLE IF NOT EXISTS migration.validation_unique_keys (
      validation_id text NOT NULL,collection text NOT NULL,index_name text NOT NULL,key_hash text NOT NULL,source_key text NOT NULL,
      PRIMARY KEY(validation_id,collection,index_name,source_key))`,
    `CREATE INDEX IF NOT EXISTS validation_unique_keys_group_idx ON migration.validation_unique_keys(validation_id,collection,index_name,key_hash)`,
    `CREATE TABLE IF NOT EXISTS app.change_journal (
      sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, collection text NOT NULL, legacy_id text NOT NULL,
      operation text NOT NULL, before_record jsonb, after_record jsonb, occurred_at timestamptz NOT NULL DEFAULT now())`,
  ];
  const refs = [];
  for (const entry of catalog.values()) {
    const columns = ['_present text[] NOT NULL', "_extra jsonb NOT NULL DEFAULT '{}'::jsonb", '_deleted boolean NOT NULL DEFAULT false'];
    if(entry.collection==='profiles')columns.push(`legacy_student_id text,
      CHECK(COALESCE("studentId",legacy_student_id) IS NOT NULL),
      CHECK(legacy_student_id IS NULL OR ("studentId" IS NULL AND legacy_student_id ~ '^[a-fA-F0-9]{24}$'))`);
    for (const [key, field] of Object.entries(entry.fields)) {
      if (normalizedArrays[entry.collection]?.includes(key)) continue;
      columns.push(`${q(key)} ${sqlType(field)}${key === '_id' ? ' PRIMARY KEY' : field.required&&!(entry.collection==='profiles'&&key==='studentId') ? ' NOT NULL' : ''}`);
      if (field.ref) {
        const target = [...catalog.values()].find(e => e.name === field.ref);
        if (!target) throw new Error('Unmapped foreign key target');
        refs.push(`ALTER TABLE ${table(entry.collection)} ADD CONSTRAINT ${q(entry.collection + '_' + key + '_fk')}
          FOREIGN KEY (${q(key)}) REFERENCES ${table(target.collection)}("_id") DEFERRABLE INITIALLY DEFERRED`);
      }
    }
    statements.push(`CREATE TABLE IF NOT EXISTS ${table(entry.collection)} (${columns.join(',\n')})`);
    for (const [indexFields, options] of entry.indexes) {
      const keys = Object.keys(indexFields);
      const name = `${entry.collection}_${keys.join('_')}_${options.unique ? 'unique' : 'idx'}`;
      const indexed=keys.map(k=>entry.collection==='profiles'&&k==='studentId'?`(COALESCE("studentId",legacy_student_id))`:q(k));
      statements.push(`CREATE ${options.unique ? 'UNIQUE ' : ''}INDEX IF NOT EXISTS ${q(name)} ON ${table(entry.collection)} (${indexed.join(',')})${options.unique ? ' NULLS NOT DISTINCT' : ''}`);
    }
  }
  statements.push(
    // Existing PostgreSQL installations also need the new review metadata column.
    'ALTER TABLE app.profiles ADD COLUMN IF NOT EXISTS "profileDocumentReviews" jsonb',
    `CREATE TABLE IF NOT EXISTS app.academic_subjects (
      academic_id text NOT NULL REFERENCES app.academics("_id") DEFERRABLE INITIALLY DEFERRED,
      ordinal integer NOT NULL, legacy_id text, code text NOT NULL, name text NOT NULL, internal_marks double precision NOT NULL,
      external_marks double precision NOT NULL,total_marks double precision NOT NULL,max_marks double precision,grade text NOT NULL,
      present text[] NOT NULL,extra jsonb NOT NULL DEFAULT '{}'::jsonb,active boolean NOT NULL DEFAULT true, PRIMARY KEY(academic_id,ordinal))`,
    `CREATE TABLE IF NOT EXISTS app.company_applicants (
      company_id text NOT NULL REFERENCES app.companies("_id") DEFERRABLE INITIALLY DEFERRED,
      ordinal integer NOT NULL,legacy_id text,student_id text NOT NULL REFERENCES app.students("_id") DEFERRABLE INITIALLY DEFERRED,
      status text,present text[] NOT NULL,extra jsonb NOT NULL DEFAULT '{}'::jsonb,active boolean NOT NULL DEFAULT true,PRIMARY KEY(company_id,ordinal))`,
    `CREATE TABLE IF NOT EXISTS app.counsellor_assignments (
      counsellor_id text NOT NULL REFERENCES app.counsellors("_id") DEFERRABLE INITIALLY DEFERRED,
      kind text NOT NULL CHECK(kind IN ('assignedStudentIds','assignedRollNumbers')),ordinal integer NOT NULL,
      student_id text REFERENCES app.students("_id") DEFERRABLE INITIALLY DEFERRED,legacy_student_id text,roll_number text,active boolean NOT NULL DEFAULT true,
      CHECK(legacy_student_id IS NULL OR (kind='assignedStudentIds' AND student_id IS NULL AND roll_number IS NULL AND legacy_student_id ~ '^[a-fA-F0-9]{24}$')),
      PRIMARY KEY(counsellor_id,kind,ordinal))`,
    'CREATE INDEX IF NOT EXISTS company_applicants_student_idx ON app.company_applicants(student_id)',
    'CREATE INDEX IF NOT EXISTS counsellor_assignments_student_idx ON app.counsellor_assignments(student_id)',
    'CREATE INDEX IF NOT EXISTS academics_student_semester_idx ON app.academics("studentId",semester)',
    'CREATE INDEX IF NOT EXISTS attendance_student_semester_subject_idx ON app.attendances("studentId",semester,"subjectCode")',
    'CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON app.notifications("userId","createdAt" DESC)',
    'CREATE INDEX IF NOT EXISTS students_department_year_section_idx ON app.students(department,year,section)',
  );
  // Add FKs once; rerunning setup must not duplicate constraints.
  for (const statement of refs) {
    statements.push(`DO $migration$ BEGIN ${statement}; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$`);
  }
  const { documentExpression } = require('./storage');
  for (const entry of catalog.values()) {
    const selected=entry.collection==='profiles'?
      ['t._present','t._extra','t._deleted','t.legacy_student_id',...Object.keys(entry.fields).filter(k=>k!=='profileDocumentReviews').map(k=>k==='studentId'?`COALESCE(t."studentId",t.legacy_student_id) AS "studentId"`:`t.${q(k)}`)].join(','):'t.*';
    // PostgreSQL allows appending view columns, but existing column positions
    // must remain stable when upgrading an installation with legacy profiles.
    const appended=entry.collection==='profiles'&&entry.fields.profileDocumentReviews?', t."profileDocumentReviews"':'';
    statements.push(`CREATE OR REPLACE VIEW app.${q(entry.collection + '_documents')} AS
      SELECT ${selected}, ${documentExpression(entry)} AS document${appended} FROM ${table(entry.collection)} t WHERE NOT t._deleted`);
  }
  return statements.map(s => s + ';').join('\n\n');
}
module.exports = { schemaSQL };
