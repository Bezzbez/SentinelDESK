-- CreateEnum
CREATE TYPE "notification_kind" AS ENUM ('assigned', 'comment', 'due_soon', 'late');

-- CreateTable
CREATE TABLE "notification" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "kind" "notification_kind" NOT NULL,
    "task_id" UUID NOT NULL,
    "actor_id" UUID,
    "ends_on" DATE,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_organization_id_recipient_id_created_at_id_idx" ON "notification"("organization_id", "recipient_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_once" ON "notification"("organization_id", "task_id", "recipient_id", "kind", "ends_on");

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_organization_id_recipient_id_fkey" FOREIGN KEY ("organization_id", "recipient_id") REFERENCES "membership"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_organization_id_actor_id_fkey" FOREIGN KEY ("organization_id", "actor_id") REFERENCES "membership"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_organization_id_task_id_fkey" FOREIGN KEY ("organization_id", "task_id") REFERENCES "task"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Checks: a reminder is about an end date and comes from nobody.
ALTER TABLE notification ADD CONSTRAINT notification_reminder CHECK (
  (kind IN ('due_soon', 'late')) = (ends_on IS NOT NULL) AND (ends_on IS NULL OR actor_id IS NULL)
);

CREATE INDEX notification_unread ON notification (organization_id, recipient_id) WHERE read_at IS NULL;

-- The API's user. Only the time of reading ever changes; old ones are removed after 90 days (D32).
GRANT SELECT, INSERT, DELETE ON notification TO sentinel_app;
GRANT UPDATE (read_at) ON notification TO sentinel_app;

ALTER TABLE notification ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON notification
  USING (organization_id = app_uuid('app.org_id'))
  WITH CHECK (organization_id = app_uuid('app.org_id'));
