/*
  Warnings:

  - You are about to drop the column `passwordHash` on the `CaseWorker` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "CaseWorker" DROP COLUMN "passwordHash";
