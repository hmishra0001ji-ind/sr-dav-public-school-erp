# SR DAV Public School ERP — Hardened ERD + Security + Abstraction (Redo v2)

> Design order: **ERD/Data Model first** -> workflows/state machines -> APIs -> UI.
> Scope: S.R. DAV Public School, Pundag (single campus now) but schema is **multi-campus/tenant-ready**.

## 1) 3+1 Level Model

| Level | Question | Design artifact |
|---|---|---|
| **L1 Record Management** | Kya information store hogi? | Master/reference tables |
| **L2 Process Management** | Kaam kaise chalega? | Transaction/workflow tables + state machines |
| **L3 Enterprise Coordination** | Departments kaise judenge? | Shared FKs/events/outbox/integrations |
| **L4 Control & Reliability** | Secure/auditable/recoverable? | RBAC, audit, approvals, idempotency, reconciliation, backup/restore |

---

## 2) Global Hardening Rules (fixes applied)

### Mandatory columns (all business tables)
`id UUID PK`, `tenant_id FK NOT NULL`, `campus_id FK NULL`, `status`, `created_at`, `created_by`, `updated_at`, `updated_by`, `deleted_at NULL`, `deleted_by NULL`, `row_version BIGINT`.

### Non-negotiable controls
- **No hard delete** for student/employee/fee/payment/receipt/attendance/exam/audit records (soft delete only where allowed).
- **Immutable audit**: `audit_log` is append-only (no update/delete permission in app).
- **Maker-checker**: concession/refund/adjustment/marks correction/TC/purchase/payroll finalize.
- **Idempotency**: payment webhooks use unique `gateway_event_id` + `idempotency_key`; safe reprocessing.
- **Atomic numbering**: receipt/invoice/admission/ticket numbers via `sequence_counter` transaction.
- **Reconciliation**: gateway/bank/ERP/ledger daily reconciliation tables.
- **State machines**: status transitions enforced in service layer + DB checks where possible.
- **Scoped access**: RBAC + tenant/campus/class/owner scope; deny by default.
- **Sensitive data**: health/counselling/safeguarding/salary/bank fields restricted + access logged.
- **Backups**: backup job log + restore test log required before go-live.

---

## 3) Core / Identity / Control ERD

```mermaid
erDiagram
    TENANT ||--o{ CAMPUS : has
    CAMPUS ||--o{ BUILDING : has
    BUILDING ||--o{ FLOOR : has
    FLOOR ||--o{ ROOM : has
    TENANT ||--o{ USER_ACCOUNT : has
    USER_ACCOUNT ||--o{ USER_ROLE : assigned
    ROLE ||--o{ USER_ROLE : grants
    ROLE ||--o{ ROLE_PERMISSION : has
    PERMISSION ||--o{ ROLE_PERMISSION : maps
    USER_ACCOUNT ||--o{ USER_SESSION : opens
    USER_ACCOUNT ||--o{ AUDIT_LOG : acts
    USER_ACCOUNT ||--o{ APPROVAL_REQUEST : requests
    APPROVAL_REQUEST ||--o{ APPROVAL_STEP : contains

    TENANT { uuid id PK string name string code string status }
    CAMPUS { uuid id PK uuid tenant_id FK string name string code string address string affiliation_no string school_code }
    ROOM { uuid id PK uuid floor_id FK string room_no string room_type int capacity string status }
    USER_ACCOUNT { uuid id PK uuid tenant_id FK uuid person_id FK string username string email string phone string password_hash bool mfa_enabled string status datetime last_login_at }
    ROLE { uuid id PK uuid tenant_id FK string name string scope_type }
    PERMISSION { uuid id PK string module string resource string action string scope_type }
    USER_ROLE { uuid id PK uuid user_id FK uuid role_id FK uuid campus_id FK uuid class_section_id FK string status }
    AUDIT_LOG { uuid id PK uuid tenant_id FK uuid actor_user_id FK string module string entity_type uuid entity_id string action json old_value json new_value string reason string ip datetime created_at }
    APPROVAL_REQUEST { uuid id PK uuid tenant_id FK string module string entity_type uuid entity_id string action string status uuid requested_by FK datetime requested_at }
    APPROVAL_STEP { uuid id PK uuid request_id FK int step_no uuid approver_role_id FK uuid acted_by FK string decision string note datetime acted_at }
```

