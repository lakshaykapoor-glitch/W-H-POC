# TECH_STACK.md — Phase 4: Technology Stack Evaluation

| Item | Value |
|---|---|
| Status | **Approved (2026-11-25)**: recommendations accepted, including Option B (TS API + Python document engine) |
| Date | 2026-11-25 |
| Phase | 4 — Technology Stack Evaluation |
| Inputs | [PRD.md](PRD.md) v0.2 · [EXCEL_ANALYSIS.md](EXCEL_ANALYSIS.md) v0.1 · [DECISION_LOG.md](DECISION_LOG.md) |
| Nothing installed | No packages installed and no implementation code written. Only throwaway Phase 3 inspection scripts exist, outside the project. |

### Labels used
**RECOMMENDED** = our choice · **ALTERNATIVE** = acceptable fallback · **REJECTED** = not suitable for stated reasons · **NCC** = depends on W&H confirmation · **VERIFY** = fact to re-check at setup time (versions, prices and licences change).

> Licence summaries in this document are an engineering assessment, **not legal advice**. W&H Legal / Procurement must confirm the licences before production use.

---

## 0. Evaluation criteria (derived from the PRD)

Every technology was judged against the same criteria, in this priority order:

| # | Criterion | Comes from |
|---|---|---|
| C1 | **Numerical accuracy & traceability**: can it keep exact values, cell references and provenance? | PRD §11 (DA-01…15) |
| C2 | **Editable PowerPoint output in W&H's own template**, with native charts and tables | PRD FR-GEN-02/04, FR-EXP |
| C3 | **Enterprise security & data protection**: SSO, EU hosting (NCC), AI data handling | PRD §12, AI-08 |
| C4 | **Maintainability**: typed code, clear structure, mature and actively maintained libraries | PRD NFR-13 |
| C5 | **Licensing safe for commercial use** | Project rule: practical and maintainable |
| C6 | **Scales from POC (≈25 users) to hundreds of users without redesign** | PRD NFR-06 |
| C7 | **Cost**, both licences and run cost | PRD NFR-15 |
| C8 | **Team fit**: the brief names Node.js / React; team skills NCC | Phase 4 brief |

**Assumptions that affect several choices (all NCC):**
- **A-1:** W&H runs Microsoft 365 / Entra ID and likely has an Azure tenant. This is a hypothesis, and the stack is designed to be **cloud-portable** (containers, PostgreSQL, a storage abstraction) so AWS or on-premises also works.
- **A-2:** EU data residency is required for files and AI processing.
- **A-3:** POC scale is 10–25 users and ≤ 5 concurrent (PRD NFR-06).

---

## 1. Executive summary

### 1.1 Recommended stack at a glance

| Layer | Recommendation | Main reason |
|---|---|---|
| Frontend framework | **React + TypeScript, built with Vite (single-page app)** | Authenticated internal tool: no need for server-side rendering; simplest to host and secure |
| Client state | **TanStack Query** (server data) + **Zustand + Immer** (editor state, undo/redo) | Clear split between "data from the server" and "what I'm editing now" |
| Slide editor | **Custom React editor on our own JSON slide model**: **TipTap (core, MIT)** for text and **dnd-kit** for slide ordering | Only a custom model can lock source-linked numbers and show their source (PRD FR-EDT-04, FR-PRV-02) |
| Charts in the browser | **Apache ECharts** | Feature-rich, Apache 2.0, close match to PowerPoint chart types |
| Excel preview grid | **Custom virtualised grid (TanStack Virtual)**; ALTERNATIVE: AG Grid Community | Needs true merged cells, cell addresses and issue overlays |
| API / backend | **Node.js (LTS) + NestJS + TypeScript**, REST + OpenAPI | Structure for an enterprise app (modules, guards, DI); same language as the frontend |
| Document engine | **Python service (FastAPI)** for Excel reading and PPTX writing, using **openpyxl** and **python-pptx** | The best libraries for *our* needs are in Python (see §7, §8). Kept in a small, separate, stateless service. |
| Database | **PostgreSQL** (managed), with JSONB for slide models | Relational integrity for the traceability chain, plus JSON flexibility |
| DB access | **Prisma** ORM; ALTERNATIVE: Drizzle | Mature migrations and typing |
| Object storage | **Cloud object storage of W&H's cloud** (default assumption: Azure Blob Storage) behind a storage interface | Versioning, immutability, encryption, EU regions |
| Background jobs | **pg-boss** (queue inside PostgreSQL) | No extra infrastructure at POC scale; jobs are as durable as the database |
| Preview rendering (high-fidelity) | **LibreOffice headless via Gotenberg**: PPTX → PDF, shown with **pdf.js** | Free and self-hostable; renders the *real* exported file |
| AI provider | **Anthropic Claude** (candidate), accessed through W&H's approved channel (Claude API / Amazon Bedrock / Google Vertex AI / Microsoft Foundry), behind our own **AI gateway** interface | Strong structured output and tool use. Provider stays swappable. **Final choice depends on W&H IT (NCC).** |
| AI model (start) | **`claude-opus-5-5`**, then measured per task against **`claude-sonnet-5-5`** / **`claude-haiku-5-5`** | Start at the highest quality and only step down where the eval suite shows no loss |
| Auth | **Microsoft Entra ID (OIDC)**: MSAL in the browser, JWT validation in the API; app-level RBAC + project permissions (CASL) | Fits A-1; no passwords in our system |
| Contracts | **JSON Schema** as the shared contract (generated from **zod** in TS and validated by **Pydantic** in Python) | One definition of the data model across both languages and the AI outputs |
| Hosting | **Containers** (default assumption: Azure Container Apps), IaC with **Terraform** | Portable; managed; scales to zero for the POC |
| Observability | **OpenTelemetry** → the cloud's monitoring (e.g. Azure Monitor) + error tracking | Standard, vendor-neutral |

### 1.2 The five decisions that matter most

1. **The editor works on our own slide model, not on a PowerPoint file.** The PPTX is *generated* from the model on export. This is the only way to guarantee locked numbers, source links and AI edits that can be checked (§3.5, §8).
2. **Python for the document engine.** No JavaScript library can both fill W&H's existing PowerPoint template *and* create editable native charts, and the JS Excel libraries are either unmaintained or ship through an unusual channel (§7, §8). Python is limited to one stateless service.
3. **PostgreSQL over MongoDB.** The traceability chain (cell → fact → calculation → slide → version → export) is relational by nature and needs integrity guarantees (§5).
4. **The AI provider is replaceable.** An internal `AiGateway` hides the provider. W&H IT's approval (data residency, contracts) decides the provider. The rest of the stack doesn't change (§6).
5. **Few moving parts for the POC.** Queue in PostgreSQL, no Redis, no Kubernetes, no microservices beyond API + workers + document engine + renderer.

---

## 2. Overall shape (needed to judge the stack)

