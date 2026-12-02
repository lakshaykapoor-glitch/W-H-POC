# Sales Insight Studio

Turns W&H sales workbooks (Excel) into accurate, editable PowerPoint presentations, with every number traceable to the cell it came from.

> **Status:** milestone **M0 (Foundation)** — infrastructure only, no business features yet. See [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) and [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

---

## Repository layout

```
.
├── apps/
│   ├── api/            NestJS (Fastify) HTTP API — auth, validation, errors, logging, REST under /api/v1
│   ├── worker/         NestJS standalone app — background job processors (pg-boss)
│   └── web/            React + Vite single-page app
├── services/
│   └── doc-engine/     Python FastAPI — Excel extraction and PPTX writing (stateless, internal only)
├── packages/
│   ├── contracts/      zod schemas shared by web, API and worker (the API contract)
│   ├── db/             Prisma schema, migrations, seed, ID helpers
│   ├── storage/        StorageService interface + local-folder and Azure Blob drivers
│   └── jobs/           Job queue wrapper (pg-boss in PostgreSQL) + queue registry
├── infra/docker/       docker-compose for local dependencies
├── test-data/          SYNTHETIC test files only (no W&H data)
└── *.md                Project documents (PRD, architecture, API, design, plan, decisions)
```

How the pieces fit together is described in [ARCHITECTURE.md](ARCHITECTURE.md).

---

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | **≥ 20.19** (see `.nvmrc`) | 20.19+ is required to load ESM-only libraries from the CommonJS backend |
| pnpm | 10.x | `corepack enable` installs the pinned version |
| Docker Desktop | running | PostgreSQL, Azure Blob emulator (Azurite), Gotenberg and the document engine run in containers |

Python is **not** needed on the host: the document engine runs in Docker. (To work on it natively you need Python 3.12+.)

---

## First-time setup

```bash
# 1. Install dependencies
corepack enable
pnpm install

# 2. Create local configuration from the templates (all files are git-ignored)
cp infra/docker/.env.example infra/docker/.env
cp packages/db/.env.example   packages/db/.env
cp apps/api/.env.example      apps/api/.env
cp apps/worker/.env.example   apps/worker/.env
cp apps/web/.env.example      apps/web/.env
#    → change the CHANGE_ME_LOCAL_ONLY values; keep the database password and the
#      DOC_ENGINE_SERVICE_TOKEN identical across the files that use them.

# 3. Start local dependencies (PostgreSQL, Azurite, Gotenberg, document engine)
pnpm infra:up

# 4. Create the database tables and the local developer user
pnpm db:migrate        # applies packages/db/prisma/migrations
pnpm db:seed           # one organisation + one developer user (no W&H data)

# 5. Run API, worker and web app (watch mode)
pnpm dev
```

| What | URL |
|---|---|
| Web app | http://localhost:5173 |
| API | http://localhost:3000/api/v1 |
| API docs (OpenAPI, non-production only) | http://localhost:3000/api/docs |
| Health | http://localhost:3000/health/live · http://localhost:3000/health/ready |
| Document engine | http://localhost:8000/health |

### Authentication in local development
`apps/api/.env` sets `AUTH_MODE=dev`: the web app signs in automatically as the seeded developer user, and API calls use the bearer token `dev`. A yellow banner shows this mode. The API **refuses to start** with `AUTH_MODE=dev` when `NODE_ENV=production`.

To use real Microsoft Entra ID sign-in, set `AUTH_MODE=entra` and the `ENTRA_*` values (tenant, API audience, SPA client ID, API scope) from the Entra app registration. The organisation for that tenant must exist in the database.

```bash
curl http://localhost:3000/api/v1/me -H "Authorization: Bearer dev"
```

### Ports already in use?
- API: change `PORT` in `apps/api/.env`, then start the web app with `API_PROXY_TARGET=http://localhost:<port>`.
- Web: `WEB_PORT=5174 pnpm --filter @wh/web dev`.
- Containers: change `POSTGRES_PORT`, `AZURITE_PORT`, `GOTENBERG_PORT`, `DOC_ENGINE_PORT` in `infra/docker/.env` (and the matching URLs in the app `.env` files).

---

## Everyday commands

| Command | What it does |
|---|---|
| `pnpm dev` | API, worker, web and package builds in watch mode |
| `pnpm build` | Builds every workspace (Turborepo, cached) |
| `pnpm typecheck` | TypeScript in strict mode everywhere |
| `pnpm lint` | ESLint (flat config at the repo root) |
| `pnpm test` | Unit and integration tests (Vitest). Database tests are skipped unless `TEST_DATABASE_URL` is set |
| `TEST_DATABASE_URL=… pnpm --filter @wh/api exec vitest run test/` | API tests against a real database (see below) |
| `pnpm format` / `pnpm format:check` | Prettier |
| `pnpm infra:up` / `pnpm infra:down` | Start / stop local containers (data volumes are kept) |
| `pnpm db:migrate` | Create and apply a migration after changing `schema.prisma` |
| `pnpm db:seed` | Re-run the development seed (idempotent) |
| `docker compose -f infra/docker/docker-compose.yml run --rm doc-engine pytest` | Document engine tests |
| `docker compose -f infra/docker/docker-compose.yml run --rm doc-engine ruff check app tests` | Document engine lint |

A single workspace: `pnpm --filter @wh/api test`, `pnpm --filter @wh/web dev`, …

### API database tests

`apps/api/test/*.db.test.ts` exercise projects, uploads, workbook preview, findings, access rules
and idempotency against PostgreSQL. They need a **separate, throw-away database** with all
migrations applied, and refuse to run on a database whose name doesn't contain `test` or `ci`:

```bash
docker exec wh-sales-platform-postgres-1 createdb -U wh wh_sales_test
export TEST_DATABASE_URL='postgresql://wh:<password>@localhost:5433/wh_sales_test?schema=public'
DATABASE_URL=$TEST_DATABASE_URL pnpm --filter @wh/db exec prisma migrate deploy
pnpm --filter @wh/api exec vitest run test/
```

---

## Continuous integration

GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs on every pull request and on pushes to `main` and `develop`:

| Job | Checks |
|---|---|
| TypeScript workspaces | install (frozen lockfile) → build → typecheck → lint → test → formatting |
| Database migrations | apply all migrations to an empty PostgreSQL 17 → schema and migrations in sync → seed runs → API database tests |
| Document engine | ruff → pytest → container image builds |

No secrets are needed: CI uses a throw-away database and a dummy service token.

## Conventions (summary)

- **Contracts first.** Request/response shapes live in `packages/contracts` (zod). The API validates requests with `ZodValidationPipe`; the web client validates responses with the same schemas.
- **Errors** are thrown as `AppError` and returned as RFC 9457 `application/problem+json` with an `errorId`. Never put business values or internals in error messages.
- **Logging** is structured JSON (pino) with the request ID on every line. Authorization headers are redacted; request/response bodies are never logged.
- **Configuration** comes only from environment variables, validated at startup (`apps/*/src/config*`). No secrets in code or committed files.
- **Layering:** controllers → services → repositories/clients. Business rules never live in controllers.
- **Business numbers** travel as decimal strings, never floats (`decimalStringSchema`).
- **IDs** are prefixed ULIDs (`newId('project')` → `prj_…`).
- **Files** stay small and focused; one module per feature under `apps/api/src/modules/` (from M1).

## Project documents

[DISCOVERY](DISCOVERY.md) · [PRD](PRD.md) · [EXCEL_ANALYSIS](EXCEL_ANALYSIS.md) · [TECH_STACK](TECH_STACK.md) · [ARCHITECTURE](ARCHITECTURE.md) · [DATABASE_SCHEMA](DATABASE_SCHEMA.md) · [API_DOCUMENTATION](API_DOCUMENTATION.md) · [UI_UX_GUIDELINES](UI_UX_GUIDELINES.md) · [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md) · [DEVELOPMENT_STATUS](DEVELOPMENT_STATUS.md) · [DECISION_LOG](DECISION_LOG.md)
