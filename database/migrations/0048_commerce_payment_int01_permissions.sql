-- SC-PAY INT-01: connection and exception permissions.

INSERT INTO permissions (id, code, name, duty_scope, description) VALUES
  (
    '11111111-1111-4111-8111-111111111194',
    'commerce.payment.connect',
    'Connect commerce payment providers',
    'shared',
    'Create, rotate and revoke business payment provider connections at one organisational node.'
  ),
  (
    '11111111-1111-4111-8111-111111111195',
    'commerce.payment.exception',
    'Break-glass commerce payment exceptions',
    'shared',
    'Apply audited payment exceptions without using routine commerce.payment.operate workflows.'
  )
ON CONFLICT DO NOTHING;