```
┌──────────────────────────── Browser ─────────────────────────────┐
│ React SPA (TypeScript): upload · data preview · mapping review   │
│ slide editor (own slide model) · AI chat · history · export      │
└───────────────▲──────────────────────────────┬───────────────────┘
                │ REST (OpenAPI) + SSE progress │ OIDC (Entra ID)
┌───────────────┴──────────────────────────────▼───────────────────┐
│ API service — Node.js + NestJS                                    │
│ auth/RBAC · projects · files · mapping · facts · decks · versions │
│ audit · AI gateway (provider adapters) · validation rules         │
└──────┬──────────────┬───────────────────┬────────────────────────┘
       │              │                   │ enqueue jobs
       ▼              ▼                   ▼
 ┌───────────┐  ┌────────────┐   ┌──────────────────────────────┐
 │PostgreSQL │  │Object      │   │ Worker service — Node.js     │
 │(data +    │  │storage     │   │ (pg-boss consumers)          │
 │ queue)    │  │(files)     │   │ orchestrates jobs, calls ↓   │
 └───────────┘  └─────▲──────┘   └──────┬───────────────┬───────┘
                      │                 │ HTTP (internal)│
                      │          ┌──────▼──────────┐ ┌───▼──────────────┐
                      └──────────┤ Document engine │ │ Renderer         │
                                 │ Python/FastAPI  │ │ Gotenberg        │
                                 │ openpyxl,       │ │ (LibreOffice)    │
                                 │ python-pptx     │ │ PPTX → PDF       │
                                 └─────────────────┘ └──────────────────┘
                                          AI provider (via AI gateway, from API/worker)
```

*(This is only the shape needed to evaluate technologies. The detailed architecture belongs in ARCHITECTURE.md, Phase 5.)*

### 2.1 Language strategy: three options compared

| Option | Description | Pros | Cons | Verdict |
|---|---|---|---|---|
| **A. All TypeScript** | Node for API, workers, Excel and PPTX | One language; simplest hiring | **PptxGenJS can't load W&H's template** (brand fidelity risk); ExcelJS upstream is unmaintained; SheetJS CE isn't published to npm anymore (§7) | REJECTED for document work |
| **B. TypeScript + Python document engine** | TS for UI, API, workers. Python only for Excel parsing and PPTX writing. | Best library for each job; shared TS types front-to-back; Python boundary small and testable | Two languages, one more deployable | **RECOMMENDED** |
| **C. TypeScript UI + all-Python backend** | FastAPI for API, Celery/RQ workers, Python doc engine | Fewer services; one backend language | No shared types with the frontend; the brief names Node.js; Python enterprise-API patterns are less structured than NestJS | ALTERNATIVE: **equally valid if the team is stronger in Python (NCC)** |

> **Decision needed from you:** B assumes the team is stronger in TypeScript/Node. If your developers are stronger in Python, choose C. The rest of this document applies either way: database, storage, AI, Excel and PPTX choices don't change.

---

## 3. Frontend

### 3.1 React (with Vite) vs Next.js

| | **React + Vite SPA** | **Next.js** |
|---|---|---|
| What it is | React UI library + a fast build tool; the app runs fully in the browser and talks to our API | React framework with server-side rendering, routing and its own server runtime |
| Fit | Authenticated internal tool: no SEO, no public pages. All data comes from our API. | Strong for public, content-heavy or SEO-sensitive sites |
| Limitations | Routing/data fetching need libraries (React Router or TanStack Router, TanStack Query) | Adds a second server layer (a Node runtime) to secure, deploy and scale; overlap with NestJS; more complex auth handling (server and client) |
| Licence | MIT (React, Vite) | MIT |
| Scale / production | Static files on a CDN or storage, effectively unlimited | Needs server instances |
| **Verdict** | **RECOMMENDED** | ALTERNATIVE (if the team strongly prefers it, use it as a static export or plain client app) |

**Why not just "popular = Next.js":** SSR solves problems we don't have (SEO, first-paint for anonymous users) and adds a server we would have to secure and operate.

**Routing:** React Router (MIT). TanStack Router (MIT) is an ALTERNATIVE with stronger type-safety.

### 3.2 TypeScript
- **What:** JavaScript with static types (Apache 2.0).
- **Why suitable:** the domain is full of precise structures (facts, bindings, slide models). Type errors caught at compile time protect accuracy. Types can be **shared** between frontend and API.
- **Limitations:** types disappear at runtime, so external data (API responses, AI outputs) still needs **runtime validation** (zod).
- **Verdict:** RECOMMENDED, in `strict` mode across all TS code.

### 3.3 State management

| Need | Option | Verdict |
|---|---|---|
| Server data (projects, facts, decks), caching, refetching | **TanStack Query** (MIT) | RECOMMENDED. Handles loading, caching and invalidation; avoids hand-written fetch state |
| Editor state (current deck draft, selection, undo/redo) | **Zustand** (MIT) + **Immer** (MIT) patches | RECOMMENDED. Small and predictable; Immer *patches* give cheap, exact undo/redo |
| | Redux Toolkit (MIT) | ALTERNATIVE: more boilerplate, excellent dev tools; fine for larger teams |
| | MobX, Jotai, Recoil | REJECTED: Recoil is no longer maintained; MobX's implicit reactivity makes undo/redo and audit harder to reason about |
| Forms | react-hook-form (MIT) + zod | RECOMMENDED |

### 3.4 API integration
- **REST + OpenAPI**: the NestJS API publishes an OpenAPI spec, and a **typed client is generated** (e.g. `openapi-typescript` + `openapi-fetch`, MIT, or Orval, MIT). The frontend can't drift from the API.
- **Progress updates**: **Server-Sent Events (SSE)** for job progress (parsing, generation, export). SSE is one-directional, simple, works through proxies, and needs no extra library. WebSockets / Socket.IO are REJECTED for MVP: there is no two-way real-time need, and they add more to operate.
- **Errors**: RFC 9457 "problem+json" format with an error ID the user can quote (PRD §13 principle 4).

### 3.5 Interactive presentation editor (the most important frontend decision)

**Requirements recap:** preview slides as they will look in PowerPoint; edit text; reorder/add/delete slides; show/hide chart series; **numbers locked and clickable to show their source**; AI changes previewed before applying; undo/redo; every change versioned (PRD §7.8–7.11).

| Approach | What it means | Pros | Cons | Verdict |
|---|---|---|---|---|
| **1. Own JSON slide model + custom React renderer** | Slides are data (layout + elements + fact bindings); React draws them to mirror the W&H template layouts | Full control: locked number tokens, source pop-ups, status badges, structured AI edits, exact diffs | We build the renderer per layout (bounded: the MVP uses one template with few layouts); preview ≠ pixel-perfect PowerPoint | **RECOMMENDED** |
| 2. Embed a full office editor (ONLYOFFICE Docs, Collabora Online) | Users edit a real PPTX in the browser | PowerPoint-like editing out of the box | **Bindings and locks can't be enforced**: users and AI edit the file directly, which breaks traceability. ONLYOFFICE community is **AGPL-3.0** (commercial licence needed for integration); both are heavy to operate | REJECTED for the editor (may be revisited for "final polish" features) |
| 3. PowerPoint for the web via Microsoft WOPI / Office Online | Real PowerPoint in the browser | Perfect fidelity | Requires Microsoft's Cloud Storage Partner Program; editing is again uncontrolled; complex | REJECTED |
| 4. Canvas design-tool libraries (Konva, Fabric.js, Polotno) | Free-form canvas editor | Great for design tools | We explicitly **don't** want free-form design (PRD FR-EDT-09); Polotno is commercial | REJECTED |
| 5. Browser PPTX renderers (e.g. pptx-preview, PPTXjs) | Render PPTX files in the browser | No server rendering | Immature, incomplete chart support, uncertain maintenance | REJECTED |

**Building blocks for approach 1:**
| Concern | Library | Licence | Why |
|---|---|---|---|
| Rich text inside placeholders | **TipTap core** (ProseMirror-based) | MIT (Pro extensions are commercial and **not used**) | A strict document schema lets us define **atomic, non-editable "fact chip" nodes** for bound numbers, which is exactly the lock requirement |
| | Lexical (Meta) | MIT | ALTERNATIVE; similar capability, a younger ecosystem for custom nodes |
| | Slate | MIT | REJECTED: historically more breaking changes and edge-case bugs |
| Slide reordering (drag and drop) | **dnd-kit** | MIT | Accessible, maintained, sortable lists |
| Layout rendering | Plain React + CSS, positioned from the template's layout geometry (read once from the PPTX template by the document engine) | — | Keeps the preview geometrically consistent with the export |

