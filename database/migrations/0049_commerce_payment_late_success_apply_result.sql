-- SC-PAY INT-01R: allow late_success_review provider-event apply_result for superseded intents.

ALTER TABLE commerce_payment_provider_events
  DROP CONSTRAINT IF EXISTS commerce_payment_provider_events_apply_result_check;

ALTER TABLE commerce_payment_provider_events
  ADD CONSTRAINT commerce_payment_provider_events_apply_result_check
  CHECK (apply_result IN (
    'pending',
    'applied',
    'duplicate_ignored',
    'rejected_amount',
    'rejected_currency',
    'rejected_transition',
    'rejected_terminal_conflict',
    'late_success_review'
  ));