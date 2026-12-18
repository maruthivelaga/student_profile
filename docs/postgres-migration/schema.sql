CREATE SCHEMA IF NOT EXISTS app;

CREATE SCHEMA IF NOT EXISTS migration;

CREATE TABLE IF NOT EXISTS migration.runs (
      id text PRIMARY KEY, source_identity text NOT NULL, mapping_version text NOT NULL,
      status text NOT NULL DEFAULT 'copying', created_at timestamptz NOT NULL DEFAULT now(),
      validated_at timestamptz, source_manifest jsonb NOT NULL DEFAULT '{}'::jsonb);

CREATE TABLE IF NOT EXISTS migration.source_documents (
      run_id text NOT NULL REFERENCES migration.runs(id), collection text NOT NULL, source_key text NOT NULL,
      legacy_id text, document jsonb NOT NULL, source_hash text NOT NULL, PRIMARY KEY(run_id,collection,source_key));

CREATE TABLE IF NOT EXISTS migration.checkpoints (
      run_id text NOT NULL REFERENCES migration.runs(id), collection text NOT NULL,
      last_key jsonb, copied bigint NOT NULL DEFAULT 0, complete boolean NOT NULL DEFAULT false,
      PRIMARY KEY(run_id,collection));

CREATE TABLE IF NOT EXISTS migration.failures (
      run_id text NOT NULL REFERENCES migration.runs(id), collection text NOT NULL, source_key text NOT NULL,
      error_code text NOT NULL, resolved boolean NOT NULL DEFAULT false, PRIMARY KEY(run_id,collection,source_key));

CREATE TABLE IF NOT EXISTS migration.approvals (
      singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), run_id text NOT NULL REFERENCES migration.runs(id),
      approved_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE IF NOT EXISTS migration.validation_seen (
      validation_id text NOT NULL,collection text NOT NULL,source_key text NOT NULL,
      PRIMARY KEY(validation_id,collection,source_key));

CREATE TABLE IF NOT EXISTS migration.validation_issues (
      validation_id text NOT NULL,run_id text NOT NULL REFERENCES migration.runs(id),collection text NOT NULL,
      source_key text NOT NULL,issue_code text NOT NULL,PRIMARY KEY(validation_id,collection,source_key,issue_code));

CREATE TABLE IF NOT EXISTS migration.validation_unique_keys (
      validation_id text NOT NULL,collection text NOT NULL,index_name text NOT NULL,key_hash text NOT NULL,source_key text NOT NULL,
      PRIMARY KEY(validation_id,collection,index_name,source_key));

CREATE INDEX IF NOT EXISTS validation_unique_keys_group_idx ON migration.validation_unique_keys(validation_id,collection,index_name,key_hash);

