-- AlterEnum
ALTER TYPE "notification_kind" ADD VALUE 'finding_due_soon';
ALTER TYPE "notification_kind" ADD VALUE 'finding_overdue';

-- CreateIndex
-- One reminder of each kind for each person, finding and due date, however often the job runs.
CREATE UNIQUE INDEX "notification_finding_once" ON "notification"("organization_id", "finding_id", "recipient_id", "kind", "ends_on");


-- Checks: a reminder is about a date and comes from nobody. Compared as text, because the new
-- values cannot be used before this migration is saved.
ALTER TABLE notification DROP CONSTRAINT notification_reminder;
ALTER TABLE notification ADD CONSTRAINT notification_reminder CHECK (
  (kind::text IN ('due_soon', 'late', 'finding_due_soon', 'finding_overdue')) = (ends_on IS NOT NULL)
  AND (ends_on IS NULL OR actor_id IS NULL)
);

-- The reminders are looked for every minute. These hold only what can still need one, so that a
-- look costs the same however much finished work there is.
CREATE INDEX task_unfinished ON task (organization_id, ends_on) WHERE status <> 'done';
CREATE INDEX finding_open ON finding (organization_id, due_on) WHERE status <> 'closed';