**Core tables:** tenant, campus, building, floor, room/location, department, designation, academic_year, term, holiday, person, person_contact, person_address, document, document_version, attachment, setting, feature_flag, sequence_counter.
**Security/control tables:** user_account, user_session, failed_login_attempt, password_reset_token, mfa_factor, role, permission, role_permission, user_role, audit_log (append-only), data_access_log, approval_request, approval_step, notification_outbox, notification_delivery, consent_record.

---

## 4) SIS / Admission ERD (Hardened)

```mermaid
erDiagram
    PERSON ||--o| STUDENT : profile
    STUDENT ||--o{ STUDENT_GUARDIAN : links
    GUARDIAN ||--o{ STUDENT_GUARDIAN : links
    STUDENT ||--o{ ENROLLMENT : has
    CLASS ||--o{ SECTION : has
    SECTION ||--o{ ENROLLMENT : assigned
    ADMISSION_INQUIRY ||--o| ADMISSION_APPLICATION : becomes
    ADMISSION_APPLICATION ||--o{ APPLICATION_DOCUMENT : includes
    ADMISSION_APPLICATION ||--o| STUDENT : admits
    STUDENT ||--o{ STUDENT_STATUS_HISTORY : tracks

    STUDENT { uuid id PK uuid tenant_id FK uuid campus_id FK uuid person_id FK string admission_no UK string sr_no date dob string gender string status }
    STUDENT_GUARDIAN { uuid id PK uuid student_id FK uuid guardian_id FK string relation bool is_primary bool can_pickup bool financial_contact bool emergency_contact }
    ENROLLMENT { uuid id PK uuid student_id FK uuid academic_year_id FK uuid class_id FK uuid section_id FK string roll_no string status date start_date date end_date }
    ADMISSION_APPLICATION { uuid id PK string application_no UK string stage string decision uuid reviewed_by FK datetime reviewed_at }
    STUDENT_STATUS_HISTORY { uuid id PK uuid student_id FK string from_status string to_status string reason uuid changed_by FK datetime changed_at }
```

**Tables:** student, guardian, student_guardian, student_document, student_previous_school, student_category, student_pickup_auth, student_status_history, admission_inquiry, inquiry_followup, admission_application, application_document, admission_decision, enrollment, promotion_batch, section_transfer, tc_request, tc_issue.
**Fixes:** unique admission_no; status history; pickup authorization; document verification; approval/audit on TC/admission decision.

---

## 5) Attendance / Exam ERD (Hardened)

```mermaid
erDiagram
    SECTION ||--o{ ATTENDANCE_SESSION : has
    ATTENDANCE_SESSION ||--o{ STUDENT_ATTENDANCE : marks
    STUDENT ||--o{ STUDENT_ATTENDANCE : receives
    EXAM ||--o{ EXAM_SCHEDULE : contains
    EXAM_SCHEDULE ||--o{ MARKS_ENTRY : stores
    MARKS_ENTRY ||--o{ MARKS_CHANGE_REQUEST : corrected_by
    STUDENT ||--o{ RESULT : gets

    ATTENDANCE_SESSION { uuid id PK uuid section_id FK date date uuid period_slot_id FK uuid marked_by FK string status datetime locked_at }
    STUDENT_ATTENDANCE { uuid id PK uuid session_id FK uuid student_id FK string status string remark uuid marked_by FK }
    MARKS_ENTRY { uuid id PK uuid exam_schedule_id FK uuid student_id FK numeric marks string grade string status uuid entered_by FK uuid verified_by FK datetime locked_at }
    MARKS_CHANGE_REQUEST { uuid id PK uuid marks_entry_id FK numeric old_marks numeric new_marks string reason string status uuid requested_by FK uuid approved_by FK }
    RESULT { uuid id PK uuid exam_id FK uuid student_id FK numeric total numeric percentage string grade string status datetime published_at uuid published_by FK }
```

**Fixes:** attendance lock; marks state machine; marks change request (maker-checker) + audit; no direct overwrite after lock; publish permission separate.

---

## 6) Finance ERD (Hardened - critical)

