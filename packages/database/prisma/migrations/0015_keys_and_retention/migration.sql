-- AlterTable
ALTER TABLE "user" ADD COLUMN     "last_seen_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "totp_credential" ADD COLUMN     "key_id" TEXT,
ADD COLUMN     "next_key_id" TEXT;

-- CreateTable
CREATE TABLE "security_event_start" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "number" INTEGER NOT NULL,
    "last_seal" BYTEA NOT NULL,
    "key_id" TEXT NOT NULL,
    "seal" BYTEA NOT NULL,

    CONSTRAINT "security_event_start_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "session_expires_at_idx" ON "session"("expires_at");

-- CreateIndex
CREATE INDEX "one_time_token_expires_at_idx" ON "one_time_token"("expires_at");

-- CreateIndex
CREATE INDEX "invitation_organization_id_expires_at_idx" ON "invitation"("organization_id", "expires_at");


-- Checks
ALTER TABLE security_event_start ADD CONSTRAINT security_event_start_one CHECK (id = 1 AND number > 0);
ALTER TABLE totp_credential ADD CONSTRAINT totp_next_key CHECK (next_key_id IS NULL OR next_secret IS NOT NULL);

-- How long things are kept, in one place: docs/security-records.md, "How long". The API's user can
-- remove nothing that is younger, whatever the API asks for. To change a time, replace this
-- function in a new migration.
CREATE FUNCTION kept_since(what text) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT now() - CASE what
    WHEN 'security_event' THEN interval '12 months'
    WHEN 'invitation' THEN interval '12 months'
    WHEN 'session' THEN interval '30 days'
    WHEN 'one_time_token' THEN interval '30 days'
  END
$$;

-- The functions below run as the owner of the tables, so each of them checks the age by itself.
-- They skip what someone else is using, so nobody waits for them and they wait for nobody.

-- The People page shows when someone was last here, so that is kept without the session.
CREATE FUNCTION remove_old_sessions(most integer) RETURNS integer LANGUAGE sql
SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH old AS MATERIALIZED (
    SELECT s.id, s.user_id, s.last_used_at FROM session s JOIN "user" u ON u.id = s.user_id
    WHERE s.expires_at < kept_since('session')
    ORDER BY s.expires_at LIMIT most
    FOR UPDATE OF s SKIP LOCKED FOR NO KEY UPDATE OF u SKIP LOCKED
  ), seen AS (
    UPDATE "user" u SET last_seen_at = greatest(u.last_seen_at, o.at)
    FROM (SELECT user_id, max(last_used_at) AS at FROM old GROUP BY user_id) o WHERE u.id = o.user_id
  ), gone AS (
    DELETE FROM session s USING old WHERE s.id = old.id RETURNING s.id
  )
  SELECT count(*)::integer FROM gone
$$;

CREATE FUNCTION remove_old_tokens(most integer) RETURNS integer LANGUAGE sql
SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  WITH gone AS (
    DELETE FROM one_time_token WHERE id IN (
      SELECT id FROM one_time_token WHERE expires_at < kept_since('one_time_token')
      ORDER BY expires_at LIMIT most FOR UPDATE SKIP LOCKED)
    RETURNING id
  )
  SELECT count(*)::integer FROM gone
$$;

-- Takes away the oldest account events, from number `after` + 1 to `up_to`, and remembers where the
-- rest begins. `mark` is the API's seal of that place. Without a right one, the check of the trail
-- reports a problem, so calling this directly hides nothing.
CREATE FUNCTION remove_old_security_events(after integer, up_to integer, mark_key text, mark bytea)
RETURNS integer LANGUAGE plpgsql
SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  amount integer;
  events uuid[];
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('security_event_start', 0));
  -- Someone else was faster.
  IF coalesce((SELECT number FROM security_event_start), 0) <> after THEN RETURN 0; END IF;

  SELECT count(*), array_agg(s.event_id) INTO amount, events
  FROM audit_seal s JOIN security_event e ON e.id = s.event_id
  WHERE s.organization_id IS NULL AND s.number > after AND s.number <= up_to
    AND e.at < kept_since('security_event');
  -- The one after them must stay, because its seal proves that they were the right ones.
  IF up_to <= after OR up_to - after > 1000 OR amount <> up_to - after
     OR NOT EXISTS (SELECT FROM audit_seal WHERE organization_id IS NULL AND number = up_to + 1) THEN
    RAISE EXCEPTION 'these events must stay' USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  INSERT INTO security_event_start (number, last_seal, key_id, seal)
  SELECT number, seal, mark_key, mark FROM audit_seal WHERE organization_id IS NULL AND number = up_to
  ON CONFLICT (id) DO UPDATE SET number = excluded.number, last_seal = excluded.last_seal,
    key_id = excluded.key_id, seal = excluded.seal;
  DELETE FROM security_event WHERE id = ANY (events);
  DELETE FROM audit_seal WHERE event_id = ANY (events);
  RETURN amount;
END $$;

-- Which keys the seals were made with, over all organizations. Tells numbers and nothing else.
CREATE FUNCTION chain_ends_by_key() RETURNS TABLE (key_id text, amount integer) LANGUAGE sql STABLE
SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT c.key_id, count(*)::integer FROM audit_chain c GROUP BY 1 ORDER BY 1
$$;
CREATE FUNCTION seals_by_key() RETURNS TABLE (key_id text, accounts integer, organizations integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT s.key_id, (count(*) FILTER (WHERE s.organization_id IS NULL))::integer,
    (count(*) FILTER (WHERE s.organization_id IS NOT NULL))::integer
  FROM audit_seal s GROUP BY 1 ORDER BY 1
$$;

REVOKE EXECUTE ON FUNCTION remove_old_sessions, remove_old_tokens, remove_old_security_events,
  chain_ends_by_key, seals_by_key FROM PUBLIC;
GRANT EXECUTE ON FUNCTION remove_old_sessions, remove_old_tokens, remove_old_security_events,
  chain_ends_by_key, seals_by_key TO sentinel_app;

-- Where the account events begin. The API's user can only sign it again with a new key.
GRANT SELECT, UPDATE (key_id, seal) ON security_event_start TO sentinel_app;
ALTER TABLE security_event_start ENABLE ROW LEVEL SECURITY;
CREATE POLICY accounts ON security_event_start
  USING (current_setting('app.accounts', true) = 'on')
  WITH CHECK (current_setting('app.accounts', true) = 'on');

-- Invitations belong to an organization, so they are removed inside it. "Restrictive" is added to
-- the other rules: one that is not old enough stays.
GRANT DELETE ON invitation TO sentinel_app;
CREATE POLICY only_old ON invitation AS RESTRICTIVE FOR DELETE
  USING (expires_at < kept_since('invitation'));
