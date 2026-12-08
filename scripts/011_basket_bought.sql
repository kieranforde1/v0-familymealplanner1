-- A basket can be marked as bought (delivered), which records leftovers in the pantry.
ALTER TABLE basket_runs DROP CONSTRAINT IF EXISTS basket_runs_status_check;
ALTER TABLE basket_runs ADD CONSTRAINT basket_runs_status_check CHECK (status IN ('draft', 'approved', 'pushed', 'bought'));