```mermaid
erDiagram
    STUDENT ||--|| FEE_ACCOUNT : owns
    FEE_STRUCTURE ||--o{ FEE_STRUCTURE_ITEM : contains
    FEE_ACCOUNT ||--o{ FEE_INVOICE : billed
    FEE_INVOICE ||--o{ FEE_INVOICE_LINE : lines
    PAYMENT ||--o{ PAYMENT_ALLOCATION : allocates
    FEE_INVOICE ||--o{ PAYMENT_ALLOCATION : settled
    PAYMENT ||--o{ PAYMENT_GATEWAY_EVENT : tracked
    PAYMENT ||--o{ RECEIPT : issues
    PAYMENT ||--o{ REFUND : may_refund
    BANK_ACCOUNT ||--o{ BANK_RECONCILIATION : reconciles

    FEE_ACCOUNT { uuid id PK uuid student_id FK string account_no UK string status }
    FEE_INVOICE { uuid id PK uuid fee_account_id FK string invoice_no UK date due_date numeric net_amount string status }
    PAYMENT { uuid id PK uuid fee_account_id FK string payment_ref UK string mode numeric amount string status string reconciliation_status }
    PAYMENT_GATEWAY_EVENT { uuid id PK uuid payment_id FK string gateway_event_id UK string idempotency_key UK json payload string process_status datetime received_at }
    RECEIPT { uuid id PK uuid payment_id FK string receipt_no UK datetime issued_at string pdf_path string status }
    REFUND { uuid id PK uuid payment_id FK numeric amount string reason string status uuid requested_by FK uuid approved_by FK string gateway_ref }
    BANK_RECONCILIATION { uuid id PK uuid bank_account_id FK date statement_date numeric opening numeric closing string status uuid reconciled_by FK }
```

**Finance tables:** fee_head, fee_structure, fee_structure_item, fee_concession, fee_account, fee_invoice, fee_invoice_line, payment, payment_gateway_event, payment_allocation, receipt, refund, credit_note_adjustment, expense_voucher, vendor_bill, bank_account, bank_transaction, bank_reconciliation, reconciliation_item, ledger_account, ledger_entry.
**Fixes applied:**
- Separate charge/payment/receipt/refund/ledger.
- `gateway_event_id` unique + idempotent processing.
- Atomic receipt/invoice numbering.
- Refund/concession = approval required.
- Reconciliation tables + exception status.
- No delete; reversal/adjustment only.

---

## 7) HR / Assets / Maintenance ERD (Hardened)

```mermaid
erDiagram
    PERSON ||--o| EMPLOYEE : profile
    EMPLOYEE ||--o{ STAFF_ATTENDANCE : logs
    EMPLOYEE ||--o{ LEAVE_REQUEST : requests
    PAYROLL_RUN ||--o{ PAYROLL_ITEM : pays
    EMPLOYEE ||--o{ PAYROLL_ITEM : receives
    ASSET ||--o{ MAINTENANCE_TICKET : has
    MAINTENANCE_TICKET ||--o{ WORK_ORDER : creates
    WORK_ORDER ||--o{ WORK_ORDER_PART : consumes
    INVENTORY_ITEM ||--o{ STOCK_LEDGER : moves

    EMPLOYEE { uuid id PK uuid person_id FK string emp_code UK uuid department_id FK uuid designation_id FK string status }
    LEAVE_REQUEST { uuid id PK uuid employee_id FK string type date from_date date to_date string status uuid approved_by FK }
    PAYROLL_RUN { uuid id PK string period string status uuid prepared_by FK uuid approved_by FK }
    ASSET { uuid id PK string asset_tag UK uuid room_id FK string category string condition string status }
    MAINTENANCE_TICKET { uuid id PK uuid asset_id FK uuid room_id FK string priority string status uuid reported_by FK datetime reported_at }
    WORK_ORDER { uuid id PK uuid ticket_id FK uuid assigned_to FK numeric labor_cost numeric parts_cost string status uuid verified_by FK datetime closed_at }
    STOCK_LEDGER { uuid id PK uuid item_id FK string txn_type numeric qty_in numeric qty_out string ref_type uuid ref_id uuid approved_by FK }
```

**Fixes:** asset tag unique; ticket->work order->verify->close state; stock ledger immutable entries; payroll maker-checker; leave approval; maintenance cost and repeat-failure traceable.

---

## 8) Other Modules (same hardened pattern)

