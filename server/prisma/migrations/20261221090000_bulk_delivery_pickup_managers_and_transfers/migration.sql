-- Add new enum values safely
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'PICKUP_MANAGER';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'AT_PICKUP_POINT';
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'BANK_TRANSFER';

-- Create DeliveryType enum
DO $$ BEGIN
  CREATE TYPE "DeliveryType" AS ENUM ('INSTANT', 'BULK');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Create pickup_points table
CREATE TABLE IF NOT EXISTS "pickup_points" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "area" TEXT NOT NULL DEFAULT 'OAU Campus',
  "zone" TEXT NOT NULL DEFAULT 'CAMPUS',
  "address" TEXT NOT NULL,
  "landmark" TEXT,
  "latitude" DOUBLE PRECISION NOT NULL,
  "longitude" DOUBLE PRECISION NOT NULL,
  "bulkFee" INTEGER NOT NULL DEFAULT 150,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pickup_points_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "pickup_points_name_key" ON "pickup_points"("name");
CREATE UNIQUE INDEX IF NOT EXISTS "pickup_points_code_key" ON "pickup_points"("code");
CREATE INDEX IF NOT EXISTS "pickup_points_zone_idx" ON "pickup_points"("zone");
CREATE INDEX IF NOT EXISTS "pickup_points_isActive_idx" ON "pickup_points"("isActive");

-- Create pickup_managers table
CREATE TABLE IF NOT EXISTS "pickup_managers" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "pickupPointId" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "totalHandovers" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pickup_managers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "pickup_managers_userId_key" ON "pickup_managers"("userId");
CREATE INDEX IF NOT EXISTS "pickup_managers_pickupPointId_idx" ON "pickup_managers"("pickupPointId");

DO $$ BEGIN
  ALTER TABLE "pickup_managers" ADD CONSTRAINT "pickup_managers_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "pickup_managers" ADD CONSTRAINT "pickup_managers_pickupPointId_fkey"
    FOREIGN KEY ("pickupPointId") REFERENCES "pickup_points"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Alter PaymentGroup
ALTER TABLE "PaymentGroup"
  ADD COLUMN IF NOT EXISTS "transferNote" TEXT,
  ADD COLUMN IF NOT EXISTS "transferSubmittedAt" TIMESTAMP(3);

-- Alter orders
ALTER TABLE "orders"
  ADD COLUMN IF NOT EXISTS "pickupManagerId" TEXT,
  ADD COLUMN IF NOT EXISTS "deliveryType" "DeliveryType" NOT NULL DEFAULT 'INSTANT',
  ADD COLUMN IF NOT EXISTS "pickupPointId" TEXT,
  ADD COLUMN IF NOT EXISTS "pickupPointName" TEXT,
  ADD COLUMN IF NOT EXISTS "pickupSlot" TEXT,
  ADD COLUMN IF NOT EXISTS "pickupSlotLabel" TEXT,
  ADD COLUMN IF NOT EXISTS "pickupDate" TEXT,
  ADD COLUMN IF NOT EXISTS "pickupCutoffAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "arrivedAtHubAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "distanceKm" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "serviceFee" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "transferNote" TEXT,
  ADD COLUMN IF NOT EXISTS "transferSubmittedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "orders_pickupPointId_idx" ON "orders"("pickupPointId");
CREATE INDEX IF NOT EXISTS "orders_pickupManagerId_idx" ON "orders"("pickupManagerId");
CREATE INDEX IF NOT EXISTS "orders_deliveryType_idx" ON "orders"("deliveryType");

DO $$ BEGIN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_pickupPointId_fkey"
    FOREIGN KEY ("pickupPointId") REFERENCES "pickup_points"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_pickupManagerId_fkey"
    FOREIGN KEY ("pickupManagerId") REFERENCES "pickup_managers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
