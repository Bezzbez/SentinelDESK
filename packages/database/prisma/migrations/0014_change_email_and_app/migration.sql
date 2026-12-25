-- AlterEnum
ALTER TYPE "token_purpose" ADD VALUE 'new_email';

-- AlterTable
ALTER TABLE "one_time_token" ADD COLUMN     "new_email" TEXT;

-- AlterTable
ALTER TABLE "totp_credential" ADD COLUMN     "next_secret" BYTEA,
ADD COLUMN     "next_until" TIMESTAMPTZ(3);

-- Only the link for a new address names one. The purpose is compared as text, because a value
-- that was just added to an enum cannot be used in the same transaction.
ALTER TABLE one_time_token ADD CONSTRAINT token_new_email CHECK (
  (purpose::text = 'new_email') = (new_email IS NOT NULL)
);
ALTER TABLE totp_credential ADD CONSTRAINT totp_next CHECK (
  (next_secret IS NULL) = (next_until IS NULL) AND (next_secret IS NULL OR confirmed_at IS NOT NULL)
);
