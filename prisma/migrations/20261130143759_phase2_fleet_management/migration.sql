-- CreateEnum
CREATE TYPE "VehicleCategory" AS ENUM ('COMPACT', 'SEDAN', 'SUV', 'HATCHBACK', 'VAN', 'LUXURY');

-- CreateEnum
CREATE TYPE "VehicleTransmission" AS ENUM ('AUTOMATIC', 'MANUAL');

-- CreateEnum
CREATE TYPE "VehicleFuelType" AS ENUM ('PETROL', 'DIESEL', 'HYBRID', 'ELECTRIC', 'CNG');

-- CreateEnum
CREATE TYPE "VehicleStatus" AS ENUM ('DRAFT', 'AVAILABLE', 'UNAVAILABLE', 'ARCHIVED');

-- CreateTable
CREATE TABLE "vehicles" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "make" VARCHAR(60) NOT NULL,
    "model" VARCHAR(80) NOT NULL,
    "year" SMALLINT NOT NULL,
    "description" VARCHAR(2000),
    "category" "VehicleCategory" NOT NULL,
    "seats" SMALLINT NOT NULL,
    "transmission" "VehicleTransmission" NOT NULL,
    "fuel_type" "VehicleFuelType" NOT NULL,
    "daily_rate_minor" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'BDT',
    "pickup_location" VARCHAR(200) NOT NULL,
    "status" "VehicleStatus" NOT NULL DEFAULT 'DRAFT',
    "features" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_images" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "image_url" VARCHAR(2048) NOT NULL,
    "alt_text" VARCHAR(250),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_images_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vehicles_organization_id_status_idx" ON "vehicles"("organization_id", "status");

-- CreateIndex
CREATE INDEX "vehicles_organization_id_category_status_idx" ON "vehicles"("organization_id", "category", "status");

-- CreateIndex
CREATE INDEX "vehicles_organization_id_pickup_location_idx" ON "vehicles"("organization_id", "pickup_location");

-- CreateIndex
CREATE INDEX "vehicles_daily_rate_minor_idx" ON "vehicles"("daily_rate_minor");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_id_organization_id_key" ON "vehicles"("id", "organization_id");

-- CreateIndex
CREATE INDEX "vehicle_images_organization_id_idx" ON "vehicle_images"("organization_id");

-- CreateIndex
CREATE INDEX "vehicle_images_vehicle_id_sort_order_idx" ON "vehicle_images"("vehicle_id", "sort_order");

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_images" ADD CONSTRAINT "vehicle_images_vehicle_id_organization_id_fkey" FOREIGN KEY ("vehicle_id", "organization_id") REFERENCES "vehicles"("id", "organization_id") ON DELETE CASCADE ON UPDATE CASCADE;
