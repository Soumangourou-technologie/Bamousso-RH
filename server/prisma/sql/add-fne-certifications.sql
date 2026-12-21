BEGIN;

DO $$ BEGIN
  CREATE TYPE "FneStatus" AS ENUM ('SUBMITTING', 'ISSUED', 'REJECTED', 'REVIEW_REQUIRED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "FneCertification" (
  "saleInvoiceId" TEXT PRIMARY KEY REFERENCES "SaleInvoice" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "submittedById" TEXT NOT NULL,
  "issuerNcc" TEXT NOT NULL,
  "request" JSONB NOT NULL,
  "status" "FneStatus" NOT NULL,
  "reference" TEXT UNIQUE,
  "dgiInvoiceId" TEXT UNIQUE,
  "verificationUrl" TEXT,
  "stickerBalance" INTEGER,
  "issuedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

ALTER TABLE "FneCertification" ENABLE ROW LEVEL SECURITY;

COMMIT;
