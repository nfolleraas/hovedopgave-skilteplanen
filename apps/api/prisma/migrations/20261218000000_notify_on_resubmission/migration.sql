-- Only a resubmission of a case returned for changes requires a notification.
CREATE OR REPLACE TRIGGER application_in_progress
AFTER UPDATE OF status ON "Application"
FOR EACH ROW WHEN (
  OLD.status = 'ChangeRequired'
  AND NEW.status = 'InProgress'
  AND NEW."caseWorkerId" IS NOT NULL
)
EXECUTE FUNCTION notify_assigned_worker();
