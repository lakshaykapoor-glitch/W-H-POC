# API_DOCUMENTATION.md — Phase 6: API Contracts

| Item | Value |
|---|---|
| Status | **Approved (2026-11-25)** |
| Date | 2026-11-25 |
| Phase | 6 — Database and API Design |
| API version | `v1`, base path `/api/v1` |
| Inputs | [ARCHITECTURE.md](ARCHITECTURE.md) (approved) · [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) · [PRD.md](PRD.md) |

All sample data in this document is **fictitious** and matches the synthetic test workbook (`test-data/synthetic/`).

---

## 1. Contract strategy: how frontend and backend work independently

```mermaid
flowchart LR
    z["packages/contracts<br/>(zod schemas: the single source)"] --> oas["OpenAPI 3.1 spec<br/>(generated, committed)"]
    z --> js["JSON Schema<br/>(generated)"]
    oas --> fe["Frontend: generated typed client<br/>+ TanStack Query hooks"]
    oas --> mock["Mock server (Prism)<br/>for frontend work before the backend exists"]
    oas --> be["Backend: request/response validation<br/>(NestJS zod pipes)"]
    oas --> ct["Contract tests in CI<br/>(responses validated against spec)"]
    js --> py["Doc Engine: Pydantic models"]
    js --> ai["AI structured outputs<br/>(mapping, operations)"]
```

| Rule | Detail |
|---|---|
| **Contract first** | A change to an endpoint starts as a change to `packages/contracts` (reviewed PR). The OpenAPI file is regenerated and committed; CI fails if it is out of date. |
| **This document** | The human-readable explanation of the contract. **The committed OpenAPI file is normative**; if they differ, the OpenAPI file wins and this document is corrected. |
| **Frontend independence** | The frontend uses the generated client and can run against the **Prism mock server** with the examples below before the backend exists. |
| **Backend independence** | Every response is validated against the spec in contract tests. Unknown fields are rejected on requests (`additionalProperties: false`). |
| **Compatibility** | Within `v1`, only **additive** changes are allowed (new optional fields, new endpoints, new enum values announced in advance). Clients must ignore unknown response fields. Breaking changes need `v2`. |

---

## 2. Conventions

### 2.1 Transport and headers
| Item | Convention |
|---|---|
| Protocol | HTTPS only (TLS 1.2+) |
| Auth header | `Authorization: Bearer <Entra access token>` (audience = platform API) |
| Content types | Requests: `application/json; charset=utf-8`, or `multipart/form-data` for uploads. Responses: `application/json`, `application/problem+json` (errors), `text/event-stream` (SSE). |
| Correlation | Optional request header `X-Request-Id`; always returned in the response header `X-Request-Id` |
| Idempotency | `Idempotency-Key: <uuid>` **required** on endpoints marked 🔁. The same key with the same body within 24 h returns the original response; the same key with a different body → `422 IDEMPOTENCY_KEY_REUSED`. |
| Concurrency | Deck changes carry `baseVersionId` in the body. Mutable resources (project, region, mapping) use `If-Match: "<revision>"`; a mismatch → `409 VERSION_CONFLICT` / `412`. Responses include `ETag: "<revision>"`. |
| Language | `Accept-Language` for **UI messages** (errors, hints). The deck's own `locale` controls **number formatting** in slides. |

### 2.2 Data formats
| Item | Format |
|---|---|
| IDs | Prefixed ULIDs (`prj_01JDX3K8Q2B7N4M5P6R7S8T9V0`); treat as opaque strings |
| Timestamps | ISO 8601 UTC, `2026-11-25T10:15:00Z` |
| **Business numbers** | **Decimal strings**, e.g. `"600"`, `"0.12"`, `"-0.583333333333333333"`. Never JSON numbers, to avoid float rounding. Each comes with a `rendered` display string where shown to users. |
| Counts, sizes, positions | JSON integers |
| Cell references | `"Sheet Name!D5"` and ranges `"A3:I13"` (A1 notation) |
| Enums | lowercase `snake_case` strings |
| Field naming | `camelCase` in the API (database uses `snake_case`; mapping in the repository layer) |

### 2.3 Pagination, filtering, sorting
- Cursor pagination: `?limit=25&cursor=<opaque>`. `limit` 1–100, default 25.
- Response envelope: `{ "items": [...], "nextCursor": "..." | null }`.
- Filters are explicit query parameters per endpoint (e.g. `?status=open&severity=warning`). Sorting is fixed per endpoint unless documented.

### 2.4 Asynchronous operations
Long work returns `202 Accepted` with a `job` object and a `Location` header to the job. The client then:
1. subscribes to `GET /jobs/{jobId}/events` (SSE), or
2. polls `GET /jobs/{jobId}` (fallback, at most every 2 s).

The result is referenced in the final job event (`payload`) and on the target resource.

### 2.5 Server-Sent Events format
```
id: 3
event: progress
data: {"jobId":"job_01JDX4A1…","stage":"extract","progress":40,"message":"Reading 6 sheets"}

id: 7
event: completed
data: {"jobId":"job_01JDX4A1…","status":"succeeded","payload":{"fileVersionId":"fv_01JDX3…"}}
```
Event types: `progress`, `completed`, `failed`, `heartbeat` (every 15 s). Reconnect with `Last-Event-ID` to replay missed events.

### 2.6 Rate limits
| Scope | Default (configurable) |
|---|---|
| General API per user | 300 requests / minute |
| AI-backed endpoints per user (mapping, deck generation, chat) | 30 / hour and a daily AI cost cap (PRD NFR-15) |
| Uploads per user | 60 / hour |

Exceeding a limit → `429 RATE_LIMITED` with a `Retry-After` header.

---

## 3. Shared schemas

### 3.1 `Problem` (all errors, RFC 9457)
```json
{
  "type": "https://errors.sales-insight.example/version-conflict",
  "title": "The deck has changed since you loaded it",
  "status": 409,
  "code": "VERSION_CONFLICT",
  "detail": "Your change was based on version 4, but the current version is 5.",
  "errorId": "err_01JDX5P0Z3QW8E2R4T6Y8U0I1O",
  "instance": "/api/v1/decks/dck_01JDX3T2…/changesets",
  "errors": [ { "path": "operations[0].elementId", "code": "UNKNOWN_ELEMENT", "message": "Element el_body2 does not exist on slide sld_01JDX3K8…" } ],
  "context": { "currentVersionId": "dv_01JDX5N9…", "currentVersionNo": 5 }
}
```
`errors[]` lists field-level problems; `context` carries machine-readable extras. No stack traces and no business values.

### 3.2 `Job`
```json
{
  "id": "job_01JDX4A1B2C3D4E5F6G7H8J9K0",
  "type": "ingest",
  "status": "running",
  "progress": 40,
  "stage": "extract",
  "target": { "kind": "file_version", "id": "fv_01JDX3Z9Y8X7W6V5T4S3R2Q1P0" },
  "error": null,
  "createdAt": "2026-11-25T10:15:01Z",
  "startedAt": "2026-11-25T10:15:02Z",
  "finishedAt": null
}
```
`type` ∈ `ingest`, `ai_mapping`, `deck_compose`, `ai_edit`, `export`, `preview`, `refresh`. `status` ∈ `queued`, `running`, `succeeded`, `failed`, `cancelled`.

