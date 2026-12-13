CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE EXTENSION IF NOT EXISTS "vector";

CREATE TYPE "UserRole" AS ENUM ('candidate', 'recruiter', 'admin');

CREATE TYPE "RemotePreference" AS ENUM ('remote', 'hybrid', 'onsite', 'any');

CREATE TYPE "ResumeStatus" AS ENUM ('uploaded', 'parsing', 'parsed', 'failed');

CREATE TYPE "SkillRelationType" AS ENUM ('prerequisite', 'related', 'parent');

CREATE TYPE "SkillSource" AS ENUM ('resume', 'manual', 'assessment');

CREATE TYPE "Seniority" AS ENUM ('intern', 'junior', 'mid', 'senior', 'lead');

CREATE TYPE "JobSkillImportance" AS ENUM ('required', 'preferred');

CREATE TYPE "ResourceType" AS ENUM ('course', 'video', 'article', 'book', 'project', 'docs');

CREATE TYPE "ResourceCost" AS ENUM ('free', 'paid');

CREATE TYPE "Difficulty" AS ENUM ('beginner', 'intermediate', 'advanced');

CREATE TYPE "RoadmapStepStatus" AS ENUM ('todo', 'in_progress', 'done', 'skipped');

CREATE TYPE "ApplicationStatus" AS ENUM ('saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn');

CREATE TYPE "FeedbackAction" AS ENUM ('view', 'save', 'apply', 'dismiss');

CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'candidate',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "profiles" (
    "user_id" UUID NOT NULL,
    "target_roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "location" TEXT,
    "remote_pref" "RemotePreference" NOT NULL DEFAULT 'any',
    "hours_per_week" INTEGER,
    "experience_years" DECIMAL(4,1),

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("user_id")
);

CREATE TABLE "resumes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "file_url" TEXT NOT NULL,
    "raw_text" TEXT,
    "parsed_json" JSONB,
    "status" "ResumeStatus" NOT NULL DEFAULT 'uploaded',
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "embedding" vector(384),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resumes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "skills" (
    "id" UUID NOT NULL,
    "canonical_name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "aliases" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "embedding" vector(384),

    CONSTRAINT "skills_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "skill_relations" (
    "from_skill_id" UUID NOT NULL,
    "to_skill_id" UUID NOT NULL,
    "relation_type" "SkillRelationType" NOT NULL,

    CONSTRAINT "skill_relations_pkey" PRIMARY KEY ("from_skill_id","to_skill_id","relation_type")
);

CREATE TABLE "user_skills" (
    "user_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "source" "SkillSource" NOT NULL DEFAULT 'resume',
    "evidence_text" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "user_skills_pkey" PRIMARY KEY ("user_id","skill_id")
);

CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "website" TEXT,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "jobs" (
    "id" UUID NOT NULL,
    "company_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "seniority" "Seniority",
    "min_years" INTEGER,
    "location" TEXT,
    "remote" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "source_url" TEXT,
    "posted_at" TIMESTAMP(3),
    "embedding" vector(384),
    "created_by" UUID,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "job_skills" (
    "job_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "importance" "JobSkillImportance" NOT NULL DEFAULT 'required',
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1,

    CONSTRAINT "job_skills_pkey" PRIMARY KEY ("job_id","skill_id")
);

CREATE TABLE "skill_gap_reports" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "coverage" DOUBLE PRECISION NOT NULL,
    "result_json" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skill_gap_reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learning_resources" (
    "id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "type" "ResourceType" NOT NULL,
    "cost" "ResourceCost" NOT NULL DEFAULT 'free',
    "est_hours" DOUBLE PRECISION,
    "difficulty" "Difficulty" NOT NULL DEFAULT 'beginner',

    CONSTRAINT "learning_resources_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "roadmaps" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "target_job_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roadmaps_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "roadmap_steps" (
    "id" UUID NOT NULL,
    "roadmap_id" UUID NOT NULL,
    "skill_id" UUID NOT NULL,
    "order_idx" INTEGER NOT NULL,
    "week" INTEGER NOT NULL,
    "status" "RoadmapStepStatus" NOT NULL DEFAULT 'todo',
    "resource_ids" UUID[] DEFAULT ARRAY[]::UUID[],

    CONSTRAINT "roadmap_steps_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'saved',
    "applied_at" TIMESTAMP(3),
    "next_follow_up" TIMESTAMP(3),
    "notes" TEXT,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "application_events" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "from_status" "ApplicationStatus",
    "to_status" "ApplicationStatus" NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "application_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "recommendation_feedback" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "action" "FeedbackAction" NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recommendation_feedback_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE INDEX "resumes_user_id_idx" ON "resumes"("user_id");

CREATE UNIQUE INDEX "skills_canonical_name_key" ON "skills"("canonical_name");

CREATE INDEX "skills_aliases_idx" ON "skills" USING GIN ("aliases");

CREATE INDEX "skill_relations_to_skill_id_idx" ON "skill_relations"("to_skill_id");

CREATE INDEX "user_skills_skill_id_idx" ON "user_skills"("skill_id");

CREATE UNIQUE INDEX "companies_name_key" ON "companies"("name");

CREATE INDEX "jobs_company_id_idx" ON "jobs"("company_id");

CREATE INDEX "jobs_created_by_idx" ON "jobs"("created_by");

CREATE INDEX "job_skills_skill_id_idx" ON "job_skills"("skill_id");

CREATE INDEX "skill_gap_reports_user_id_idx" ON "skill_gap_reports"("user_id");

CREATE INDEX "skill_gap_reports_job_id_idx" ON "skill_gap_reports"("job_id");

CREATE INDEX "learning_resources_skill_id_idx" ON "learning_resources"("skill_id");

CREATE INDEX "roadmaps_user_id_idx" ON "roadmaps"("user_id");

CREATE INDEX "roadmap_steps_roadmap_id_idx" ON "roadmap_steps"("roadmap_id");

CREATE INDEX "roadmap_steps_skill_id_idx" ON "roadmap_steps"("skill_id");

CREATE INDEX "applications_user_id_status_idx" ON "applications"("user_id", "status");

CREATE INDEX "applications_job_id_idx" ON "applications"("job_id");

CREATE UNIQUE INDEX "applications_user_id_job_id_key" ON "applications"("user_id", "job_id");

CREATE INDEX "application_events_application_id_idx" ON "application_events"("application_id");

CREATE INDEX "recommendation_feedback_user_id_idx" ON "recommendation_feedback"("user_id");

CREATE INDEX "recommendation_feedback_job_id_idx" ON "recommendation_feedback"("job_id");

ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "resumes" ADD CONSTRAINT "resumes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skill_relations" ADD CONSTRAINT "skill_relations_from_skill_id_fkey" FOREIGN KEY ("from_skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skill_relations" ADD CONSTRAINT "skill_relations_to_skill_id_fkey" FOREIGN KEY ("to_skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_skills" ADD CONSTRAINT "user_skills_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_skills" ADD CONSTRAINT "user_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "jobs" ADD CONSTRAINT "jobs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "jobs" ADD CONSTRAINT "jobs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "job_skills" ADD CONSTRAINT "job_skills_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "job_skills" ADD CONSTRAINT "job_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skill_gap_reports" ADD CONSTRAINT "skill_gap_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "skill_gap_reports" ADD CONSTRAINT "skill_gap_reports_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "learning_resources" ADD CONSTRAINT "learning_resources_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "roadmaps" ADD CONSTRAINT "roadmaps_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "roadmap_steps" ADD CONSTRAINT "roadmap_steps_roadmap_id_fkey" FOREIGN KEY ("roadmap_id") REFERENCES "roadmaps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "roadmap_steps" ADD CONSTRAINT "roadmap_steps_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "applications" ADD CONSTRAINT "applications_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "application_events" ADD CONSTRAINT "application_events_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "recommendation_feedback" ADD CONSTRAINT "recommendation_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "recommendation_feedback" ADD CONSTRAINT "recommendation_feedback_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "resumes_embedding_hnsw_idx" ON "resumes" USING hnsw ("embedding" vector_cosine_ops);

CREATE INDEX "skills_embedding_hnsw_idx" ON "skills" USING hnsw ("embedding" vector_cosine_ops);

CREATE INDEX "jobs_embedding_hnsw_idx" ON "jobs" USING hnsw ("embedding" vector_cosine_ops);

CREATE INDEX "skills_canonical_name_trgm_idx" ON "skills" USING gin ("canonical_name" gin_trgm_ops);
