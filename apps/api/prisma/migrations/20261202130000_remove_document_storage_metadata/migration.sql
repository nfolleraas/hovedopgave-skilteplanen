-- The single bucket is configured by the API; R2 supplies the media type on download.
ALTER TABLE "Document" DROP COLUMN "storageBucket", DROP COLUMN "contentType";
