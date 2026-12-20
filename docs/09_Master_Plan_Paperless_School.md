# SR DAV Pundag — Paperless School ERP Master Plan (Fresh)

## 0. Mission
Reduce school paperwork by making every daily school activity a digital, role-based workflow with evidence, notifications, and reports.

**Motto:** One student/teacher/event = one source of truth. No duplicate registers.

## 1. What problem we solve (paperwork -> digital)

| Paper/manual work | Digital ERP replacement |
|---|---|
| Teacher attendance register (class-wise) | Class/period attendance screen + auto reports |
| Homework/classwork diary | Homework/assignment/notes module with due date |
| Student absent reason note/calls | Absence reason + parent SMS/app notification |
| Bus late/missed info by phone | Transport trip status + linked absence reason |
| Exam notices/marks registers | Exam schedule + marks entry + publish + report |
| Staff duty/leave register | Staff attendance/leave/task monitoring |
| Maintenance complaint book | Ticketing with status/owner/proof |
| Lab stock/register | Lab inventory + issue/return/breakage log |
| Fee receipt/register | Invoice + receipt + due report + audit |
| Principal manual follow-up | Dashboard + alerts + reports + audit trail |

## 2. Roles (who uses what)

| Role | Main daily work |
|---|---|
| Teacher | Mark attendance, create homework/classwork/notes/assignment, enter marks, raise ticket |
| Class Teacher | Class attendance summary, absent reasons, parent follow-up |
| Student | View timetable/homework/notes/attendance/exams/notices |
| Parent | Receive SMS/app alerts, view attendance/homework/fees/notices, acknowledge |
| Transport Staff | Mark bus trip, student boarded/not boarded, delay/breakdown reason |
| Lab Incharge | Lab issue/return, stock, breakage |
| Maintenance Staff | Resolve tickets, update status/proof |
| Admin/Office | Admissions, student master, fee records, documents, notices |
| Principal | Monitor dashboards, approvals, reports, audit |
| Super Admin | Users/roles/config/backups |

## 3. Core workflows (your examples)

### 3.1 Teacher X (Hindi) daily workflow
1. Login -> Today's classes (8A Hindi, 9B Hindi).
2. Mark period attendance (Present/Absent/Late/Leave).
3. Add classwork/notes/homework/assignment with due date.
4. Upload note (optional) / write text.
5. Submit -> students/parents notified.

### 3.2 Student Y absent
1. Teacher marks Y absent in period/class.
2. System asks reason: `Home`, `Sick`, `Bus missed`, `Bus late`, `On leave`, `School activity`, `Unknown`.
3. If bus-related: link bus route/trip + ETA/delay reason.
4. System creates notification to parent: "Y absent in Class 8A Hindi (09:10). Reason: Bus late."
5. Parent/office can update confirmation.
6. Principal sees unresolved absences.

### 3.3 Homework/assignment lifecycle
`Draft -> Published -> Due -> Submitted/Not submitted -> Checked -> Closed`

### 3.4 Maintenance lifecycle
`Reported -> Assigned -> In progress -> Resolved -> Verified -> Closed`

### 3.5 Fee lifecycle
`Fee structure -> Invoice -> Payment -> Receipt -> Due/Reconciled`

## 4. Fresh ER Diagram (v3 - paperless operations)

