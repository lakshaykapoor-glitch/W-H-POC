# IMPLEMENTATION_PLAN.md

| Item | Value |
|---|---|
| Status | **DRAFT v0.1 — awaiting review/approval** (milestone M0 is being executed now, at the project lead's request) |
| Date | 2026-11-25 |
| Inputs | Approved: PRD, EXCEL_ANALYSIS, TECH_STACK, ARCHITECTURE, DATABASE_SCHEMA, API_DOCUMENTATION, UI_UX_GUIDELINES |
| Scope | The MVP defined in PRD §15, built in 8 milestones |

---

## 1. Approach

- **Vertical slices.** Each milestone delivers a thin, working, end-to-end piece (UI → API → worker → engine → DB), not a horizontal layer. Each milestone ends in a demo on the `dev` environment.
- **Accuracy first.** The number-fidelity test gate (PRD DA-15) is built in M1 and runs on every change from then on.
- **Contract first.** Every endpoint starts as a schema in `packages/contracts`. The frontend can build against the mock server.
- **Synthetic data until W&H files arrive.** All tests use `test-data/synthetic/`. When anonymised W&H samples arrive they are added as fixtures, and EXCEL_ANALYSIS §12 is completed.
- **Definition of done** (every work item): typed; validated at the boundary; unit tests; error states designed; logs without business values; audit where required; docs updated; DEVELOPMENT_STATUS.md updated.

---

## 2. Milestones

Durations are **indicative** and assume a team of **3 engineers** (2 TypeScript full-stack, 1 Python/document) plus part-time design and QA. They are to be re-planned after M0 and when W&H inputs arrive.

| # | Milestone | Main deliverables | Depends on | Indicative duration |
|---|---|---|---|---|
| **M0** | **Foundation** | Monorepo, tooling, lint/format, env config, API skeleton (errors, logging, validation, OpenAPI), auth foundation (Entra + dev mode), DB connectivity + foundation tables, storage abstraction, job queue, worker skeleton, doc-engine skeleton, web shell with design tokens, docker-compose, README, CI outline | Approved docs | 1–1.5 weeks |
| **M1** | **Ingestion and Data Studio** | Upload (streaming, SHA-256, size/type checks), malware-scan hook, doc-engine extraction (raw cells, regions, normalisers), validation rules catalogue, issues API, Data Studio UI (grid, findings gutter, inspector), number-fidelity test harness | M0; **W&H sample files (strongly preferred)** | 3 weeks |
| **M2** | **AI mapping and datasets** | AiGateway (Claude adapter + fallback stub), prompt registry, MappingTask with structured output, mapping API, Data dictionary UI, confirm → dataset version + facts + lineage, AI eval suite v1 | M1; **AI provider/channel approved by W&H IT** | 2.5 weeks |
| **M3** | **Composition and preview** | Template profiling + linter, storylines, `packages/calc`, `packages/format`, compose job, InsightTask (tokenised text), slide model persistence, New presentation flow, generation progress UI, read-only editor canvas | M2; **W&H PowerPoint template** (placeholder until then) | 3 weeks |
| **M4** | **Editing and versions** | Operation catalogue + shared reducer + validators (`packages/domain`), changesets API, editor editing (text with fact chips, slide ops, chart/table props), versions, undo/redo, restore, History panel, edit lock | M3 | 3 weeks |
| **M5** | **AI editing** | EditTask with strict tools, proposals (dry-run, diff), Assistant panel, tracked-change overlay, pinned notes, refine/discard, rate limits | M4 | 2.5 weeks |
| **M6** | **Export and delivery** | PPTX writer (python-pptx), post-export verification, pre-flight checklist, export API + Delivery UI, Gotenberg previews (thumbnails, PDF), Trace mode | M4 (M5 in parallel) | 2.5 weeks |
| **M7** | **Hardening and pilot** | Security review and pen-test fixes, accessibility audit, performance (NFR targets), observability dashboards and alerts, data refresh/staleness flow, E2E suite, `test`/`staging` environment on W&H's cloud, pilot with 2–3 reps | M1–M6; **W&H hosting + Entra app registration** | 2–3 weeks |

**Indicative total:** about 19–21 weeks from the start of M0 to the pilot, assuming W&H inputs arrive on time (§4).

---

## 3. Milestone details

### M0 — Foundation (in progress)
| Area | Deliverable |
|---|---|
| Repository | pnpm workspaces + Turborepo; `apps/web`, `apps/api`, `apps/worker`, `services/doc-engine`, `packages/{contracts,db,storage,jobs}`; shared TS/ESLint/Prettier config; `.editorconfig`, `.nvmrc` |
| API | NestJS (Fastify adapter); `/api/v1` prefix; env validation (zod); problem+json error filter with `errorId`; zod validation pipe; request ID; pino structured logging with redaction; OpenAPI at `/api/docs` (non-prod); health endpoints; `GET /auth/config`, `GET /me` |
| Auth | JWT validation against Entra JWKS (issuer, audience, tenant); **dev mode** with a fixed local user, refused outside development |
| Data | Prisma schema with foundation tables (organization, app_user, project, project_member, job, job_event, audit_event, idempotency_record); first migration; seed for dev |
| Storage | `StorageService` interface; local filesystem driver; Azure Blob driver (Azurite locally) |
| Jobs | pg-boss wrapper (`packages/jobs`), queue name registry, worker app consuming a `system.heartbeat` queue |
| Doc engine | FastAPI skeleton (`/health`, versioned router placeholder), Dockerfile, ruff/pytest config |
| Web | Vite + React + TS; router; TanStack Query; Zustand; API client with problem+json handling; design tokens (UI_UX_GUIDELINES §7) in CSS; app shell + sign-in placeholder |
| Local env | docker-compose: PostgreSQL, Azurite, Gotenberg, doc-engine |
| Docs | README (setup), DEVELOPMENT_STATUS.md |

### M1 — Ingestion and Data Studio
- API: `POST /projects`, `POST /projects/{id}/files`, file versions, sheets/cells/regions/issues endpoints (API_DOCUMENTATION §6.2–6.5).
- Doc engine: `/v1/excel/extract` implementing EXCEL_ANALYSIS §9 (guards, two-pass read, regions, normalisers).
- Worker: `ingest` job with narrated progress (SSE).
- Web: Opportunities, Sources (upload with progress), Data Studio.
- Tests: golden extraction tests on the synthetic workbook; **number-fidelity harness** (source cell → stored value).
- Acceptance: AC-UPL-*, AC-SHT-*, AC-VAL-* (PRD §14).

### M2 — AI mapping and datasets
- `packages/ai`: AiGateway, Claude adapter (model configurable, start `claude-opus-5-5`), structured outputs, validators, `ai_call` logging, quotas.
- MappingTask (structure digest only), mapping API, Data dictionary UI, confirm → `dataset_version`, `entity`, `metric`, `fact`, `fact_precedent`.
- AI eval suite v1: mapping accuracy, injection resistance.
- Acceptance: AC-AIU-*.

### M3 — Composition and preview
- Template upload/profile/lint (admin API), storyline config, calc engine, format package, compose job, InsightTask, bindings, New presentation + Generation progress UI, editor canvas (read-only), lineage card.
- Acceptance: AC-CMP-*, AC-INS-*, AC-GEN-*, AC-PRV-01.

### M4 — Editing and versions
- `packages/domain` reducer + validators shared by web and API; changesets, undo/redo, restore, diff; editor toolbar, properties panel, thumbnails ops; History panel; edit lock.
- Acceptance: AC-EDT-*, AC-VER-*.

### M5 — AI editing
- EditTask (strict tools), proposals with dry-run and diff, Assistant panel, tracked-change overlay, pinned notes; per-user limits.
- Acceptance: AC-CHT-*.

### M6 — Export and delivery
- PPTX writer, verify, checklist, export job, Delivery UI, previews via Gotenberg, Trace mode.
- Acceptance: AC-EXP-*, AC-DA-01 (release gate).

### M7 — Hardening and pilot
- Threat-model review, dependency audit, pen-test fixes; WCAG audit; load test (NFR-01…05); dashboards/alerts; staleness/refresh flow; Playwright E2E for the full journey; deployment to W&H's environment; pilot onboarding.

---

## 4. External dependencies (critical path)

| # | Needed from W&H | Needed by | Impact if late |
|---|---|---|---|
| D-1 | 3–5 anonymised sample Excel files | Start of M1 | Parser tuned only on synthetic data; rework risk in M1–M2 |
| D-2 | AI provider/channel approval, EU-processing rules | Start of M2 | M2 can use a dev key on synthetic data only; no W&H data to the AI until approved |
| D-3 | Official PowerPoint template, brand guide, fonts licence | Start of M3 | Placeholder template; re-profiling and visual QA later |
| D-4 | Approved storylines, mandatory slides, disclaimers | M3 | Generic storyline only |
| D-5 | Entra app registration (tenant, client ID, app roles) | M7 (dev tenant earlier) | Pilot blocked |
| D-6 | Hosting decision (Azure assumed), subscription access | M7 | Pilot blocked |
| D-7 | Pilot users (2–3 reps) and product owner | M5–M7 | No real feedback before pilot |
| D-8 | Decisions: overrides allowed? reviewer role? checklist blocking rules? retention periods? | M4–M6 | Defaults used; may change behaviour late |
| D-9 | Where the source code must live at hand-over (GitHub accepted, or W&H Azure DevOps required?) | M7 | CI is GitHub Actions (DEC-014); porting to Azure DevOps takes about a day |

---

## 5. Quality strategy

| Layer | Tooling | Gate |
|---|---|---|
| Static | TypeScript strict, ESLint, Prettier, ruff, mypy | CI blocks on errors |
| Unit | Vitest (TS), pytest (Python) | CI; coverage target 80 % for `packages/domain`, `calc`, `format`, normalisers |
| Contract | OpenAPI generated from `packages/contracts`; response validation in tests | CI fails on drift |
| Golden files | Excel → extraction JSON; slide model → PPTX facts | CI |
| **Number fidelity** | Source cell → fact → slide → exported PPTX, 100 % match on the reference set | **Release gate (DA-15)** |
| AI evals | Mapping accuracy, number fidelity of AI text, injection, instruction success | Required on prompt/model changes |
| E2E | Playwright: full journey on synthetic data | Before each milestone demo |
| Accessibility | axe checks in Playwright + manual audit (M7) | AA |
| Security | Dependency audit (pnpm audit, pip-audit), secrets scanning; pen test (M7) | No high/critical open |

---

## 6. Environments and delivery
| Env | Purpose | Data |
|---|---|---|
| local | docker-compose | Synthetic |
| dev | Shared integration, auto-deploy from `main` | Synthetic |
| test/staging | Pilot acceptance on W&H infrastructure | Anonymised W&H samples |
| prod | Live | Real |

Branching: short-lived feature branches → pull request (review + CI) → `main`. Releases are tagged per milestone.

---

## 7. Risks
| Risk | Mitigation |
|---|---|
| Real Excel variety higher than expected | D-1 early; manual range selection; template fingerprinting |
| AI approval delayed | Manual mapping path works without AI; AI behind feature flag |
| Template quality issues (missing placeholders) | Template linter; early D-3 |
| PPTX preview fidelity (LibreOffice) | Visual regression; Aspose as paid fallback (decision later) |
| Scope creep | Changes go through DECISION_LOG; PRD §15 is the MVP boundary |
| Node 20 locally vs Node 22/24 LTS target | Code kept compatible with Node ≥ 20.19; upgrade the runtime image in M0/M1 CI |

## Change log
| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-11-25 | First plan; M0 started at the project lead's request |