**Honest limitation:** the in-browser preview will be *very close* to PowerPoint, but not pixel-identical (fonts, line-breaking, chart rendering differ). To cover this we add a **high-fidelity preview** of the actual exported file (§8.4).

### 3.6 Charts and visualisations

| Library | Licence | Pros | Cons | Verdict |
|---|---|---|---|---|
| **Apache ECharts** | Apache 2.0 | Very complete (bar/column/line/combo), precise axis and label control, locale number formatting, handles large data | Imperative config objects (wrapped in a small React component) | **RECOMMENDED** |
| Recharts | MIT | React-native API, simple | Fewer chart options; SVG gets slow with many points (not an issue here) | ALTERNATIVE |
| Chart.js | MIT | Simple, popular | Canvas-based; less control over exact layout | ALTERNATIVE |
| Highcharts / amCharts | Commercial | Excellent | Licence cost for commercial use | REJECTED (cost without clear benefit) |
| D3 | ISC | Ultimate control | Too low-level for this need | REJECTED |

Browser charts are **preview only**. The exported file contains **native PowerPoint charts** created by the document engine (§8).

### 3.7 File upload and Excel preview

| Need | Option | Licence | Verdict |
|---|---|---|---|
| Upload UI (drag & drop, progress) | **react-dropzone** + streamed upload to the API | MIT | **RECOMMENDED**: files ≤ 25 MB; the API controls validation and scanning |
| | Uppy (+ tus resumable uploads) | MIT | ALTERNATIVE if large files or unreliable networks appear |
| Excel-like preview grid (read-only, merged cells, cell addresses, issue highlights, 10k+ cells) | **Custom grid on TanStack Virtual** | MIT | **RECOMMENDED**: we need true merged cells, A1 addresses and validation overlays; a read-only grid is a bounded build |
| | AG Grid Community | MIT (Enterprise edition is commercial) | ALTERNATIVE: powerful, but cell merging is not its model (row/col span are visual workarounds) |
| | Handsontable | **Commercial licence required for commercial use** | REJECTED (cost; editing features not needed) |
| | Univer (full spreadsheet engine) | Apache 2.0 | REJECTED: heavy, and an editable spreadsheet isn't needed |

### 3.8 UI component library

| Option | Licence | Notes | Verdict |
|---|---|---|---|
| **shadcn/ui** (Radix primitives + Tailwind CSS) | MIT | Components are copied into our code, so there is no dependency lock and they are easy to brand; Radix provides accessibility | **RECOMMENDED** |
| Microsoft Fluent UI React v9 | MIT | Looks like Microsoft 365, which suits W&H if they want an Office feel | ALTERNATIVE (good if W&H wants M365 look-and-feel, NCC) |
| MUI (Material UI) | MIT core; **MUI X Pro/Premium commercial** | Complete, opinionated Google look | ALTERNATIVE |
| Ant Design / Mantine | MIT | Complete | ALTERNATIVE |

---

## 4. Backend

### 4.1 Runtime: Node.js
- **What:** JavaScript/TypeScript server runtime (MIT).
- **Why suitable:** excellent for I/O-heavy APIs (database, storage, AI calls, which mostly wait on the network); same language and types as the frontend; strong ecosystem for auth, OpenAPI and queues.
- **Limitations:** CPU-heavy work (parsing big workbooks, writing PPTX) blocks the event loop. That work goes to **workers** and the **Python engine**, not the API process.
- **Version:** the current **Active LTS** line at project start (VERIFY), never an odd-numbered "Current" release.
- **Verdict:** RECOMMENDED (Option B).

### 4.2 Express vs NestJS (vs Fastify)

| | Express | **NestJS** | Fastify (plain) |
|---|---|---|---|
| What | Minimal HTTP framework | Structured framework (modules, dependency injection, guards, interceptors) on top of Express or Fastify | Fast minimal framework with schema-based validation |
| Fit | Fine for small services; structure is DIY | Built-in patterns for **auth guards (RBAC), validation pipes, OpenAPI generation, queue integration, testing** | Good performance; structure is DIY |
| Limitations | Every team invents its own structure, so large codebases drift | More concepts to learn; decorators; some "magic" | Smaller ecosystem than Express |
| Licence | MIT | MIT | MIT |
| **Verdict** | REJECTED for the main API (maintainability) | **RECOMMENDED** (running on the Fastify adapter) | Used *under* NestJS |

**Why NestJS here:** this is an enterprise app with roles, project permissions, audit logging on every mutation, validation everywhere and many modules. NestJS gives these a standard place (guards, interceptors, modules), which matters most when the team changes over time.

### 4.3 REST API architecture
- **Resource-oriented REST**, versioned under `/api/v1`; OpenAPI 3.1 generated from code; typed client generated for the frontend (§3.4).
- **Long operations are asynchronous:** `POST /decks/{id}/generate` returns `202 Accepted` + a job ID; progress via SSE; result fetched when done.
- **Idempotency keys** on create/generate/export calls, so double-clicks and retries don't duplicate work.
- **Optimistic concurrency** on decks (version number / ETag), so two tabs can't silently overwrite each other (PRD E-26).
- **Every mutation is audited** by an interceptor (PRD FR-AUD-01).
- GraphQL is REJECTED: no need for flexible client-driven queries, and it complicates caching, authorisation and audit.

### 4.4 Database access (ORM)

| Option | Licence | Pros | Cons | Verdict |
|---|---|---|---|---|
| **Prisma** | Apache 2.0 | Mature schema-first migrations, excellent typing, large community | JSONB fields are loosely typed (we validate them with zod); complex SQL goes through raw queries | **RECOMMENDED** |
| Drizzle | Apache 2.0 | SQL-like, light, very good typing | Younger migration tooling | ALTERNATIVE |
| TypeORM | MIT | Familiar for NestJS users | Weaker type safety; history of maintenance gaps | REJECTED |
| Kysely | MIT | Type-safe SQL query builder | No schema/migrations of its own | ALTERNATIVE (for specific queries) |

### 4.5 Contracts and validation across two languages
- **zod** (MIT) defines the data model in TypeScript (facts, mappings, slide model, AI outputs). It provides runtime validation in the API and the browser.
- zod schemas are exported as **JSON Schema**, which is the single contract for:
  - the Python document engine (validated with **Pydantic**, MIT; models generated from JSON Schema),
  - the AI structured outputs (§6.3).
- Result: one definition of "what a fact is", enforced in the browser, the API, the document engine and the AI responses.

### 4.6 Authentication and authorisation

| Concern | Recommendation | Licence | Notes |
|---|---|---|---|
| Identity | **Microsoft Entra ID via OpenID Connect** | — | NCC (A-1). No passwords stored by us. |
| Browser login | **MSAL.js** (`@azure/msal-browser` / `msal-react`) | MIT | Official Microsoft library |
| Token validation in the API | **jose** (JWT/JWKS validation) or `openid-client` | MIT | Avoid the deprecated `passport-azure-ad` package |
| Roles | Entra **app roles** (Sales Rep, Admin, …) mapped to app permissions | — | Managed by W&H IT in Entra |
| Project-level permissions | Our database (owner/shared) + **CASL** policy library | MIT | Fine-grained rules such as "can view project X" |
| POC without W&H tenant access | Our own **Entra dev tenant** (same code path, switch by configuration) | — | ALTERNATIVE: Keycloak (Apache 2.0) if Entra is not used at all |
| Commercial identity SaaS (Auth0, Clerk) | — | Commercial | REJECTED: W&H already owns an identity provider (A-1) |

