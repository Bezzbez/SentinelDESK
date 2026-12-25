-- CreateEnum
CREATE TYPE "system_kind" AS ENUM ('web', 'api', 'service', 'mobile', 'infrastructure', 'other');

-- CreateEnum
CREATE TYPE "environment" AS ENUM ('production', 'staging', 'test');

-- CreateEnum
CREATE TYPE "assessment_status" AS ENUM ('draft', 'active', 'completed');

-- CreateEnum
CREATE TYPE "severity" AS ENUM ('critical', 'high', 'medium', 'low');

-- CreateEnum
CREATE TYPE "finding_status" AS ENUM ('open', 'in_progress', 'retest', 'closed');

-- CreateEnum
CREATE TYPE "involvement_role" AS ENUM ('owner', 'task_owner', 'sender');

-- CreateEnum
CREATE TYPE "retest_result" AS ENUM ('passed', 'failed');

-- CreateEnum
CREATE TYPE "closure_kind" AS ENUM ('false_alarm', 'duplicate', 'accepted_risk');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "notification_kind" ADD VALUE 'finding_assigned';
ALTER TYPE "notification_kind" ADD VALUE 'retest_wanted';
ALTER TYPE "notification_kind" ADD VALUE 'retest_failed';
ALTER TYPE "notification_kind" ADD VALUE 'finding_closed';
ALTER TYPE "notification_kind" ADD VALUE 'finding_reopened';

-- DropForeignKey
ALTER TABLE "notification" DROP CONSTRAINT "notification_organization_id_task_id_fkey";

-- AlterTable
ALTER TABLE "organization" ADD COLUMN     "finding_count" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "notification" ADD COLUMN     "finding_id" UUID,
ALTER COLUMN "task_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "system" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "system_kind" NOT NULL,
    "environment" "environment" NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "system_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT '',
    "authorized_by" TEXT NOT NULL DEFAULT '',
    "authorization_note" TEXT NOT NULL DEFAULT '',
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,
    "status" "assessment_status" NOT NULL DEFAULT 'draft',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_participant" (
    "organization_id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assessment_participant_pkey" PRIMARY KEY ("organization_id","assessment_id","membership_id")
);

-- CreateTable
CREATE TABLE "assessment_system" (
    "organization_id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "system_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assessment_system_pkey" PRIMARY KEY ("organization_id","assessment_id","system_id")
);

-- CreateTable
CREATE TABLE "finding" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "assessment_id" UUID NOT NULL,
    "system_id" UUID NOT NULL,
    "task_id" UUID,
    "task_ends_on" DATE,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "fix" TEXT NOT NULL DEFAULT '',
    "severity" "severity" NOT NULL,
    "status" "finding_status" NOT NULL DEFAULT 'open',
    "owner_id" UUID NOT NULL,
    "due_on" DATE NOT NULL,
    "asvs_ref" TEXT NOT NULL DEFAULT '',
    "cycle" INTEGER NOT NULL DEFAULT 1,
    "closing_retest_id" UUID,
    "closing_closure_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "finding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finding_involvement" (
    "organization_id" UUID NOT NULL,
    "finding_id" UUID NOT NULL,
    "cycle" INTEGER NOT NULL,
    "membership_id" UUID NOT NULL,
    "role" "involvement_role" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finding_involvement_pkey" PRIMARY KEY ("organization_id","finding_id","cycle","membership_id","role")
);

-- CreateTable
CREATE TABLE "retest" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "finding_id" UUID NOT NULL,
    "cycle" INTEGER NOT NULL,
    "tester_id" UUID NOT NULL,
    "result" "retest_result" NOT NULL,
    "notes" TEXT NOT NULL,
    "evidence_url" TEXT,
    "severity_at_test" "severity" NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "closure" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "finding_id" UUID NOT NULL,
    "cycle" INTEGER NOT NULL,
    "kind" "closure_kind" NOT NULL,
    "reason" TEXT NOT NULL,
    "approver_id" UUID NOT NULL,
    "severity_at_close" "severity" NOT NULL,
    "duplicate_of_id" UUID,
    "review_on" DATE,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "closure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidence_link" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "finding_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "url" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "added_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidence_link_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "system_organization_id_id_key" ON "system"("organization_id", "id");

-- CreateIndex
CREATE INDEX "assessment_organization_id_starts_on_id_idx" ON "assessment"("organization_id", "starts_on", "id");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_organization_id_id_key" ON "assessment"("organization_id", "id");

-- CreateIndex
CREATE INDEX "assessment_participant_organization_id_membership_id_idx" ON "assessment_participant"("organization_id", "membership_id");

