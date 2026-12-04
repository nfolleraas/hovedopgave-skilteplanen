-- Legacy applications remain unassigned until their municipality is verified.
ALTER TABLE "Application" ADD COLUMN "municipalityId" INTEGER;
ALTER TABLE "Application" ADD CONSTRAINT "Application_municipalityId_fkey"
FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
