# S.R. DAV Public School, Pundag - Website + ERP (Working Foundation)

This is a **working local foundation** (not a finished production rollout) for the school website + ERP.

## What is included
- Public website: Home, About, Academics/Fees, Admission Inquiry, Mandatory Disclosure, Contact
- Contact page: 2-column layout, clickable phone/email links, Google map embed, inquiry/message form (stored in DB)
- ERP login + role-based access (admin/principal/teacher/accounts/parent/student/guard)
- Parent/Student portal (`/portal`): attendance, absence reasons, homework/notes, fee receipts, transport updates, notices
- Admin users page: create users, reset password, link parent/student user to student
- Students module (add/list/search; admin delete)
- Attendance module (mark daily attendance)
- Teacher Workspace (class period attendance, absent reason -> parent notification queue, homework/classwork/notes/assignment posting)
- Transport status updates (bus late/arrived/departed) + parent notification queue
- Fees module (invoice + payment receipt)
- Admissions inquiry list + public form
- Tickets/complaints + status update
- Notices publish
- SMS/notification outbox log (real SMS/WhatsApp gateway integration pending)
- Audit log + CSV exports
- SQLite database (`app/data/erp.db`) auto-created on first run
- Backup script (`node backup.js`)

## Run (Windows)
1. Double-click `run.bat` (auto-selects a free port, default 3000)
2. Open the URL shown (example: `http://localhost:3000`)

Manual:
```powershell
cd "C:\Users\hmish.H\Desktop\SR DAV Public School ERP\app"
$env:PORT=3011
node server.js
```

## Initial setup accounts (first run only)
See `SETUP_CREDENTIALS.txt`. Change passwords after first login (forced).

## Important production note
Before real school use, you must still add:
- PostgreSQL (or managed DB) + migration from SQLite
- real SMS/WhatsApp/email gateway + delivery worker
- full timetable/period master and class-subject-teacher mapping
- full exam/HR/payroll/library/inventory/certificates workflows
- HTTPS domain, firewall, backups, monitoring, and disaster recovery
- strong password policy / SSO as required

