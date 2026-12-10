-- Preserve municipality assignments created by the historical migration.
-- Tighten deletion behavior using the existing column and foreign key.
ALTER TABLE "Application" DROP CONSTRAINT "Application_municipalityId_fkey";
ALTER TABLE "Application" ADD CONSTRAINT "Application_municipalityId_fkey"
FOREIGN KEY ("municipalityId") REFERENCES "Municipality"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
