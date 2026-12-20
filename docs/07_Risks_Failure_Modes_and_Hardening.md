# Risks / Failure Modes / Hardening (What Can Destroy This ERP — and Fixes)

This document lists the points that can break or "destroy" the SR DAV ERP project (data, trust, operations, security, adoption) and the required controls.

## 1) Data Loss / Corruption (project killer)
**How it destroys:** server crash, wrong delete/update, bad migration, ransomware, no backup restore.
**Fix:**
- PostgreSQL with migrations; no manual prod DB edits.
- Daily automated backups + weekly full backup; **monthly restore test** (proof).
- Soft delete for business data; no hard delete for fees/attendance/exams/audit.
- PITR/WAL archiving for prod if possible; RPO/RTO defined (e.g., RPO 24h, RTO 4h).
- Row version/optimistic locking for concurrent edits (marks, stock, fees).
- Pre-migration backup + dry-run + parallel run for fees/attendance.

## 2) Security Breach / Data Leak (trust killer)
**How it destroys:** student/fee/health data leaked, unauthorized marks/fee edits, account takeover.
**Fix:**
- RBAC + scope (tenant/campus/class/own-record); deny by default; backend enforcement (not only UI).
- MFA for Admin/Principal/Accounts/IT; strong password policy; session timeout; device logout.
- Field-level restrictions: health/counselling/safeguarding/salary/bank = restricted roles only.
- Immutable audit log for login, view/export of sensitive data, create/update/approve/delete.
- TLS everywhere; encrypted backups; private file storage + signed URLs; upload type/size scan.
- Least-privilege DB users; secrets in env/vault, not in code/Excel.
- Rate limiting, CSRF protection, input validation, parameterized queries, dependency updates.

## 3) Financial Mismatch (credibility killer)
**How it destroys:** wrong fee dues, duplicate receipts, gateway mismatch, fake/manual edits.
**Fix:**
- Separate entities: fee structure, invoice, payment, allocation, receipt, refund, ledger.
- Idempotent payment webhooks (`gateway_ref` unique); never double-post.
- Receipt numbering via DB sequence (atomic).
- Maker-checker for concession/refund/adjustment; reason mandatory.
- Daily reconciliation: gateway vs bank vs ERP receipts vs ledger; exception report.
- No overwrite of posted transactions; reversal entries only.

## 4) Wrong Marks / Academic Records (legal/parent trust killer)
**How it destroys:** unauthorized mark edits, wrong result publish, no history.
**Fix:**
- Marks state machine: draft -> submitted -> verified -> locked -> published.
- Only assigned teacher can enter; exam controller verifies; principal/admin publishes.
- Every change logged with old/new value, user, time, reason.
- Report card generated from locked data; corrections via approved request.

## 5) Single Point of Failure / Vendor Lock-in
**How it destroys:** only one developer knows system, hosting down, vendor disappears, no source.
**Fix:**
- Source code in Git (private repo), documented setup, env template.
- Admin + IT ownership: at least 2 admins, 2 people trained for operations.
- Use standard stack (PostgreSQL, web framework) and exportable data (CSV/SQL backups).
- Avoid hard-coded school rules; use config tables (fee rules, sessions, roles).
- SLA/contract for hosting/support; documented restore and handover.

## 6) Bad Adoption (system exists but nobody uses)
**How it destroys:** staff keeps parallel registers, data becomes stale, management loses trust.
**Fix:**
- Start MVP: Student master + Fee + Attendance + Notices (not all modules at once).
- Role-wise training (5 screens per role), Hindi/English labels where needed.
- Parallel run for 1 term (fees/attendance) before cutover.
- Make ERP the source of truth only after reconciliation sign-off.
- Simple UI, mobile-friendly for teachers/guards; fast support channel.

## 7) Scope Creep / Half-built Modules
**How it destroys:** everything started, nothing reliable.
**Fix:**
- Module-wise go-live with acceptance criteria.
- "Done" definition: workflow + permissions + validation + audit + report + test + training.
- Phase plan (see roadmap); do not enable unfinished modules in prod.

