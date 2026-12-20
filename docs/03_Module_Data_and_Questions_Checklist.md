# SR DAV Public School ERP — Data & Questions Checklist (Kya-Kya Chahiye)

Use this as the collection form when building the ERP. Collect in phases; don't put sensitive IDs/passwords in plain Excel.

## Collection Control (use for every section)
| Field to collect | Owner (school) | Verified by | Source (register/file) | Date | Priority | Notes |
|---|---|---|---|---|---|---|
| (fill per item below) | Principal/Admin/Accounts/HR/etc. | Name | Excel/register/software | YYYY-MM-DD | High/Med/Low | |

## A. Organization & Access
- [ ] Confirm school name/branch: S.R. DAV Public School, Pundag, Ranchi (or another?)
- [ ] Campus list (single campus now?) and future multi-campus plan (DAV Zone-J?)
- [ ] Departments & reporting structure
- [ ] Roles & permissions (Principal, Admin, Fee Clerk, Teacher, Guard, etc.)
- [ ] Approval matrix (who approves leave, purchase, refund, TC, discount, repair)
- [ ] Official email/SMS/WhatsApp sender IDs
- [ ] Domain/hosting/DNS access for website
- [ ] Existing software list (fee portal, EduQfix, Tally, biometric, etc.) + admin contacts

## B. Student (SIS)
- [ ] Student master fields (admission no, name, DOB, gender, class, section, roll, session, status)
- [ ] Guardian details (father/mother/guardian, phone, email, address)
- [ ] Admission workflow & documents required
- [ ] Section/roll numbering rule
- [ ] Promotion/TC rules
- [ ] Student categories (general/RTE/EWS/SC/ST/OBC as applicable) — only if legally required and access-controlled
- [ ] Photo ID card format
- [ ] Historical data to migrate (last 5-10 years?)

## C. Academics
- [ ] Classes/sections/subjects mapping (I-XII)
- [ ] Stream/subject options for XI-XII
- [ ] Academic calendar/holiday list
- [ ] Timetable (periods, bell timings, working days)
- [ ] Teacher-subject assignment
- [ ] Lesson plan format
- [ ] Homework/assignment policy
- [ ] Attendance rules (daily/period-wise, late, leave)

## D. Exams & Results
- [ ] Exam types (PT1/PT2/Half Yearly/Annual/Pre-board etc.)
- [ ] Marks/grade scheme per class/subject
- [ ] Co-scholastic areas
- [ ] Report card format
- [ ] Passing/promotion rules
- [ ] Re-test/absent/malpractice rules
- [ ] Who can enter/verify/publish marks

## E. Fees & Accounts
- [ ] Full fee head list (admission, tuition, annual, lab, computer, transport, exam, etc.)
- [ ] Class-wise fee chart (current + previous sessions)
- [ ] Due dates, late fine rules
- [ ] Concession/sibling/staff-ward rules + approval
- [ ] Payment modes (cash/cheque/UPI/gateway)
- [ ] Existing online fee portal details (srdavpundag.co.in) — API/integration possible?
- [ ] Receipt format & numbering
- [ ] Refund/cancellation rules
- [ ] Bank accounts for reconciliation
- [ ] Accounting/Tally integration need

## F. HR & Payroll
- [ ] Employee master (all teaching/non-teaching/support)
- [ ] Departments, designations, shifts
- [ ] Attendance method (register/biometric/app)
- [ ] Leave types/rules
- [ ] Salary structure, allowances, deductions
- [ ] PF/ESI/TDS applicability
- [ ] Document checklist (qualification, ID, police verification where needed)
- [ ] Contract/vendor staff list (guards, cleaners, drivers)

## G. Transport
- [ ] Own buses or vendor? how many?
- [ ] Vehicle details (reg, capacity, insurance/fitness/PUC/permit expiry)
- [ ] Routes/stops/timings
- [ ] Driver/conductor/attendant details
- [ ] Student-route mapping
- [ ] Transport fee rules
- [ ] GPS vendor (if any)

## H. Infrastructure & Assets
- [ ] Campus/building/floor/room list with IDs
- [ ] Room capacity & use (class/lab/office/store/toilet)
- [ ] Furniture count by room
- [ ] Electrical assets (meters, DBs, fans, lights, AC, UPS, generator, inverter, solar)
- [ ] IT assets (computers, printers, projectors, smart boards, routers)
- [ ] Lab equipment lists (Physics/Chem, Bio, Maths, Computer)
- [ ] Library assets/furniture
- [ ] Sports/music/art equipment
- [ ] Asset tag/QR scheme

## I. Maintenance (Electrical/Civil/Plumbing/IT)
- [ ] Complaint categories & SLA
- [ ] Maintenance team (in-house/contractor)
- [ ] Spare parts store process
- [ ] Approval thresholds by cost
- [ ] AMC contracts (AC, RO, computers, generator, CCTV etc.)
- [ ] Preventive maintenance calendar

## J. Housekeeping & Water/Sanitation
- [ ] Cleaning staff/shift/area assignment
- [ ] Daily/weekly cleaning checklists
- [ ] Toilet cleaning log format
- [ ] Water sources, tanks, cleaning schedule
- [ ] Water test schedule/vendor
- [ ] Pest control schedule
- [ ] Waste disposal process

## K. Security & Visitors
- [ ] Gate count & timings
- [ ] Guard roster/agency
- [ ] Visitor entry process (register/digital)
- [ ] Student pickup rules
- [ ] CCTV coverage policy & retention (confirm legal/policy)
- [ ] Emergency contacts & escalation tree
- [ ] Incident report format

## L. Library
- [ ] Total books, categories
- [ ] Accession/cataloging system (existing?)
- [ ] Issue/return rules (days, limits, fine)
- [ ] Library staff

## M. Health & Counselling
- [ ] Infirmary/first-aid room details
- [ ] Nurse/doctor availability
- [ ] Incident/first-aid log format
- [ ] Medicine stock rules
- [ ] Counselling referral process (confidential)

## N. Communication & Website
- [ ] Website pages to keep/add
- [ ] Notice/circular approval flow
- [ ] SMS/WhatsApp/email templates
- [ ] Parent app/portal requirement
- [ ] Grievance categories & SLA
- [ ] Public mandatory disclosures to maintain

## O. Compliance
- [ ] All certificate numbers/issue/expiry dates (affiliation, fire, building, water, sanitation, etc.)
- [ ] CBSE/OASIS/SARAS data fields to sync
- [ ] Document owners and renewal reminders

## P. Data Migration
- [ ] Existing Excel/register/software exports
- [ ] Student history, fee history, TC records, staff records
- [ ] Data cleaning & unique ID strategy
- [ ] Cutover date and parallel-run plan

## Q. Security & Privacy (must decide)
- [ ] Who can see student personal/fee/health/counselling data?
- [ ] Password/MFA policy
- [ ] Backup frequency and restore owner
- [ ] Audit log retention
- [ ] Consent for photos/communications
- [ ] Data retention/deletion policy