CREATE TABLE IF NOT EXISTS app.change_journal (
      sequence bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, collection text NOT NULL, legacy_id text NOT NULL,
      operation text NOT NULL, before_record jsonb, after_record jsonb, occurred_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE IF NOT EXISTS app."academics" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"semester" double precision NOT NULL,
"sgpa" double precision NOT NULL,
"activeBacklogs" double precision,
"clearedBacklogs" double precision,
"rGradeCount" double precision,
"iGradeCount" double precision,
"crtAttendance" double precision,
"crtPerformance" double precision,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "academics_studentId_idx" ON app."academics" ("studentId");

CREATE TABLE IF NOT EXISTS app."achievements" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"type" text NOT NULL,
"title" text NOT NULL,
"issuer" text NOT NULL,
"description" text,
"date" timestamptz NOT NULL,
"fileUrl" text,
"status" text,
"remarks" text,
"verifiedBy" text,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "achievements_studentId_idx" ON app."achievements" ("studentId");

CREATE TABLE IF NOT EXISTS app."activitycertifications" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"activityName" text NOT NULL,
"category" text NOT NULL,
"activityLevel" text NOT NULL,
"studentSelectedLevel" text NOT NULL,
"facultyApprovedLevel" text,
"calculatedScore" double precision NOT NULL,
"facultyApprovedScore" double precision,
"certificateFile" text NOT NULL,
"provider" text NOT NULL,
"certificateNumber" text,
"issueDate" timestamptz NOT NULL,
"status" text,
"remarks" text,
"approvedBy" text,
"approvedAt" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "activitycertifications_studentId_academicYear_idx" ON app."activitycertifications" ("studentId","academicYear");

CREATE INDEX IF NOT EXISTS "activitycertifications_status_idx" ON app."activitycertifications" ("status");

CREATE TABLE IF NOT EXISTS app."activityscores" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"totalPoints" double precision NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "activityscores_studentId_academicYear_unique" ON app."activityscores" ("studentId","academicYear") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."activityscoremaps" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"level" text NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "activityscoremaps_level_unique" ON app."activityscoremaps" ("level") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."attendances" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"semester" double precision NOT NULL,
"subjectCode" text NOT NULL,
"subjectName" text NOT NULL,
"attended" double precision NOT NULL,
"total" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "attendances_studentId_idx" ON app."attendances" ("studentId");

CREATE TABLE IF NOT EXISTS app."auditlogs" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"achievementId" text NOT NULL,
"achievementModel" text NOT NULL,
"achievementModule" text NOT NULL,
"previousStatus" text NOT NULL,
"newStatus" text NOT NULL,
"previousScore" double precision,
"updatedScore" double precision,
"previousRemarks" text,
"updatedRemarks" text,
"facultyName" text NOT NULL,
"modifiedBy" text NOT NULL,
"modificationDate" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "auditlogs_achievementId_idx" ON app."auditlogs" ("achievementId");

CREATE INDEX IF NOT EXISTS "auditlogs_modifiedBy_idx" ON app."auditlogs" ("modifiedBy");

CREATE TABLE IF NOT EXISTS app."cambridgecertifications" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"certificateName" text NOT NULL,
"provider" text NOT NULL,
"certificateNumber" text,
"issueDate" timestamptz NOT NULL,
"certificateLevel" text NOT NULL,
"studentSelectedLevel" text NOT NULL,
"facultyApprovedLevel" text,
"calculatedScore" double precision NOT NULL,
"facultyApprovedScore" double precision,
"certificateFile" text NOT NULL,
"status" text,
"remarks" text,
"approvedBy" text,
"approvedAt" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "cambridgecertifications_studentId_academicYear_idx" ON app."cambridgecertifications" ("studentId","academicYear");

CREATE INDEX IF NOT EXISTS "cambridgecertifications_status_idx" ON app."cambridgecertifications" ("status");

CREATE TABLE IF NOT EXISTS app."cambridgescoremaps" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"level" text NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "cambridgescoremaps_level_unique" ON app."cambridgescoremaps" ("level") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."certifications" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"certificateName" text NOT NULL,
"provider" text NOT NULL,
"completionDate" timestamptz,
"certificateCategory" text NOT NULL,
"studentSelectedCategory" text NOT NULL,
"facultyApprovedCategory" text,
"calculatedScore" double precision NOT NULL,
"facultyApprovedScore" double precision,
"certificateFile" text NOT NULL,
"status" text,
"remarks" text,
"approvedBy" text,
"approvedAt" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "certifications_studentId_academicYear_idx" ON app."certifications" ("studentId","academicYear");

CREATE INDEX IF NOT EXISTS "certifications_status_idx" ON app."certifications" ("status");

CREATE TABLE IF NOT EXISTS app."certificationscores" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"totalPoints" double precision NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "certificationscores_studentId_academicYear_unique" ON app."certificationscores" ("studentId","academicYear") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."cocurricularactivities" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"activityName" text NOT NULL,
"category" text NOT NULL,
"activityLevel" text NOT NULL,
"studentSelectedLevel" text NOT NULL,
"facultyApprovedLevel" text,
"calculatedScore" double precision NOT NULL,
"facultyApprovedScore" double precision,
"provider" text NOT NULL,
"certificateFile" text NOT NULL,
"certificateNumber" text,
"issueDate" timestamptz NOT NULL,
"status" text,
"remarks" text,
"approvedBy" text,
"approvedAt" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "cocurricularactivities_studentId_academicYear_idx" ON app."cocurricularactivities" ("studentId","academicYear");

CREATE INDEX IF NOT EXISTS "cocurricularactivities_status_idx" ON app."cocurricularactivities" ("status");

CREATE TABLE IF NOT EXISTS app."cocurricularscores" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"totalPoints" double precision NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "cocurricularscores_studentId_academicYear_unique" ON app."cocurricularscores" ("studentId","academicYear") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."codingchallenges" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"eventName" text NOT NULL,
"eventType" text NOT NULL,
"organizer" text NOT NULL,
"eventDate" timestamptz NOT NULL,
"platform" text NOT NULL,
"achievementCategory" text NOT NULL,
"studentSelectedCategory" text NOT NULL,
"facultyApprovedCategory" text,
"rank" text,
"teamName" text,
"teamMembers" text,
"description" text,
"certificateNumber" text,
"certificateFile" text NOT NULL,
"studentCalculatedScore" double precision NOT NULL,
"facultyApprovedScore" double precision,
"status" text,
"remarks" text,
"approvedBy" text,
"approvedAt" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "codingchallenges_studentId_academicYear_idx" ON app."codingchallenges" ("studentId","academicYear");

CREATE INDEX IF NOT EXISTS "codingchallenges_status_idx" ON app."codingchallenges" ("status");

CREATE TABLE IF NOT EXISTS app."codingchallengescores" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"totalPoints" double precision NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "codingchallengescores_studentId_academicYear_unique" ON app."codingchallengescores" ("studentId","academicYear") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."communicationscores" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"totalPoints" double precision NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "communicationscores_studentId_academicYear_unique" ON app."communicationscores" ("studentId","academicYear") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."companies" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"name" text NOT NULL,
"role" text NOT NULL,
"packageAmount" double precision NOT NULL,
"dateOfVisit" timestamptz NOT NULL,
"status" text,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision,
"eligibilityCriteria" jsonb);