-- CreateIndex
CREATE INDEX "assessment_system_organization_id_system_id_idx" ON "assessment_system"("organization_id", "system_id");

-- CreateIndex
CREATE INDEX "finding_organization_id_status_severity_idx" ON "finding"("organization_id", "status", "severity");

-- CreateIndex
CREATE INDEX "finding_organization_id_severity_due_on_number_idx" ON "finding"("organization_id", "severity", "due_on", "number");

-- CreateIndex
CREATE INDEX "finding_organization_id_task_id_idx" ON "finding"("organization_id", "task_id");

-- CreateIndex
CREATE INDEX "finding_organization_id_assessment_id_idx" ON "finding"("organization_id", "assessment_id");

-- CreateIndex
CREATE INDEX "finding_organization_id_owner_id_idx" ON "finding"("organization_id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "finding_organization_id_id_key" ON "finding"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "finding_organization_id_number_key" ON "finding"("organization_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "retest_organization_id_finding_id_id_key" ON "retest"("organization_id", "finding_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "closure_organization_id_finding_id_id_key" ON "closure"("organization_id", "finding_id", "id");

-- CreateIndex
CREATE INDEX "evidence_link_organization_id_finding_id_idx" ON "evidence_link"("organization_id", "finding_id");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_link_organization_id_id_key" ON "evidence_link"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "task_organization_id_id_ends_on_key" ON "task"("organization_id", "id", "ends_on");

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_organization_id_task_id_fkey" FOREIGN KEY ("organization_id", "task_id") REFERENCES "task"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_organization_id_finding_id_fkey" FOREIGN KEY ("organization_id", "finding_id") REFERENCES "finding"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "system" ADD CONSTRAINT "system_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment" ADD CONSTRAINT "assessment_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_participant" ADD CONSTRAINT "assessment_participant_organization_id_assessment_id_fkey" FOREIGN KEY ("organization_id", "assessment_id") REFERENCES "assessment"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_participant" ADD CONSTRAINT "assessment_participant_organization_id_membership_id_fkey" FOREIGN KEY ("organization_id", "membership_id") REFERENCES "membership"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_system" ADD CONSTRAINT "assessment_system_organization_id_assessment_id_fkey" FOREIGN KEY ("organization_id", "assessment_id") REFERENCES "assessment"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_system" ADD CONSTRAINT "assessment_system_organization_id_system_id_fkey" FOREIGN KEY ("organization_id", "system_id") REFERENCES "system"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding" ADD CONSTRAINT "finding_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding" ADD CONSTRAINT "finding_organization_id_assessment_id_fkey" FOREIGN KEY ("organization_id", "assessment_id") REFERENCES "assessment"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding" ADD CONSTRAINT "finding_organization_id_assessment_id_system_id_fkey" FOREIGN KEY ("organization_id", "assessment_id", "system_id") REFERENCES "assessment_system"("organization_id", "assessment_id", "system_id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "finding" ADD CONSTRAINT "finding_organization_id_task_id_task_ends_on_fkey" FOREIGN KEY ("organization_id", "task_id", "task_ends_on") REFERENCES "task"("organization_id", "id", "ends_on") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding" ADD CONSTRAINT "finding_organization_id_owner_id_fkey" FOREIGN KEY ("organization_id", "owner_id") REFERENCES "membership"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding" ADD CONSTRAINT "finding_organization_id_id_closing_retest_id_fkey" FOREIGN KEY ("organization_id", "id", "closing_retest_id") REFERENCES "retest"("organization_id", "finding_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "finding" ADD CONSTRAINT "finding_organization_id_id_closing_closure_id_fkey" FOREIGN KEY ("organization_id", "id", "closing_closure_id") REFERENCES "closure"("organization_id", "finding_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "finding_involvement" ADD CONSTRAINT "finding_involvement_organization_id_finding_id_fkey" FOREIGN KEY ("organization_id", "finding_id") REFERENCES "finding"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finding_involvement" ADD CONSTRAINT "finding_involvement_organization_id_membership_id_fkey" FOREIGN KEY ("organization_id", "membership_id") REFERENCES "membership"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retest" ADD CONSTRAINT "retest_organization_id_finding_id_fkey" FOREIGN KEY ("organization_id", "finding_id") REFERENCES "finding"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retest" ADD CONSTRAINT "retest_organization_id_tester_id_fkey" FOREIGN KEY ("organization_id", "tester_id") REFERENCES "membership"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "closure" ADD CONSTRAINT "closure_organization_id_finding_id_fkey" FOREIGN KEY ("organization_id", "finding_id") REFERENCES "finding"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "closure" ADD CONSTRAINT "closure_organization_id_approver_id_fkey" FOREIGN KEY ("organization_id", "approver_id") REFERENCES "membership"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "closure" ADD CONSTRAINT "closure_organization_id_duplicate_of_id_fkey" FOREIGN KEY ("organization_id", "duplicate_of_id") REFERENCES "finding"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "evidence_link" ADD CONSTRAINT "evidence_link_organization_id_finding_id_fkey" FOREIGN KEY ("organization_id", "finding_id") REFERENCES "finding"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidence_link" ADD CONSTRAINT "evidence_link_organization_id_added_by_fkey" FOREIGN KEY ("organization_id", "added_by") REFERENCES "membership"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Sorts names the way people read them, like the other names (0004).
ALTER TABLE system ALTER COLUMN name TYPE text COLLATE "und-x-icu";
ALTER TABLE assessment ALTER COLUMN name TYPE text COLLATE "und-x-icu";

-- Checks
ALTER TABLE assessment ADD CONSTRAINT assessment_dates CHECK (starts_on <= ends_on);
-- Without this, a link without the copied date would escape the foreign key.
ALTER TABLE finding ADD CONSTRAINT finding_task CHECK ((task_id IS NULL) = (task_ends_on IS NULL));
-- R4 and D37: closed means exactly one proof, and nothing else has one.
ALTER TABLE finding ADD CONSTRAINT finding_closed CHECK (
  num_nonnulls(closing_retest_id, closing_closure_id) = (status = 'closed')::int
);
ALTER TABLE retest ADD CONSTRAINT retest_evidence_https CHECK (evidence_url LIKE 'https://%');
-- R6
ALTER TABLE retest ADD CONSTRAINT retest_needs_evidence CHECK (
  result = 'failed' OR severity_at_test NOT IN ('critical', 'high') OR evidence_url IS NOT NULL
);
ALTER TABLE closure ADD CONSTRAINT closure_duplicate CHECK (
  (kind = 'duplicate') = (duplicate_of_id IS NOT NULL) AND duplicate_of_id IS DISTINCT FROM finding_id
);
ALTER TABLE closure ADD CONSTRAINT closure_review CHECK ((kind = 'accepted_risk') = (review_on IS NOT NULL));
ALTER TABLE evidence_link ADD CONSTRAINT evidence_https CHECK (url LIKE 'https://%');
ALTER TABLE evidence_link ADD CONSTRAINT evidence_not_empty CHECK (url IS NOT NULL OR note <> '');
ALTER TABLE notification ADD CONSTRAINT notification_about CHECK (num_nonnulls(task_id, finding_id) = 1);

-- What a foreign key cannot say: the retest that closes a finding passed, and both belong to the
-- time since the finding was last opened.
CREATE FUNCTION check_closing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.closing_retest_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM retest WHERE organization_id = NEW.organization_id
      AND id = NEW.closing_retest_id AND result = 'passed' AND cycle = NEW.cycle
  ) OR NEW.closing_closure_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM closure WHERE organization_id = NEW.organization_id
      AND id = NEW.closing_closure_id AND cycle = NEW.cycle
  ) THEN
    RAISE EXCEPTION 'a finding closes with a passed retest or a closure of this cycle' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_closing BEFORE INSERT OR UPDATE OF closing_retest_id, closing_closure_id, cycle ON finding
  FOR EACH ROW EXECUTE FUNCTION check_closing();

-- The database's clock decides when these happened, as for audit events (0002).
CREATE TRIGGER stamp_event BEFORE INSERT ON retest FOR EACH ROW EXECUTE FUNCTION stamp_event();
CREATE TRIGGER stamp_event BEFORE INSERT ON closure FOR EACH ROW EXECUTE FUNCTION stamp_event();

-- The API's user. Findings are never deleted. Who tested what is never changed.
GRANT SELECT, INSERT, UPDATE ON system, assessment, finding TO sentinel_app;
GRANT SELECT, INSERT, DELETE ON assessment_participant, assessment_system, evidence_link TO sentinel_app;
GRANT SELECT, INSERT ON finding_involvement, retest, closure TO sentinel_app;

DO $$
DECLARE name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['system', 'assessment', 'assessment_participant', 'assessment_system',
    'finding', 'finding_involvement', 'retest', 'closure', 'evidence_link'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format(
      'CREATE POLICY tenant ON %I USING (organization_id = app_uuid(''app.org_id'')) WITH CHECK (organization_id = app_uuid(''app.org_id''))',
      name);
  END LOOP;
END $$;
