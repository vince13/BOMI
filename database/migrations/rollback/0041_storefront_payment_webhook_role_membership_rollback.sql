-- Rollback 0041: revoke app membership in bomi_payment_webhook (webhook SET LOCAL ROLE stops working).
-- Prefer coordinated deploy rollback; WP1 REVOKE pattern from 0037 is restored on revoke.

REVOKE bomi_payment_webhook FROM bomi_app;