### 4.7 File management
- Files are **streamed** through the API into object storage (§9). They are never stored in the database or on local disk.
- On upload: size and type check → SHA-256 → stored as **immutable original** → **malware scan** (cloud-native scanning such as *Microsoft Defender for Storage*, or **ClamAV** as a separate container, GPL-2.0, used as an unmodified separate service) → only then parsed.
- Downloads use **short-lived signed URLs** after an authorisation check.

### 4.8 The Python document engine
| Item | Recommendation | Licence |
|---|---|---|
| Framework | **FastAPI** + **Pydantic** | MIT / MIT |
| Excel | **openpyxl** + **lxml** (for chart and error-type XML parts) — see §7 | MIT / BSD |
| PowerPoint | **python-pptx** — see §8 | MIT |
| Packaging / tooling | **uv** (packaging), **ruff** (lint/format), **mypy** (types), **pytest** | MIT/Apache |
| Python version | Current stable supported by the libraries (VERIFY) | PSF |
| Design rules | **Stateless.** No database access; reads and writes object storage only; internal network only; deterministic (same input = same output) | — |

---

## 5. Database: PostgreSQL vs MongoDB

### 5.1 What our data looks like
- **Strongly related records:** users → projects → files → file versions → raw cells → facts → calculations → slide bindings → deck versions → exports → audit entries.
- **Integrity matters:** a slide binding must never point to a fact that doesn't exist; a deck version must reference the exact file versions it used (PRD DA-13).
- **Some flexible, document-shaped data:** slide models, mapping proposals, raw workbook structure.
- **Transactions across several records:** e.g. "confirm mapping" creates many facts and a mapping version atomically.
- **Audit and reporting queries:** "all exports containing overridden numbers last month".

### 5.2 Comparison

| Criterion | **PostgreSQL** | MongoDB |
|---|---|---|
| Relationships & integrity (C1) | **Foreign keys, constraints, cascades**: the traceability chain is enforced by the database | No foreign keys; integrity is the application's job |
| Flexible documents | **JSONB** with indexing (GIN), JSON path queries | Native and very flexible |
| Multi-record transactions | Mature, the default | Supported (replica sets) but used less and with caveats |
| Reporting / ad-hoc queries | SQL joins, window functions | Aggregation pipeline; joins (`$lookup`) are limited |
| Queue on the same DB | Yes (pg-boss, Graphile Worker) | Needs separate infrastructure |
| Row-level security (optional extra protection) | Built in | Not equivalent |
| Licence | **PostgreSQL Licence** (permissive) | Server: **SSPL** (not OSI-approved; restricts offering it as a service; fine for internal use or via Atlas) |
| Managed services in EU | Azure Database for PostgreSQL Flexible Server, AWS RDS/Aurora, Google Cloud SQL | MongoDB Atlas (EU regions); Azure Cosmos DB for MongoDB (API-compatible, not identical) |
| Team familiarity | Very common | Common in MERN teams (NCC) |
| Weak spots | Schema changes need migrations (a feature for traceability, but more upfront design) | Easy to start; integrity drift over time is a known risk |

### 5.3 Verdict
**PostgreSQL: RECOMMENDED.** The product's core promise (traceability) is a chain of references that must never break. PostgreSQL enforces that chain and still stores flexible JSON where we need it.
**MongoDB: REJECTED** for this product. It isn't a bad database, but its strengths (schema flexibility without relations) don't match our main risk.

**Version / hosting:** a current supported major version offered by the managed service (VERIFY), with point-in-time recovery backups, EU region, private networking and encryption at rest.

**What goes where:**
| Data | Store |
|---|---|
| Users, projects, files (metadata), mappings, facts, calculations, issues, decks, versions, bindings, audit, jobs | PostgreSQL (relational tables + JSONB columns) |
| Raw cell layer of large workbooks (can be 100k+ cells) | Object storage as compressed JSON (immutable, one per file version), with a summary in PostgreSQL |
| Original files, exported PPTX, rendered PDFs/thumbnails | Object storage |

---

## 6. AI

### 6.1 What the AI must do (from PRD §10)

| Task | Type of call | Output |
|---|---|---|
| Data understanding (mapping) | Single call; structure-only input | JSON matching the mapping schema (EXCEL_ANALYSIS §6.6) |
| Business insights | Single call per slide/section | Text with `{{fact:id}}` tokens (no numbers) |
| Chat-based editing | Single call (occasionally a short tool loop) | **Structured edit operations** (tool calls) |
| Clarifying questions / refusals for missing data | Part of the chat call | Text |

**None of these needs an autonomous "agent".** They are **single, well-specified calls with structured outputs**, which are cheaper, faster and easier to test. Agent frameworks are REJECTED for MVP.

### 6.2 LLM providers compared

| Provider / channel | Strengths for us | Concerns | Data residency / enterprise (VERIFY with contracts) | Verdict |
|---|---|---|---|---|
| **Anthropic Claude: Claude API (first-party)** | Strong instruction following; **structured outputs (JSON Schema) and strict tool use**; prompt caching; 1M-token context on current models | First-party `inference_geo` offers `global` (default) or `us`; **no EU-only option** in the current reference, so EU-only processing needs a cloud channel below | Commercial terms; zero-data-retention arrangements possible on eligible models | **RECOMMENDED candidate** |
| Claude via **Microsoft Foundry (Azure)** | Fits a Microsoft-centric IT estate (A-1); billed via Microsoft Marketplace at first-party rates; same Messages API surface | Some features only on "Hosted on Anthropic" deployments (not needed by us: files API, code execution); `inference_geo` not supported, so region comes from the deployment | Check EU deployment availability per model | **RECOMMENDED channel if W&H is on Azure (NCC)** |
| Claude via **Amazon Bedrock** / **Google Vertex AI** | Regional endpoints (EU regions or the `eu` multi-region on Vertex); existing cloud contracts | Partner pricing differs; some features differ by platform | Check model availability in EU regions | ALTERNATIVE channel (if W&H is on AWS/GCP) |
| **OpenAI via Azure OpenAI** | Mature structured outputs and function calling; EU Data Zone deployments; often already approved in Microsoft shops | — | Strong Azure enterprise controls | **ALTERNATIVE provider** (fallback adapter) |
| Google Gemini (Vertex AI) | Large context, competitive price | Less proven for our structured editing pattern (our assessment) | EU regions | ALTERNATIVE |
| Mistral (EU company) | EU-headquartered; EU hosting | Generally lower reliability on complex structured tasks (our assessment, to be measured) | EU | ALTERNATIVE if "EU vendor" is mandatory |
| Self-hosted open-weight models (vLLM + Llama/Qwen/Mistral) | Full data control, on-premises possible | GPU infrastructure and operations; lower quality on complex structured output; we'd own model ops | Full | REJECTED for MVP; revisit only if W&H forbids external AI |

**Recommendation:** design for **Claude as primary candidate**, accessed through whichever channel W&H IT approves (Microsoft Foundry if W&H is an Azure shop). Keep an **Azure OpenAI adapter** as a tested fallback. The **final provider decision is W&H IT's (NCC, Top-10 Q9).**

### 6.3 Model choice and cost (Claude, first-party list prices, cached reference 2026-11-03, VERIFY)

