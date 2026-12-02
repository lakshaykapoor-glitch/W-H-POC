# DEVELOPMENT_STATUS.md

| Item | Value |
|---|---|
| Last updated | 2026-12-02 |
| Current milestone | **M1 — Ingestion and Data Studio** (built on `feature/m1-ingestion-data-studio`; in review) |
| Previous milestone | M0 — Foundation (complete, CI green on `develop`) |
| Next milestone | M2 — AI mapping and datasets (after M1 approval; needs D-2) |

Legend: ✅ done and verified · 🟡 done, verification pending · ⬜ not started · ⏸ blocked on W&H input

---

## M1 — Ingestion and Data Studio

| # | Area | Status | Notes |
|---|---|---|---|
| 1 | Database: `source_file`, `file_version`, `worksheet`, `region`, `validation_issue` + raw-SQL CHECKs (statuses, SHA format, rule IDs, decision consistency, blocking never acknowledged) | ✅ | Migration `20261202055859_m1_files_and_workbooks`; schema/migration sync checked in CI |
| 2 | Document engine: `POST /v1/excel/extract` — guards (encrypted, old .xls, zip bombs, size/cell limits), two-pass reading, table detection, normalisation, formula lineage, validation rules, deterministic raw cell layer | ✅ | 39 tests; exactly the 19 documented findings on the synthetic workbook; number fidelity 100 % against the file's XML |
| 3 | API: projects (create/list/get), multipart upload with duplicate detection and versions, workbook preview (sheets, cells ≤ 5,000, tables, findings), decisions, job status + SSE progress; project access (404 for non-members), audit, Idempotency-Key | ✅ | 12 database-backed tests (`apps/api/test/m1-api.db.test.ts`) + 5 HTTP tests |
| 4 | Worker: ingest job — security-check hook → extraction → one-transaction store; narrated progress; typed engine errors | ✅ | Verified end to end locally |
| 5 | Web: Opportunities, workspace + pipeline bar, Sources (byte progress, live narrative, failures with fix), Data Studio (grid, findings gutter, inspector, decisions, tables on/off, J/K/A) | 🟡 | 26 unit tests; all routes and data paths verified through the dev server. **Visual review in a browser by the team pending** (Chrome could not reach the local dev server from the automation session) |
| 6 | Local stack: document engine uses Azurite | ✅ | |

### Local end-to-end check (2026-12-02, synthetic workbook)
| Step | Result |
|---|---|
| Create opportunity → upload | 202 with job; duplicate refused (409, points at existing copy); "upload anyway" works |
| Progress over SSE | Security check → "Read 6 sheets · 27 formulas · 6 tables" → "Checked values · 19 findings" → "Ready · 13 findings need you" |
| Stored results | 6 sheets, 6 tables, 19 findings (13 warnings, 6 info), flags (charts yes, macros no) |
| Cells | Decimal strings as stored, merges, hidden row 13, comments; > 5,000 cells → 422 |
| Decisions | Acknowledge/confirm saved with audit; open count drops; blocking cannot be acknowledged |

### Verification performed
| Check | Result |
|---|---|
| typecheck / lint / format | Clean in all workspaces (API now also checks `test/`) |
| Tests | contracts 11, db 2, storage 3, API 14 + 12 database tests, worker 1, web 26, document engine 39 |

### Changes made along the way
- Decision endpoint returned 201; now 200 as documented in API_DOCUMENTATION §6.5.
- Job queue start-up is shared, so two processors starting together can't start pg-boss twice.
- API test hook timeout raised to 30 s (the in-process app boot exceeded 10 s only when the whole monorepo tested in parallel).

---

## M0 — Foundation