### 3.3 `Value`, `Qualifier`, `SourceRef`
```json
{ "type": "number", "number": "600" }
{ "type": "range", "min": "1300", "max": "1650", "rawText": "1,300–1,650" }
{ "type": "text", "text": "Servo drive" }
{ "type": "missing", "reason": "empty_cell" }          // reason: empty_cell | marked_not_available | marked_not_applicable
{ "type": "error", "error": "#VALUE!" }

{ "kind": "maximum", "text": "max.", "sourceCell": "Machine Comparison!E5" }

{ "fileVersionId": "fv_01JDX3Z9…", "fileName": "SYNTHETIC_machine_comparison_v1.xlsx",
  "fileSha256": "95299db1cc7aa1f00aad9c9bccebcb1632f8ae18b334037fcd336711999dd8b5",
  "sheet": "Machine Comparison", "cell": "D5", "origin": "literal_value",
  "formula": null, "numberFormat": "#,##0", "excelDisplay": "600" }
```

### 3.4 `Fact`
```json
{
  "id": "fct_7Q2M9X4K1B8N3V6C5Z0L2P7R4T",
  "datasetVersionId": "dsv_01JDX4M2…",
  "factKey": "machine_a_offered:web_speed:maximum",
  "entity": { "id": "ent_01JDX4M3…", "key": "machine_a_offered", "label": "Machine A (offered)" },
  "metric": { "id": "met_01JDX4M4…", "key": "web_speed", "label": "Max. web speed", "unit": "m/min", "betterDirection": "higher" },
  "value": { "type": "number", "number": "600" },
  "unit": "m/min",
  "qualifier": { "kind": "maximum", "text": "max.", "sourceCell": "Machine Comparison!E5" },
  "rendered": "max. 600 m/min",
  "annotations": [ { "kind": "cell_comment", "text": "Mechanical maximum. Typical production speed approx. 480 m/min.", "containsOtherNumbers": ["480"] } ],
  "source": { "fileVersionId": "fv_01JDX3Z9…", "fileName": "SYNTHETIC_machine_comparison_v1.xlsx", "sheet": "Machine Comparison", "cell": "D5", "origin": "literal_value" },
  "status": "confirmed"
}
```
`rendered` uses the requesting deck's or project's locale.

### 3.5 `Issue`
```json
{
  "id": "iss_01JDX3ZB…",
  "ruleId": "V-F04",
  "severity": "warning",
  "location": { "sheet": "Value Calculation", "cell": "C8" },
  "related": [ "Machine Comparison!D10" ],
  "message": "This formula uses an empty cell (Machine Comparison!D10, note: 'to be provided'). Excel treated it as 0, so the result 0 kWh/yr is probably wrong.",
  "suggestedActions": [ "fix_in_excel_and_reupload", "exclude", "acknowledge" ],
  "status": "open",
  "decision": null
}
```

### 3.6 `SlideModel` and elements
```json
{
  "slideId": "sld_01JDX3K8Q2…",
  "revisionId": "rev_01JDX3M0A9…",
  "position": 1,
  "blueprint": "key_findings@1",
  "layoutKey": "wh_title_and_content",
  "contentHash": "3f1c…",
  "elements": [
    { "elementId": "el_title", "phKey": "title", "type": "text", "author": "system",
      "content": { "paragraphs": [ { "level": 0, "runs": [ { "text": "Key findings" } ] } ] } },
    { "elementId": "el_body", "phKey": "body", "type": "text", "author": "ai", "reviewStatus": "unreviewed",
      "content": { "paragraphs": [ { "level": 0, "runs": [
        { "text": "Changeover: " },
        { "token": { "factId": "fct_K3D8…" }, "rendered": "25 min" },
        { "text": " vs " },
        { "token": { "factId": "fct_P9H8…" }, "rendered": "60 min" },
        { "text": ", a difference of " },
        { "token": { "calculationId": "calc_01JDX4Q1…" }, "rendered": "−35 min (−58 %)" },
        { "text": "." } ] } ] } }
  ],
  "flags": [ { "code": "NOT_LIKE_FOR_LIKE", "elementId": "el_body", "message": "max. speed compared with a measured average" } ],
  "textFit": { "el_title": "fits", "el_body": "fits" }
}
```

| Element `type` | Content fields |
|---|---|
| `text` | `content.paragraphs[]` → `{ level: 0–4, runs[] }`; a run is `{ text, marks? }` or `{ token: { factId \| calculationId }, rendered, override? }`. `marks` ⊂ `bold`, `italic`, `emphasis` (theme colour). |
| `fact_table` | `rows[]` (`metricKey`), `columns[]` (`entityKey`, `role?`), `cells[]` (`row`, `col`, `token`, `rendered`), `options` (`highlight`: `none`\|`better_value`, `showDelta`: bool, `hiddenRows[]`, `hiddenColumns[]`) |
| `fact_chart` | `chartType` (`bar`\|`column`\|`clustered_column`\|`line`), `categories[]` (entity keys), `series[]` (`metricKey`, `points[]` with `token` + `rendered`), `options` (`hiddenSeries[]`, `dataLabels`: bool, `emphasis?`) |
| `notes` | `content` (same rich text as `text`) + generated `sources[]` |

### 3.7 `Operation` (single write path for all deck changes)
Discriminated union on `op`. Every operation names its targets by **ID**, never by position or visual coordinates.

| `op` | Fields | Allowed for |
|---|---|---|
| `replace_text` | `slideId`, `elementId`, `content` (rich text) | user, ai |
| `add_slide` | `blueprintId`, `position`, `params` (`entityKeys[]`, `metricKeys[]`) | user, ai |
| `remove_slide` | `slideId` | user, ai |
| `move_slide` | `slideId`, `toPosition` | user, ai |
| `duplicate_slide` | `slideId`, `toPosition` | user |
| `set_chart_type` | `slideId`, `elementId`, `chartType` | user, ai |
| `set_series_visibility` | `slideId`, `elementId`, `hiddenSeries[]` | user, ai |
| `set_table_layout` | `slideId`, `elementId`, `hiddenRows[]`, `hiddenColumns[]`, `rowOrder?[]` | user, ai |
| `set_emphasis` | `slideId`, `elementId`, `target` (`{factId}`\|`{metricKey}`\|`{entityKey}`), `style` (`theme_emphasis`\|`none`) | user, ai |
| `regenerate_insight` | `slideId`, `elementId`, `guidance?` | user, ai (result arrives as a proposal) |
| `replace_notes` | `slideId`, `content` | user, ai |
| `set_review_status` | `slideId`, `elementId`, `reviewStatus` (`reviewed`) | user |
| `override_value` | `slideId`, `elementId`, `locator`, `value` (decimal string), `reason` (10–500 chars) | **user only**, if permitted (NCC) |
| `refresh_slide` | `slideId`, `datasetVersionId` | user (via refresh endpoint) |

```json
{ "op": "replace_text", "slideId": "sld_01JDX3K8…", "elementId": "el_body",
  "content": { "paragraphs": [ { "level": 0, "runs": [ { "text": "Changeover: " }, { "token": { "factId": "fct_K3D8…" } }, { "text": " vs " }, { "token": { "factId": "fct_P9H8…" } } ] } ] } }
```
Clients may omit `rendered` on tokens in requests; the server fills it from `packages/format`.

### 3.8 `DeckVersionSummary`
```json
{ "id": "dv_01JDX5N9…", "versionNo": 5, "cause": "ai_edit",
  "causeRef": { "proposalId": "prp_01JDX5M2…" }, "changedSlideIds": ["sld_01JDX3K8…"],
  "name": null, "note": null, "exported": false,
  "createdBy": { "id": "usr_01JDX2…", "displayName": "Demo Sales Rep" }, "createdAt": "2026-11-25T11:02:10Z" }
```

