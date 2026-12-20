# Gaps / Missing / Next Actions (After Redo)

## A. Abhi kya complete ho gaya
- [x] SR DAV Pundag ka verified public profile (identity, contact, infra, staff summary, results, fees)
- [x] Enrollment table, teaching staff list, non-teaching staff list, documents list extract (website se)
- [x] 3+1 level ERP framework (Record / Process / Coordination / Control+Reliability)
- [x] L0-L7 blueprint (department-wise)
- [x] Core ERD (Mermaid) + module table inventory + RBAC sample + state machines
- [x] Data collection checklist

## B. Abhi kya missing hai (important)

### B1. Real school data (ERP banane se pehle chahiye)
- Building/floor/room-wise map (room ID, type, capacity, owner)
- Asset register: fan/light/AC/computer/furniture/lab equipment/vehicle with IDs
- Full staff master: DOB, phone, address, qualification, joining, role, shift, salary/payroll info (confidential)
- Student master data (current + historical) for migration
- Transport: bus list, routes/stops, driver/conductor, student mapping, fee
- Full fee policy: all heads, due dates, fine, concession, refund, bank/gateway settlement
- Exam scheme + report card templates + grading rules
- Vendor/AMC/purchase/stock registers

### B2. Design artifacts (agla deliverable)
- Detailed SQL schema (all columns, data types, FK, unique, index, check constraints)
- Enum/state-machine table (status transitions per module)
- Full RBAC matrix (role x module x action x field/scope)
- API spec (OpenAPI) + authZ rules per endpoint
- Screen list/wireframes (Admin/Teacher/Parent/Accountant/Guard/Maintenance)
- Report catalog (operational/finance/compliance)
- Test cases + UAT scripts
- Migration templates (Excel/CSV formats)

### B3. Security/compliance decisions
- Data classification & retention policy
- Who can see sensitive data (health/counselling/salary/child records)
- MFA/password/session policy
- Backup schedule, restore owner, RPO/RTO
- Payment reconciliation owner/process
- CCTV/visitor data policy (legal review)

## C. Recommended next build order (practical)
| Action | Owner | Input needed | Output |
|---|---|---|---|
| Confirm scope/roles/approvals | Principal + Admin + Accounts | decision meeting | signed scope + RBAC matrix |
| SQL schema v1 (Core+SIS+Fees+Attendance) | Dev | ERD + field list | migrations |
| Import templates | Admin/HR/Accounts | existing registers | CSV/Excel templates |
| MVP build | Dev | scope + data | working app |
| Pilot + parallel run | School + Dev | real entries | sign-off |
1. **Finalize scope + roles + approval matrix** (Principal/Admin/Accounts/IT)
2. **SQL schema v1** (Core + SIS + Fees + Attendance first)
3. **Master data import templates** (students, staff, classes, fee structure)
4. **MVP build**: login/RBAC, student master, fee invoice/receipt, attendance, notices
5. **Add modules**: exam, transport, maintenance/assets, library, HR/payroll
6. **Go-live**: pilot class/section, parallel run for fees, then full rollout

## D. "Minimum part" rule
Koi bhi cheez agar inme se kisi ko affect karti hai to ERP me record honi chahiye:
- Safety
- Money
- Learning
- Compliance
- Accountability

Is rule se gate key, fan, toilet tap, meter reading, visitor pass, stock item, certificate expiry jaise chhote parts bhi cover ho jate hain.