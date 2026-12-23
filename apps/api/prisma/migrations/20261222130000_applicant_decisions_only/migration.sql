-- Feedback already notifies the applicant when changes are required.
CREATE OR REPLACE TRIGGER applicant_status
AFTER UPDATE OF status ON "Application"
FOR EACH ROW WHEN (
  NEW."applicantId" IS NOT NULL
  AND OLD.status IS DISTINCT FROM NEW.status
  AND NEW.status IN ('Approved', 'Rejected')
)
EXECUTE FUNCTION notify_applicant();
