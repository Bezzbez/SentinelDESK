-- R11: a finding that was critical at any time since it was last opened keeps its second person,
-- also after an admin lowered it (D95). The database decides this, so nothing can forget it.
ALTER TABLE finding ADD COLUMN needs_second_person BOOLEAN NOT NULL DEFAULT false;
UPDATE finding SET needs_second_person = true WHERE severity = 'critical' AND status <> 'closed';

CREATE FUNCTION keep_second_person() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.needs_second_person := NEW.severity = 'critical'
    OR (TG_OP = 'UPDATE' AND NEW.cycle = OLD.cycle AND OLD.needs_second_person);
  RETURN NEW;
END $$;
-- Triggers run in the order of their names: this one has to come before check_closing.
CREATE TRIGGER a_keep_second_person BEFORE INSERT OR UPDATE ON finding
  FOR EACH ROW EXECUTE FUNCTION keep_second_person();

-- As before, but for the finding and not only for its severity on the day of the test.
CREATE OR REPLACE FUNCTION check_closing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.closing_retest_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM retest r WHERE r.organization_id = NEW.organization_id
      AND r.id = NEW.closing_retest_id AND r.result = 'passed' AND r.cycle = NEW.cycle
      AND (r.severity_at_test <> 'critical' AND NOT NEW.needs_second_person OR EXISTS (
        SELECT 1 FROM retest_confirmation c WHERE c.organization_id = r.organization_id
          AND c.finding_id = r.finding_id AND c.retest_id = r.id AND c.confirmed))
  ) OR NEW.closing_closure_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM closure WHERE organization_id = NEW.organization_id
      AND id = NEW.closing_closure_id AND cycle = NEW.cycle
  ) OR NEW.confirming_retest_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM retest WHERE organization_id = NEW.organization_id
      AND id = NEW.confirming_retest_id AND result = 'passed' AND cycle = NEW.cycle
  ) THEN
    RAISE EXCEPTION 'a finding closes with a passed retest or a closure of this cycle, and one that was critical with a confirmation' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
