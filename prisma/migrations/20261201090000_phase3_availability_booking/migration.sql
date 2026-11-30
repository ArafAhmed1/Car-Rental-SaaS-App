CREATE TYPE "BookingStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED');
CREATE TYPE "PaymentStatus" AS ENUM ('INITIATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'REFUNDED');

CREATE TABLE "bookings" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "vehicle_id" UUID NOT NULL,
  "customer_id" UUID NOT NULL,
  "start_at" TIMESTAMPTZ(3) NOT NULL,
  "end_at" TIMESTAMPTZ(3) NOT NULL,
  "billable_days" INTEGER NOT NULL,
  "daily_rate_minor" INTEGER NOT NULL,
  "subtotal_minor" INTEGER NOT NULL,
  "discount_minor" INTEGER NOT NULL DEFAULT 0,
  "tax_minor" INTEGER NOT NULL DEFAULT 0,
  "total_minor" INTEGER NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "status" "BookingStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "hold_expires_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "bookings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "bookings_valid_interval" CHECK ("start_at" < "end_at"),
  CONSTRAINT "bookings_nonnegative_amounts" CHECK ("billable_days" > 0 AND "daily_rate_minor" > 0 AND "subtotal_minor" >= 0 AND "discount_minor" >= 0 AND "tax_minor" >= 0 AND "total_minor" >= 0)
);

CREATE TABLE "payments" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "booking_id" UUID NOT NULL,
  "provider" VARCHAR(40) NOT NULL DEFAULT 'mock',
  "provider_transaction_id" VARCHAR(255),
  "amount_minor" INTEGER NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'INITIATED',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payments_nonnegative_amount" CHECK ("amount_minor" >= 0)
);

CREATE TABLE "maintenance_blocks" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "vehicle_id" UUID NOT NULL,
  "start_at" TIMESTAMPTZ(3) NOT NULL,
  "end_at" TIMESTAMPTZ(3) NOT NULL,
  "reason" VARCHAR(500),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "maintenance_blocks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "maintenance_blocks_valid_interval" CHECK ("start_at" < "end_at")
);

CREATE UNIQUE INDEX "payments_provider_transaction_id_key" ON "payments"("provider_transaction_id");
CREATE INDEX "bookings_organization_id_status_idx" ON "bookings"("organization_id", "status");
CREATE INDEX "bookings_vehicle_id_start_at_end_at_idx" ON "bookings"("vehicle_id", "start_at", "end_at");
CREATE INDEX "bookings_customer_id_created_at_idx" ON "bookings"("customer_id", "created_at");
CREATE INDEX "payments_organization_id_created_at_idx" ON "payments"("organization_id", "created_at");
CREATE INDEX "payments_booking_id_idx" ON "payments"("booking_id");
CREATE INDEX "maintenance_blocks_vehicle_id_start_at_end_at_idx" ON "maintenance_blocks"("vehicle_id", "start_at", "end_at");
CREATE INDEX "maintenance_blocks_organization_id_idx" ON "maintenance_blocks"("organization_id");

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_vehicle_id_organization_id_fkey" FOREIGN KEY ("vehicle_id", "organization_id") REFERENCES "vehicles"("id", "organization_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "maintenance_blocks" ADD CONSTRAINT "maintenance_blocks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "maintenance_blocks" ADD CONSTRAINT "maintenance_blocks_vehicle_id_organization_id_fkey" FOREIGN KEY ("vehicle_id", "organization_id") REFERENCES "vehicles"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE EXTENSION IF NOT EXISTS "btree_gist";
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_no_overlapping_blocking_vehicle_reservations"
  EXCLUDE USING gist (
    "vehicle_id" WITH =,
    tstzrange("start_at", "end_at", '[)') WITH &&
  ) WHERE ("status" IN ('PENDING_PAYMENT', 'CONFIRMED', 'ACTIVE'));
