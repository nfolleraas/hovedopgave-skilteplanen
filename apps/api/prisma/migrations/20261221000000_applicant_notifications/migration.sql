DROP INDEX "Notification_applicantId_key";
CREATE INDEX "Notification_applicantId_date_idx" ON "Notification"("applicantId", "date");
ALTER TABLE "Application" ADD COLUMN "rejectionReason" TEXT;
ALTER TABLE "Notification" ADD COLUMN "rejectionReason" TEXT;

-- Preserve the decision even when the case later changes status.
CREATE FUNCTION notify_applicant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'Application' THEN
    INSERT INTO "Notification" (uuid, "applicantId", "applicationId", message, "rejectionReason")
    VALUES (gen_random_uuid()::text, NEW."applicantId", NEW."caseNumber", NEW.status::text,
      CASE WHEN NEW.status = 'Rejected' THEN NEW."rejectionReason" END);
  ELSE
    INSERT INTO "Notification" (uuid, "applicantId", "applicationId", "feedbackId", message)
    SELECT gen_random_uuid()::text, "applicantId", "caseNumber", NEW.uuid,
      CASE WHEN lower(trim(NEW.category)) IN ('besked', 'message') THEN 'Message' ELSE 'Feedback' END
    FROM "Application"
    WHERE "caseNumber" = NEW."applicationId" AND "applicantId" IS NOT NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER applicant_status AFTER UPDATE OF status ON "Application"
FOR EACH ROW WHEN (NEW."applicantId" IS NOT NULL AND OLD.status IS DISTINCT FROM NEW.status
  AND NEW.status IN ('Approved', 'Rejected', 'ChangeRequired'))
EXECUTE FUNCTION notify_applicant();

CREATE TRIGGER caseworker_feedback AFTER INSERT ON "Feedback"
FOR EACH ROW WHEN (NEW."caseWorkerId" IS NOT NULL)
EXECUTE FUNCTION notify_applicant();
