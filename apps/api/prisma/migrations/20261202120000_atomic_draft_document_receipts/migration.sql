-- Keep server-owned pending receipts on the application rather than a second upload model.
ALTER TABLE "Application" ADD COLUMN "documentUploads" JSONB;

-- Existing public documents remain readable; atomically submitted files retain their private location.
ALTER TABLE "Document" ADD COLUMN "storageBucket" TEXT;
ALTER TABLE "Document" ADD COLUMN "contentType" TEXT;
