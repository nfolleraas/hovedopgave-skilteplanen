DROP INDEX "Feedback_applicationId_key";
ALTER TABLE "Notification"
  ADD COLUMN "applicationId" TEXT REFERENCES "Application"("caseNumber") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD COLUMN "feedbackId" TEXT REFERENCES "Feedback"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "Notification_caseWorkerId_date_idx" ON "Notification"("caseWorkerId", "date");

-- Keep the event and the notification in the same transaction.
CREATE FUNCTION notify_assigned_worker() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'Application' THEN
    INSERT INTO "Notification" ("uuid", "caseWorkerId", "applicationId", "message")
    VALUES (gen_random_uuid()::text, NEW."caseWorkerId", NEW."caseNumber", 'Status ændret til igangværende');
  ELSE
    INSERT INTO "Notification" ("uuid", "caseWorkerId", "applicationId", "feedbackId", "message")
    SELECT gen_random_uuid()::text, "caseWorkerId", "caseNumber", NEW.uuid, 'Ny besked fra ansøger'
    FROM "Application"
    WHERE "caseNumber" = NEW."applicationId" AND "caseWorkerId" IS NOT NULL;
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Notification failed for % (SQLSTATE %)', TG_TABLE_NAME, SQLSTATE;
  RETURN NEW;
END;
$$;

CREATE TRIGGER application_in_progress AFTER UPDATE OF status ON "Application"
FOR EACH ROW WHEN (NEW.status = 'InProgress' AND OLD.status IS DISTINCT FROM NEW.status
  AND NEW."caseWorkerId" IS NOT NULL)
EXECUTE FUNCTION notify_assigned_worker();

-- Feedback without a caseworker author is an incoming applicant message.
CREATE TRIGGER applicant_message AFTER INSERT ON "Feedback"
FOR EACH ROW WHEN (NEW."caseWorkerId" IS NULL)
EXECUTE FUNCTION notify_assigned_worker();
