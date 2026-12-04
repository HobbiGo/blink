-- Financial ledger rows are append-only. Corrections must be posted as new
-- refund/reversal/adjustment transactions with their own idempotent source refs.
CREATE OR REPLACE FUNCTION blink_reject_ledger_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'BLIN9 ledger records are append-only; post a reversal or adjustment instead.'
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS blink_ledger_entries_append_only ON blink_ledger_entries;
CREATE TRIGGER blink_ledger_entries_append_only
BEFORE UPDATE OR DELETE ON blink_ledger_entries
FOR EACH ROW EXECUTE FUNCTION blink_reject_ledger_mutation();

DROP TRIGGER IF EXISTS blink_ledger_transactions_append_only ON blink_ledger_transactions;
CREATE TRIGGER blink_ledger_transactions_append_only
BEFORE UPDATE OR DELETE ON blink_ledger_transactions
FOR EACH ROW EXECUTE FUNCTION blink_reject_ledger_mutation();
