# BOMI — Evidence milestone owner acceptance record 001

**Date:** 8 December 2026.  
**Status:** **Submitted for owner review** — not owner-accepted.  
**Authority:** `BOMI-POST-R2-OPERATIONAL-STATUS-REPORT-001.md` §J–§K.

---

## 1. Milestone statement

Production **evidence bytes** path is **verified** for the hosted assurance tenant and operator identity: private R2 upload via presigned URL, automatic metadata registration, and byte recovery via download intent. This is **one Workstream B deliverable** (R2 lifecycle / `PLAT-R2-LIFECYCLE` slice), not whole-platform or Workstream B acceptance.

---

## 2. Verified capabilities

| # | Capability | Evidence |
| - | ---------- | -------- |
| 1 | R2 env on API (`R2_*`, `readR2Configuration`) | `GET /health/ready` |
| 2 | Write-capable R2 token | SDK PutObject; presigned PUT **200** |
| 3 | Presign client header contract | Content-Type only (`r2-object-storage.ts`); deployed API |
| 4 | Hosted `evidence.capture` / `evidence.read` | Owner grants + post-flight SQL |
| 5 | Upload intent API | **201** (business `aaaaaaaa-…aaab`) |
| 6 | CORS preflight | **204** + allow headers (Vercel origin) |
| 7 | Browser `/evidence` upload | Playwright on `bomi-murex.vercel.app` |
| 8 | Metadata registration | UI → `POST …/evidence/objects` **201** `{ ok, id }` |
| 9 | Download + bytes | Session `download-intent` + presigned GET match |
| 10 | Operator authentication (assurance) | `/login?mode=operator` + session cookies |

---

## 3. Explicitly not claimed

- Owner acceptance of Workstream B as a whole.
- Customer Supabase sign-in or registration provisioning.
- In-app evidence download UI.
- Live test of full presign TTL (900 s).
- Durable workers, OTEL, backup/R2 paired drill, finance/procurement write UX.
- Production-readiness or GATE-PROD.

---

## 4. Historical resolution (audit trail)

| Issue | Resolution |
| ----- | ------------ |
| R2 PutObject AccessDenied | Owner write-scoped API token |
| Presigned PUT 403 (meta headers) | API presign header fix |
| Upload-intent 403 | Org nodes + non-self grant script |
| CORS preflight 403 | Owner §J.2 JSON on bucket |
| SQL `grant administration` / `SET ROLE` | Bootstrap + `bomi_login` pooler script |

---

## 5. Owner acceptance checklist

- [ ] I confirm §2 evidence is sufficient for the **evidence-bytes milestone**.
- [ ] I accept residual limitations in §3 as accurate.
- [ ] I authorise updating `deferred-scope-register.md` **PLAT-R2-LIFECYCLE** wording on next register maintenance (optional).
- [ ] I do **not** conflate this with Workstream C kickoff.

**Signature / date:** _Owner only._