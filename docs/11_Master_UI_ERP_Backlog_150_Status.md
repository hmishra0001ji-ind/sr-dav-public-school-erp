# Master UI/ERP Backlog (150-point list) - status snapshot
# This file tracks the user's 150-point request. Items marked DONE are implemented in current local build.
# Many items require production infra/data/integrations (SMS gateway, payment gateway, SSO, PostgreSQL, etc.).

DONE (implemented in current build)
1. Official logo in header (app/public/logo.svg)
2. Duplicate Login/ERP Login merged (single ERP Login CTA in nav)
3. Top saffron/gold accent stripe
4. Header meta split into badges/pills (location, CBSE aff no, school code, UDISE)
5. Header spacing/alignment improved
6. Mobile header/meta readability improved (responsive CSS)
7. Header gradient depth/shadow
8. Skip-to-content link
9. Active nav aria-current + highlight
10. Nav links cleaned (text + subtle hover/active state)
11. ERP Login pushed right in nav
12. Nav labels kept on one line where appropriate (nowrap)
13. Mobile hamburger/drawer menu (CSS-only, no-JS, CSP-safe)
18. Breadcrumb on public pages (Home > Contact etc.)
19. Footer anchored (min-height flex layout)
20. Container max-width/padding updated
21. Phone tel: and Email mailto: links
23. Framed SVG icons for contact details
24. Office hours / Sunday closure note added (basic)
28. External website link uses target=_blank rel=noopener
29. Contact card accent/borders/clean layout
30. Google Map embed + "Open in Google Maps" fallback link
31. CBSE/School Code/UDISE trust callout on contact page
33. Basic print stylesheet (@media print hides nav/forms/map/buttons)
34. CSS design tokens (:root variables)
38. Label/value contrast improved
41. Focus-visible keyboard rings
75. Footer dev note removed; proper 3-column footer + quick links + copyright
145. Touch targets (min 44px) for buttons/inputs/nav links
147. SVG icons include aria-hidden where decorative
149. Local app tested (syntax, health, contact E2E)

PARTIAL / FOUNDATION EXISTS (needs real data/integration/policy)
15. Future dropdown support (not built; nav structure ready)
17. Card right-side whitespace used (contact done; other pages can be expanded)
20/34/39. Design system exists but not fully tokenized across every component
25. Department-wise contacts structure not added (needs official numbers/owners)
26. Inquiry form exists (contact/admission); callback workflow/CRM assignment pending
27. Copy-to-clipboard not added (would require JS; CSP currently script-src none)
32. Print stylesheet basic only (not full A4 contact sheet)
40. Full elevation/z-index ramp not formalized
42. Skeleton loaders / optimistic UI not implemented
43. Empty states not standardized across all modules
44. Sticky table columns/shadows not implemented
45-74,76-150. Mostly ERP product/compliance/integration/ops backlog (requires staged implementation)

HIGH-PRIORITY NEXT (real school use)
- Parent/Student portal hardening (auth + scoped data + password reset/activation)
- Real SMS/WhatsApp gateway + delivery worker + templates/DND logs
- PostgreSQL migration + env config + backups + restore drill
- Full masters (session/class/section/subject/teacher mapping/timetable/fee heads)
- Role-wise workflows (attendance correction, fee waiver approval, TC, exams, admissions)
- RBAC matrix tests + automated smoke/visual/regression tests
- Mandatory disclosure document repository + verified dates
- Deployment (HTTPS/domain), monitoring, audit exports, support workflow
