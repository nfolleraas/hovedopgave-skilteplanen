-- Roll back the originating change when its notification cannot be saved.
CREATE OR REPLACE FUNCTION notify_assigned_worker() RETURNS trigger LANGUAGE plpgsql AS $$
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
END;
$$;