CREATE TABLE IF NOT EXISTS app."counsellors" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"userId" text NOT NULL,
"empCode" text NOT NULL,
"name" text NOT NULL,
"phone" text NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "counsellors_userId_unique" ON app."counsellors" ("userId") NULLS NOT DISTINCT;

CREATE UNIQUE INDEX IF NOT EXISTS "counsellors_empCode_unique" ON app."counsellors" ("empCode") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."extracurricularactivities" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"activityName" text NOT NULL,
"category" text NOT NULL,
"studentSelectedCategory" text NOT NULL,
"facultyApprovedCategory" text,
"activityLevel" text,
"studentSelectedLevel" text,
"facultyApprovedLevel" text,
"calculatedScore" double precision NOT NULL,
"facultyApprovedScore" double precision,
"provider" text NOT NULL,
"certificateFile" text NOT NULL,
"certificateNumber" text,
"issueDate" timestamptz NOT NULL,
"status" text,
"remarks" text,
"approvedBy" text,
"approvedAt" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "extracurricularactivities_studentId_academicYear_idx" ON app."extracurricularactivities" ("studentId","academicYear");

CREATE INDEX IF NOT EXISTS "extracurricularactivities_status_idx" ON app."extracurricularactivities" ("status");

CREATE TABLE IF NOT EXISTS app."extracurricularscores" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"totalPoints" double precision NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "extracurricularscores_studentId_academicYear_unique" ON app."extracurricularscores" ("studentId","academicYear") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."leadershipactivities" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"organizationName" text NOT NULL,
"leadershipRole" text NOT NULL,
"studentSelectedRole" text NOT NULL,
"facultyApprovedRole" text,
"leadershipPosition" text,
"duration" text NOT NULL,
"appointmentDate" timestamptz,
"description" text,
"appointmentLetter" text NOT NULL,
"studentCalculatedScore" double precision NOT NULL,
"facultyApprovedScore" double precision,
"status" text,
"remarks" text,
"approvedBy" text,
"approvedAt" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "leadershipactivities_studentId_academicYear_idx" ON app."leadershipactivities" ("studentId","academicYear");

CREATE INDEX IF NOT EXISTS "leadershipactivities_status_idx" ON app."leadershipactivities" ("status");

CREATE TABLE IF NOT EXISTS app."leadershipscores" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"totalPoints" double precision NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "leadershipscores_studentId_academicYear_unique" ON app."leadershipscores" ("studentId","academicYear") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."notifications" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"userId" text NOT NULL,
"title" text NOT NULL,
"message" text NOT NULL,
"isRead" boolean,
"type" text,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE TABLE IF NOT EXISTS app."physicalfitnessactivities" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"activityName" text NOT NULL,
"eventName" text NOT NULL,
"organizer" text NOT NULL,
"eventDate" timestamptz NOT NULL,
"certificateFile" text NOT NULL,
"certificateNumber" text,
"description" text,
"status" text,
"remarks" text,
"approvedBy" text,
"approvedAt" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "physicalfitnessactivities_studentId_academicYear_idx" ON app."physicalfitnessactivities" ("studentId","academicYear");

CREATE INDEX IF NOT EXISTS "physicalfitnessactivities_status_idx" ON app."physicalfitnessactivities" ("status");