| # | Area | Status | Notes |
|---|---|---|---|
| 1 | Monorepo (pnpm workspaces + Turborepo), root TS/ESLint/Prettier/EditorConfig | ✅ | `pnpm build/typecheck/lint/test` all green across 7 workspaces |
| 2 | Frontend initialised (React 19 + Vite 7 + TS strict, React Router, TanStack Query, Tailwind 4 with design tokens, self-hosted Geist fonts) | ✅ | Builds; sign-in screen, app shell, Home (M0 status view), 404 |
| 3 | Backend initialised (NestJS 11 on Fastify, `/api/v1` prefix, OpenAPI at `/api/docs`) | ✅ | |
| 4 | TypeScript configuration (strict, `noUncheckedIndexedAccess`) | ✅ | |
| 5 | Environment variables: `.env.example` per app, zod validation at startup, production guards | ✅ | Unit-tested |
| 6 | Linting and formatting (ESLint flat config, Prettier, ruff for Python) | ✅ | ruff/pytest run inside Docker |
| 7 | Database connectivity (Prisma 6, PostgreSQL), foundation schema (8 tables), first migration, dev seed | ✅ | Migration applied to PostgreSQL 17 (Docker); seed run |
| 8 | API structure: modules (config, logging, database, storage, jobs, auth, users, health), controllers → services | ✅ | |
| 9 | Centralised error handling (RFC 9457 problem+json, `errorId`, no internals leaked) | ✅ | Unit + integration tested |
| 10 | Logging (pino, request IDs echoed in `X-Request-Id`, header redaction, no bodies) | ✅ | Integration-tested for request IDs |
| 11 | Authentication foundation: global guard, Entra ID JWT validation (JWKS/issuer/audience/tenant), dev mode (refused in production), `GET /auth/config`, `GET /me`; MSAL redirect flow in the SPA | 🟡 | Dev mode verified end to end (browser path via web proxy: `/me` 200, no token 401 problem+json). **Entra mode needs a real app registration to verify** (D-5) |
| 12 | File storage abstraction (`StorageService`; local-folder and Azure Blob drivers; immutable areas; key validation) | ✅ | Local driver unit-tested; Azure driver verified against Azurite (`/health/ready` storage ok) |
| 13 | Background jobs (pg-boss wrapper, queue registry, worker app, heartbeat job, doc-engine client) | ✅ | Heartbeat job enqueued and processed by the worker; worker reached the document engine |
| 14 | Document engine skeleton (FastAPI, service-token auth, problem+json errors, Dockerfile, tests) | ✅ | 4 tests pass in Docker (test fixed to read the configured service token) |
| 15 | docker-compose (PostgreSQL 17, Azurite, Gotenberg 8, doc-engine) | ✅ | All 4 containers running and healthy (PostgreSQL on host port 5433) |
| 16 | README (setup), DEVELOPMENT_STATUS | ✅ | |
| 17 | CI pipeline (GitHub Actions: TypeScript build/typecheck/lint/test/format; migrations on real PostgreSQL; doc-engine lint/test/image) | ✅ | Green on `develop` (run 46820156936, commit bb3aa5e). First run failed on a ruff line-length error and a missing Prisma client generation step; both fixed |

### Verification performed
| Check | Result |
|---|---|
| `pnpm turbo run build` | 7/7 tasks successful |
| `pnpm turbo run typecheck` | 11/11 successful |
| `pnpm turbo run lint` | 7/7 successful (0 problems) |
| `pnpm turbo run test` | All successful: contracts 11, db 2, storage 3, API 14 (incl. 5 HTTP integration tests), worker 1, web 3 |
| `prettier --check .` | Clean |
| Bug found by tests and fixed | Local storage `exists()` swallowed invalid-key errors (now throws) |

### Local end-to-end check (2026-12-02)
| Check | Result |
|---|---|
| `/health/ready` | database ok · job queue ok · storage ok |
| Worker heartbeat | processed; document engine `ok (0.1.0)` |
| `GET /api/v1/me` through the web dev server | 200, contract-valid |
| Same without token | 401 `application/problem+json`, logged with request ID and error ID |
| Document engine tests (Docker) | 4 passed |
| Fixed during the run | Vite config now reads `apps/web/.env` (`API_PROXY_TARGET`, `WEB_PORT`); doc-engine test used a hard-coded token |

Local port notes for this machine: API on **3001** (3000 is used by another project), PostgreSQL on **5433**.

---

## Upcoming
| Milestone | Status | Blocked on |
|---|---|---|
| M1 Ingestion and Data Studio | 🟡 in review | Validation with real W&H workbooks (D-1) |
| M2 AI mapping and datasets | ⬜ | AI provider approval (D-2) |
| M3 Composition and preview | ⬜ | W&H template (D-3) |
| M4–M7 | ⬜ | — |

## Known limitations and technical debt
| # | Item | Plan |
|---|---|---|
| TD-1 | Library majors pinned one behind the newest (TypeScript 5.9, NestJS 11, Prisma 6, Vite 7, ESLint 9, Vitest 3, pg-boss 10, MSAL 4) | Planned upgrade task after M1 (DEC-010) |
| TD-2 | API client is hand-written; OpenAPI is generated from Nest decorators, not yet from zod contracts | Contract generation pipeline in M1 |
| TD-3 | Local Node is 20.20; target runtime is the current Node LTS | Pin the runtime image in CI/containers in M1 |
| TD-4 | Azure Blob driver uses a connection string; managed identity variant pending hosting decision | M7 (D-6) |
| TD-5 | Raw-SQL constraints: M1 tables have their CHECKs; insert-only grants and partitions not yet added | With the history tables (M3+) |
| TD-6 | Data Studio grid loads rows in bands of ≤ 5,000 cells but is not virtualised | Virtualise when real workbooks show large sheets (D-1) |
| TD-7 | Opportunities list has no "needs attention" filter: the project API doesn't return finding counts yet | Add counts to `GET /projects` in M2 |
| TD-8 | Malware scanning is a hook only (no scanner locally) | Defender for Storage verdict in Azure (M7, D-6) |
| TD-9 | Table ranges can't be edited yet (DEC-018) | After D-1 |
