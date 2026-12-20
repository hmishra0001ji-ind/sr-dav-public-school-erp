# Build Status / Test / Vulnerabilities (Paperless MVP)

## Built now (this pass)
- Fresh plan: `docs/09_Master_Plan_Paperless_School.md`
- Diagram/picture: `docs/diagrams/paperless-flow.svg`
- Fresh DB tables added in `app/db.js`: `teachers`, `subjects`, `teacher_assignments`, `attendance_sessions`, `attendance_entries`, `absence_cases`, `homework`, `notifications`, `bus_routes`, `bus_trips`, `student_transport`
- New ERP screens/workflows:
  - Teacher Workspace (`/erp/teacher`)
  - Class/period attendance (`/erp/attendance/class`) with absent reason + bus reason
  - Absence case auto-creation for absent/late
  - Parent notification outbox/SMS log (`/erp/notifications`)
  - Homework/Classwork/Notes/Assignment posting (`/erp/homework`)
  - Transport trip status (`/erp/transport`)
  - Reports/monitoring (`/erp/reports`)

## Smoke test (local)
- Server syntax check: PASS
- Health: PASS (`/health`)
- Login (teacher): PASS
- Pages: `/erp/teacher`, `/erp/homework`, `/erp/notifications`, `/erp/transport`, `/erp/reports`, `/erp/attendance/class` -> PASS (200)

## Vulnerabilities found & fixed
- **IDOR (fixed):** teacher could submit attendance/homework for any assignment id. Fixed by checking assignment belongs to logged-in teacher.
- **Public form CSRF/rate limit (fixed earlier):** admission form protected.
- **Audit tampering (mitigated):** SQLite triggers block update/delete on audit_log.
- **Session/login hardening (fixed earlier):** HttpOnly cookie, CSRF, rate limit, forced password change.

## Remaining vulnerabilities / gaps (next)
- No MFA / persistent lockout / device management
- No full state machine for every module (fees/refunds/exams)
- No real SMS/WhatsApp gateway (outbox exists)
- No student/parent login portal yet (data model ready partially)
- No file uploads for notes/assignments proofs
- No row-level scoping for all modules (only teacher assignment check added)
- No automated test suite / CI
- SQLite demo only; production needs PostgreSQL + migrations + backups scheduler
- No PII encryption/masking for sensitive records

## Fix cycle (auto)
- Checked syntax + DB init: PASS
- Found issue: sensitive GET pages had no role checks (IDOR/info exposure risk). Fixed server-side role checks for teacher/students/attendance/homework/transport/notifications/reports/fees/tickets/admissions/notices pages.
- Rechecked syntax: PASS
- Restarted server: PASS (`/health` OK)

## Next implementation (recommended)
1. Student/Parent portal (homework, attendance, notices, fees)
2. Teacher timetable + class diary + submission tracking
3. Transport boarding + bus-student linkage + auto parent alert
4. Exam module + report cards
5. Admin/principal approval workflows + full RBAC matrix tests
6. PostgreSQL migration + automated tests + deployment

## UI/Contact Update (this cycle)
- Public header cleaned: removed duplicate top-right Login button; navbar now has single highlighted `ERP Login` button when logged out.
- Active nav highlight added for public pages (current page gets accent highlight).
- School logo added (`app/public/logo.svg`) and shown in header.
- Contact page upgraded to 2-column layout:
  - Left: address/phone/email/website/office hours with icons
  - Right: "Send a Message" inquiry form (Name/Phone/Message) + Google map embed
  - Phone uses `tel:` link; email uses `mailto:` link; website opens in new tab.
- Footer cleaned (removed dev note) and replaced with proper footer (quick links, school hours, copyright, DAV management line).
- Added `contact_messages` table + POST `/contact` handler with CSRF + rate limit + DB storage.
- Fixed admission POST field-name mismatch (`class_applying/parent_name` vs old names) while keeping backward compatibility.
- Removed leftover test artifacts from `app/` (`cookies.txt`, `cookies2.txt`, `csrf.txt`, `login.html`).

## Tests (this cycle)
- `node --check app/server.js` PASS
- `node --check app/db.js` PASS
- Server restart + `/health` PASS (`http://localhost:3011/health`)
- Contact page render check: contains contact grid, tel/mailto links, form, map, CSRF field, active nav, no duplicate login, no dev-note footer text PASS
- Contact form POST E2E: submitted form with valid CSRF; success message rendered; row stored in `contact_messages` PASS



## Role/Abstraction Fix Cycle (this pass)
- Fixed role-based abstraction: teacher no longer sees admin dashboard/nav.
- Login redirect is role-based: teacher -> `/erp/teacher`, guard -> `/erp/transport`, accountant -> `/erp/fees`, parent/student -> `/portal`, admin/principal -> `/erp`.
- Dashboard is role-specific (Teacher/Accounts/Guard/Principal/Admin views, different stats/actions).
- Nav is role-filtered (no admin-only links for teacher/guard/accountant).
- Added `/erp/staff` (staff management, admin/principal) and `/erp/emergency` (emergency contacts + incident logging).
- Added `staff` table in `db.js` (fixed runtime 500: no such table: staff).
- Added `public/index.html` redirect and `/index.html` route.
- Added Location & Contact map section on home page (map also present on contact page).

### Tests
- `node --check app/server.js` PASS
- `node --check app/db.js` PASS
- `/health` PASS
- Teacher login: lands on `/erp/teacher`, shows Teacher Workspace; no Users/Audit/Fees/Staff admin nav PASS
- Admin login: shows Admin Dashboard + admin nav PASS
- Home contains map + location section PASS
