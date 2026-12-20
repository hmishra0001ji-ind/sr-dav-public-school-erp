# SR DAV Public School, Pundag — Hyper-Detailed Website + ERP Blueprint

> Goal: "Gate ke ek screw se lekar multi-campus headquarters tak" — every person, asset, document, rupee, decision, and failure mode should be modelable.
> This blueprint is tailored for **S.R. DAV Public School, Pundag, Ranchi** (CBSE 3430254, DAVCMC managed) but designed to scale to DAV Jharkhand Zone / multi-campus.

---

## 0. Design Standard (apply to every module)

For every operation define:
- **Identity:** workflow ID, type, school/campus, location, related object/person.
- **Trigger:** what starts it (event, schedule, complaint, threshold, policy date).
- **People:** requester, responsible, approver, verifier, substitute/escalation owner.
- **Inputs:** form fields, documents, photos/evidence, readings.
- **Rules:** validations, eligibility, SLA, safety/compliance rules.
- **State machine:** Draft → Submitted → Approved/Rejected → In Progress → Done → Verified → Closed (with reopen/cancel where needed).
- **Evidence:** attachments, signatures, timestamps, GPS/photo only where lawful/necessary.
- **Money/Inventory impact:** cost estimate/actual, budget head, stock issue/return.
- **Notifications:** who gets informed on each state change.
- **Audit:** who created/edited/approved, old/new values, reason, immutable event log.
- **Exceptions:** missing data, unavailable staff, budget exceeded, unsafe condition, duplicate, dispute.
- **Reports/KPIs:** operational, financial, compliance, aging, repeat-failure.

### L0-L7 Decomposition (use everywhere)

| Level | Meaning | Example |
|---|---|---|
| L0 | Entire institution | SR DAV Pundag |
| L1 | Domain | Facilities |
| L2 | Department | Electricity |
| L3 | Service | Classroom power maintenance |
| L4 | Workflow | Repair electrical fault |
| L5 | Task | Diagnose reported fan fault |
| L6 | Atomic action | Record inspection result / capture reading |
| L7 | Control & evidence | Authorized role, timestamp, geo/location, approval, audit |

L7 = software-ready granularity (not physics). Every L5/L6 must specify permission, evidence, and exception path.

---

## 1. School as an Interconnected Ecosystem

| System | Covers |
|---|---|
| Human | Students, parents/guardians, teachers, staff, vendors, visitors |
| Physical | Land, buildings, rooms, gates, furniture, fixtures |
| Electrical | Connection, meters, DBs, lights, fans, UPS/gen/solar |
| Mechanical | Pumps, motors, HVAC, lab equipment, workshop tools |
| Water & Plumbing | Source, tanks, pumps, pipes, taps, drains, RO/drinking water |
| Sanitation & Housekeeping | Cleaning, toilets, waste, pest control |
| Academic | Curriculum, lesson plan, timetable, homework, exams, results |
| Student Services | Library, transport, activities, counselling, health, uniform |
| Financial | Fee, expenses, payroll, procurement, accounting, audit |
| Security & Safety | Gate, visitor, CCTV (policy-bound), emergency, child safeguarding |
| Governance/Compliance | DAVCMC/CBSE/State rules, certificates, inspections |
| Technology | Website, ERP, network, devices, backups, access control |
| Communication | Notices, SMS/app/email, grievance, parent desk |
| Inventory/Assets | Consumables, serialized assets, stock, maintenance |
| Intelligence | Dashboards, alerts, trends, forecasts, recommendations (human-approved) |

**Design rule:** A classroom is not just a room number. It links to building/floor, capacity, students, timetable, teacher, furniture, electrical assets, IT assets, cleaning schedule, maintenance history, safety inspections, and cost center.

---

## 2. SR DAV Pundag — Site-Specific Operational Map (initial)

### 2.1 Campus profile (to configure in ERP)
- Campus: Pundag, Ranchi-834004, Jharkhand.
- Classes: I-XII, co-ed, ~2500 students (confirm).
- Buildings/blocks: *to be surveyed* (main academic block, admin office, labs, library, staff rooms, toilets, gate/cabin, store, playground areas).
- Rooms: 55 classrooms (disclosure) + labs/offices/special rooms to be mapped.
- Labs: 12 (disclosure) including Physics, Chemistry, Biology, Maths, Computer; also art/craft, sports room, music room.
- Toilets: 50 girls, 40 boys (disclosure) — map by floor/block.
- Outdoor: games/sports areas, assembly area, parking, boundary, gate.
- Utilities: electricity connection/meter(s), water source/tanks, internet, backup power (confirm).
- Transport: exists (website page) — fleet/routes/staff to be captured.
- Portals already in use: website CMS, online fee (srdavpundag.co.in), EduQfix admission form.