---

## 4. Error catalogue

| HTTP | `code` | When |
|---|---|---|
| 400 | `MALFORMED_REQUEST` | Unparsable JSON, wrong content type |
| 401 | `UNAUTHENTICATED` | Missing, invalid or expired token |
| 403 | `FORBIDDEN` | Authenticated but lacking a platform role or project role for the action (only for resources the user can see) |
| 404 | `NOT_FOUND` | Resource doesn't exist **or** the user can't see it (prevents probing other projects) |
| 409 | `VERSION_CONFLICT` | `baseVersionId` / `If-Match` doesn't match the current state |
| 409 | `DUPLICATE_FILE` | Same SHA-256 already uploaded in this project (retry with `allowDuplicate=true`) |
| 409 | `INVALID_STATE` | Action not allowed in the resource's current state (e.g. confirming a mapping that is still `proposing`) |
| 412 | `PRECONDITION_FAILED` | `If-Match` revision outdated |
| 413 | `FILE_TOO_LARGE` | Upload exceeds the limit |
| 415 | `UNSUPPORTED_FILE_TYPE` | Not `.xlsx`/`.xlsm` |
| 422 | `VALIDATION_FAILED` | Body fails schema validation (`errors[]` lists fields) |
| 422 | `BLOCKING_ISSUES` | Open blocking issues prevent the action (list in `context.issueIds`) |
| 422 | `UNREVIEWED_ITEMS` | Low-confidence mapping items not reviewed |
| 422 | `MAPPING_NOT_CONFIRMED` | Generation requested on unconfirmed data |
| 422 | `OPERATION_INVALID` | One or more operations failed validation (`errors[]` per operation index and rule) |
| 422 | `CHECKLIST_INCOMPLETE` | Export requested with open checklist items not acknowledged |
| 422 | `IDEMPOTENCY_KEY_REUSED` | Same key, different body |
| 423 | `LOCKED` | Deck is being edited by someone else (`context.lockedBy`, `context.expiresAt`) |
| 428 | `PRECONDITION_REQUIRED` | Missing `Idempotency-Key`, `If-Match` or `baseVersionId` |
| 429 | `RATE_LIMITED` | Rate or AI cost limit reached (`Retry-After`) |
| 500 | `INTERNAL_ERROR` | Unexpected; quote `errorId` to support |
| 503 | `AI_UNAVAILABLE` | AI provider unavailable after retries; manual path still works |
| 503 | `SERVICE_UNAVAILABLE` | Dependency down (`Retry-After`) |

**Operation-level validation codes** (inside `errors[]` of `OPERATION_INVALID`): `UNKNOWN_SLIDE`, `UNKNOWN_ELEMENT`, `UNKNOWN_FACT`, `CONFIDENTIAL_FACT`, `UNSOURCED_NUMBER`, `QUALIFIER_DROPPED`, `MANDATORY_CONTENT`, `OUT_OF_SCOPE`, `OP_NOT_ALLOWED`, `CAPACITY_EXCEEDED`, `BLUEPRINT_NOT_ALLOWED`, `SERIES_EMPTY`, `OVERRIDE_NOT_PERMITTED`, `REASON_REQUIRED`, `BANNED_PHRASE`.

---

## 5. Authorization notation

- **Platform role:** `SalesRep`, `Reviewer` (NCC), `TemplateAdmin`, `SystemAdmin`. `Any` = any signed-in active user.
- **Project role:** `viewer+` (viewer, editor or owner), `editor+` (editor or owner), `owner`.
- Every project-scoped endpoint returns `404` (not 403) when the user isn't a project member.

---

## 6. Endpoints

### 6.1 Authentication

Sign-in happens in the browser against **Microsoft Entra ID** (OIDC Authorization Code + PKCE, via MSAL). The API never sees passwords and has no login/logout endpoints. "Logout" is an MSAL logout that clears tokens.

#### `GET /auth/config` (public)
| | |
|---|---|
| Purpose | Bootstrap values the SPA needs to start MSAL |
| Auth | None |
| Request | — |
| Response 200 | `{ "tenantId": "00000000-0000-0000-0000-000000000000", "clientId": "11111111-1111-1111-1111-111111111111", "apiScope": "api://sales-insight/user_impersonation", "authority": "https://login.microsoftonline.com/<tenantId>" }` |
| Validation | — |
| Errors | 503 |

#### `GET /me`
| | |
|---|---|
| Purpose | Current user, roles and capabilities; creates/updates the `app_user` row on first call |
| Auth | Any |
| Response 200 | see below |
| Errors | 401, 403 (`FORBIDDEN` if user is `disabled` or token tenant ≠ organisation) |

```json
{
  "id": "usr_01JDX2A0B1C2D3E4F5G6H7J8K9",
  "displayName": "Demo Sales Rep",
  "email": "sales.rep@example.com",
  "platformRoles": ["SalesRep"],
  "preferences": { "locale": "en-GB" },
  "capabilities": { "canCreateProject": true, "canOverrideValues": false, "canManageTemplates": false, "canAdminister": false },
  "limits": { "aiRequestsRemainingThisHour": 28 }
}
```

#### `PATCH /me/preferences`
| | |
|---|---|
| Request | `{ "locale": "de-DE" }` |
| Validation | `locale` ∈ configured locales (BCP 47) |
| Response 200 | updated `preferences` |
| Auth / Errors | Any / 401, 422 |

---

### 6.2 Projects and members

| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `POST /projects` 🔁 | `{ "name": "Demo Opportunity 001", "customerLabel": "Example Packaging GmbH", "description": null, "defaultLocale": "en-GB" }` | `201` `Project` (+ `ETag`) | `name` 1–200; `customerLabel` ≤ 200; `defaultLocale` BCP 47 | 401, 403, 422, 428 | SalesRep / Reviewer |
| `GET /projects?limit&cursor&q` | — | `200` `{ items: ProjectSummary[], nextCursor }` | `q` ≤ 100 chars | 401 | Any (own memberships only) |
| `GET /projects/{projectId}` | — | `200` `Project` incl. `myRole`, counts (files, decks), latest `datasetVersionId` | — | 401, 404 | viewer+ |
| `PATCH /projects/{projectId}` | `If-Match`; `{ "name"?, "customerLabel"?, "description"?, "defaultLocale"? }` | `200` `Project` | as POST; ≥ 1 field | 404, 409/412, 422 | owner |
| `DELETE /projects/{projectId}` | — | `202` `{ "purgeAfter": "2026-12-25T00:00:00Z" }` (soft delete) | — | 404 | owner |
| `GET /projects/{projectId}/members` | — | `200` `[ { user, role, addedAt } ]` | — | 404 | viewer+ |
| `PUT /projects/{projectId}/members/{userId}` | `{ "role": "editor" }` | `200` member | `role` ∈ editor, viewer (ownership transfer: `owner` moves the owner role) | 404, 422 | owner |
| `DELETE /projects/{projectId}/members/{userId}` | — | `204` | Can't remove the owner | 404, 409 | owner |

`Project` example:
```json
{ "id": "prj_01JDX3K8Q2B7N4M5P6R7S8T9V0", "name": "Demo Opportunity 001", "customerLabel": "Example Packaging GmbH",
  "description": null, "defaultLocale": "en-GB", "myRole": "owner", "revision": 1,
  "counts": { "files": 1, "decks": 1 }, "latestDatasetVersionId": "dsv_01JDX4M2…",
  "createdAt": "2026-11-25T10:10:00Z", "updatedAt": "2026-11-25T10:42:00Z" }
```