```mermaid
erDiagram
  TENANT ||--o{ CAMPUS : has
  CAMPUS ||--o{ CLASS_SECTION : has
  CLASS_SECTION ||--o{ STUDENT : enrolls
  STUDENT ||--o{ GUARDIAN : has
  USER ||--o{ USER_ROLE : assigned
  ROLE ||--o{ USER_ROLE : maps
  TEACHER ||--o{ TEACHER_ASSIGNMENT : teaches
  CLASS_SECTION ||--o{ TEACHER_ASSIGNMENT : taught_by
  SUBJECT ||--o{ TEACHER_ASSIGNMENT : subject

  TEACHER_ASSIGNMENT ||--o{ ATTENDANCE_SESSION : creates
  ATTENDANCE_SESSION ||--o{ ATTENDANCE_ENTRY : contains
  STUDENT ||--o{ ATTENDANCE_ENTRY : for
  ATTENDANCE_ENTRY ||--o| ABSENCE_CASE : may_create

  BUS_ROUTE ||--o{ BUS_TRIP : runs
  STUDENT ||--o{ STUDENT_TRANSPORT : assigned
  BUS_ROUTE ||--o{ STUDENT_TRANSPORT : uses
  BUS_TRIP ||--o{ BUS_BOARDING : records
  ABSENCE_CASE ||--o| BUS_TRIP : may_link

  TEACHER_ASSIGNMENT ||--o{ HOMEWORK : posts
  HOMEWORK ||--o{ HOMEWORK_SUBMISSION : receives
  STUDENT ||--o{ HOMEWORK_SUBMISSION : submits

  STUDENT ||--o{ FEE_INVOICE : billed
  FEE_INVOICE ||--o{ PAYMENT : paid_by
  STUDENT ||--o{ NOTIFICATION_LOG : receives
  ABSENCE_CASE ||--o{ NOTIFICATION_LOG : triggers
  HOMEWORK ||--o{ NOTIFICATION_LOG : triggers

  CAMPUS ||--o{ TICKET : has
  USER ||--o{ AUDIT_LOG : acts
```

## 5. Fresh Database Plan (SQLite MVP now, PostgreSQL-ready)

### Core
- `users` (login, role, must_change_password)
- `roles` / role field (MVP)
- `sessions`
- `audit_log` (append-only)

### School master
- `classes` / `class_sections`
- `students` (+ guardian contact, admission no)
- `teachers`
- `subjects`
- `teacher_assignments` (teacher + class + section + subject)

### Daily operations
- `attendance_sessions` (date, class, section, subject, period, teacher)
- `attendance_entries` (student, status)
- `absence_cases` (attendance_entry, reason, details, bus_trip link, parent_notified)
- `homework` (class, subject, type note/classwork/homework/assignment, due date)
- `homework_submissions` (student status/remarks)

### Transport
- `bus_routes`
- `bus_trips` (route, date, status, delay_reason, eta)
- `student_transport` (student->route/stop)
- `bus_boarding` (trip, student, boarded/not boarded)

### Communication/reports
- `notification_outbox` (to, channel sms/app, message, status, ref)
- `tickets` (maintenance/lab/transport/admin)
- `fee_invoices`, `payments` (existing MVP)

## 6. Implementation plan (build now)

### Phase A (build first - paperwork reduction)
- Teacher assignment master
- Class attendance by period/subject
- Absence reason capture
- Homework/classwork/assignment/notes posting
- Parent notification outbox (SMS-ready log)
- Dashboard reports (absent today, homework due, open tickets)

### Phase B
- Transport trip + bus delay + boarding
- Student/parent view
- Staff/teacher monitoring
- Lab/maintenance tickets

### Phase C
- Exam/report cards
- Real SMS/WhatsApp gateway
- PostgreSQL migration, MFA, automated tests

## 7. Security/vulnerability plan
- RBAC server-side per role
- CSRF on all forms
- Rate limits
- Audit append-only
- No hard delete for critical records
- Input validation + enum checks
- IDOR checks (teacher can only see assigned classes)
- Backup/restore script

## 8. Test plan
- Login/logout/forced password change
- Teacher marks attendance -> absence case created
- Parent notification outbox entry created
- Homework publish -> visible to class
- Unauthorized role access blocked
- Invalid status/input rejected
- Backup creates file and restore works

## 9. Next build in code (this pass)
1. Fresh DB tables for assignments, attendance sessions/entries, absence cases, homework, notifications, transport basics.
2. ERP screens for teacher workflow.
3. Reports on dashboard.
4. Recheck vulnerabilities and fix.