### 2.2 ERP modules to implement (website + internal ERP)
1. Public Website & CMS
2. Admission & Inquiry CRM
3. Student Information System (SIS)
4. Attendance (student/staff)
5. Timetable & Academic Planning
6. Examination & Report Cards
7. Fee & Finance
8. HR, Payroll & Staff
9. Transport
10. Library
11. Inventory & Assets
12. Maintenance/Helpdesk (Electrical/Civil/Plumbing/IT)
13. Housekeeping & Sanitation
14. Security, Visitor & Gate
15. Health/Infirmary (restricted)
16. Communication/Notices/Grievance
17. Compliance & Document Management
18. Procurement & Vendor
19. Hostel/Canteen (if applicable; else keep disabled)
20. Analytics, Audit, Admin Settings

---

## 3. Physical/Asset Register Model (what to track)

### 3.1 Track individually (serialized/tagged)
- Buildings, floors, rooms, gates, vehicles.
- Electrical panels/DBs, meters, generators, UPS, inverters, ACs, pumps, motors, solar (if any).
- Computers, printers, projectors, smart boards, routers/switches, CCTV NVR/cameras (asset record only; access controlled).
- Lab equipment (high value/safety-critical), musical instruments (high value), sports equipment (major).
- Fire extinguishers, first-aid kits, water purifiers/RO.

### 3.2 Track as stock/consumable
- Chalk/markers, paper, cleaning supplies, soap, bulbs/tube lights (spares), plumbing fittings (low value), stationery.

### 3.3 Asset master fields (minimum)
`asset_id, name, category, subcategory, make/model, serial_no, location(campus/building/floor/room), custodian, vendor, purchase_date, cost, warranty_end, amc_end, condition, status(active/under_repair/retired/disposed), parent_asset, last_service_date, next_service_date, qr_code, docs`.

---

## 4. Gate & Security Operations

### 4.1 Gate infrastructure
- Main gate, side/emergency gate, boundary wall, gate lock, cabin, guard desk, visitor waiting, signage, lighting, intercom/phone, register/device, CCTV coverage (policy), boom/barrier (if any), entry/exit lanes.

### 4.2 Guard profile
`employee_id, name, employer(own/contractor), post, shift, supervisor, training(fire/first-aid/child-safety), contact, ID card, equipment issued, access level, attendance`.

### 4.3 Shift workflow
- **Before duty:** roster check, handover received, register/log checked, radio/phone working, keys/equipment count, pending incidents reviewed.
- **During duty:** verify entry/exit, visitor pass, student pickup authorization, delivery handling, vehicle entry log, suspicious activity escalation, emergency response.
- **Handover:** open incidents, keys, equipment, visitor badges, vehicle/student exceptions.
- **After duty:** duty report, incident notes, equipment return.

### 4.4 Visitor/access types
Parent/guardian, prospective parent, vendor, contractor, delivery, alumni, government/CBSE inspector, interview candidate, guest, emergency responder.

**Visitor record:** request/appointment, purpose, host, ID type/number (minimal necessary), photo (if policy allows), entry time, badge no, area allowed, escort required, exit time, remarks.

### 4.5 Exceptions
No appointment, no valid ID, custody/pickup dispute, contractor needs restricted area, delivery during exam, visitor overstays, emergency access, lost badge. *Custodial/safeguarding disputes escalate to authorized admin/principal; guard does not decide alone.*

---

## 5. Housekeeping & Sanitation

### 5.1 Zones
Classrooms, corridors, stairs, offices, staffroom, reception, labs, library, toilets, drinking water points, grounds, parking, canteen (if any), bus (if owned).

### 5.2 Task spec (example: Classroom 204)
`task_id, zone_id, frequency(daily/weekly), checklist, assigned_to, supervisor, planned_time, supplies needed, start/end time, status, photo/inspection(optional), issues found, ticket_created`.

### 5.3 Toilet as service unit
Per block/floor: fixture count, water availability, soap/tissue, cleaning frequency, last cleaned, issue (clog/leak/broken lock/light), downtime, accessibility.

### 5.4 Exceptions & escalation
Spill/biohazard, water unavailable, broken fixture, vandalism, consumable out-of-stock, cleaner absent -> supervisor reassigns; safety hazard -> maintenance ticket.