---

### 6.3 File uploads

#### `POST /projects/{projectId}/files` 🔁
| | |
|---|---|
| Purpose | Upload a new workbook, or a new version of an existing one. Starts the ingest job. |
| Auth | editor+ |
| Request | `multipart/form-data`: `file` (binary, required); `sourceFileId` (optional, for a new version); `allowDuplicate` (optional, `true`/`false`, default false) |
| Validation | Extension and magic bytes are `.xlsx`/`.xlsm` (ZIP + OOXML content types); size ≤ limit (25 MB default); filename ≤ 255 chars, sanitised; `sourceFileId` belongs to the project; SHA-256 duplicate check |
| Response 202 | `FileVersion` (status `uploaded`) + `job` (type `ingest`); header `Location: /api/v1/jobs/{jobId}` |
| Errors | 404, 409 `DUPLICATE_FILE` (`context.existingFileVersionId`), 413 `FILE_TOO_LARGE`, 415 `UNSUPPORTED_FILE_TYPE`, 422, 428, 429 |

```json
{
  "fileVersion": {
    "id": "fv_01JDX3Z9Y8X7W6V5T4S3R2Q1P0",
    "sourceFileId": "sfl_01JDX3Z8…",
    "versionNo": 1,
    "originalFilename": "SYNTHETIC_machine_comparison_v1.xlsx",
    "sizeBytes": 42886,
    "sha256": "95299db1cc7aa1f00aad9c9bccebcb1632f8ae18b334037fcd336711999dd8b5",
    "status": "uploaded",
    "uploadedBy": { "id": "usr_01JDX2…", "displayName": "Demo Sales Rep" },
    "createdAt": "2026-11-25T10:15:00Z"
  },
  "job": { "id": "job_01JDX4A1…", "type": "ingest", "status": "queued", "progress": 0 }
}
```

#### Other file endpoints
| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /projects/{projectId}/files` | — | `200` `[ SourceFile { id, displayName, versions: FileVersionSummary[] } ]` | — | 404 | viewer+ |
| `GET /file-versions/{fileVersionId}` | — | `200` `FileVersion` incl. `status`, `statusReason`, `flags`, `workbookSummary`, `issueCounts` | — | 404 | viewer+ |
| `GET /file-versions/{fileVersionId}/download-url` | — | `200` `{ "url": "https://…signed…", "expiresAt": "…" }` (≈ 5 min) | file not `rejected` | 404, 409 | viewer+ (audited) |

`FileVersion` after extraction (excerpt):
```json
{ "id": "fv_01JDX3Z9…", "status": "extracted", "engineVersion": "doc-engine@0.1.0",
  "flags": { "hasMacros": false, "hasExternalLinks": false, "hasPivots": false, "hasCharts": true, "calcMode": "auto", "dateSystem": 1900 },
  "workbookSummary": { "sheetCount": 6, "hiddenSheetCount": 1, "formulaCount": 27, "formulaErrorCount": 4, "mergedRangeCount": 12,
    "definedNames": { "Changeovers": "Assumptions!$B$5", "Hours": "Assumptions!$B$4" }, "tables": ["tblOptionen"], "charts": 1 },
  "issueCounts": { "blocking": 0, "warning": 6, "info": 2, "open": 8 } }
```

---

### 6.4 Excel processing and jobs

Processing starts automatically after upload: scan → extract → validate → AI mapping proposal.

| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /jobs/{jobId}` | — | `200` `Job` | — | 404 | viewer+ of the job's project (or requester) |
| `GET /jobs/{jobId}/events` | Header `Accept: text/event-stream`; optional `Last-Event-ID` | `200` SSE stream (§2.5); closes after `completed`/`failed` | — | 404 | same as above |
| `POST /jobs/{jobId}/cancel` | — | `202` `Job` (`cancelled` when the worker stops) | only `queued`/`running`; not for `export` in `verifying` | 404, 409 | requester or owner |
| `POST /file-versions/{fileVersionId}/reprocess` 🔁 | `{ "reason": "engine update" }` | `202` `{ job }` | file `extracted` or `failed`; creates new derived data (new regions/issues), never changes confirmed datasets | 404, 409, 428 | owner |

**Ingest job stages** (`stage` values): `scan` → `extract` → `normalise` → `validate` → `propose_mapping`. A completed event carries `{ "fileVersionId", "issueCounts", "mappingId" }`.

---

### 6.5 Data preview and validation

#### `GET /file-versions/{fileVersionId}/sheets`
| | |
|---|---|
| Auth | viewer+ |
| Response 200 | `[ { "id": "sh_…", "index": 1, "name": "Machine Comparison", "visibility": "visible", "usedRange": "A1:I15", "stats": { "cells": 70, "formulas": 0, "errors": 0, "mergedRanges": 11, "hiddenRows": [13] } } ]` |
| Errors | 404, 409 `INVALID_STATE` (not yet extracted) |

#### `GET /file-versions/{fileVersionId}/sheets/{sheetId}/cells?range=A1:I20`
| | |
|---|---|
| Purpose | Cell grid for the preview (read from the raw-cell layer) |
| Auth | viewer+ |
| Validation | `range` A1 notation, max 5,000 cells per request (page through larger sheets) |
| Response 200 | see below. Cells of hidden rows are included with `hidden: true`; confidential markers are shown (the user must see what is excluded). |
| Errors | 404, 409, 422 |

```json
{
  "sheet": "Machine Comparison", "range": "A3:I5",
  "merges": [ "A3:A4", "B3:B4", "C3:C4", "D3:E3", "F3:G3", "H3:I3", "A5:A7" ],
  "cells": [
    { "ref": "D3", "type": "text", "display": "Machine A (offered)" },
    { "ref": "D5", "type": "number", "value": "600", "display": "600", "numberFormat": "#,##0",
      "comment": "Mechanical maximum. Typical production speed approx. 480 m/min.", "issueIds": ["iss_01JDX3ZD…"] },
    { "ref": "H5", "type": "number", "value": "300", "display": "300", "issueIds": ["iss_01JDX3ZE…"] }
  ]
}
```

#### Regions
| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /file-versions/{fileVersionId}/regions` | — | `200` `Region[]` (`id`, `sheet`, `range`, `layout`, `structure`, `origin`, `confidence`, `selected`, `revision`) | — | 404 | viewer+ |
| `PATCH /regions/{regionId}` | `If-Match`; `{ "range"?: "A3:I12", "layout"?: "matrix_entities_in_columns", "selected"?: false, "headerRows"?: [3,4] }` | `200` `Region` (re-derived structure) + updated issues | range inside used range; no overlap; layout enum | 404, 409/412, 422 | editor+ |
| `POST /file-versions/{fileVersionId}/regions` | `{ "sheetId": "sh_…", "range": "A20:D30", "layout": "key_value" }` | `201` `Region` (`origin: user_created`) | as above | 404, 422 | editor+ |
| `DELETE /regions/{regionId}` | — | `204` | Only `user_created` regions; others are deselected | 404, 409 | editor+ |

Changing regions after a mapping exists marks the mapping `superseded`; a new proposal is needed.

#### Issues
| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /file-versions/{fileVersionId}/issues?status&severity&ruleId` | — | `200` `{ items: Issue[], counts }` | enums | 404 | viewer+ |
| `POST /issues/{issueId}/decision` | see below | `200` `Issue` | `action` allowed for the rule; `blocking` needs a resolving action; `note` ≤ 500 | 404, 409, 422 | editor+ |

