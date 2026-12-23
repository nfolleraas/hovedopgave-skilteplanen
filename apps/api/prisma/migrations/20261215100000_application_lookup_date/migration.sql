-- Historical creation dates are unknown and must not be fabricated.
ALTER TABLE "Application" ADD COLUMN "createdAt" TIMESTAMP(3);
ALTER TABLE "Application" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP;