| Model | ID | Context | Input $/1M tokens | Output $/1M tokens | Intended use |
|---|---|---|---|---|---|
| Claude Opus 5.5 | `claude-opus-5-5` | 1M | $4.00 | $20.00 | **Start here** for all three tasks |
| Claude Sonnet 5.5 | `claude-sonnet-5-5` | 1M | $2.00 | $10.00 | Candidate for insights and chat edits if evals show no quality loss |
| Claude Haiku 5.5 | `claude-haiku-5-5` | 1M | $0.10 | $0.50 (prompts ≤ 100K) | Candidate for simple classification (e.g. "is this label a unit?") |

Microsoft Foundry is billed at the same rates. Bedrock and Vertex have their own partner pricing.

**Principle:** start with the most capable model, build the **evaluation suite** (PRD AI-10), then move individual tasks to cheaper models **only where the measured quality is equal**. Lowering the model's "effort" setting is often the first and cheaper lever.

**Illustrative cost per deck** (assumptions, not measurements: mapping 15k input / 3k output tokens; 5 insight calls of 8k / 1.5k; 10 chat edits of 12k / 2k; on Opus 5.5, without caching, and excluding internal reasoning tokens, which are billed as output and can add a similar amount):
- Input ≈ 175k tokens × $4/1M ≈ **$0.70**; output ≈ 30.5k tokens × $20/1M ≈ **$0.61**
- ≈ **$1.3 per deck**, plausibly **$1–3** including reasoning tokens. Prompt caching reduces the input part.
- At 25 users × 10 decks/month ≈ **$250–750/month**. **To be measured in the POC.**

### 6.4 Structured outputs
- **What:** the API constrains the model's answer to a **JSON Schema** we provide (`output_config.format`), or validates tool arguments exactly (`strict: true` on a tool definition).
- **Why it matters:** mapping proposals and edit operations must be machine-checkable. With schema-constrained output the AI can't return malformed JSON or unexpected fields.
- **Design note:** on the current Opus 5.5 and Sonnet 5.5 models, **forcing a specific tool** (`tool_choice: any/tool`) is **not supported**. We use **structured outputs** for single-answer calls (mapping, insights), and `tool_choice: auto` + `strict: true` tools + clear instructions for chat edits.
- **Limitation:** a schema guarantees *shape*, not *truth*. Hence the semantic validation in §6.8.

### 6.5 Tool / function calling (chat editing)
- Each allowed edit is a **tool** with a strict schema, e.g. `update_text`, `add_slide`, `remove_slide`, `reorder_slides`, `set_chart_type`, `toggle_series`, `emphasise_metric`, `ask_clarifying_question`, `report_data_unavailable`.
- The model **proposes** tool calls. **Our code validates and applies them to a copy** of the slide model, the user sees the before/after, and the change is committed only on **Apply** (PRD FR-CHT-02/03).
- Tools that would break the rules (change a locked number, delete mandatory content) simply **don't exist**. The model can't call what isn't offered.

### 6.6 Prompt management
| Option | Verdict |
|---|---|
| **Prompts as versioned files in the repository** (one file per task, with an ID and version), reviewed like code; every AI call logs `prompt_id@version` + model ID | **RECOMMENDED** |
| Prompt changes **gated by the evaluation suite** (no prompt goes live if mapping accuracy, number fidelity or injection tests regress) | **RECOMMENDED** |
| **Langfuse** (MIT core, self-hostable in the EU) for tracing, prompt comparison and evaluation datasets | ALTERNATIVE / Should. Useful once volume grows; self-host to keep data in the EU |
| Hosted prompt-management SaaS | REJECTED for MVP (data leaves our boundary; another vendor to approve) |

### 6.7 Context management (what we send to the AI)
- **Never send whole workbooks.** Send a **structure digest**: sheet/region/header paths, labels, units, formats, cell addresses, data types (EXCEL_ANALYSIS §4). Values only when strictly needed.
- **Chat edits:** send the deck outline + the selected slides' model + a **fact catalogue** (fact IDs, labels, units, qualifiers, and values only if needed for wording) + the last few chat turns. Not the whole history forever.
- **Prompt caching:** put the stable parts (system instructions, tool definitions, glossary) first so they can be cached. This lowers cost and latency on repeated calls.
- **Large context windows (1M tokens) are not a reason to send more.** Smaller, focused inputs are cheaper, faster and more accurate.
- **Untrusted text:** spreadsheet text is wrapped and labelled as data (prompt-injection defence, PRD AI-04).

### 6.8 AI response validation (layered)

| Layer | Check | On failure |
|---|---|---|
| 1. Stop reason | The response finished normally (not truncated or refused) | Retry once; otherwise show "AI unavailable, edit manually" |
| 2. Schema | JSON matches the zod/JSON Schema exactly | Reject; retry with error feedback (max 1–2) |
| 3. References | Every cell address, fact ID, slide ID and layout ID exists | Reject the invalid part; retry |
| 4. Rules | No forbidden operations; no locked-number changes; no confidential facts | Reject |
| 5. Numbers | Text contains **no digits outside `{{fact:…}}` tokens** (after allowed exceptions such as slide numbers, as configured) | Reject; regenerate |
| 6. Human | User reviews and confirms (mapping) or accepts (insights, chat edits) | — |

### 6.9 SDK / framework

| Option | Licence | Verdict |
|---|---|---|
| **Official provider SDKs** (Anthropic TypeScript SDK; OpenAI SDK for the fallback) behind **our own thin `AiGateway` interface** (3–4 methods: `proposeMapping`, `draftInsights`, `proposeEdits`) | MIT / Apache 2.0 | **RECOMMENDED.** Full access to provider features (structured outputs, strict tools, caching); minimal abstraction to maintain |
| Vercel AI SDK | Apache 2.0 | ALTERNATIVE: good multi-provider abstraction; provider-specific features can lag |
| LangChain / LangGraph | MIT | REJECTED: heavy abstraction and frequent API churn for what are a few well-defined calls |

---

## 7. Excel processing libraries

Requirements (EXCEL_ANALYSIS §3): formulas **and** cached values, cell types including errors, number formats, merged cells, comments, hidden rows/sheets, defined names, Excel Tables, data validation, chart references, streaming for large files, maintained, commercial-safe licence.

| Library | Lang | Licence | Formulas + cached values | Formats / styles | Comments, merges, names, tables | Charts | Maintenance | Verdict |
|---|---|---|---|---|---|---|---|---|
| **openpyxl** | Python | MIT | ✅ (two reads: formulas / cached values) | ✅ | ✅ | ❌ (read via XML, see lxml) | Active, mature | **RECOMMENDED** (validated in Phase 3) |
| **lxml** (direct OOXML parsing) | Python | BSD | ✅ incl. exact error type `t="e"`, `calcPr` | — | — | ✅ chart series references | Active | **RECOMMENDED** as a complement for parts openpyxl ignores |
| python-calamine | Python | MIT | Values only (fast, Rust-based) | ❌ | ❌ | ❌ | Active | ALTERNATIVE: fast pre-scan of large files |
| pandas | Python | BSD-3 | Values only (uses openpyxl/calamine) | ❌ | ❌ | ❌ | Active | REJECTED as the primary reader: loses cell addresses and metadata, which breaks traceability |
| xlrd | Python | BSD | `.xls` only | Partial | Partial | ❌ | Maintenance only | ALTERNATIVE for legacy `.xls` (if needed, NCC) |
| pyxlsb | Python | LGPL-3.0 (VERIFY) | `.xlsb` values | ❌ | ❌ | ❌ | Low activity | ALTERNATIVE only if `.xlsb` is required; we recommend "Save as .xlsx" |
| `formulas` / `pycel` (formula evaluators) | Python | EUPL / GPL (VERIFY) | Re-calculate formulas | — | — | — | Moderate | Future "stale value" checks only (PRD: no recalculation in MVP); licence review needed |
| **SheetJS Community Edition** (`xlsx`) | JS | Apache 2.0 | ✅ | Number formats yes; **styles only in the commercial Pro edition** | Partial | ❌ | **Stopped publishing to npm**: the npm registry version (0.18.5) carries a known vulnerability (CVE-2023-30533), and fixed versions come only from SheetJS's own CDN | REJECTED (supply-chain and style limitations) |
| **ExcelJS** | JS | MIT | ✅ | ✅ | ✅ | ❌ | **Upstream inactive** (last npm release 4.4.0; Snyk rates maintenance inactive); a community fork (`@protobi/exceljs`) has 2026 releases | REJECTED as the core dependency (maintenance risk) |
| Apache POI | Java | Apache 2.0 | ✅ | ✅ | ✅ | Partial | Active | REJECTED: would add a JVM for no gain over openpyxl |
| Open XML SDK / ClosedXML | .NET | MIT | ✅ | ✅ | ✅ | Partial | Active | REJECTED: would add .NET |
| Aspose.Cells | many | **Commercial** | ✅ + recalculation engine | ✅ | ✅ | ✅ + rendering | Active | ALTERNATIVE only if recalculation or rendering becomes a must; licence cost |

