# SC-PAY WP6 implementation 001

**Status:** **READY FOR OWNER AUTHORIZATION — EXTERNAL EXECUTION NOT AUTHORIZED**  
**Baseline:** `6fc940f6a82c655b2d358180c873eea25a12e1a1`  
**WP6 code:** sandbox execution expiry enforcement + revised authorization package.  
**Preflight:** Disposable Docker regressions not re-run (daemon offline); payment Jest + typecheck pass.  

## Delivered

- Revised owner authorization proposal (bounded window, exact webhook URL, txn limits).  
- Sandbox execution **expiry** enforcement (`PAYSTACK_SANDBOX_EXECUTION_EXPIRES_AT`).  
- Technical preflight, test report template, rollback checklist.  

## Related

- `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-AUTHORIZATION-PROPOSAL-001.md`  
- `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP6-TECHNICAL-PREFLIGHT-001.md`  
- `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP6-ROLLBACK-CLEANUP-CHECKLIST-001.md`