| Module | Key tables | Hardening |
|---|---|---|
| Transport | vehicle, vehicle_document, route, route_stop, student_transport_assignment, trip, trip_event, incident | doc expiry alerts, pickup auth, incident log |
| Library | book_title, book_copy, issue, return, fine | unique accession, fine audit, lost/damaged status |
| Visitor/Security | visitor_pass, gate_log, material_gate_pass, key_issue, lost_found, incident | entry/exit timestamps, host/approver, badge return |
| Housekeeping | cleaning_zone, cleaning_task, inspection, consumable_issue | checklist evidence, supervisor verify |
| Health (restricted) | infirmary_visit, first_aid, medicine_stock, referral | restricted RBAC, consent, access log, minimal PII |
| Compliance | compliance_document, renewal_alert, inspection | expiry alerts, versioned docs, owner |
| Comms | notice, message_outbox, delivery_log, grievance_ticket | outbox retry, delivery status, SLA |
| Website CMS | page, menu, media, disclosure_item, tc_record | publish approval, public/private separation |
| Ops/Admin | id_card_issue, uniform_issue, bell_schedule, print_log, key_register | issue/return logs, accountability |

---

## 9) RBAC Matrix (enforced in backend)

| Role | Students | Attendance/Marks | Fees | HR/Payroll | Assets/Maint. | Visitor | Sensitive Health | Audit |
|---|---|---|---|---|---|---|---|---|
| Super Admin/IT | Admin | Admin | Admin | Admin | Admin | Admin | No (unless explicitly granted) | Full |
| Principal | Full | Approve/Publish | Approve/View | Approve/View | Approve | View | Restricted policy | View |
| Admin Office | CRUD | View | Limited | Basic | Request | View | No | No |
| Teacher | Assigned only | Assigned mark/attendance | No | Self | Request | No | No | No |
| Exam Controller | View | Manage/lock | No | No | No | No | No | View |
| Accountant | Limited view | No | Full ops; refund needs approval | Payroll assist | Bills | No | No | View |
| HR | Staff view | No | No | Full | Issue | No | No | View |
| Maintenance Mgr | No | No | Cost view | No | Full | No | No | View |
| Guard | No | No | No | No | No | Gate only | No | No |
| Parent/Student | Self | Self | Self | No | No | No | No | No |

**Deny by default.** UI hiding is not security.

---

## 10) State Machines (enforced)

- **Admission:** inquiry -> applied -> doc_pending -> verified -> approved/rejected -> enrolled.
- **Student:** active -> promoted -> tc_requested -> tc_issued / passed_out / inactive.
- **Attendance:** draft -> submitted -> locked (correction via audited request).
- **Marks:** draft -> submitted -> verified -> locked -> published (change via approval).
- **Invoice:** draft -> issued -> partially_paid -> paid -> overdue -> adjusted/cancelled.
- **Payment:** initiated -> pending -> success/failed -> reconciled -> refund_requested -> refunded.
- **Ticket:** reported -> triaged -> assigned -> in_progress -> on_hold -> resolved -> verified -> closed/reopened.
- **Leave:** draft -> submitted -> approved/rejected/cancelled.
- **Purchase:** indent -> approved -> PO -> GRN -> invoice_matched -> paid.

---

## 11) Operational Control Tables (destroyer fixes)

- `backup_job` (type, started_at, ended_at, status, location, checksum)
- `restore_test` (backup_id, tested_at, tested_by, result, notes) — **required before go-live**
- `data_import_job` / `data_import_row_error` (migration dry-run + validation)
- `reconciliation_exception` (unmatched gateway/bank/receipt/ledger)
- `system_health_check` (job failures, queue lag, backup age)

## 12) Go-live Gate (must pass)
- [ ] RBAC negative tests passed
- [ ] MFA for admin/principal/accounts
- [ ] Backup + restore test passed
- [ ] Fee reconciliation dry-run passed
- [ ] Payment idempotency tested
- [ ] Audit log append-only verified
- [ ] No hard delete on critical tables
- [ ] Data import validated/signed off
- [ ] Parallel run completed (fees/attendance)
- [ ] Support owner + escalation assigned

**This ERD is now hardened at design level.** Next: SQL migrations (DDL) + OpenAPI + screen/field spec.