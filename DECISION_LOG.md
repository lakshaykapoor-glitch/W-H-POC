# DECISION_LOG.md

Records decisions that have actually been made, with who made them and why. Proposals that haven't been approved yet live in PRD.md and are not listed here.

| ID | Date | Decision | Made by | Rationale | Status |
|---|---|---|---|---|---|
| DEC-001 | 2026-11-25 | Work proceeds phase by phase with approval gates; no code before requirements, architecture and implementation plan are approved. | Project lead | Project rules | Accepted |
| DEC-002 | 2026-11-25 | Every statement is labelled: DISCOVERY uses VERIFIED / PRESS / HYPOTHESIS / OPEN; PRD uses CONFIRMED / ASSUMPTION / PROPOSED / NEEDS CLIENT CONFIRMATION. | Project lead | Separate facts from assumptions (project rule 2) | Accepted |
| DEC-003 | 2026-11-25 | Phase 1 DISCOVERY.md approved; Phase 2 (PRD) started. | Project lead | Discovery findings sufficient to draft requirements | Accepted |
| DEC-020 | 2026-12-02 | Icons from `lucide-react`, pinned to 1.73.0. | Engineering | Lucide is the icon set named in UI_UX_GUIDELINES §7.9; pinned to a release at least two weeks old | Accepted (review with M1) |
| DEC-019 | 2026-12-02 | The Data Studio grid displays numbers as Excel would (number format, grouping, %, rounding to the format's decimals) using exact decimal-string arithmetic; the inspector always shows the exact stored value and formula next to it. | Engineering | Users recognise their workbook; rounding happens only for display and never with floats (2.675 → 2.68) | Accepted (review with M1) |
| DEC-018 | 2026-12-02 | In M1 detected tables can be switched on or off; editing a table's range or drawing a new one is deferred. | Engineering | Detection is correct for the synthetic workbook; range editing needs real W&H files (D-1) to design well | Accepted (review with M1) |
| DEC-017 | 2026-12-02 | Processing a workbook is not retried automatically in M1. File problems (encrypted, corrupt, too large) and unexpected errors end the job with a message and error ID, and the user uploads again. Only infrastructure failures that escape the processor (e.g. database unreachable) are retried by the queue. | Engineering | Retrying a broken file gives the same result; a clear message is more useful. Re-processing is safe because results are replaced in one transaction | Accepted (review with M1) |
| DEC-016 | 2026-12-02 | Cell-level validation rules (V-S, V-V, V-U, V-Q, V-F, V-C) run in the document engine next to extraction; the worker only stores their findings. | Engineering | The rules need the raw cells, formulas and number formats the engine already holds; one implementation, tested against the synthetic golden findings | Accepted (review with M1) |
| DEC-015 | 2026-12-02 | Uploads are read into memory (≤ 25 MB per file), checked (extension, ZIP signature, SHA-256 for duplicates) and then stored. | Engineering | Simple and safe at this size limit; streaming to storage can replace it if the limit is raised | Accepted (review with M1) |
| DEC-014 | 2026-12-02 | CI on **GitHub Actions** only (`.github/workflows/ci.yml`). | Project lead | Best fit with the toolchain and built-in dependency/security scanning; Azure deployment equally supported. If W&H later requires Azure DevOps, the pipeline is ported (about a day). | Accepted |
| DEC-013 | 2026-11-25 | M0 foundation: API and worker compile to CommonJS (NestJS decorators/DI), the SPA compiles `@wh/contracts` from source; dev auth mode (`AUTH_MODE=dev`, fixed token "dev") for local work only, refused in production; local `.env` loaded only outside production; document engine runs in Docker locally. | Engineering | Simplest reliable setup for the approved stack | Accepted (review with M0) |
| DEC-012 | 2026-11-25 | Fonts (Geist, Geist Mono) are self-hosted from the app bundle, not loaded from Google Fonts. | Engineering | Embedding Google Fonts transfers user IPs to Google; ruled a GDPR violation in Germany | Accepted |
| DEC-011 | 2026-11-25 | `@azure/msal-react` dropped; MSAL browser library used directly and lazy-loaded only for Entra sign-in. | Engineering | Fewer dependencies; smaller initial bundle (458 KB vs 737 KB) | Accepted |
| DEC-010 | 2026-11-25 | Library major versions pinned to the newest release of the previous, proven line (TS 5.9, NestJS 11, Prisma 6, Vite 7, React Router 7, ESLint 9, Vitest 3, pg-boss 10, MSAL 4). Newer majors (TS 7, NestJS 12, Prisma 8 RC, Vite 8, ESLint 10, Vitest 5) are a planned upgrade task. | Engineering | All pinned lines are maintained; newer majors had API changes not yet validated; Prisma 8 is a release candidate | Accepted (upgrade tracked as TD-1) |
| DEC-009 | 2026-11-25 | UI_UX_GUIDELINES.md v0.2 and the design canvas approved (PEND-020, 021, 023, 024 accepted; PEND-022 branding still with W&H). Implementation planning and Phase 8 (project initialization, milestone M0) started. | Project lead | — | Accepted |
| DEC-008 | 2026-11-25 | DATABASE_SCHEMA.md and API_DOCUMENTATION.md approved (PEND-017, PEND-018 accepted; PEND-019 retention periods still need W&H confirmation). Phase 7 (UI/UX) started with the requirement: premium enterprise product, not an admin dashboard with a chatbot. | Project lead | — | Accepted |
| DEC-007 | 2026-11-25 | Clickable concept prototype (demo data only, no backend) published as a private artifact for internal stakeholder demo. Not part of the product codebase. | Project lead | Show early progress to management | Accepted |
| DEC-006 | 2026-11-25 | ARCHITECTURE.md approved: AD-01…AD-10 (PEND-016) accepted. The foundations it builds on, PEND-001…008 (accuracy principle, MVP scope, number override rule, no ROI without approved formulas, four-layer data model, use cached Excel values, AI sees structure not values, file formats), are treated as accepted with it. | Project lead | Architecture approval | Accepted |
| DEC-005 | 2026-11-25 | TECH_STACK.md approved: PEND-009…015 accepted (Option B TS + Python document engine; PostgreSQL; own slide model editor; python-pptx + LibreOffice preview; pg-boss; Claude primary candidate via W&H-approved channel with Azure OpenAI fallback; Azure as default assumption). | Project lead | See TECH_STACK.md | Accepted |
| DEC-004 | 2026-11-25 | Phase 3 started with PRD v0.1 as the working baseline. No W&H Excel samples available, so the analysis is generic plus a clearly labelled SYNTHETIC test workbook (`test-data/synthetic/`). Real-file analysis follows when samples arrive. | Project lead | Keep progress without inventing W&H data | Accepted |

## Pending decisions from Phase 3 (awaiting approval)
| ID | Topic | Proposal | Where |
|---|---|---|---|
| PEND-005 | Data model | Four layers: raw cells → structure → mapping → facts | PRD §18 TF-1; EXCEL_ANALYSIS §6 |
| PEND-006 | Excel formulas | Use stored results, no own re-calculation in MVP | TF-2 |
| PEND-007 | AI data exposure | AI sees structure/labels, values only where strictly needed | TF-3 |
| PEND-008 | File formats | .xlsx Must, .xlsm Should, others Could | TF-6 |

## Pending decisions from Phase 7 (awaiting approval)
| ID | Topic | Proposal | Where |
|---|---|---|---|
| PEND-020 | Experience concept | "Precision instrument": deal-centred workspace with a pipeline (no entity sidebar); slide as hero; AI as a selection-anchored command bar whose results appear as tracked changes on the slide (no chatbot panel); provenance as the signature (source ticks, lineage card, Trace mode) | UI_UX_GUIDELINES.md §2–6 |
| PEND-021 | Visual language | Geist / Geist Mono, graphite neutrals, one cobalt accent, teal reserved for provenance, hairlines over shadows, 4 px grid | UI_UX_GUIDELINES.md §7 |
| PEND-023 | Editor layout and AI chat | Left thumbnails · centre slide · right panel with tabs Properties / Assistant / History; the Assistant is a chat thread whose results are cards linked to tracked changes on the slide (reconciles the brief's "AI chat panel" with PEND-020) | UI_UX_GUIDELINES.md §4.9–4.10 |
| PEND-024 | User journey | Sign in → Home → Opportunities → Upload → Data Studio → Data dictionary → New presentation → Generation → Editor → Delivery | UI_UX_GUIDELINES.md §3.1 |
| PEND-022 | App branding | Neutral product brand in the app; W&H template on slides (NCC with W&H) | UI_UX_GUIDELINES.md §13 |

## Pending decisions from Phase 6 (accepted 2026-11-25, see DEC-008)
| ID | Topic | Proposal | Where |
|---|---|---|---|
| PEND-017 | Data model | Entity refinements (DATABASE_SCHEMA §2): single-row organisation; roles from Entra + project roles, permissions in code; slide elements inside immutable slide revisions + `binding` index table; prefixed ULIDs; business numbers as decimal strings; insert-only grants on history tables | DATABASE_SCHEMA.md |
| PEND-018 | API contract | Contract-first (zod → OpenAPI → generated client, Prism mock, contract tests); REST v1 with async jobs + SSE; `baseVersionId`/`If-Match` concurrency; idempotency keys; 404 for non-members; new operation `set_review_status` (marks AI text reviewed) added to the ARCHITECTURE §14.3 catalogue | API_DOCUMENTATION.md |
| PEND-019 | Retention defaults | Proposed periods in DATABASE_SCHEMA §9, to be confirmed with W&H | DATABASE_SCHEMA.md §9 |

## Pending decisions from Phase 5 (accepted 2026-11-25, see DEC-006)
| ID | Topic | Proposal | Where |
|---|---|---|---|
| PEND-016 | Architecture decisions AD-01…AD-10 | Modular monolith; AI only in worker; AI emits IDs/operations only; formatting only in TS; whole-file export; single operation reducer; content-addressed slide revisions; fact_key + fact_id; transactional queue; isolated doc engine/renderer | ARCHITECTURE.md §21 |

## Pending decisions from Phase 4 (accepted 2026-11-25, see DEC-005)
| ID | Topic | Proposal | Where |
|---|---|---|---|
| PEND-009 | Language strategy | TS (React + NestJS) + Python document engine (Option B); all-Python backend (Option C) if team is Python-strong | TECH_STACK §2.1, TS-1 |
| PEND-010 | Database | PostgreSQL (not MongoDB) | TECH_STACK §5, TS-2 |
| PEND-011 | Editor | Own JSON slide model + custom React editor (no embedded office editor) | TECH_STACK §3.5, TS-3 |
| PEND-012 | PPTX | python-pptx with W&H template; LibreOffice/Gotenberg preview; Aspose only as later paid upgrade | TECH_STACK §8, TS-4 |
| PEND-013 | Jobs | pg-boss (queue in PostgreSQL), no Redis for MVP | TECH_STACK §10, TS-5 |
| PEND-014 | AI | Claude primary candidate via W&H-approved channel, Azure OpenAI fallback, own AiGateway; final provider by W&H IT | TECH_STACK §6, TS-6 |
| PEND-015 | Cloud | Azure as default assumption, portable design | TECH_STACK §0 A-1, TS-7 |

## Pending decisions (awaiting approval)
| ID | Topic | Proposal | Where |
|---|---|---|---|
| PEND-001 | Core accuracy principle | "AI handles language and structure; code handles numbers." AI never creates or changes numeric values. | PRD §10, §11 |
| PEND-002 | MVP scope | One end-to-end path, one division use case, English, one template | PRD §15 |
| PEND-003 | Number override | Source-linked numbers locked; override requires a reason and is audited | PRD FR-EDT-04, DA-07 |
| PEND-004 | Business-value calculations | No ROI/TCO/savings until W&H provides approved formulas | PRD FR-CMP-08, DA-14 |