CREATE TABLE IF NOT EXISTS app."physicalfitnessscores" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"totalPoints" double precision NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "physicalfitnessscores_studentId_academicYear_unique" ON app."physicalfitnessscores" ("studentId","academicYear") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."profiles" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"resumeUrl" text,
"dateOfBirth" text,
"tenthMarks" text,
"tenthMarksImageUrl" text,
"interMarks" text,
"interMarksImageUrl" text,
"vsatRank" text,
"vsatRankImageUrl" text,
"eamcetRank" text,
"eamcetRankImageUrl" text,
"jeeMainsImageUrl" text,
"profileCompletion" double precision,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision,
"skills" jsonb,
"profiles" jsonb,
"codingMetrics" jsonb);

CREATE UNIQUE INDEX IF NOT EXISTS "profiles_studentId_unique" ON app."profiles" ("studentId") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."projects" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"projectTitle" text NOT NULL,
"projectDescription" text NOT NULL,
"projectLevel" text NOT NULL,
"studentSelectedLevel" text NOT NULL,
"facultyApprovedLevel" text,
"technologiesUsed" jsonb,
"projectDuration" text NOT NULL,
"teamMembers" text NOT NULL,
"repositoryUrl" text,
"demoUrl" text,
"supportingDocuments" jsonb,
"calculatedScore" double precision NOT NULL,
"facultyApprovedScore" double precision,
"status" text,
"remarks" text,
"approvedBy" text,
"approvedAt" timestamptz,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE INDEX IF NOT EXISTS "projects_studentId_academicYear_idx" ON app."projects" ("studentId","academicYear");

CREATE INDEX IF NOT EXISTS "projects_status_idx" ON app."projects" ("status");

CREATE TABLE IF NOT EXISTS app."projectscores" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"studentId" text NOT NULL,
"academicYear" double precision NOT NULL,
"totalPoints" double precision NOT NULL,
"score" double precision NOT NULL,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "projectscores_studentId_academicYear_unique" ON app."projectscores" ("studentId","academicYear") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."students" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"userId" text NOT NULL,
"rollNumber" text NOT NULL,
"branch" text NOT NULL,
"department" text NOT NULL,
"year" double precision NOT NULL,
"section" text NOT NULL,
"contactNumber" text,
"counselorName" text,
"counselorEmpCode" text,
"intermediatePercentage" double precision,
"hostelerStatus" text,
"gender" text,
"cgpa" double precision,
"attendancePct" double precision,
"overallScore" double precision,
"yearScores" jsonb,
"initialConcession" double precision,
"concessionPercentage" double precision,
"scholarshipEligible" boolean,
"scholarshipStatusHistory" jsonb,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "students_userId_unique" ON app."students" ("userId") NULLS NOT DISTINCT;

CREATE UNIQUE INDEX IF NOT EXISTS "students_rollNumber_unique" ON app."students" ("rollNumber") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app."users" (_present text[] NOT NULL,
_extra jsonb NOT NULL DEFAULT '{}'::jsonb,
_deleted boolean NOT NULL DEFAULT false,
"name" text NOT NULL,
"email" text NOT NULL,
"password" text NOT NULL,
"role" text NOT NULL,
"department" text,
"isProfileSetup" boolean,
"empCode" text,
"assignedYear" double precision,
"_id" text PRIMARY KEY,
"createdAt" timestamptz,
"updatedAt" timestamptz,
"__v" double precision);

CREATE UNIQUE INDEX IF NOT EXISTS "users_email_unique" ON app."users" ("email") NULLS NOT DISTINCT;

CREATE TABLE IF NOT EXISTS app.academic_subjects (
      academic_id text NOT NULL REFERENCES app.academics("_id") DEFERRABLE INITIALLY DEFERRED,
      ordinal integer NOT NULL, legacy_id text, code text NOT NULL, name text NOT NULL, internal_marks double precision NOT NULL,
      external_marks double precision NOT NULL,total_marks double precision NOT NULL,max_marks double precision,grade text NOT NULL,
      present text[] NOT NULL,extra jsonb NOT NULL DEFAULT '{}'::jsonb,active boolean NOT NULL DEFAULT true, PRIMARY KEY(academic_id,ordinal));

CREATE TABLE IF NOT EXISTS app.company_applicants (
      company_id text NOT NULL REFERENCES app.companies("_id") DEFERRABLE INITIALLY DEFERRED,
      ordinal integer NOT NULL,legacy_id text,student_id text NOT NULL REFERENCES app.students("_id") DEFERRABLE INITIALLY DEFERRED,
      status text,present text[] NOT NULL,extra jsonb NOT NULL DEFAULT '{}'::jsonb,active boolean NOT NULL DEFAULT true,PRIMARY KEY(company_id,ordinal));

