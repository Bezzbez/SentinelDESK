-- CreateTable
CREATE TABLE "task_ownership" (
    "organization_id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_ownership_pkey" PRIMARY KEY ("organization_id","task_id","membership_id")
);

-- AddForeignKey
ALTER TABLE "task_ownership" ADD CONSTRAINT "task_ownership_organization_id_task_id_fkey" FOREIGN KEY ("organization_id", "task_id") REFERENCES "task"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_ownership" ADD CONSTRAINT "task_ownership_organization_id_membership_id_fkey" FOREIGN KEY ("organization_id", "membership_id") REFERENCES "membership"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Kept by the database, so that no way to give a task to someone can forget it.
CREATE FUNCTION remember_task_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO task_ownership (organization_id, task_id, membership_id)
  VALUES (NEW.organization_id, NEW.id, NEW.owner_id)
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$;
CREATE TRIGGER remember_task_owner AFTER INSERT OR UPDATE OF owner_id ON task
  FOR EACH ROW EXECUTE FUNCTION remember_task_owner();

-- The API's user. Who owned a task is never changed or removed.
GRANT SELECT, INSERT ON task_ownership TO sentinel_app;
ALTER TABLE task_ownership ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON task_ownership
  USING (organization_id = app_uuid('app.org_id'))
  WITH CHECK (organization_id = app_uuid('app.org_id'));

-- Fill: the owners of existing tasks, now and before. Every change of owner is in the audit trail.
INSERT INTO task_ownership (organization_id, task_id, membership_id)
SELECT organization_id, id, owner_id FROM task
UNION
SELECT t.organization_id, t.id, m.id
FROM audit_event e
  JOIN task t ON t.organization_id = e.organization_id AND t.id = e.record_id
  CROSS JOIN LATERAL jsonb_path_query(e.changes,
    '$.owner.keyvalue() ? (@.key == "fromIds" || @.key == "toIds").value[*]') AS owner (id)
  JOIN membership m ON m.organization_id = e.organization_id AND m.id::text = owner.id #>> '{}'
WHERE e.record_type = 'task'
ON CONFLICT DO NOTHING;

-- And open findings that are linked to such a task already. The present owners started again if a
-- retest has passed since the link was made.
INSERT INTO finding_involvement (organization_id, finding_id, cycle, membership_id, role)
SELECT f.organization_id, f.id, f.cycle, o.membership_id, 'task_owner'
FROM finding f
  JOIN task_ownership o ON o.organization_id = f.organization_id AND o.task_id = f.task_id
WHERE f.status <> 'closed' AND NOT EXISTS (
  SELECT 1 FROM retest r
  WHERE r.organization_id = f.organization_id AND r.finding_id = f.id AND r.result = 'passed'
    AND NOT EXISTS (
      SELECT 1 FROM audit_event e
      WHERE e.organization_id = f.organization_id AND e.record_type = 'finding' AND e.record_id = f.id
        AND e.action IN ('finding.planned', 'finding.moved') AND e.at > r.at))
ON CONFLICT DO NOTHING;