**Flow:** Cleaner reports issue in app -> Supervisor triage -> Maintenance ticket (Electrical/Plumbing/Civil) -> Technician -> Fix -> Supervisor verifies -> Close.

---

## 6. Electrical Management (component level)

### 6.1 Hierarchy
Campus -> Building -> Floor -> DB/Panel -> Circuit -> Room/Area -> Asset (fan/light/switch/AC/projector etc.)

### 6.2 Electricity supply/billing
`connection_id, provider, meter_no, location, billing_cycle, reading_date, previous/current reading, units, demand charges, taxes, total, due_date, bill_file, verified_by, approved_by, paid_on, payment_ref, variance_flag`.

**Controls:** missing bill alert, abnormal consumption alert, meter change record, late fee tracking, budget vs actual.

### 6.3 Maintenance workflow (example: fan not working)
1. **Trigger:** Teacher/student reports fan not working (room, asset ID/photo).
2. **Ticket created:** priority, location, asset.
3. **Assign:** electrician (authorized) by facility supervisor.
4. **Diagnose:** capacitor/motor/switch/wiring/regulator.
5. **Decision:** repair / replace part / replace fan / defer (with reason).
6. **Parts:** issue from store or raise purchase request.
7. **Approval:** as per cost threshold.
8. **Repair done:** work notes, parts used, cost, downtime.
9. **Verify:** requester/supervisor confirms.
10. **Close:** audit log, asset history updated.

**If repeated failure:** flag asset (e.g., >3 repairs/12 months or repair cost > replacement threshold) -> replacement proposal.

**Escalation:** electrician absent -> contractor/alternate; electrical hazard -> isolate area, inform admin, safety-first.

### 6.4 Electrical safety
- Authorized persons only for panels.
- Lockout/tagout record for major work.
- Earthing/inspection certificates.
- Emergency lights/exit signs checks.
- Generator/UPS/inverter logs.

---

## 7. Water, Plumbing & Sanitation

- Sources: municipal/borewell/tanker (confirm). Store meter/quantity/quality test.
- Tanks: underground/overhead/RO/drinking; cleaning schedule, last cleaned, next due.
- Plumbing assets: pumps, motors, pipes, valves, taps, flush, basins, drains, filters.
- Tickets: leak, no water, low pressure, dirty water, clog, broken fixture.
- Water quality log: date, source, test type (TDS/chlorine/bacteriological as applicable), result, action.
- Drinking water points: location, filter/RO AMC, cleaning log.

---

## 8. Civil & Infrastructure

- Building master: block, floors, rooms, construction year, area, condition, certificates.
- Components: walls, roof, doors/windows, flooring, paint, railing, ramps, playground, boundary.
- Civil tickets: crack, seepage, broken door/window, damaged furniture/floor, paint.
- Renovation project: scope, estimate, approval, vendor, work order, progress, inspection, handover, warranty, capitalization.

---

## 9. People & Workforce (HR)

### 9.1 Roles (SR DAV Pundag context)
- Academic: Principal, Vice-Principal (if any), Coordinators, PGT/TGT/PRT teachers, special educator, counsellor, lab assistants, librarian, sports/music/art teachers.
- Admin: office superintendent/clerk, admission desk, fee/accounts, receptionist, storekeeper, IT support.
- Support: electricians, plumber, carpenter, gardener, guards, cleaners, drivers, conductors/attendants, peons.

### 9.2 Employee master
`emp_id, name, role, department, type(permanent/contract/part-time), qualification, DOB, contact, address, joining_date, documents, police verification (as applicable), bank/payroll, leave balance, shift, reporting_to, status`.

### 9.3 HR workflows
Recruitment -> interview/selection -> joining -> induction -> attendance/leave -> payroll -> appraisal/training -> transfer/promotion -> exit/clearance.
- Leave: apply/approve/balance/substitute teacher.
- Attendance: biometric/manual/app; late/half-day/overtime rules.
- Payroll: salary structure, deductions, PF/ESI/tax as applicable, payslip, bank file.
- Document vault: appointment, ID proofs, certificates, renewals (expiry alerts).

---

## 10. Academic Operations

- **Curriculum/Plan:** class/subject -> syllabus -> unit -> lesson plan -> resources -> assessment mapping.
- **Timetable:** class-wise/teacher-wise/room-wise; substitution handling.
- **Homework/Assignments:** create, submit, evaluate, late flag.
- **Attendance:** period/day-wise; absentee alert to parent; leave request.
- **Lesson delivery log:** planned vs completed, reason for deviation.
- **Learning support:** remedial classes, special educator notes (restricted access).

