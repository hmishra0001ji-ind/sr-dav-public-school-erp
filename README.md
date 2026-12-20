# S.R. DAV Public School, Pundag — Website + School ERP

A role-based school website and ERP foundation for **S.R. DAV Public School, Pundag, Ranchi (Jharkhand)**.

This repository contains a working Node.js application (server-rendered) with public school pages and an ERP portal for Admin, Principal, Teacher, Accounts, Guard, Parent, and Student roles.

> **Status:** Working foundation / MVP. Not yet production-hardened for full-scale deployment.

## School details (public)
- **School:** S.R. DAV Public School, Pundag, Ranchi - 834004, Jharkhand
- **Website:** https://srdavpundag.org/
- **CBSE Affiliation No.:** 3430254
- **School Code:** 66448
- **Managed by:** DAV College Managing Committee, New Delhi

## Features

### Public website
- Home, About, Academics & Fees, Admission Inquiry, Mandatory Disclosure, Contact, Gallery
- School branding (DAV logo), responsive layout, contact form, map embed, gallery categories

### ERP / role-based portals
- **Admin:** dashboard, users, staff, masters, admissions, reports, notifications, audit, backup
- **Principal:** oversight dashboard, staff, reports, admissions, approvals/workflow pages
- **Teacher:** teacher workspace, attendance, homework/notes, exams, leave, emergency
- **Accounts:** fees, admissions, certificates, reports
- **Guard:** transport, emergency, tickets/notices
- **Parent/Student:** portal (attendance, homework, notices, fees/receipts, transport updates)

### Modules (foundation)
- Students, Attendance, Homework/Classwork/Notes, Fees/Receipts, Admissions
- Tickets/Helpdesk, Notices, Transport, Emergency
- Staff, Masters (class/section/subject/fee heads), Timetable
- Exams/Marks, Certificates, Library, Inventory/Assets, Leave Requests
- Contact inbox, Notifications outbox (demo SMS send/queue)

### Security / controls (foundation)
- Password hashing (scrypt), session cookies (`HttpOnly`, `SameSite`)
- CSRF protection on forms
- Role-based access checks (RBAC) on routes/actions
- Audit log (append-only trigger in SQLite)
- Forced password change flow
- Basic rate limiting

## Tech stack
- **Backend:** Node.js (built-in `node:http`, `node:sqlite`, crypto/fs/path)
- **DB:** SQLite (local file, auto-created)
- **Frontend:** Server-rendered HTML/CSS (no build step)

## Run locally (Windows)
```bat
cd app
run.bat
```

Or manually:
```powershell
cd app
$env:PORT=3011
node server.js
```

Open: `http://localhost:3011`

## Default local users
On first run, the app creates local demo users (admin/principal/accounts/teacher/guard) with a default password and forces password change.

For local setup credentials, see `app/SETUP_CREDENTIALS.txt` (not intended for public production use). Change passwords immediately.

## Project structure
```text
app/        # Node.js app (server, db, public assets)
docs/       # planning, ERD, security, roadmap, status docs
data/       # local extracted/reference data
```

## Important notes before production
This project is **not production-complete** yet. Before real deployment:
- Move from SQLite to PostgreSQL (or managed DB) with migrations
- Configure HTTPS/domain, secure secrets, env-based config
- Integrate real SMS/WhatsApp/email gateway
- Add payment gateway reconciliation (if online fees)
- Add automated tests, monitoring, backups/restore drills
- Review DPDP/privacy, RBAC matrix, and audit requirements
- Replace demo/default credentials and seed data

## License
Add a license before public reuse/distribution if required.
