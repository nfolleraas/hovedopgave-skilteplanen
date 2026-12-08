ALTER TABLE "Feedback" DROP CONSTRAINT "Feedback_caseWorkerId_fkey";
ALTER TABLE "Feedback" ALTER COLUMN "caseWorkerId" DROP NOT NULL;
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_caseWorkerId_fkey"
  FOREIGN KEY ("caseWorkerId") REFERENCES "CaseWorker"("employeeNumber")
  ON DELETE SET NULL ON UPDATE CASCADE;