```json
{ "action": "confirm_interpretation", "value": { "type": "number", "number": "60" }, "note": "Operator estimate, confirmed with customer" }
```
`action` ∈ `acknowledge`, `confirm_interpretation` (text-numbers, ambiguous separators), `choose_value` (conflicts: `{ "chosenRef": "Machine Comparison!D8" }`), `exclude` (exclude cell/row from mapping).

---

### 6.6 AI analysis (data understanding) and datasets

#### `POST /projects/{projectId}/mappings` 🔁
| | |
|---|---|
| Purpose | Request an AI mapping proposal for one or more extracted file versions (also triggered automatically after ingest) |
| Auth | editor+ (counts against AI limits) |
| Request | `{ "fileVersionIds": ["fv_01JDX3Z9…"], "regionIds": null }` (null = all selected regions) |
| Validation | 1–10 file versions, all `extracted`, all in this project; at least one selected region |
| Response 202 | `{ "mapping": { "id": "map_…", "status": "proposing" }, "job": { … "type": "ai_mapping" } }` |
| Errors | 404, 409 `INVALID_STATE`, 422, 428, 429, 503 `AI_UNAVAILABLE` (mapping becomes `manual_required`, not an error for the user flow) |

#### `GET /mappings/{mappingId}`
Returns the `MappingDocument`, which **contains labels and cell references only, no values**.
```json
{
  "id": "map_01JDX4K0…", "status": "proposed", "revision": 1,
  "proposedBy": { "type": "ai", "prompt": "mapping@1.0.0", "model": "claude-opus-5-5" },
  "document": {
    "entities": [
      { "key": "machine_a_offered", "label": "Machine A (offered)", "kind": "offered_machine", "sourceCell": "Machine Comparison!D3", "confidence": "high", "reviewed": false },
      { "key": "current_machine", "label": "Current machine (customer)", "kind": "customer_current_machine", "role": "baseline", "sourceCell": "Machine Comparison!H3", "confidence": "high", "reviewed": false }
    ],
    "metrics": [
      { "key": "web_speed", "label": "Max. web speed", "row": 5, "sheet": "Machine Comparison", "unit": "m/min", "unitCell": "Machine Comparison!C5", "betterDirection": "higher", "category": "Performance", "confidence": "high", "include": true, "reviewed": false },
      { "key": "internal_margin", "label": "Internal margin (do not show customer)", "row": 13, "sheet": "Machine Comparison", "sensitivity": "confidential_internal", "include": false, "confidence": "high", "reason": "Label says 'do not show customer' and row is hidden" }
    ],
    "qualifierSources": [ { "noteColumn": "E", "forValueColumn": "D" } ],
    "crossSheetLinks": [ { "sheet": "Optionen", "column": "A", "matches": { "Machine A": "machine_a_offered" }, "confidence": "medium" } ],
    "questions": [ { "id": "q1", "text": "Does footnote A15 apply to all values marked 'max.'?", "answer": null } ]
  },
  "preview": { "factCount": 24, "missingCount": 2, "errorCount": 0, "confidentialExcluded": 2 }
}
```
Auth: viewer+. Errors: 404.

#### `PATCH /mappings/{mappingId}`
| | |
|---|---|
| Purpose | User corrections (rename, reclassify, include/exclude, change units/direction, answer questions, mark reviewed) |
| Auth | editor+ |
| Request | `If-Match: "1"`; body = list of edits: `{ "edits": [ { "path": "/metrics/0/betterDirection", "value": "higher" }, { "path": "/entities/0/reviewed", "value": true }, { "path": "/questions/0/answer", "value": "yes" } ] }` (JSON-Pointer paths into `document`) |
| Validation | Paths must exist and be editable (no editing of `sourceCell`, `row`); keys unique and match `^[a-z0-9_]{1,64}$`; confidential metrics can't be set to `include: true` without `SystemAdmin` approval (NCC); mapping status `proposed` or `manual_required` |
| Response 200 | updated mapping (`revision` + 1) |
| Errors | 404, 409 `INVALID_STATE`, 412, 422 |

#### `POST /mappings/{mappingId}/confirm` 🔁
| | |
|---|---|
| Purpose | Freeze the mapping and create an immutable **dataset version** with facts |
| Auth | editor+ |
| Request | `If-Match: "<revision>"`; `{ }` |
| Validation | No open `blocking` issues on included file versions; all `warning` issues acknowledged or resolved; all `low`-confidence items `reviewed`; at least one entity and one metric included |
| Response 201 | `{ "datasetVersion": { "id": "dsv_…", "versionNo": 1, "summary": { "entities": 3, "metrics": 8, "facts": 24, "missing": 2, "errors": 0, "confidentialExcluded": 2 } }, "staleness": null }`. If a previous dataset exists: `staleness` = `{ "affectedDecks": [ { "deckId", "slideCount" } ] }` |
| Errors | 404, 409 `INVALID_STATE`, 412, 422 `BLOCKING_ISSUES` / `UNREVIEWED_ITEMS`, 428 |

#### Datasets and facts
| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /projects/{projectId}/dataset-versions` | — | `200` `[ { id, versionNo, summary, createdAt, createdBy } ]` | — | 404 | viewer+ |
| `GET /dataset-versions/{dsvId}/facts?entityKey&metricKey&limit&cursor` | — | `200` `{ items: Fact[], nextCursor }` (confidential facts **never** returned) | keys format | 404 | viewer+ |
| `GET /facts/{factId}` | — | `200` `Fact` + `lineage`: `{ formula, precedents: [ { ref, factId?, state } ] }` | — | 404 | viewer+ |
| `GET /dataset-versions/{dsvId}/diff?against={otherDsvId}` | — | `200` `{ added: [factKey], removed: [factKey], changed: [ { factKey, before: Value, after: Value, unitChanged, qualifierChanged } ] }` | same project | 404, 422 | viewer+ |

---

### 6.7 Templates and storylines (read for users, manage for admins)

| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /templates` | — | `200` active templates `[ { id, name, activeVersion: { id, versionLabel, slideSize, layouts: [ { layoutKey, name, placeholders: [ { phKey, type, geometry } ] } ] } } ]` | — | 401 | Any |
| `GET /templates/{templateId}/storylines` | — | `200` `[ { id, key, version, name, description, blueprints: [ { blueprintId, name, mandatory, fixedPosition } ] } ]` | — | 404 | Any |
| `POST /admin/templates` 🔁 | multipart: `file` (.pptx/.potx), `name`, `versionLabel` | `202` `{ templateVersion (status draft), job }` (profiling + lint) | size ≤ 50 MB; type check | 413, 415, 422 | TemplateAdmin |
| `GET /admin/template-versions/{id}` | — | `200` incl. `profile`, `lintReport` | — | 404 | TemplateAdmin |
| `POST /admin/template-versions/{id}/activate` | `{ }` | `200` | `lintReport.passed`; storylines still valid | 409, 422 | TemplateAdmin |
| `PUT /admin/storylines/{storylineId}` | `{ name, description, blueprints[] }` | `200` (new storyline version) | layouts/placeholders exist in active template | 422 | TemplateAdmin |
| `GET/POST/PATCH/DELETE /admin/glossary-terms[/{id}]` | `{ kind, term, canonical, language }` | `200/201/204` | uniqueness; enums | 409, 422 | TemplateAdmin |
| `GET/POST/PATCH/DELETE /admin/phrase-rules[/{id}]` | `{ pattern, matchType, action, reason }` | `200/201/204` | regex compiles, length ≤ 200 | 422 | TemplateAdmin |