**Verdict:** **openpyxl + lxml** in the Python document engine. This is the combination already proven on the synthetic workbook in Phase 3. It must be **re-validated on real W&H files** (EXCEL_ANALYSIS L-7).

---

## 8. PowerPoint generation

### 8.1 Requirements
1. Generate PPTX **using W&H's own template** (master, layouts, fonts, colours).
2. **Editable** text, tables and **native charts** (with embedded data, "Edit Data" works in PowerPoint).
3. **Modify existing presentations** (at least the template; possibly user decks later).
4. **Render previews** (thumbnails / high-fidelity view).
5. **Update individual slides** without breaking the rest.

### 8.2 Libraries compared

| Library / approach | Lang | Licence | 1 Uses W&H template | 2 Native editable charts | 3 Modify existing PPTX | 4 Render preview | 5 Single-slide updates | Notes | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| **python-pptx** | Python | MIT | ✅ opens .pptx/.potx and uses its layouts and placeholders | ✅ bar/column/line/pie/scatter/area etc. with embedded workbook | ✅ | ❌ | ✅ (we regenerate from the model) | Mature (1.x). No combo/waterfall charts out of the box; no built-in "copy slide" (doable via XML) | **RECOMMENDED** |
| PptxGenJS | JS | MIT | ❌ **can't load an existing template**; masters must be re-created in code | ✅ | ❌ | ❌ | ✅ (regenerate) | Good for from-scratch decks; brand fidelity risk for W&H | REJECTED (C2) |
| docxtemplater + PPTX module | JS | Core MIT; **PPTX module commercial** | ✅ (template with tags) | Limited (chart module commercial) | Tag replacement only | ❌ | Partial | Template-filling model doesn't fit dynamic slide composition | REJECTED |
| Carbone | JS | Source-available licence (VERIFY) | ✅ (template) | Limited | Tag replacement | Via LibreOffice | Partial | Licence terms for SaaS use need review | REJECTED |
| Aspose.Slides | .NET/Java/Python/Node-via-Java | **Commercial** (per developer + deployment) | ✅ | ✅ incl. advanced chart types | ✅ | ✅ **high-fidelity PNG/SVG/PDF** | ✅ | Most complete; adds cost and a heavyweight dependency | **ALTERNATIVE**: the upgrade path if fidelity or chart needs exceed python-pptx + LibreOffice |
| Open XML SDK | .NET | MIT | ✅ | ✅ (verbose, low level) | ✅ | ❌ | ✅ | Powerful but very low-level; adds .NET | REJECTED |
| Apache POI (XSLF) | Java | Apache 2.0 | ✅ | Partial | ✅ | Basic | ✅ | Adds JVM; weaker chart support | REJECTED |
| Microsoft Graph / Office.js | — | — | — | — | Office.js only inside PowerPoint (add-in) | Graph can convert files to PDF | — | No server-side PowerPoint editing API | REJECTED for generation (PDF conversion is a possible renderer, §8.4) |
| AI-generated PPTX (LLM writes the file, e.g. with code execution) | — | — | Unreliable | Unreliable | — | — | — | Breaks determinism and traceability | REJECTED (C1) |

### 8.3 Recommended approach: "slide model first"

```
Fact store ──► Slide model (JSON, in PostgreSQL) ──► python-pptx + W&H template ──► .pptx
                   ▲          │                                                       │
     editor / AI edits        └──► React preview (fast, interactive)                  └──► LibreOffice ──► PDF (high-fidelity preview)
```

1. **The slide model is the source of truth:** a list of slides, each referencing a **template layout** and filling its placeholders with text (containing fact tokens), tables or charts (bound to facts).
2. **Template onboarding:** the document engine reads W&H's template once and extracts the layouts, placeholder names, positions and theme colours. The React preview uses that geometry. A **template linter** checks that the template has the layouts and placeholders our storylines need (PRD FR-TPL-01).
3. **Export:** python-pptx opens the template, adds slides from the named layouts, fills placeholders, inserts native tables and charts (data embedded), writes speaker notes with sources, and removes unused template slides. **Same model in = same file out (deterministic).**
4. **Individual slide updates:** edits change one slide in the model. Slides are stored **per slide with a content hash**, so a version is a list of slide hashes. This gives cheap versions, exact "which slides changed" (PRD FR-VER-05) and per-slide re-rendering.
5. **Modifying existing (user-uploaded) presentations** is **not in MVP scope** (PRD §15). python-pptx can do it if needed later.
6. **Post-export verification:** python-pptx re-reads the exported file and every number is checked against the bindings (PRD FR-EXP-05).

### 8.4 Preview rendering options

