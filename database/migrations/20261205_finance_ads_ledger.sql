-- Post approved Ads spend to the append-only company ledger.
ALTER TABLE blink_ledger_transactions
  DROP CONSTRAINT IF EXISTS blink_ledger_transactions_source_type_check;
ALTER TABLE blink_ledger_transactions
  ADD CONSTRAINT blink_ledger_transactions_source_type_check
  CHECK (source_type IN ('invoice_payment','refund','adjustment','ad_campaign_payment'));

ALTER TABLE blink_ledger_entries
  DROP CONSTRAINT IF EXISTS blink_ledger_entries_account_code_check;
ALTER TABLE blink_ledger_entries
  ADD CONSTRAINT blink_ledger_entries_account_code_check
  CHECK (account_code IN ('accounts_receivable','accounts_payable','cash','sales_revenue','refunds','advertising_expense'));