---

### 6.8 Presentation generation

#### `POST /projects/{projectId}/decks` 🔁
| | |
|---|---|
| Purpose | Create a deck and compose version 1 from a confirmed dataset |
| Auth | editor+ (counts against AI limits) |
| Request | see below |
| Validation | `datasetVersionId` belongs to project; `storylineId` active for the template's active version; 2–N `entityKeys` exist (proposed max 4 per comparison slide; larger selections are split); `baselineEntityKey` ∈ `entityKeys`; 1–20 `metricKeys` exist and none confidential; `locale` supported; `language` = `en` (MVP); `name` 1–200 |
| Response 202 | `{ "deck": { "id", "status": "composing" }, "job": { "type": "deck_compose" } }` |
| Errors | 404, 422 `MAPPING_NOT_CONFIRMED` / `VALIDATION_FAILED`, 428, 429, 503 `AI_UNAVAILABLE` (the deck is still generated with placeholder text marked for manual writing; the job completes with warning `AI_TEXT_SKIPPED`) |

```json
{
  "name": "Machine comparison",
  "datasetVersionId": "dsv_01JDX4M2…",
  "templateVersionId": "tplv_01JDX1…",
  "storylineId": "sty_01JDX1…",
  "selection": {
    "entityKeys": ["machine_a_offered", "machine_b_offered", "current_machine"],
    "baselineEntityKey": "current_machine",
    "metricKeys": ["web_speed", "print_width", "colour_decks", "changeover_time", "startup_waste", "energy_consumption", "service_contract"]
  },
  "locale": "en-GB",
  "language": "en",
  "options": { "aiInsights": true }
}
```
Compose job stages: `calculate` → `build_elements` → `draft_insights` → `validate` → `text_fit` → `persist`. Completion payload: `{ "deckId", "deckVersionId", "versionNo": 1, "warnings": [] }`.

---

### 6.9 Presentation retrieval

| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /projects/{projectId}/decks` | — | `200` `[ DeckSummary { id, name, status, currentVersionNo, stale: bool, lastExportedAt, updatedAt } ]` | — | 404 | viewer+ |
| `GET /decks/{deckId}` | — | `200` `Deck`: settings, `currentVersion: DeckVersionSummary`, `lock`, `staleness: { stale, slideIds[] }` | — | 404 | viewer+ |
| `GET /deck-versions/{deckVersionId}` | `?include=slides` (default) | `200` `{ version: DeckVersionSummary, slides: SlideModel[] }` | — | 404 | viewer+ |
| `GET /deck-versions/{deckVersionId}/slides/{slideId}` | — | `200` `SlideModel` | slide in version | 404 | viewer+ |
| `GET /decks/{deckId}/layouts` | — | `200` layout geometry for the deck's template version (for the preview renderer) | — | 404 | viewer+ |

`GET /deck-versions/{id}` example (abridged):
```json
{
  "version": { "id": "dv_01JDX4V1…", "versionNo": 1, "cause": "generated", "datasetVersionId": "dsv_01JDX4M2…", "exported": false, "createdAt": "2026-11-25T10:42:30Z" },
  "slides": [
    { "slideId": "sld_01JDX4V2…", "position": 0, "blueprint": "title@1", "layoutKey": "wh_title", "elements": [ { "elementId": "el_title", "phKey": "title", "type": "text", "content": { "paragraphs": [ { "level": 0, "runs": [ { "text": "Machine A vs your current line" } ] } ] } } ] },
    { "slideId": "sld_01JDX4V4…", "position": 2, "blueprint": "comparison_table@1", "layoutKey": "wh_title_and_content",
      "elements": [ { "elementId": "el_table1", "phKey": "body", "type": "fact_table",
        "rows": [ { "metricKey": "web_speed" }, { "metricKey": "changeover_time" } ],
        "columns": [ { "entityKey": "machine_a_offered" }, { "entityKey": "machine_b_offered" }, { "entityKey": "current_machine", "role": "baseline" } ],
        "cells": [ { "row": 0, "col": 0, "token": { "factId": "fct_7Q2M…" }, "rendered": "max. 600 m/min" },
                   { "row": 0, "col": 2, "token": { "factId": "fct_R5T1…" }, "rendered": "300 m/min (measured avg)" } ],
        "options": { "highlight": "better_value", "showDelta": false, "hiddenRows": [], "hiddenColumns": [] } } ] }
  ]
}
```

---

### 6.10 Slide editing (manual changes)

#### `POST /decks/{deckId}/changesets` 🔁
| | |
|---|---|
| Purpose | Apply one or more operations as **one** new version (manual edits; also used by the client for redo) |
| Auth | editor+; caller must hold the edit lock (or no lock exists) |
| Request | see below |
| Validation | `baseVersionId` = current head; 1–50 operations; each operation valid against the schema **and** the domain validators (§3.7, §4 codes); `override_value` only if permitted and `reason` present; resulting deck still has all mandatory slides |
| Response 201 | `{ "version": DeckVersionSummary, "changedSlides": SlideModel[], "warnings": [ { "code": "TEXT_OVERFLOW", "slideId", "elementId", "detail": "overflow by 2 lines" } ] }` |
| Errors | 404, 409 `VERSION_CONFLICT` (`context.currentVersionId`), 422 `OPERATION_INVALID`, 423 `LOCKED`, 428 |

```json
{
  "baseVersionId": "dv_01JDX4V1…",
  "clientChangesetId": "c7f3c1d2-5a8e-4b8e-9d6f-1a2b3c4d5e6f",
  "operations": [
    { "op": "replace_text", "slideId": "sld_01JDX4V2…", "elementId": "el_title",
      "content": { "paragraphs": [ { "level": 0, "runs": [ { "text": "Machine A for Example Packaging" } ] } ] } }
  ]
}
```

Error example (number typed into text):
```json
{ "status": 422, "code": "OPERATION_INVALID", "title": "Some changes can't be applied",
  "errors": [ { "path": "operations[0].content.paragraphs[0].runs[1].text", "code": "UNSOURCED_NUMBER",
    "message": "“700 m/min” isn't linked to the data. Insert the value from the data panel, or use an override with a reason." } ] }
