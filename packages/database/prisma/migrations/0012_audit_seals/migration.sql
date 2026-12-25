-- CreateTable
CREATE TABLE "audit_seal" (
    "event_id" UUID NOT NULL,
    "organization_id" UUID,
    "number" INTEGER NOT NULL,
    "format" SMALLINT NOT NULL,
    "key_id" TEXT NOT NULL,
    "later" BOOLEAN NOT NULL,
    "after_break" BOOLEAN NOT NULL,
    "seal" BYTEA NOT NULL,

    CONSTRAINT "audit_seal_pkey" PRIMARY KEY ("event_id")
);

-- CreateTable
CREATE TABLE "audit_chain" (
    "id" UUID NOT NULL,
    "organization_id" UUID,
    "number" INTEGER NOT NULL,
    "last_seal" BYTEA NOT NULL,
    "key_id" TEXT NOT NULL,
    "seal" BYTEA NOT NULL,

    CONSTRAINT "audit_chain_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: the events without an organization are one chain too, so two empty ones are equal.
CREATE UNIQUE INDEX "audit_seal_organization_id_number_key" ON "audit_seal"("organization_id", "number") NULLS NOT DISTINCT;

-- CreateIndex
CREATE UNIQUE INDEX "audit_chain_organization_id_key" ON "audit_chain"("organization_id") NULLS NOT DISTINCT;

-- CreateIndex
CREATE UNIQUE INDEX "audit_event_organization_id_id_key" ON "audit_event"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "audit_seal" ADD CONSTRAINT "audit_seal_organization_id_event_id_fkey" FOREIGN KEY ("organization_id", "event_id") REFERENCES "audit_event"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "audit_chain" ADD CONSTRAINT "audit_chain_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Checks
ALTER TABLE audit_chain ADD CONSTRAINT audit_chain_one CHECK (
  id = coalesce(organization_id, '00000000-0000-0000-0000-000000000000')
);

-- The API's user. Seals are never changed or removed. Of a chain, only its end moves.
GRANT SELECT, INSERT ON audit_seal, audit_chain TO sentinel_app;
GRANT UPDATE (number, last_seal, key_id, seal) ON audit_chain TO sentinel_app;

ALTER TABLE audit_seal ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_chain ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant ON audit_seal
  USING (organization_id = app_uuid('app.org_id')) WITH CHECK (organization_id = app_uuid('app.org_id'));
CREATE POLICY tenant ON audit_chain
  USING (organization_id = app_uuid('app.org_id')) WITH CHECK (organization_id = app_uuid('app.org_id'));
-- The chain of account events belongs to no organization, and is seen only by who asks for it.
CREATE POLICY accounts ON audit_seal
  USING (organization_id IS NULL AND current_setting('app.accounts', true) = 'on')
  WITH CHECK (organization_id IS NULL AND current_setting('app.accounts', true) = 'on');
CREATE POLICY accounts ON audit_chain
  USING (organization_id IS NULL AND current_setting('app.accounts', true) = 'on')
  WITH CHECK (organization_id IS NULL AND current_setting('app.accounts', true) = 'on');

-- Whoever adds to a chain waits here for the one before, first come, first served. The end is read
-- only after that. Called with zeros, it opens the chain of account events for this transaction.
CREATE FUNCTION lock_audit_chain(chain uuid) RETURNS SETOF audit_chain LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('audit_chain ' || chain, 0));
  IF chain = '00000000-0000-0000-0000-000000000000' THEN
    PERFORM set_config('app.accounts', 'on', true);
  END IF;
  RETURN QUERY SELECT * FROM audit_chain WHERE id = chain;
END $$;

-- The API cannot save an event without its seal. Checked when the transaction ends, because the
-- seals are written last.
CREATE FUNCTION require_seal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'sentinel_app' AND NOT EXISTS (SELECT FROM audit_seal WHERE event_id = NEW.id) THEN
    RAISE EXCEPTION 'an event needs a seal' USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER require_seal AFTER INSERT ON audit_event
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_seal();
CREATE CONSTRAINT TRIGGER require_seal AFTER INSERT ON security_event
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION require_seal();
