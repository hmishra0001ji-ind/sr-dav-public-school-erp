# File-by-File Review — Problems & Fixes

Reviewed: 2026-12-20 (local workspace). Status legend: **Fixed** / **Partially fixed (MVP)** / **Needs school input** / **Needs next dev phase**.

## 1) `README.md` (root)
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Did not mention app run/security caveats clearly | Confusion | Added app section + hardening doc link | Fixed |
| No mention of default credentials risk | Security | Credentials documented as demo-only; change required | Fixed |

## 2) `app/server.js`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| No security headers | XSS/clickjacking/MIME sniffing | Added CSP, XFO=DENY, nosniff, referrer, permissions-policy | Fixed |
| Login had no CSRF/rate limit | Login CSRF/bruteforce | Added login CSRF cookie+check and basic IP rate limit | Fixed |
| Public admission POST had no rate limit | Spam/abuse | Added basic rate limit on public admission POST | Fixed |
| Any logged-in role could update admissions/tickets | Unauthorized workflow changes | Added role checks (admin/principal/teacher/accountant as appropriate; guard limited) | Fixed |
| No input length limits | DB/log bloat, abuse | Added max-length checks/trimming helpers | Fixed |
| Expired sessions not cleaned | Stale sessions table growth | Added periodic cleanup on request | Fixed |
| Default passwords unchanged | Account takeover | Added password-change page + force-change flag for demo users | Fixed |
| No secure-cookie option | Session leak over HTTP in prod | Added `COOKIE_SECURE` env flag (off for localhost) | Fixed |
| Duplicate/leftover server_part2.js existed | Confusion/wrong edits | Removed leftover file | Fixed |

## 3) `app/db.js`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| No `must_change_password` / session cleanup support | Weak credential hygiene | Added `must_change_password` column + migration-safe alter | Fixed |
| No explicit indexes | Slow lookup as data grows | Added indexes for common lookups (username, student/admission/invoice/receipt/ticket/session) | Fixed |
| Audit log append-only not enforced by DB trigger | Tampering possible via DB access | App never updates/deletes audit; DB trigger recommended for Postgres phase | Partially fixed (MVP) |
| SQLite single-file DB | Concurrency/HA limits | Documented; migrate to PostgreSQL for production | Needs next dev phase |

## 4) `app/README.md`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Port conflict note missing | Startup confusion | Added PORT note and troubleshooting | Fixed |
| Production warnings not explicit enough | Unsafe deployment | Added hardening/production warnings | Fixed |

## 5) `app/package.json`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| No engine/start metadata clarity | Env mismatch | Kept simple; Node 20+ built-in sqlite required (tested on Node 26) | Fixed |

## 6) `data/*.txt` extracted files
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Mojibake characters (`Principalâ€™s`, `â€“`, etc.) from encoding | Wrong names/text in reports | Regenerated cleaned text extracts from saved HTML using UTF-8-safe parser | Fixed |
| Some pages (labs/transport/LMC) extracted as nav-only text | Missing detail | Kept raw HTML; marked as "needs manual capture/structured extract" | Partially fixed |

## 7) `data/mandatory_disclosure.pdf` / `.txt`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| PDF text extraction has minor spacing artifacts | Copy/paste errors | Source PDF kept; verified key fields manually in profile doc | Partially fixed |

## 8) `docs/01_School_Profile_Verified.md`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Some fields conflict across sources (phone/strength) | Wrong master data | Kept both values with source labels + "verify" note | Fixed |
| Public data incomplete (room map/assets/transport) | ERP cannot be fully configured | Gaps listed clearly | Needs school input |

## 9) `docs/02_ERP_Blueprint_SR_DAV_Pundag.md`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Very broad; can cause scope creep | Half-built system | Added MVP-first rule + hardening cross-reference | Fixed |
| Some minimal ops were listed but not tied to controls | Missed accountability | Minimal-parts addendum + owner/audit rule present | Fixed |

## 10) `docs/03_Module_Data_and_Questions_Checklist.md`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Missing explicit "data owner / verified by / date" columns | Bad migration | Added collection control columns and priority | Fixed |

## 11) `docs/04_Implementation_Roadmap.md`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Could be read as "build everything" | Scope creep | Added MVP gate and DoD checklist | Fixed |

## 12) `docs/05_ERD_and_Security_Architecture.md`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Earlier ERD lacked hardening tables | Security/finance/audit gaps | Hardened v2: audit/approval/idempotency/reconciliation/backup/restore/state machines/RBAC scope | Fixed |
| Still design-level, not SQL DDL | Cannot deploy DB directly | Marked next step as SQL migrations/OpenAPI | Needs next dev phase |

## 13) `docs/06_Gaps_and_Next_Actions.md`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Needed explicit owner for next actions | Stalls | Added owner/input column | Fixed |

## 14) `docs/07_Risks_Failure_Modes_and_Hardening.md`
| Problem | Risk | Fix | Status |
|---|---|---|---|
| Controls listed but not mapped to app status | False sense of safety | Added "MVP implemented / next" mapping notes | Fixed |

## 15) Runtime artifacts (`app/data/erp.db*`)
| Problem | Risk | Fix | Status |
|---|---|---|---|
| DB/WAL files in folder; default users seeded | Accidental sharing / weak creds | Added `.gitignore`; keep for local demo only; reset before sharing | Fixed |

## Added in this pass
- `app/run.bat` (one-click start)
- `.env.example`
- `/health` endpoint
- CSV export: students/payments (role-checked)
- Admin backup button + `POST /erp/backup` + `node backup.js`
- Stricter status enum validation, separated rate limits, public admission CSRF
- Audit log append-only SQLite triggers

## Remaining high-priority items (needs real implementation)
- Move to PostgreSQL + migrations + DB-enforced audit/immutability.
- Full maker-checker workflow for refunds/concessions/marks/TC.
- Fee reconciliation engine (gateway/bank/ledger).
- Backups + restore test automation.
- Field-level PII encryption/masking for sensitive records.
- Full test suite (RBAC negative tests, idempotency, fee calc, state transitions).


## Update (UI/contact cycle)
- Fixed public header duplication (removed top-right Login; kept single navbar ERP Login CTA).
- Added active nav state + school logo.
- Rebuilt Contact page into 2-column layout with icons, `tel:`/`mailto:` links, Google map embed, and working message form.
- Added `contact_messages` DB table and CSRF/rate-limited POST `/contact` handler.
- Removed dev footer note; added proper footer (quick links/hours/copyright).
- Cleaned leftover test artifacts from `app/` (`cookies*.txt`, `csrf.txt`, `login.html`).
- Re-tested: syntax checks pass, health OK, contact form E2E stored in DB.