```

#### Undo, redo and locks
| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `POST /decks/{deckId}/undo` 🔁 | `{ "baseVersionId": "dv_…5" }` | `201` new version (`cause: undo`, `causeRef.undoneVersionId`) + `changedSlides` | head must equal base; head must not be `generated`; inverse ops validated; if the inverse conflicts with later edits → element restore from parent revision | 404, 409, 422, 423 | editor+ |
| `POST /decks/{deckId}/redo` 🔁 | `{ "baseVersionId": "dv_…6" }` | `201` new version (`cause: redo`) | head must be an `undo` version and no other change since | 404, 409, 422, 423 | editor+ |
| `POST /decks/{deckId}/lock` | `{ }` | `200` `{ "lockedBy": {…}, "expiresAt": "…" }` (acquire or heartbeat; TTL 2 min) | — | 404, 423 | editor+ |
| `DELETE /decks/{deckId}/lock` | — | `204` | holder only | 404 | editor+ |

#### Text fit check (live, optional)
| `POST /decks/{deckId}/text-fit` | `{ "slideId", "elementId", "content" }` | `200` `{ "result": "fits" \| "overflow", "overflowLines": 0 }` | content schema | 404, 422 | editor+ |
|---|---|---|---|---|---|

---

### 6.11 AI modification requests

#### `POST /decks/{deckId}/chat-messages` 🔁
| | |
|---|---|
| Purpose | Send an instruction; the worker prepares a **proposal** (never applied automatically) |
| Auth | editor+ (counts against AI limits) |
| Request | see below |
| Validation | `instruction` 1–2,000 chars; `baseVersionId` = head; `scope.slideIds` exist in the version (empty = whole deck as outline); at most one `pending` proposal per deck per user |
| Response 202 | `{ "message": ChatMessage, "proposal": { "id": "prp_…", "status": "pending" }, "job": { "type": "ai_edit" } }` |
| Errors | 404, 409 `VERSION_CONFLICT` / `INVALID_STATE` (pending proposal exists), 422, 428, 429, 503 `AI_UNAVAILABLE` |

```json
{ "instruction": "Make slide 2 more concise", "baseVersionId": "dv_01JDX4V1…", "scope": { "slideIds": ["sld_01JDX4V3…"] } }
```

#### `GET /proposals/{proposalId}`
Auth: viewer+. Errors: 404.

Ready proposal:
```json
{
  "id": "prp_01JDX5M2…", "status": "ready", "baseVersionId": "dv_01JDX4V1…",
  "explanation": "Shortened slide 2 from 4 bullets to 3. All numbers stay linked; the speed comparison keeps its 'not like-for-like' flag.",
  "operations": [ { "op": "replace_text", "slideId": "sld_01JDX4V3…", "elementId": "el_body", "content": { "paragraphs": [ "…" ] } } ],
  "diff": { "slides": [ { "slideId": "sld_01JDX4V3…", "beforeRevisionId": "rev_01JDX4V5…",
    "proposed": { "…": "SlideModel" },
    "elementChanges": [ { "elementId": "el_body", "change": "text_replaced", "beforeText": "Average job changeover on Machine A is 25 min (vendor estimate)…", "afterText": "Changeover: 25 min vs 60 min, a difference of −35 min (−58 %)." } ] } ] },
  "validation": { "attempts": 1, "errors": [] },
  "expiresAt": "2026-11-26T11:00:00Z"
}
```

Non-change outcomes are returned as an assistant `ChatMessage` with `kind` and the proposal status `failed`:
```json
{ "role": "assistant", "kind": "unavailable",
  "content": "Energy consumption for Machine A isn't in the uploaded file (Machine Comparison!D10 is empty, note 'to be provided'). I can add the slide for Machine B and the current machine only.",
  "proposalId": "prp_01JDX5Q7…" }
```
`kind` ∈ `proposal`, `clarification`, `unavailable`, `declined`, `error`.

#### Proposal actions
| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `POST /proposals/{proposalId}/apply` 🔁 | `{ "baseVersionId": "dv_…" }` (current head the user sees) | `201` `{ version: DeckVersionSummary (cause ai_edit), changedSlides }` | status `ready`, not expired; re-validated against head; if head ≠ proposal base but touched elements unchanged → automatic rebase; otherwise 409 | 404, 409 `VERSION_CONFLICT` / `INVALID_STATE`, 422, 423 | editor+ |
| `POST /proposals/{proposalId}/discard` | `{ }` | `200` proposal (`discarded`) | status `ready` or `failed` | 404, 409 | editor+ |
| `POST /proposals/{proposalId}/refine` 🔁 | `{ "instruction": "Keep the energy bullet" }` | `202` new message + new proposal (old → `superseded`) + job | as chat message | 404, 409, 422, 429 | editor+ |
| `GET /decks/{deckId}/chat-messages?limit&cursor` | — | `200` `{ items: ChatMessage[], nextCursor }` (oldest first) | — | 404 | viewer+ |

---

### 6.12 Data refresh (affected slides only)

| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /decks/{deckId}/staleness?datasetVersionId=` | — | `200` `{ "currentDatasetVersionId", "latestDatasetVersionId", "slides": [ { "slideId", "reasons": [ { "factKey": "machine_a_offered:energy_consumption", "change": "value_added" } ], "aiTextAffected": true } ] }` | dataset in project | 404 | viewer+ |
| `POST /decks/{deckId}/refresh` 🔁 | `{ "baseVersionId", "datasetVersionId", "slideIds": ["sld_…"], "aiText": "propose" \| "keep" }` | `202` `{ job (type refresh) }` → completes with a new version (`cause: refresh`) for tables/charts; AI text changes arrive as a **proposal** if `aiText = "propose"` | slides are stale; base = head | 404, 409, 422, 428 | editor+ |

---

### 6.13 Version management

| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /decks/{deckId}/versions?limit&cursor` | — | `200` `{ items: DeckVersionSummary[] (newest first), nextCursor }` | — | 404 | viewer+ |
| `PATCH /deck-versions/{deckVersionId}` | `{ "name": "Sent to customer 2026-12-03", "note": "Final" }` | `200` summary | `name` ≤ 120, `note` ≤ 1,000 | 404, 422 | editor+ |
| `POST /decks/{deckId}/restore` 🔁 | `{ "baseVersionId": "dv_…7", "fromVersionId": "dv_…3" }` | `201` new version (`cause: restore`, `causeRef.restoredFromVersionId`) | from-version in the same deck; base = head | 404, 409, 422, 423 | editor+ |
| `GET /deck-versions/{deckVersionId}/diff?against={otherVersionId}` | — | `200` `{ "added": [slideId], "removed": [slideId], "moved": [ { slideId, from, to } ], "changed": [ { slideId, elementIds[] } ] }` | same deck | 404, 422 | viewer+ |

---

### 6.14 Previews

| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `POST /deck-versions/{deckVersionId}/previews` | `{ "kind": "slide_png", "slideIds": ["sld_…"] }` or `{ "kind": "deck_pdf" }` | `200` if cached (`PreviewArtifact[]` with `status: ready`), else `202` with `job` | kind enum; slides in version | 404, 422 | viewer+ |
| `GET /previews/{previewId}` | — | `200` `{ id, kind, status, url (signed, 5 min) \| null }` | — | 404 | viewer+ |

---

### 6.15 PPTX export

#### `GET /deck-versions/{deckVersionId}/checklist`
| | |
|---|---|
| Purpose | Pre-export checklist (PRD FR-CHK-01) |
| Auth | viewer+ |
| Response 200 | see below |
| Errors | 404 |

```json
{
  "deckVersionId": "dv_01JDX5N9…",
  "items": [
    { "key": "all_numbers_sourced", "status": "ok", "detail": "30 of 30 values linked" },
    { "key": "no_confidential_data", "status": "ok", "detail": "Internal margin excluded" },
    { "key": "ai_text_reviewed", "status": "open", "requires": "resolve", "slideIds": ["sld_01JDX4V3…"], "detail": "1 element not reviewed" },
    { "key": "not_like_for_like", "status": "open", "requires": "acknowledge", "slideIds": ["sld_01JDX4V3…"], "detail": "max. speed vs measured average" },
    { "key": "manual_overrides", "status": "ok", "detail": "0 overrides" },
    { "key": "missing_values_shown", "status": "info", "detail": "2 values shown as n/a" },
    { "key": "stale_slides", "status": "ok", "detail": "Dataset is current" }
  ],
  "canExport": false
}
```
`requires` ∈ `resolve` (must be fixed, e.g. by marking text reviewed through a `set_review_status` operation) or `acknowledge` (can be acknowledged in the export request). Which items block vs need acknowledgement is configurable (PRD FR-CHK-02, NCC).

#### `POST /deck-versions/{deckVersionId}/exports` 🔁
| | |
|---|---|
| Purpose | Render, verify and store the PPTX |
| Auth | editor+ |
| Request | `{ "acknowledgements": [ { "key": "not_like_for_like", "note": "Explained verbally" } ], "options": { "speakerNotesSources": true, "sourcesAppendix": false } }` |
| Validation | Every `open` item with `requires: acknowledge` is acknowledged; no `open` item with `requires: resolve`; version belongs to deck; note ≤ 500 |
| Response 202 | `{ "export": { "id": "exp_…", "status": "queued" }, "job": { "type": "export" } }` |
| Errors | 404, 422 `CHECKLIST_INCOMPLETE` (`context.openItems`), 428, 429 |

Export job stages: `render` → `verify` → `store`. If verification finds any mismatch, the export **fails** (`failed`, `failureReason: "VERIFICATION_FAILED"`) and returns the report; no file is offered.

#### Export retrieval
| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /exports/{exportId}` | — | `200` see below | — | 404 | viewer+ |
| `GET /exports/{exportId}/download-url` | — | `200` `{ "url": "https://…signed…", "expiresAt": "…", "filename": "…pptx" }` | status `succeeded` | 404, 409 | viewer+ (audited) |
| `GET /decks/{deckId}/exports` | — | `200` `[ ExportSummary ]` newest first | — | 404 | viewer+ |