---

## 11. Student Lifecycle (SIS)

### 11.1 Student master
`admission_no, scholar_no, name, DOB, gender, class/section, roll, session, blood group(optional), address, previous school, category, status, photo`.
**Guardians:** father/mother/guardian, relation, phones, email, occupation, address, pickup authorization.
**Linkages:** fee account, transport, library, health notes (restricted), documents, TC.

### 11.2 Workflows
Inquiry -> registration -> entrance/interaction -> admission offer -> fee payment -> enrollment -> section allotment -> ID card -> academics -> promotion -> TC/withdrawal/alumni.

### 11.3 Special cases
Sibling, transfer-in/out, mid-session admission, name/DOB correction (approval+audit), custody restriction, fee concession/scholarship.

---

## 12. Examination & Results

- Exam scheme: PT/Half-yearly/Annual/Pre-board/Practical/Internal.
- Setup: term, classes, subjects, max marks, weightage, grade boundaries, passing rules.
- Question paper: blueprint -> draft -> review -> approve -> print (confidential) -> distribution log.
- Marks entry: teacher entry -> moderation/verification -> lock -> result publish.
- Report card: template, grades, attendance, remarks, co-scholastic.
- Exceptions: absent, re-exam, malpractice case, marks correction (approval + audit), withheld result.

---

## 13. Fee & Finance

### 13.1 Fee structure (configure for SR DAV Pundag)
- Heads: Admission, Tuition, Annual, Science fee, Computer/Smart class fee, Transport (if charged), Exam, Late fine, etc.
- Rules: class-wise, new/old student, monthly/quarterly/annual, due date, fine slab, concession/sibling discount.
- Current public fees (2025-26): use verified table from profile doc; confirm full schedule.

### 13.2 Transactions
- Invoice generation (student + period + heads).
- Collection: online (existing portal integration) / cash / cheque / UPI.
- Receipt: unique number, PDF, payment mode, gateway ref.
- Reconciliation: gateway settlement vs receipts vs bank.
- Refund/adjustment: approval workflow, reason, audit.
- Dues: aging report, reminders (SMS/app), defaulter list (controlled access).

### 13.3 Accounting controls
- Fee ledger per student (charge/payment/adjustment/refund).
- Day book, collection report, head-wise report, concession report.
- Segregation of duties: collector != approver != reconciler.
- No deletion of financial records; reversal entries only.

---

## 14. Transport

- Vehicles: bus no, registration, capacity, insurance/fitness/PUC/permit expiry alerts, GPS, vendor/owner.
- Staff: driver, conductor/attendant, license/verification, shift/route assignment.
- Routes: route/stop, pickup/drop time, student mapping, fare (if any).
- Operations: trip start/end, student boarding/alighting (optional RFID/manual), delay/breakdown alert.
- Maintenance: fuel, service, tyre/battery, breakdown ticket, cost.
- Exceptions: missed pickup, route change, bus full, driver absent, accident/incident report.

---

## 15. Library

- Catalog: accession no, ISBN, title, author, publisher, category, rack, copies, condition.
- Circulation: issue/return/renew/reserve, due date, fine.
- Members: students/staff, limits by role/class.
- Inventory: stock verification, lost/damaged, write-off approval.
- Reports: top issued, overdue, inventory.

---

## 16. Inventory, Procurement & Vendors

### 16.1 Procurement
Indent/request -> budget check -> approve -> RFQ/quote (as per rule) -> PO -> goods receipt -> quality check -> invoice -> payment.

### 16.2 Store/inventory
Item master, units, reorder level, stock in/out, issue to department/person, return, scrap/disposal.

### 16.3 Vendor
Vendor master, GST/contact/bank, contract/AMC, rate card, performance (delivery/quality).

---

## 17. IT & Digital Systems

- Assets: computers, lab systems, printers, projectors, smart boards, network devices, CCTV NVR (asset), biometric devices.
- Accounts/access: role-based access, least privilege, MFA for admins, password policy.
- Website CMS: notices, circulars, TC, gallery, documents, pages.
- Integrations: online fee, admission form, SMS/email/WhatsApp gateway, payment gateway, biometric (optional).
- Backup & DR: daily DB backup, restore test, uptime monitoring.
- IT helpdesk: ticket for hardware/software/network/printer.

---

## 18. Health, Safety & Child Safeguarding