## 8) Wrong/Dirty Master Data (garbage in, garbage out)
**How it destroys:** duplicate students, wrong class mapping, fee mismatch, bad reports.
**Fix:**
- Unique IDs: admission_no, emp_code, asset_tag, vehicle_no, receipt_no.
- Import templates with validation; dedupe before import.
- Master data ownership: Admin for students, HR for staff, Accounts for fees, Store for assets.
- Change approval for critical fields (name/DOB/admission no/fee structure).

## 9) No Audit / No Accountability
**How it destroys:** "kisne badla?" ka jawab nahi, disputes, fraud risk.
**Fix:**
- Immutable `audit_log` (who/when/what/old/new/IP/reason).
- Approval tables for refunds, concessions, TC, marks correction, purchases.
- Login history and failed-access log.
- Reports: user activity, sensitive exports, edits to money/marks.

## 10) Operational Dependency Failures
**How it destroys:** internet/power/gateway down = school stops.
**Fix:**
- Offline fallback process for attendance/fee receipt (controlled manual entry + later sync).
- Power backup for office systems; UPS for server/network points.
- Payment gateway downtime: second mode (cash/UPI QR/bank) + reconciliation.
- SMS/email failures go to retry queue (outbox pattern).

## 11) Compliance / Legal Risk
**How it destroys:** missing mandatory disclosures, certificate expiry, unsafe data handling.
**Fix:**
- Compliance calendar: affiliation/fire/building/water/sanitation expiry alerts.
- Mandatory disclosure document manager (public links verified).
- Data retention policy; consent for photos/communications.
- Child data minimization; safeguarding/health records restricted.
- Legal review for CCTV/biometric/medical data practices.

## 12) Poor Performance / Unmaintainable Code
**How it destroys:** slow reports, bugs on every change, downtime during exams/fee rush.
**Fix:**
- Indexed FKs/search fields; pagination; background jobs for reports/notifications.
- Staging environment + automated tests (authZ, fee calc, reconciliation, marks lock).
- Monitoring: uptime, errors, slow queries, failed jobs, backup status.
- Change log/release notes; DB migrations only.

## 13) Transport/Safety Blind Spots
**How it destroys:** child safety incident, no accountability.
**Fix:**
- Student pickup authorization rules; no verbal-only exceptions.
- Route/vehicle/driver/attendant assignment records.
- Incident workflow with escalation; emergency contacts.
- Do not treat GPS/app alone as proof of safety; human handover confirmation.

## 14) "Minimal Part" Ignored (small failures become big)
**How it destroys:** repeated small breakdowns, no ownership.
**Fix:**
- Asset/ticket system for small items (fan, tap, lock, bell, projector, key).
- Every ticket has: location, asset, reporter, owner, SLA, cost, verification, closure.
- Repeat-failure report (same asset > N times => repair/replace decision).

## MVP status (this repo)
- **Implemented in app MVP:** scrypt passwords, session cookie, login+ERP+public-form CSRF, server-side RBAC, separate rate limits, input length + enum validation, HTML escaping, parameterized SQL, no internal error leak, soft-delete (students), audit log for key actions, SQLite audit append-only triggers, forced password change, security headers, session cleanup, manual backup script (`app/backup.js`).
- **Still pending for production:** PostgreSQL migrations, MFA, full maker-checker, real gateway signature+reconciliation engine, automated backup/restore verification, HTTPS/proxy secure cookie enforcement, full automated test suite, field-level PII controls, pagination/perf tuning.

## Minimum Hardening Checklist (must be true before go-live)
- [ ] Admin/Principal/Accounts MFA enabled
- [ ] RBAC tested (no unauthorized access)
- [ ] Backup created and restore tested
- [ ] Fee reconciliation tested on sample data
- [ ] Audit log enabled for money/marks/login
- [ ] No hard delete on critical tables
- [ ] Payment webhook idempotency tested
- [ ] Data import validated and signed off
- [ ] Parallel run completed for fees/attendance
- [ ] Support owner + escalation contact defined
- [ ] Source code + DB migrations in version control
- [ ] Certificate/document expiry alerts configured
