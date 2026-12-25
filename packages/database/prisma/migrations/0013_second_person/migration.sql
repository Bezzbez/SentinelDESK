-- AlterEnum
ALTER TYPE "notification_kind" ADD VALUE 'confirmation_wanted';
ALTER TYPE "notification_kind" ADD VALUE 'fix_sent_back';

-- AlterTable
ALTER TABLE "finding" ADD COLUMN     "confirming_retest_id" UUID;

-- CreateTable
CREATE TABLE "retest_confirmation" (
    "organization_id" UUID NOT NULL,
    "finding_id" UUID NOT NULL,
    "retest_id" UUID NOT NULL,
    "confirmer_id" UUID NOT NULL,
    "confirmed" BOOLEAN NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retest_confirmation_pkey" PRIMARY KEY ("organization_id","finding_id","retest_id")
);

-- AddForeignKey
ALTER TABLE "finding" ADD CONSTRAINT "finding_organization_id_id_confirming_retest_id_fkey" FOREIGN KEY ("organization_id", "id", "confirming_retest_id") REFERENCES "retest"("organization_id", "finding_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "retest_confirmation" ADD CONSTRAINT "retest_confirmation_organization_id_finding_id_retest_id_fkey" FOREIGN KEY ("organization_id", "finding_id", "retest_id") REFERENCES "retest"("organization_id", "finding_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retest_confirmation" ADD CONSTRAINT "retest_confirmation_organization_id_confirmer_id_fkey" FOREIGN KEY ("organization_id", "confirmer_id") REFERENCES "membership"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- R11. Checks: only a finding that waits for a retest can wait for the confirmation of one.
ALTER TABLE finding ADD CONSTRAINT finding_confirming CHECK (
  confirming_retest_id IS NULL OR status = 'retest'
);
ALTER TABLE retest_confirmation ADD CONSTRAINT confirmation_sent_back CHECK (confirmed OR notes <> '');

-- The second person had no part in the fix or in a test since the finding was last opened.
CREATE FUNCTION check_second_person() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM retest r
      JOIN finding_involvement i ON i.organization_id = r.organization_id
        AND i.finding_id = r.finding_id AND i.cycle = r.cycle
    WHERE r.organization_id = NEW.organization_id AND r.id = NEW.retest_id
      AND i.membership_id = NEW.confirmer_id
  ) OR EXISTS (
    SELECT 1 FROM retest r
      JOIN retest other ON other.organization_id = r.organization_id
        AND other.finding_id = r.finding_id AND other.cycle = r.cycle
    WHERE r.organization_id = NEW.organization_id AND r.id = NEW.retest_id
      AND other.tester_id = NEW.confirmer_id
  ) THEN
    RAISE EXCEPTION 'whoever fixed or tested a finding cannot confirm it' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER check_second_person BEFORE INSERT ON retest_confirmation
  FOR EACH ROW EXECUTE FUNCTION check_second_person();
CREATE TRIGGER stamp_event BEFORE INSERT ON retest_confirmation FOR EACH ROW EXECUTE FUNCTION stamp_event();

-- As before, and a retest of a critical finding closes it only once it was confirmed. Findings that
-- closed before this rule stay closed.
CREATE OR REPLACE FUNCTION check_closing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.closing_retest_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM retest r WHERE r.organization_id = NEW.organization_id
      AND r.id = NEW.closing_retest_id AND r.result = 'passed' AND r.cycle = NEW.cycle
      AND (r.severity_at_test <> 'critical' OR EXISTS (
        SELECT 1 FROM retest_confirmation c WHERE c.organization_id = r.organization_id
          AND c.finding_id = r.finding_id AND c.retest_id = r.id AND c.confirmed))
  ) OR NEW.closing_closure_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM closure WHERE organization_id = NEW.organization_id
      AND id = NEW.closing_closure_id AND cycle = NEW.cycle
  ) OR NEW.confirming_retest_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM retest WHERE organization_id = NEW.organization_id
      AND id = NEW.confirming_retest_id AND result = 'passed' AND cycle = NEW.cycle
  ) THEN
    RAISE EXCEPTION 'a finding closes with a passed retest or a closure of this cycle, and a critical one with a confirmation' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER check_closing ON finding;
CREATE TRIGGER check_closing
  BEFORE INSERT OR UPDATE OF closing_retest_id, closing_closure_id, confirming_retest_id, cycle ON finding
  FOR EACH ROW EXECUTE FUNCTION check_closing();

-- The API's user. A decision is never changed or removed.
GRANT SELECT, INSERT ON retest_confirmation TO sentinel_app;
ALTER TABLE retest_confirmation ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON retest_confirmation
  USING (organization_id = app_uuid('app.org_id'))
  WITH CHECK (organization_id = app_uuid('app.org_id'));
