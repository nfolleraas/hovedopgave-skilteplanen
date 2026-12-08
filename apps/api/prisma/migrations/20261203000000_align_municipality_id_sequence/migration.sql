BEGIN;

LOCK TABLE "Municipality" IN SHARE ROW EXCLUSIVE MODE;

-- Keep the next value above existing IDs without reusing sequence values.
SELECT setval(
  'municipality_id_seq',
  GREATEST(
    COALESCE((SELECT MAX("id")::bigint FROM "Municipality"), 0) + 1,
    last_value + CASE WHEN is_called THEN 1 ELSE 0 END
  ),
  false
)
FROM municipality_id_seq;

COMMIT;