| Option | Fidelity | Licence / cost | Ops | Verdict |
|---|---|---|---|---|
| **React rendering of the slide model** (interactive) | High, not pixel-perfect | Free | None extra | **RECOMMENDED** for editing |
| **LibreOffice headless** wrapped by **Gotenberg** (PPTX → PDF), displayed with **pdf.js** (thumbnails rendered from the PDF) | Good; differences in fonts, some chart styling and effects | LibreOffice MPL-2.0; Gotenberg MIT; pdf.js Apache 2.0 | One container | **RECOMMENDED** for the "PowerPoint view" and visual regression tests |
| Aspose.Slides rendering | Very high | Commercial | Library | ALTERNATIVE if LibreOffice fidelity is not good enough |
| Microsoft Graph conversion (upload to OneDrive/SharePoint, download as PDF) | Highest (Microsoft's own engine) | Included in M365 | Requires a W&H M365 integration and storing files in M365 | ALTERNATIVE (NCC; only if W&H wants M365 integration) |

**Fonts:** W&H's corporate fonts must be installed in the renderer container, and their licence must allow server use (**NCC**: ask W&H Marketing). Otherwise previews substitute fonts.

---

## 9. Storage

### 9.1 What we store

| Item | Size | Mutability | Retention (NCC) |
|---|---|---|---|
| Original uploaded workbooks | ≤ 25 MB each | **Immutable** (never overwritten) | Per W&H policy |
| Raw cell layer (compressed JSON) | Small–medium | Immutable per file version | Same as the workbook |
| Deck versions (slide model) | KBs per slide | Immutable snapshots (new version = new record) | Per policy |
| Exported PPTX files | 1–20 MB | Immutable; exported versions protected (PRD FR-VER-07) | Per policy |
| Rendered previews (PDF/PNG) | Small | **Disposable cache** (can be regenerated) | Short (e.g. days) |

### 9.2 Options

| Option | Licence | Pros | Cons | Verdict |
|---|---|---|---|---|
| **Azure Blob Storage** | Managed service | Versioning, **immutability (WORM) policies**, soft delete, lifecycle rules, encryption with customer-managed keys, private endpoints, EU regions, **Defender malware scanning**; fits A-1 | Not S3-API compatible (our storage interface hides this) | **RECOMMENDED if W&H is on Azure (NCC)** |
| Amazon S3 | Managed service | The same capabilities (Object Lock, versioning, KMS) | — | **RECOMMENDED if W&H is on AWS** |
| Google Cloud Storage | Managed service | The same capabilities | — | ALTERNATIVE |
| MinIO (self-hosted) | **AGPL-3.0**; community edition in **maintenance mode since Dec 2025** (source-only, no new features; reports of archival in 2026) | S3-compatible | Licence and maintenance risk | REJECTED |
| SeaweedFS / Ceph / Garage (self-hosted) | Apache 2.0 / LGPL / AGPL | On-premises option | We would operate a storage cluster | ALTERNATIVE only if on-premises is mandatory (NCC) |
| Database BLOBs | — | One system | Bloats the DB and backups; poor for large files | REJECTED |
| Local disk | — | Simple | Not durable, not scalable | REJECTED |

**Design:**
- A small **`StorageService` interface** (put / get / signed URL / delete) with an Azure Blob implementation (or S3). This keeps cloud portability.
- Separate containers: `originals` (immutability policy), `derived` (raw cell layers), `exports` (immutability for exported versions), `previews` (lifecycle auto-delete).
- Local development: **Azurite** (Microsoft's Blob emulator, MIT).

---

## 10. Background processing

### 10.1 Jobs we need

| Job | Typical duration | Runs in | Retry? |
|---|---|---|---|
| Malware scan → parse workbook (raw cells, structure) | seconds–1 min | Worker → document engine | Yes (idempotent) |
| AI mapping proposal | 10–60 s | Worker → AI gateway | Yes, limited |
| Validation rules | seconds | Worker | Yes |
| Generate deck (compose + AI insights) | ≤ 2 min | Worker → AI + document engine | Yes, all-or-nothing (PRD FR-GEN-10) |
| AI chat edit proposal | ≤ 20 s | Worker → AI gateway | Limited |
| Export PPTX + post-export verification | seconds | Worker → document engine | Yes |
| Render preview (PDF/thumbnails) | seconds–1 min | Worker → renderer | Yes |
| Retention / clean-up | scheduled | Worker | Yes |

### 10.2 Options

| Option | Licence | Infrastructure | Pros | Cons | Verdict |
|---|---|---|---|---|---|
| **pg-boss** | MIT | **PostgreSQL (already there)** | No extra service; jobs can be created **in the same transaction** as the data change (no lost or phantom jobs); retries, delays, scheduling, priorities | Lower throughput than Redis queues (thousands of jobs/s is far beyond our need); fewer dashboards | **RECOMMENDED** for MVP and well beyond |
| Graphile Worker | MIT | PostgreSQL | Very fast Postgres queue, good DX | Smaller ecosystem in NestJS | ALTERNATIVE |
| BullMQ | MIT | **Redis** (Redis 8 is tri-licensed RSALv2 / SSPLv1 / AGPLv3, or use the BSD-licensed fork **Valkey**, or a managed Redis service) | Very fast; rich features (flows, rate limits); Bull Board UI | Extra infrastructure; jobs not transactional with DB writes; licence nuance if self-hosting Redis | ALTERNATIVE (if throughput or advanced flows are ever needed) |
| Cloud queues (Azure Service Bus, AWS SQS) | Managed | Cloud | Highly reliable, managed | Cloud lock-in; local development needs emulators; still need job state in our DB | ALTERNATIVE at large scale |
| Temporal | MIT | Temporal cluster (or Temporal Cloud) | Durable multi-step workflows | Heavy to operate; overkill for our job shapes | REJECTED for MVP |
| RabbitMQ | MPL-2.0 | Broker | Mature messaging | Another system to operate; no job semantics out of the box | REJECTED |
| Celery / RQ (Python) | BSD | Redis/RabbitMQ | Standard in Python | Only fits Option C (all-Python) | ALTERNATIVE under Option C |

**Design rules:** every job is **idempotent** (safe to run twice), has a **timeout**, a **bounded retry policy**, writes **progress** that the API streams to the browser via SSE, and leaves no half-finished results (results are committed in one transaction at the end).

---

## 11. Cross-cutting choices

| Area | Recommendation | Licence / type | Alternatives / notes |
|---|---|---|---|
| Hosting | **Containers** on a managed container platform; default assumption **Azure Container Apps** (scales to zero for POC) | Managed | AWS ECS/Fargate; Kubernetes (AKS/EKS) only when scale or W&H IT standards require it (NCC) |
| Infrastructure as code | **Terraform** | BSL-1.1 (free for our use; VERIFY) | **OpenTofu** (MPL-2.0, open fork); Bicep (Azure-only) |
| CI/CD | GitHub Actions or Azure DevOps (whichever W&H/Antino uses, NCC) | — | — |
| Monorepo | **pnpm workspaces + Turborepo** (TS); `uv` workspace for Python | MIT | Nx (MIT) |
| Secrets | Cloud key vault (e.g. Azure Key Vault) + managed identities | Managed | No secrets in code or environment files |
| Observability | **OpenTelemetry** for traces/metrics/logs → cloud monitoring (e.g. Azure Monitor / Application Insights); AI call logging with prompt version, model, tokens, cost | Apache 2.0 | Grafana stack (AGPL for self-host components; VERIFY) |
| Error tracking | Sentry (SaaS, EU region) | Commercial SaaS | Application Insights only |
| Testing | **Vitest** (unit), **Playwright** (end-to-end), **pytest** (document engine), **AI evaluation suite** (mapping accuracy, number fidelity, injection, edit success), golden-file tests for PPTX output | MIT / Apache 2.0 | — |
| Code quality | ESLint + Prettier (TS); ruff + mypy (Python); dependency scanning (e.g. GitHub Dependabot / `npm audit` / `pip-audit`) | MIT/Apache | — |
| Malware scanning | Cloud-native (Microsoft Defender for Storage) | Managed (cost per GB scanned) | ClamAV container (GPL-2.0, separate service) |

---

## 12. Licensing summary

| Category | Components | Risk |
|---|---|---|
| Permissive (MIT / Apache 2.0 / BSD / PostgreSQL / PSF) | React, Vite, TypeScript, TanStack, Zustand, Immer, TipTap core, dnd-kit, ECharts, shadcn/ui, Radix, NestJS, Fastify, Prisma, zod, jose, MSAL, CASL, FastAPI, Pydantic, openpyxl, lxml, python-pptx, pdf.js, Gotenberg, pg-boss, PostgreSQL, Azurite, OpenTelemetry, Vitest, Playwright, Anthropic/OpenAI SDKs | ✅ Low |
| Weak copyleft, used unmodified as a separate service | LibreOffice (MPL-2.0) | ✅ Low (keep unmodified; separate container) |
| Strong copyleft, only as a separate process | ClamAV (GPL-2.0), *if chosen* | ⚠️ Low–medium: legal confirmation |
| Source-available / restricted | Terraform (BSL-1.1); Redis 8 (RSAL/SSPL/AGPL) *if chosen*; MongoDB server (SSPL) *not chosen* | ⚠️ Use OpenTofu / Valkey if Legal prefers OSI licences |
| Commercial: **deliberately avoided** | Handsontable, AG Grid Enterprise, MUI X Pro, TipTap Pro, SheetJS Pro, Highcharts, docxtemplater PPTX module | ✅ Not used |
| Commercial: **possible upgrade** | Aspose.Slides / Aspose.Cells (rendering fidelity, advanced charts, recalculation) | 💰 Only if needed; decision later |
| Services under contract | AI provider, cloud provider, error tracking | 📄 Procurement / DPA (GDPR data processing agreements) |
| **Fonts** | W&H corporate fonts on render servers | ⚠️ **NCC**: font licence must allow server use |

---

## 13. Scalability and production readiness

| Concern | How the stack handles it |
|---|---|
| More users | Static SPA on CDN; stateless API and worker containers scale horizontally; PostgreSQL scales vertically far beyond our needs |
| Heavy documents | Parsing and PPTX writing run in workers and the document engine, never in the API process; streaming read mode for big workbooks |
| AI rate limits and cost | Queue-based calls with concurrency limits; per-user quotas (PRD NFR-15); prompt caching; model per task by measurement |
| AI provider outage | Retries → fallback adapter (Azure OpenAI) → manual workflow still works (PRD AI-09) |
| Data protection | EU region; encryption at rest and in transit; private networking; immutable originals; audit log; least-privilege identities |
| Upgrade path | Queue: pg-boss → BullMQ/Service Bus. Rendering: LibreOffice → Aspose. Hosting: Container Apps → Kubernetes. Each is behind an interface, so none needs a rewrite. |
| Operability | One database, one storage account, four containers (API, worker, document engine, renderer) + static frontend |

---

## 14. Final recommended stack

| Layer | Final recommendation |
|---|---|
| Frontend | React + TypeScript (strict) + Vite SPA · React Router · TanStack Query · Zustand + Immer · react-hook-form + zod · shadcn/ui (Radix + Tailwind) · TipTap core · dnd-kit · Apache ECharts · TanStack Virtual (Excel grid) · react-dropzone · pdf.js · MSAL React |
| API | Node.js Active LTS + NestJS (Fastify adapter) + TypeScript · REST + OpenAPI 3.1 + SSE · Prisma · zod → JSON Schema · jose (JWT) · CASL |
| Workers | Node.js + NestJS worker app consuming **pg-boss** queues |
| Document engine | Python + FastAPI + Pydantic · **openpyxl + lxml** (Excel) · **python-pptx** (PowerPoint) · uv / ruff / mypy / pytest |
| Renderer | Gotenberg (LibreOffice headless) → PDF → pdf.js thumbnails/preview |
| Database | PostgreSQL (managed, EU region, PITR backups) |
| Storage | Cloud object storage (Azure Blob by default assumption; S3 if AWS) behind a `StorageService` interface · Azurite locally |
| AI | `AiGateway` interface · **Claude** as primary candidate via the W&H-approved channel (Claude API / Microsoft Foundry / Bedrock / Vertex) · start on `claude-opus-5-5`, tune per task to `claude-sonnet-5-5` / `claude-haiku-5-5` by evaluation · structured outputs + strict tools · Azure OpenAI fallback adapter · prompts versioned in repo · evaluation suite gates changes |
| Auth | Microsoft Entra ID (OIDC) · app roles + project-level permissions |
| Platform | Containers on Azure Container Apps (assumption) · Terraform/OpenTofu · OpenTelemetry → Azure Monitor · Key Vault · Defender for Storage malware scanning |
| Testing | Vitest · Playwright · pytest · AI eval suite · PPTX golden-file + number-verification tests |

### Why this combination (in short)
- **Accuracy and traceability** come from PostgreSQL integrity, the four-layer data model, a slide model with fact tokens, structured AI outputs and post-export verification. Each layer is built for C1.
- **The W&H look** comes from python-pptx filling W&H's real template with native, editable charts. That rules out the JS-only route.
- **Enterprise readiness** comes from Entra SSO, RBAC, audit, EU hosting, immutable storage and a swappable AI provider.
- **Low operational burden:** few services, a queue inside PostgreSQL, managed cloud services and no commercial licences in the MVP.

---

## 15. Decisions needed from you

| # | Decision | Recommendation |
|---|---|---|
| TS-1 | Backend language strategy: **B (TS API + Python document engine)** vs **C (all-Python backend)** | B, unless the team is stronger in Python |
| TS-2 | PostgreSQL over MongoDB | PostgreSQL |
| TS-3 | Editor on our own slide model (not an embedded office editor) | Yes |
| TS-4 | python-pptx + LibreOffice rendering now, Aspose as a later paid upgrade only if needed | Yes |
| TS-5 | pg-boss (no Redis) for MVP | Yes |
| TS-6 | Claude as primary AI candidate with an Azure OpenAI fallback, final choice by W&H IT | Yes |
| TS-7 | Default cloud assumption Azure (portable design) | Yes, pending W&H confirmation |

## 16. Questions for W&H (technology-related)

1. Which cloud(s) does W&H use (Azure / AWS / GCP / on-premises), and are there mandated platforms or regions?
2. Which AI services are approved (Azure OpenAI, Claude via Microsoft Foundry / Bedrock / Vertex, others)? Is EU-only processing required? Zero data retention?
3. Is Entra ID the identity provider? Can we register an application and define app roles?
4. Are there standard tools we must use (CI/CD, monitoring, secret management, container platform)?
5. Is a commercial component acceptable if it clearly improves quality (e.g. Aspose for rendering)?
6. Can W&H corporate fonts be installed on servers (licence)?
7. Do W&H's security policies require on-premises hosting or a specific penetration-test process?
8. What are the preferred skills of the developers who will maintain the system long-term (TypeScript vs Python)?

---

## Sources (checked 2026-11-25)
- Claude models, pricing, structured outputs, platform availability: Anthropic Claude API reference (bundled skill reference, cached 2026-11-03). Re-check on the official pricing and platform pages at setup time.
- MinIO status: [InfoQ: MinIO S3 API alternatives (Dec 2025)](https://www.infoq.com/news/2025/12/minio-s3-api-alternatives) · [Blocks & Files: MinIO removes management features from community edition](https://blocksandfiles.com/2025/06/19/minio-removes-management-features-from-basic-community-edition-object-storage-code/) · [It's FOSS: MinIO moves away from open source](https://itsfoss.com/news/minio-moves-away-from-open-source/) · [MinIO blog: AGPLv3 licensing](https://www.min.io/blog/from-open-source-to-free-and-open-source-minio-is-now-fully-licensed-under-gnu-agplv3)
- ExcelJS maintenance: [npm: exceljs](https://www.npmjs.com/exceljs) · [Snyk Advisor: exceljs](https://snyk.io/advisor/npm-package/exceljs) · [pkgstats: @protobi/exceljs fork](https://www.pkgstats.com/pkg:@protobi/exceljs)
- SheetJS distribution / CVE: [Snyk: xlsx vulnerabilities](https://security.snyk.io/package/npm/xlsx) · [SheetJS issue #2961 (CVE-2023-30533, npm publishing)](https://git.sheetjs.com/sheetjs/sheetjs/issues/2961) · [SheetJS issue #3012](https://git.sheetjs.com/sheetjs/sheetjs/issues/3012)
- Phase 3 hands-on validation of openpyxl + XML parsing: [EXCEL_ANALYSIS.md](EXCEL_ANALYSIS.md)

## Change log
| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-11-25 | First evaluation; no packages installed |
