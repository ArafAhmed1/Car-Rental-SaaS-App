CREATE TYPE "AccountType" AS ENUM ('CUSTOMER', 'RENTAL_BUSINESS');

ALTER TABLE "users"
ADD COLUMN "account_type" "AccountType" NOT NULL DEFAULT 'CUSTOMER';

UPDATE "users" AS user_record
SET "account_type" = 'RENTAL_BUSINESS'
WHERE EXISTS (
  SELECT 1
  FROM "organization_members" AS membership
  WHERE membership."user_id" = user_record."id"
);

ALTER TABLE "oauth_states"
ADD COLUMN "account_type" "AccountType" NOT NULL DEFAULT 'CUSTOMER';
