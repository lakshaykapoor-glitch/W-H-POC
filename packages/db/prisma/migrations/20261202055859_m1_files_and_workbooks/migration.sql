-- CreateTable
CREATE TABLE "source_file" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "current_version_id" TEXT,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "source_file_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_version" (
    "id" TEXT NOT NULL,
    "source_file_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "version_no" INTEGER NOT NULL,
    "original_filename" TEXT NOT NULL,
    "media_type" TEXT NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "blob_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'uploaded',
    "status_reason" TEXT,
    "flags" JSONB NOT NULL DEFAULT '{}',
    "workbook_summary" JSONB,
    "raw_layer_key" TEXT,
    "engine_version" TEXT,
    "uploaded_by" TEXT NOT NULL,
    "scanned_at" TIMESTAMPTZ(6),
    "extracted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "file_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "worksheet" (
    "id" TEXT NOT NULL,
    "file_version_id" TEXT NOT NULL,
    "sheet_index" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "visibility" TEXT NOT NULL,
    "used_range" TEXT,
    "stats" JSONB NOT NULL,

    CONSTRAINT "worksheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "region" (
    "id" TEXT NOT NULL,
    "worksheet_id" TEXT NOT NULL,
    "file_version_id" TEXT NOT NULL,
    "range" TEXT NOT NULL,
    "layout" TEXT NOT NULL,
    "structure" JSONB NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'detected',
    "confidence" TEXT,
    "selected" BOOLEAN NOT NULL DEFAULT true,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_by" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "region_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "validation_issue" (
    "id" TEXT NOT NULL,
    "file_version_id" TEXT NOT NULL,
    "region_id" TEXT,
    "rule_id" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "location" JSONB NOT NULL,
    "related" JSONB NOT NULL DEFAULT '[]',
    "message" TEXT NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'open',
    "decision" JSONB,
    "decided_by" TEXT,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "validation_issue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "source_file_project_id_deleted_at_idx" ON "source_file"("project_id", "deleted_at");

-- CreateIndex
CREATE INDEX "file_version_project_id_sha256_idx" ON "file_version"("project_id", "sha256");

-- CreateIndex
CREATE UNIQUE INDEX "file_version_source_file_id_version_no_key" ON "file_version"("source_file_id", "version_no");

-- CreateIndex
CREATE UNIQUE INDEX "worksheet_file_version_id_sheet_index_key" ON "worksheet"("file_version_id", "sheet_index");

-- CreateIndex
CREATE INDEX "region_file_version_id_idx" ON "region"("file_version_id");

-- CreateIndex
CREATE INDEX "validation_issue_file_version_id_status_severity_idx" ON "validation_issue"("file_version_id", "status", "severity");

-- CreateIndex
CREATE INDEX "validation_issue_rule_id_idx" ON "validation_issue"("rule_id");

-- AddForeignKey
ALTER TABLE "source_file" ADD CONSTRAINT "source_file_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_version" ADD CONSTRAINT "file_version_source_file_id_fkey" FOREIGN KEY ("source_file_id") REFERENCES "source_file"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "worksheet" ADD CONSTRAINT "worksheet_file_version_id_fkey" FOREIGN KEY ("file_version_id") REFERENCES "file_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "region" ADD CONSTRAINT "region_worksheet_id_fkey" FOREIGN KEY ("worksheet_id") REFERENCES "worksheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "region" ADD CONSTRAINT "region_file_version_id_fkey" FOREIGN KEY ("file_version_id") REFERENCES "file_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "validation_issue" ADD CONSTRAINT "validation_issue_file_version_id_fkey" FOREIGN KEY ("file_version_id") REFERENCES "file_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Constraints Prisma cannot express (DATABASE_SCHEMA.md §4.1–4.2)
-- ---------------------------------------------------------------------------
ALTER TABLE "project_member"
  ADD CONSTRAINT "project_member_role_check" CHECK ("role" IN ('owner', 'editor', 'viewer'));
-- Exactly one owner per project.
CREATE UNIQUE INDEX "project_member_one_owner" ON "project_member" ("project_id") WHERE "role" = 'owner';

ALTER TABLE "file_version"
  ADD CONSTRAINT "file_version_status_check"
    CHECK ("status" IN ('uploaded', 'scanned', 'extracted', 'rejected', 'failed')),
  ADD CONSTRAINT "file_version_sha256_check" CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT "file_version_size_check" CHECK ("size_bytes" > 0),
  ADD CONSTRAINT "file_version_media_type_check" CHECK ("media_type" IN (
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel.sheet.macroEnabled.12')),
  ADD CONSTRAINT "file_version_extracted_check"
    CHECK ("status" <> 'extracted' OR ("raw_layer_key" IS NOT NULL AND "engine_version" IS NOT NULL));

ALTER TABLE "worksheet"
  ADD CONSTRAINT "worksheet_visibility_check" CHECK ("visibility" IN ('visible', 'hidden', 'very_hidden'));

ALTER TABLE "region"
  ADD CONSTRAINT "region_range_check" CHECK ("range" ~ '^[A-Z]{1,3}[0-9]+:[A-Z]{1,3}[0-9]+$'),
  ADD CONSTRAINT "region_layout_check" CHECK ("layout" IN
    ('matrix_entities_in_columns', 'matrix_entities_in_rows', 'long_list', 'key_value', 'free_form')),
  ADD CONSTRAINT "region_origin_check" CHECK ("origin" IN ('detected', 'user_adjusted', 'user_created'));

ALTER TABLE "validation_issue"
  ADD CONSTRAINT "validation_issue_rule_check" CHECK ("rule_id" ~ '^V-[A-Z][0-9]{2}$'),
  ADD CONSTRAINT "validation_issue_severity_check" CHECK ("severity" IN ('blocking', 'warning', 'info')),
  ADD CONSTRAINT "validation_issue_status_check" CHECK ("status" IN ('open', 'acknowledged', 'resolved')),
  -- Decision fields are set together or not at all.
  ADD CONSTRAINT "validation_issue_decision_check" CHECK (
    ("decision" IS NULL AND "decided_by" IS NULL AND "decided_at" IS NULL) OR
    ("decision" IS NOT NULL AND "decided_by" IS NOT NULL AND "decided_at" IS NOT NULL)),
  -- Blocking issues can only be resolved, never merely acknowledged.
  ADD CONSTRAINT "validation_issue_blocking_check" CHECK ("severity" <> 'blocking' OR "status" <> 'acknowledged');

ALTER TABLE "job"
  ADD CONSTRAINT "job_status_check" CHECK ("status" IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  ADD CONSTRAINT "job_progress_check" CHECK ("progress" BETWEEN 0 AND 100);