- Infirmary: visit log, first aid given, referral, medicine stock (restricted).
- Incidents: injury, illness, bullying, abuse concern, near-miss — confidential workflow.
- Emergency: fire drill, evacuation plan, assembly point, emergency contacts.
- Compliance: fire safety, building safety, water/sanitation, POCSO/safeguarding policy, CCTV policy (lawful use).
- **Access rule:** medical/counselling/safeguarding records are strictly role-restricted and audited.

---

## 19. Compliance & Document Management

- Documents: CBSE affiliation/extension, society registration, NOC, RTE recognition, building/fire/water/health/sanitation certificates, DEO certificates, calendar, SMC/LMC/PTA lists, audit reports.
- Metadata: doc type, number, issue/expiry date, owner, file, reminder days.
- Expiry alerts: 90/60/30/7 days.
- Mandatory disclosure manager: publish required documents/links on website.

---

## 20. Communication & Grievance

- Notice board (website/app/WhatsApp/SMS/email).
- Circulars by class/role/bus/department.
- Parent-teacher meeting scheduling.
- Grievance/feedback: ticket, category, SLA, escalation, closure, satisfaction.
- Emergency broadcast (authorized only).

---

## 21. Analytics & AI (optional, human-controlled)

- Dashboards: attendance, fee dues/collection, exam performance, tickets SLA, asset downtime, transport, complaints.
- Alerts: abnormal electricity bill, repeated asset failure, chronic absenteeism, low stock, certificate expiry, overdue fee.
- AI (assistive only): classify tickets, summarize complaints, draft notices, detect anomalies, predict maintenance/dues risk.
- **Guardrails:** no automated final decision for admissions, discipline, medical, safeguarding, or financial penalties without human approval.

---

## 22. Cross-Department Failure Example (Rainwater enters classroom)

1. Teacher reports hazard (photo/location).
2. Admin secures students / shifts class.
3. Electrical checks safety (power isolation if needed).
4. Civil/plumbing checks seepage/drainage.
5. Housekeeping cleans after safe.
6. Maintenance tickets created + costs tracked.
7. Principal/admin approves repair spend.
8. Verification and reopen room.
9. Incident report, root cause, preventive action.

All linked by one incident ID.

---

## 23. Data Model Foundations (for developers)

- **Master data:** org/campus/building/room, person, role, class/section, subject, asset, vendor, fee head.
- **Transaction data:** admission, attendance, invoice/payment, PO/GRN, ticket, exam marks.
- **Event/audit log:** immutable state changes (who/when/what/old/new).
- **Documents:** file metadata + secure storage + access log.
- **Config/policy:** fee rules, leave rules, approval matrix, grading scheme, session calendar.

**Key rules:** unique IDs, soft delete, history tables, tenant/campus_id on every row, role-based permissions, maker-checker for money/marks/certificates.

---

## 24. What to capture next (field survey)

Use the checklist in `03_Module_Data_and_Questions_Checklist.md` to collect room-by-room, asset-by-asset, role-by-role data from school. This is required to move from blueprint to implementation.

---

## 25. Minimal Parts Coverage Addendum (Redo)

| Area | Minimal parts to model |
|---|---|
| Gate/Keys | gate, guard cabin, keys, key issue/return, visitor badge, material gate pass, lost & found |
| Classroom | room, furniture, fan/light/switch/board/projector, attendance, timetable, cleaning, repair ticket |
| Electrical | meter, bill, DB/panel, circuit, asset, fault, inspection, spare, vendor, safety isolation |
| Water/Toilet | source, tank, pump, RO, tap/flush/drain, cleaning log, water test, blockage/leak ticket |
| Housekeeping | zone, checklist, shift, supplies, inspection, issue escalation |
| HR | employee, contract, attendance, leave, payroll, document expiry, exit clearance |
| Student | inquiry-admission-enrollment-promotion-TC, guardian/pickup auth, fees, attendance, exams |
| Finance | fee head/structure, invoice, payment, receipt, refund, concession, reconciliation, ledger |
| Transport | vehicle docs, route/stop, student assignment, trip, driver duty, maintenance/fuel |
| Library | title/copy/accession, issue/return/fine/reserve/lost |
| Lab | equipment, consumable, booking, issue, breakage, calibration, safety |
| IT | device, account, access, backup, helpdesk, network, website CMS |
| Compliance | affiliation/fire/building/water/sanitation certificates, expiry alerts, disclosure |
| Safety/Health | first aid, incident, emergency drill, counselling referral (restricted), safeguarding |
| Small ops | bell/PA/clock, ID card, uniform, stationery/printing, pest control, signage |

**Rule:** If it affects safety, money, compliance, learning, or accountability, it gets an owner + record + workflow + audit.