```json
{
  "id": "exp_01JDX6E0…", "deckVersionId": "dv_01JDX5N9…", "status": "succeeded",
  "filename": "Demo_Opportunity_001_Machine_comparison_v5_2026-11-25.pptx",
  "sizeBytes": 412887, "sha256": "c0ffee…",
  "verification": { "passed": true, "numbersChecked": 30, "mismatches": [], "unknownNumbers": [], "overrides": 0 },
  "options": { "speakerNotesSources": true, "sourcesAppendix": false },
  "requestedBy": { "id": "usr_01JDX2…", "displayName": "Demo Sales Rep" },
  "createdAt": "2026-11-25T11:20:00Z", "completedAt": "2026-11-25T11:20:06Z"
}
```

---

### 6.16 Audit, administration, health

| Method & URL | Request | Response | Validation | Errors | Auth |
|---|---|---|---|---|---|
| `GET /projects/{projectId}/audit-events?action&from&to&limit&cursor` | — | `200` `{ items: [ { id, actor, action, target, details, createdAt } ], nextCursor }` | ISO dates; range ≤ 1 year | 404 | owner |
| `GET /admin/audit-events?…` | — | as above, organisation-wide (no business values except override records) | — | 403 | SystemAdmin |
| `GET /admin/users?limit&cursor&q` | — | `200` users with roles and status | — | 403 | SystemAdmin |
| `PATCH /admin/users/{userId}` | `{ "status": "disabled" }` | `200` | enum | 403, 404, 422 | SystemAdmin |
| `GET /admin/settings` · `PATCH /admin/settings` | `OrganizationSettings` (partial) | `200` | schema; e.g. `overridesAllowed` bool, retention days ranges | 403, 422 | SystemAdmin |
| `GET /admin/usage?from&to&groupBy=day\|user\|task` | — | `200` AI calls, tokens, estimated cost, jobs, exports | — | 403 | SystemAdmin |
| `GET /health/live` · `GET /health/ready` | — | `200` `{ "status": "ok" }` / `503` with failing dependency names | — | 503 | None (internal network / probe) |

---

## 7. Internal API: Document Engine (service-to-service)

Not exposed publicly. Called only by the Worker over the internal network with a service token. Shapes come from the same JSON Schemas (Pydantic models generated from `packages/contracts`).

| Method & URL | Request | Response | Notes |
|---|---|---|---|
| `POST /v1/excel/extract` | `{ "blobKey", "fileVersionId", "limits": { "maxCells": 500000, "maxUncompressedBytes": 268435456 } }` | `{ "engineVersion", "flags", "workbookSummary", "sheets": [...], "regions": [...], "parseIssues": [...], "rawLayerKey", "digest" }` | Writes the raw layer to storage; deterministic |
| `POST /v1/templates/profile` | `{ "blobKey" }` | `{ "profile": TemplateProfile, "lintReport" }` | |
| `POST /v1/pptx/render` | `{ "templateBlobKey", "slides": SlideModel[], "options", "outputBlobKey" }` | `{ "sha256", "sizeBytes", "slideCount" }` | Writes pre-rendered strings only (AD-04) |
| `POST /v1/pptx/render-slide` | `{ "templateBlobKey", "slide": SlideModel, "outputBlobKey" }` | `{ "sha256" }` | For one-slide previews |
| `POST /v1/pptx/verify` | `{ "blobKey", "slides": SlideModel[] }` | `{ "passed", "numbersChecked", "mismatches": [ { slideId, elementId, expected, found } ], "unknownNumbers": [...] }` | |
| `POST /v1/text/fit` | `{ "templateProfileRef", "layoutKey", "phKey", "content" }` | `{ "result": "fits"\|"overflow", "overflowLines" }` | Real font metrics |

Errors use the same `Problem` format with codes `FILE_ENCRYPTED`, `FILE_CORRUPT`, `LIMIT_EXCEEDED`, `TEMPLATE_INVALID`, `SCHEMA_INVALID`.

---

## 8. Endpoint index (authorisation summary)

| Area | Endpoint | Auth |
|---|---|---|
| Auth | `GET /auth/config` | Public |
| | `GET /me`, `PATCH /me/preferences` | Any |
| Projects | `POST /projects` | SalesRep/Reviewer |
| | `GET /projects`, `GET /projects/{id}`, members list | viewer+ |
| | `PATCH/DELETE /projects/{id}`, member changes | owner |
| Files | `POST /projects/{id}/files` | editor+ |
| | file list / detail / download URL | viewer+ |
| Processing | `GET /jobs/{id}`, `/events` | viewer+ |
| | `POST /jobs/{id}/cancel` | requester/owner |
| | `POST /file-versions/{id}/reprocess` | owner |
| Preview & validation | sheets, cells, regions (GET), issues (GET) | viewer+ |
| | region changes, issue decisions | editor+ |
| AI analysis | `POST /projects/{id}/mappings`, `PATCH /mappings/{id}`, `POST /mappings/{id}/confirm` | editor+ |
| | `GET /mappings/{id}`, dataset/fact reads, diff | viewer+ |
| Templates | `GET /templates`, storylines | Any |
| | `/admin/templates…`, storylines, glossary, phrase rules | TemplateAdmin |
| Generation | `POST /projects/{id}/decks` | editor+ |
| Retrieval | decks, versions, slides, layouts | viewer+ |
| Editing | changesets, undo, redo, lock, text-fit | editor+ |
| AI modification | chat messages (POST), proposals apply/discard/refine | editor+ |
| | chat history, proposal read | viewer+ |
| Refresh | staleness (GET) | viewer+ |
| | refresh (POST) | editor+ |
| Versions | list, diff | viewer+ |
| | rename, restore | editor+ |
| Previews | request, read | viewer+ |
| Export | checklist, export read, download URL, list | viewer+ |
| | create export | editor+ |
| Audit | project audit | owner |
| Admin | users, settings, usage, org audit | SystemAdmin |

## Change log
| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-11-25 | First API contract based on approved ARCHITECTURE.md and DATABASE_SCHEMA.md v0.1 |
