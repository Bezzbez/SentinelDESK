-- Someone who left stays in the history. Their row keeps the status "suspended", so every check for
-- active members already refuses them, and only an invitation they accept makes it active again.
ALTER TABLE "membership" ADD COLUMN "left_at" TIMESTAMPTZ(3);
ALTER TABLE membership ADD CONSTRAINT membership_left CHECK (left_at IS NULL OR status = 'suspended');

-- What an emailed link or a proof is good for. Every link so far was for a new password.
CREATE TYPE "token_purpose" AS ENUM ('password_reset', 'first_app', 'email_proof');
ALTER TABLE "one_time_token" ADD COLUMN "purpose" "token_purpose" NOT NULL DEFAULT 'password_reset';
ALTER TABLE "one_time_token" ALTER COLUMN "purpose" DROP DEFAULT;

-- Set when this session showed that it can read the account's email. Adding the first app needs it.
ALTER TABLE "session" ADD COLUMN "email_proven_at" TIMESTAMPTZ(3);