CREATE TABLE IF NOT EXISTS app.counsellor_assignments (
      counsellor_id text NOT NULL REFERENCES app.counsellors("_id") DEFERRABLE INITIALLY DEFERRED,
      kind text NOT NULL CHECK(kind IN ('assignedStudentIds','assignedRollNumbers')),ordinal integer NOT NULL,
      student_id text REFERENCES app.students("_id") DEFERRABLE INITIALLY DEFERRED,roll_number text,active boolean NOT NULL DEFAULT true,
      PRIMARY KEY(counsellor_id,kind,ordinal));

CREATE INDEX IF NOT EXISTS company_applicants_student_idx ON app.company_applicants(student_id);

CREATE INDEX IF NOT EXISTS counsellor_assignments_student_idx ON app.counsellor_assignments(student_id);

CREATE INDEX IF NOT EXISTS academics_student_semester_idx ON app.academics("studentId",semester);

CREATE INDEX IF NOT EXISTS attendance_student_semester_subject_idx ON app.attendances("studentId",semester,"subjectCode");

CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON app.notifications("userId","createdAt" DESC);

CREATE INDEX IF NOT EXISTS students_department_year_section_idx ON app.students(department,year,section);

DO $migration$ BEGIN ALTER TABLE app."academics" ADD CONSTRAINT "academics_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."achievements" ADD CONSTRAINT "achievements_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."achievements" ADD CONSTRAINT "achievements_verifiedBy_fk"
          FOREIGN KEY ("verifiedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."activitycertifications" ADD CONSTRAINT "activitycertifications_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."activitycertifications" ADD CONSTRAINT "activitycertifications_approvedBy_fk"
          FOREIGN KEY ("approvedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."activityscores" ADD CONSTRAINT "activityscores_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."attendances" ADD CONSTRAINT "attendances_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."auditlogs" ADD CONSTRAINT "auditlogs_modifiedBy_fk"
          FOREIGN KEY ("modifiedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."cambridgecertifications" ADD CONSTRAINT "cambridgecertifications_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."cambridgecertifications" ADD CONSTRAINT "cambridgecertifications_approvedBy_fk"
          FOREIGN KEY ("approvedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."certifications" ADD CONSTRAINT "certifications_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."certifications" ADD CONSTRAINT "certifications_approvedBy_fk"
          FOREIGN KEY ("approvedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."certificationscores" ADD CONSTRAINT "certificationscores_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."cocurricularactivities" ADD CONSTRAINT "cocurricularactivities_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."cocurricularactivities" ADD CONSTRAINT "cocurricularactivities_approvedBy_fk"
          FOREIGN KEY ("approvedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."cocurricularscores" ADD CONSTRAINT "cocurricularscores_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."codingchallenges" ADD CONSTRAINT "codingchallenges_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."codingchallenges" ADD CONSTRAINT "codingchallenges_approvedBy_fk"
          FOREIGN KEY ("approvedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."codingchallengescores" ADD CONSTRAINT "codingchallengescores_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."communicationscores" ADD CONSTRAINT "communicationscores_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."counsellors" ADD CONSTRAINT "counsellors_userId_fk"
          FOREIGN KEY ("userId") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."extracurricularactivities" ADD CONSTRAINT "extracurricularactivities_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."extracurricularactivities" ADD CONSTRAINT "extracurricularactivities_approvedBy_fk"
          FOREIGN KEY ("approvedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."extracurricularscores" ADD CONSTRAINT "extracurricularscores_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."leadershipactivities" ADD CONSTRAINT "leadershipactivities_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."leadershipactivities" ADD CONSTRAINT "leadershipactivities_approvedBy_fk"
          FOREIGN KEY ("approvedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."leadershipscores" ADD CONSTRAINT "leadershipscores_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."notifications" ADD CONSTRAINT "notifications_userId_fk"
          FOREIGN KEY ("userId") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."physicalfitnessactivities" ADD CONSTRAINT "physicalfitnessactivities_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."physicalfitnessactivities" ADD CONSTRAINT "physicalfitnessactivities_approvedBy_fk"
          FOREIGN KEY ("approvedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."physicalfitnessscores" ADD CONSTRAINT "physicalfitnessscores_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."profiles" ADD CONSTRAINT "profiles_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."projects" ADD CONSTRAINT "projects_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."projects" ADD CONSTRAINT "projects_approvedBy_fk"
          FOREIGN KEY ("approvedBy") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."projectscores" ADD CONSTRAINT "projectscores_studentId_fk"
          FOREIGN KEY ("studentId") REFERENCES app."students"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

DO $migration$ BEGIN ALTER TABLE app."students" ADD CONSTRAINT "students_userId_fk"
          FOREIGN KEY ("userId") REFERENCES app."users"("_id") DEFERRABLE INITIALLY DEFERRED; EXCEPTION WHEN duplicate_object THEN NULL; END $migration$;

CREATE OR REPLACE VIEW app."academics_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra || jsonb_build_object('subjects',CASE WHEN t._extra ? 'subjects' THEN t._extra -> 'subjects' ELSE (SELECT COALESCE(jsonb_agg((SELECT jsonb_object_agg(k,v) FROM jsonb_each(jsonb_build_object('_id', c."legacy_id",'code', c."code",'name', c."name",'internalMarks', c."internal_marks",'externalMarks', c."external_marks",'totalMarks', c."total_marks",'maxMarks', c."max_marks",'grade', c."grade") || c.extra) kv(k,v) WHERE k=ANY(c.present)) ORDER BY c.ordinal),'[]'::jsonb)
        FROM app."academic_subjects" c WHERE c."academic_id"=t."_id" AND c.active) END)) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."academics" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."achievements_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."achievements" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."activitycertifications_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."activitycertifications" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."activityscores_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."activityscores" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."activityscoremaps_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."activityscoremaps" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."attendances_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."attendances" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."auditlogs_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."auditlogs" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."cambridgecertifications_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."cambridgecertifications" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."cambridgescoremaps_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."cambridgescoremaps" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."certifications_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."certifications" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."certificationscores_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."certificationscores" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."cocurricularactivities_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."cocurricularactivities" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."cocurricularscores_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."cocurricularscores" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."codingchallenges_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."codingchallenges" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."codingchallengescores_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."codingchallengescores" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."communicationscores_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."communicationscores" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."companies_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra || jsonb_build_object('applicants',CASE WHEN t._extra ? 'applicants' THEN t._extra -> 'applicants' ELSE (SELECT COALESCE(jsonb_agg((SELECT jsonb_object_agg(k,v) FROM jsonb_each(jsonb_build_object('_id', c."legacy_id",'studentId', c."student_id",'status', c."status") || c.extra) kv(k,v) WHERE k=ANY(c.present)) ORDER BY c.ordinal),'[]'::jsonb)
        FROM app."company_applicants" c WHERE c."company_id"=t."_id" AND c.active) END)) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."companies" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."counsellors_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra || jsonb_build_object('assignedStudentIds',CASE WHEN t._extra ? 'assignedStudentIds' THEN t._extra -> 'assignedStudentIds' ELSE (SELECT COALESCE(jsonb_agg(c.student_id ORDER BY c.ordinal),'[]'::jsonb)
        FROM app.counsellor_assignments c WHERE c.counsellor_id=t."_id" AND c.kind='assignedStudentIds' AND c.active) END) || jsonb_build_object('assignedRollNumbers',CASE WHEN t._extra ? 'assignedRollNumbers' THEN t._extra -> 'assignedRollNumbers' ELSE (SELECT COALESCE(jsonb_agg(c.roll_number ORDER BY c.ordinal),'[]'::jsonb)
        FROM app.counsellor_assignments c WHERE c.counsellor_id=t."_id" AND c.kind='assignedRollNumbers' AND c.active) END)) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."counsellors" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."extracurricularactivities_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."extracurricularactivities" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."extracurricularscores_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."extracurricularscores" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."leadershipactivities_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."leadershipactivities" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."leadershipscores_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."leadershipscores" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."notifications_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."notifications" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."physicalfitnessactivities_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."physicalfitnessactivities" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."physicalfitnessscores_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."physicalfitnessscores" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."profiles_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."profiles" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."projects_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."projects" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."projectscores_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."projectscores" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."students_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."students" t WHERE NOT t._deleted;

CREATE OR REPLACE VIEW app."users_documents" AS
      SELECT t.*, (SELECT COALESCE(jsonb_object_agg(k,v),'{}'::jsonb) FROM jsonb_each((to_jsonb(t) - '_present' - '_extra' - '_deleted') || t._extra) kv(k,v) WHERE k=ANY(t._present)) AS document FROM app."users" t WHERE NOT t._deleted;
