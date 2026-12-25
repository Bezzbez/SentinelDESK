-- A member's audit trail is always their own events, and the trail only grows.
CREATE INDEX "audit_event_organization_id_actor_id_at_idx" ON "audit_event"("organization_id", "actor_id", "at");
