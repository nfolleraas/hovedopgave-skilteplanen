-- An application can receive several comments, each about one item (UC-011).
-- IF EXISTS because the caseworker notification feature drops the same index.
DROP INDEX IF EXISTS "Feedback_applicationId_key";

ALTER TABLE "Feedback"
  ADD COLUMN "itemId" TEXT,
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "Feedback_applicationId_idx" ON "Feedback"("applicationId");
