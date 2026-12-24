-- Nothing uses this. The platform suspends organizations one at a time, bound to that organization.
DROP POLICY platform_update ON organization;

-- Only the owner, through "pnpm admin:create", can make someone a platform admin.
CREATE FUNCTION keep_platform_admin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'sentinel_app' AND NEW.is_platform_admin
     AND (TG_OP = 'INSERT' OR NOT OLD.is_platform_admin) THEN
    RAISE EXCEPTION 'platform admins are created by the owner' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER keep_platform_admin BEFORE INSERT OR UPDATE ON "user"
  FOR EACH ROW EXECUTE FUNCTION keep_platform_admin();

-- The database's clock decides when an event happened, whatever the API sends.
CREATE FUNCTION stamp_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'sentinel_app' THEN NEW.at := clock_timestamp(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_event BEFORE INSERT ON audit_event FOR EACH ROW EXECUTE FUNCTION stamp_event();
CREATE TRIGGER stamp_event BEFORE INSERT ON security_event FOR EACH ROW EXECUTE FUNCTION stamp_event();
