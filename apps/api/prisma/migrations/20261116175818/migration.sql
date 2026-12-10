-- The historical municipality migration owns removal of its unique index.

-- RenameIndex
ALTER INDEX "CaseWorkerExternalIdentity_employeeNumber_municipalityProviderI" RENAME TO "CaseWorkerExternalIdentity_employeeNumber_municipalityProvi_key";
