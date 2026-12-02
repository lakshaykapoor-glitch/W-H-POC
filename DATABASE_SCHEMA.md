# DATABASE_SCHEMA.md — Phase 6: Data Model

| Item | Value |
|---|---|
| Status | **Approved (2026-11-25)** |
| Date | 2026-11-25 |
| Phase | 6 — Database and API Design |
| Database | PostgreSQL (managed, current supported major version) |
| Inputs | [ARCHITECTURE.md](ARCHITECTURE.md) (approved) · [PRD.md](PRD.md) · [EXCEL_ANALYSIS.md](EXCEL_ANALYSIS.md) · [TECH_STACK.md](TECH_STACK.md) |
| Companion | [API_DOCUMENTATION.md](API_DOCUMENTATION.md): the JSON shapes referenced here (`Value`, `Qualifier`, `SlideModel`, `Operation`, …) are defined there in §3 *Shared schemas* |

> This is the **logical and physical design**. The executable source of truth will be the Prisma schema and migrations in `packages/db` once implementation is approved. If the two ever disagree, the migration wins and this document is corrected.

---

## 1. Design conventions

| Topic | Convention | Why |
|---|---|---|
| Naming | `snake_case` tables (singular) and columns | PostgreSQL default; readable SQL |
| Primary keys | `id text` holding a **prefixed ULID**, e.g. `prj_01JDX3K8Q2B7N4M5P6R7S8T9V0` (prefix + 26 Crockford base32 characters). CHECK: `id ~ '^prj_[0-9A-HJKMNP-TV-Z]{26}$'` | Sortable by time, safe to expose (not guessable like sequences), self-describing in logs and URLs |
| Deterministic IDs | `fact.id` and `slide_revision.content_hash` are derived from content (see §4.6, §4.8) | Same input → same ID: reproducibility and deduplication |
| Timestamps | `timestamptz`, UTC, `created_at` default `now()` on every table; `updated_at` only on mutable tables | Unambiguous time |
| **Business numbers** | Stored as **decimal strings inside JSONB** (`"number": "600"`, `"number": "0.12"`), or `numeric` columns where a column is needed. **Never `float`/`double`.** | No binary rounding errors (PRD DA-09) |
| Enumerations | `text` + `CHECK (col IN (…))` | Easier migrations than PostgreSQL enum types |
| JSONB | Used for flexible, schema-validated shapes. Every JSONB column has a named schema in `packages/contracts`, validated before insert (zod in TS, Pydantic in Python) | Flexibility without losing validation |
| Soft delete | Only `project` and `source_file` (`deleted_at`). The purge job removes data after the retention period (NCC). Everything else is immutable or owned by these. | Recoverability; GDPR deletion via purge |
| Immutability | Tables marked **IMMUTABLE** below: the application role has `INSERT, SELECT` only, no `UPDATE/DELETE` (enforced by `GRANT`s). | Traceability (ARCHITECTURE P3) |
| Tenancy | Single organisation (W&H), but every top-level row carries `organization_id` | Clean scoping, future-proof, no multi-tenant features built |
| Optimistic concurrency | Mutable "head" tables have `revision integer` (incremented on each update) | Safe concurrent edits (API `If-Match` / `baseVersionId`) |

**Legend:** ✱ required (NOT NULL) · ○ optional (nullable) · PK primary key · FK foreign key · UQ unique.

---

## 2. Refinements to the proposed entity list

| Proposed entity | Decision | Reason |
|---|---|---|
| Users | `app_user` | `user` is a reserved word in PostgreSQL |
| Organizations | `organization` (**single row** for W&H) | Holds the Entra tenant and organisation settings. No multi-tenancy features (not in PRD). |
| Roles and permissions | **Platform roles** come from Entra app roles and are cached in `app_user.platform_roles`. **Project roles** live in `project_member`. **Permissions are defined in code** (CASL policies, §6), **not in tables**. | Avoids a second, drifting role system next to Entra; permissions are reviewed as code |
| Uploaded files | `source_file` (logical document) + `file_version` (each upload) | Re-uploads of an updated workbook stay linked (PRD J-ALT-1) |
| Workbook metadata | Columns and JSONB on `file_version` | 1:1 with the file version |
| Worksheets | `worksheet` + `region` (detected tables) | One sheet can contain several tables (PRD FR-SHT-03) |
| Extracted datasets | `mapping` → `dataset_version` → `entity`, `metric`, `fact`, `fact_precedent` | A dataset only exists after the user confirms a mapping (PRD DA-04) |
| — (new) | `validation_issue` | Findings with severity and acknowledgement (PRD FR-VAL) |
| — (new) | `calculation`, `calculation_input` | Deterministic results with inputs (PRD DA-03) |
| — (new) | `template`, `template_version`, `storyline` | Brand template and slide blueprints (PRD FR-GEN, FR-TPL) |
| Presentation projects | `project` (customer opportunity) + `deck` (a presentation inside it) | A project can have several decks over time |
| Slides | `slide` (identity) + `slide_revision` (immutable content) | ARCHITECTURE AD-07 |
| Slide elements, charts and tables | **Inside `slide_revision.model` (JSONB)**, plus the **`binding` table** as a queryable index of which element uses which fact or calculation | Elements are always read and written as a whole slide; one row per element would multiply writes without benefit. Data links (the part that must be queried and protected by FKs) are in `binding`. |
| AI modification requests | `chat_message` + `edit_proposal` | The conversation and the reviewable proposal are different things |
| Presentation versions | `deck_version` + `deck_version_slide` | Versions are ordered lists of slide revisions (AD-07) |
| Export jobs | `export` (business record) + `job` (technical job tracking for all job types) | One job model for SSE progress across all job types |
| Audit logs | `audit_event` (+ `ai_call` for AI usage) | Business audit vs AI usage and cost |
| — (new) | `preview_artifact`, `job_event`, `idempotency_record`, `edit_lock`, `glossary_term`, `phrase_rule` | Required by ARCHITECTURE §13, §17, §6.3 and PRD FR-AIU-08 / FR-INS-06 |

---

## 3. Entity-relationship overview

```mermaid
erDiagram
    ORGANIZATION ||--o{ APP_USER : has
    ORGANIZATION ||--o{ PROJECT : owns
    APP_USER ||--o{ PROJECT_MEMBER : "member of"
    PROJECT ||--o{ PROJECT_MEMBER : has
    PROJECT ||--o{ SOURCE_FILE : contains
    SOURCE_FILE ||--o{ FILE_VERSION : "uploaded as"
    FILE_VERSION ||--o{ WORKSHEET : has
    WORKSHEET ||--o{ REGION : has
    FILE_VERSION ||--o{ VALIDATION_ISSUE : raises
    PROJECT ||--o{ MAPPING : has
    MAPPING ||--o| DATASET_VERSION : "confirmed into"
    DATASET_VERSION ||--o{ ENTITY : defines
    DATASET_VERSION ||--o{ METRIC : defines
    DATASET_VERSION ||--o{ FACT : contains
    FACT }o--|| ENTITY : about
    FACT }o--|| METRIC : measures
    FACT }o--|| FILE_VERSION : "sourced from"
    FACT ||--o{ FACT_PRECEDENT : "formula inputs"
    DATASET_VERSION ||--o{ CALCULATION : has
    CALCULATION ||--o{ CALCULATION_INPUT : uses
    CALCULATION_INPUT }o--|| FACT : references
    TEMPLATE ||--o{ TEMPLATE_VERSION : versions
    TEMPLATE_VERSION ||--o{ STORYLINE : "used by"
    PROJECT ||--o{ DECK : has
    DECK }o--|| TEMPLATE_VERSION : "styled by"
    DECK ||--o{ SLIDE : "identity of"
    SLIDE ||--o{ SLIDE_REVISION : "content states"
    DECK ||--o{ DECK_VERSION : versions
    DECK_VERSION }o--|| DATASET_VERSION : "built on"
    DECK_VERSION ||--o{ DECK_VERSION_SLIDE : orders
    DECK_VERSION_SLIDE }o--|| SLIDE_REVISION : references
    SLIDE_REVISION ||--o{ BINDING : "uses data"
    BINDING }o--o| FACT : "binds"
    BINDING }o--o| CALCULATION : "binds"
    DECK ||--o{ CHAT_MESSAGE : has
    CHAT_MESSAGE ||--o| EDIT_PROPOSAL : produces
    DECK_VERSION ||--o{ EXPORT : "exported as"
    DECK_VERSION ||--o{ PREVIEW_ARTIFACT : "rendered as"
    JOB ||--o{ JOB_EVENT : emits
    PROJECT ||--o{ AUDIT_EVENT : logs
```

---

## 4. Tables

### 4.1 Identity and access

#### `organization`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `org_…` |
| name | text | ✱ | 1–200 chars |
| entra_tenant_id | uuid | ✱ UQ | Entra tenant that may sign in |
| settings | jsonb | ✱ | `OrganizationSettings`: `{ overrides_allowed: bool (NCC), default_locale, retention_days: {...}, ai: {provider, models_by_task}, export: {sources_appendix_default, speaker_notes_sources_default} }` |
| created_at / updated_at | timestamptz | ✱ | |

Validation: exactly one row in MVP (application check).

#### `app_user`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `usr_…` |
| organization_id | text | ✱ FK → organization | |
| entra_object_id | uuid | ✱ UQ | `oid` claim; the stable identity |
| email | citext | ✱ | From token; not used as identity |
| display_name | text | ✱ | |
| platform_roles | text[] | ✱ | Cached from token `roles` claim at each sign-in. CHECK each ∈ {`SalesRep`,`Reviewer`,`TemplateAdmin`,`SystemAdmin`} (`Reviewer` NCC) |
| preferences | jsonb | ✱ default `{}` | `{ locale: "en-GB" \| "de-DE" …, ui_language }` |
| status | text | ✱ | `active` \| `disabled` (disabled users are rejected even with a valid token) |
| last_sign_in_at | timestamptz | ○ | |
| created_at / updated_at | timestamptz | ✱ | |

Indexes: UQ(`entra_object_id`), (`organization_id`, `email`).

#### `project_member`
| Column | Type | Req | Notes |
|---|---|---|---|
| project_id | text | ✱ PK, FK → project ON DELETE CASCADE | |
| user_id | text | ✱ PK, FK → app_user | |
| role | text | ✱ | `owner` \| `editor` \| `viewer` |
| added_by | text | ✱ FK → app_user | |
| created_at | timestamptz | ✱ | |

Validation: every project has **exactly one** `owner` (partial UQ index `(project_id) WHERE role='owner'`). Index: (`user_id`) for "my projects".

### 4.2 Projects and files

#### `project`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `prj_…` |
| organization_id | text | ✱ FK | |
| name | text | ✱ | 1–200 chars, trimmed |
| customer_label | text | ○ | Free text (e.g. customer name). **Personal data must not be entered here** (UI hint) |
| description | text | ○ | ≤ 2,000 chars |
| default_locale | text | ✱ | BCP 47, e.g. `en-GB` |
| created_by | text | ✱ FK → app_user | |
| revision | integer | ✱ default 1 | optimistic concurrency |
| deleted_at | timestamptz | ○ | soft delete |
| created_at / updated_at | timestamptz | ✱ | |

Indexes: (`organization_id`, `deleted_at`, `updated_at DESC`).

#### `source_file`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `sfl_…` |
| project_id | text | ✱ FK → project | |
| display_name | text | ✱ | Original filename of the first upload (sanitised) |
| current_version_id | text | ○ FK → file_version | Latest *extracted* version |
| deleted_at | timestamptz | ○ | |
| created_at / updated_at | timestamptz | ✱ | |

#### `file_version` — workbook metadata (status mutable, content immutable)
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `fv_…` |
| source_file_id | text | ✱ FK → source_file | |
| project_id | text | ✱ FK → project | denormalised for scoping |
| version_no | integer | ✱ | 1, 2, 3 … per source file; UQ(`source_file_id`,`version_no`) |
| original_filename | text | ✱ | sanitised, ≤ 255 chars |
| media_type | text | ✱ | CHECK ∈ {`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `application/vnd.ms-excel.sheet.macroEnabled.12`} |
| size_bytes | bigint | ✱ | CHECK `> 0 AND <= max_upload_bytes` (25 MB default) |
| sha256 | char(64) | ✱ | lowercase hex; UQ(`project_id`,`sha256`) **unless** re-upload explicitly allowed (FR-UPL-09) → enforced in app; index on (`project_id`,`sha256`) |
| blob_key | text | ✱ | `originals/{projectId}/{fileVersionId}/{sha256}.xlsx` |
| status | text | ✱ | `uploaded` → `scanned` → `extracted` \| `rejected` \| `failed` (see ARCHITECTURE §4.4) |
| status_reason | text | ○ | user-safe reason for `rejected`/`failed` |
| flags | jsonb | ✱ default `{}` | `{ has_macros, has_external_links, has_pivots, has_charts, calc_mode: "auto"\|"manual", date_system: 1900\|1904, encrypted:false }` |
| workbook_summary | jsonb | ○ | `{ sheet_count, hidden_sheet_count, formula_count, formula_error_count, merged_range_count, defined_names: {name: ref}, tables: [...], charts: [...] }` |
| raw_layer_key | text | ○ | blob key of raw-cell layer (gz JSON) |
| engine_version | text | ○ | Doc Engine version that extracted it, e.g. `doc-engine@0.3.1` |
| uploaded_by | text | ✱ FK → app_user | |
| scanned_at / extracted_at | timestamptz | ○ | |
| created_at / updated_at | timestamptz | ✱ | |

Validation: `status` transitions only forward (application state machine; DB trigger optional). `raw_layer_key` and `engine_version` are required when `status='extracted'` (CHECK).

#### `worksheet` — IMMUTABLE
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `sh_…` |
| file_version_id | text | ✱ FK → file_version ON DELETE CASCADE | |
| sheet_index | integer | ✱ | 0-based; UQ(`file_version_id`,`sheet_index`) |
| name | text | ✱ | exact Excel sheet name (≤ 31 chars) |
| visibility | text | ✱ | `visible` \| `hidden` \| `very_hidden` |
| used_range | text | ○ | A1 range, e.g. `A1:I15` |
| stats | jsonb | ✱ | `{ cells, formulas, errors, merged_ranges, hidden_rows: [13], hidden_cols: [], comments }` |

#### `region` (detected or user-defined table)
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `reg_…` |
| worksheet_id | text | ✱ FK → worksheet | |
| file_version_id | text | ✱ FK | denormalised |
| range | text | ✱ | A1 range, CHECK regex `^[A-Z]{1,3}[0-9]+:[A-Z]{1,3}[0-9]+$` |
| layout | text | ✱ | `matrix_entities_in_columns` \| `matrix_entities_in_rows` \| `long_list` \| `key_value` \| `free_form` |
| structure | jsonb | ✱ | `RegionStructure`: header rows, header paths per column, label columns, row groups, excluded rows (with reason), footnotes (EXCEL_ANALYSIS §6.5) |
| origin | text | ✱ | `detected` \| `user_adjusted` \| `user_created` |
| confidence | text | ○ | `high` \| `medium` \| `low` (detected only) |
| selected | boolean | ✱ default true | user includes/excludes |
| revision | integer | ✱ | |
| created_by | text | ○ FK → app_user | null when detected |
| created_at / updated_at | timestamptz | ✱ | |

Validation: `range` lies within the worksheet's `used_range`; regions on the same sheet must not overlap (application check).

#### `validation_issue`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `iss_…` |
| file_version_id | text | ✱ FK | |
| region_id | text | ○ FK → region | |
| rule_id | text | ✱ | e.g. `V-F04` (EXCEL_ANALYSIS §8); CHECK regex `^V-[A-Z][0-9]{2}$` |
| severity | text | ✱ | `blocking` \| `warning` \| `info` |
| location | jsonb | ✱ | `{ sheet, cell?, range? }` |
| related | jsonb | ✱ default `[]` | other cell refs, e.g. root cause |
| message | text | ✱ | user-facing, plain language |
| details | jsonb | ✱ default `{}` | rule-specific data (e.g. candidate interpretations) |
| status | text | ✱ | `open` \| `acknowledged` \| `resolved` |
| decision | jsonb | ○ | `{ action: "acknowledge"\|"confirm_interpretation"\|"choose_value"\|"exclude", value?, note? }` |
| decided_by | text | ○ FK → app_user | |
| decided_at | timestamptz | ○ | |
| created_at | timestamptz | ✱ | |

Validation: `blocking` issues can only be `resolved` (not merely acknowledged). `decision`, `decided_by`, `decided_at` all set or all null (CHECK).
Indexes: (`file_version_id`, `status`, `severity`), (`rule_id`).

### 4.3 Mapping and datasets

#### `mapping`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `map_…` |
| project_id | text | ✱ FK | |
| file_version_ids | text[] | ✱ | ≥ 1; all belong to the project and are `extracted` |
| status | text | ✱ | `proposing` \| `proposed` \| `manual_required` \| `confirmed` \| `superseded` \| `failed` |
| document | jsonb | ✱ | `MappingDocument` (entities, metrics, qualifier sources, cross-sheet links, open questions), EXCEL_ANALYSIS §6.6. **Contains no business values** (only cell references) |
| proposed_by | jsonb | ○ | `{ type: "ai", ai_call_id, prompt: "mapping@1.2.0", model }` or `{ type: "user" }` |
| revision | integer | ✱ | incremented on each user edit |
| confirmed_by | text | ○ FK → app_user | |
| confirmed_at | timestamptz | ○ | |
| created_at / updated_at | timestamptz | ✱ | |

Validation: after `confirmed`, `document` is frozen (application rule + trigger). Confirmation requires no `blocking` issues open on the file versions and all low-confidence items reviewed (`document.items[*].reviewed = true` where `confidence='low'`).

#### `dataset_version` — IMMUTABLE
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `dsv_…` |
| project_id | text | ✱ FK | |
| version_no | integer | ✱ | UQ(`project_id`,`version_no`) |
| mapping_id | text | ✱ FK → mapping, UQ | |
| file_version_ids | text[] | ✱ | |
| summary | jsonb | ✱ | `{ entities, metrics, facts, missing, errors, confidential_excluded }` counts |
| created_by | text | ✱ FK | |
| created_at | timestamptz | ✱ | |

#### `entity` — IMMUTABLE (per dataset version)
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `ent_…` |
| dataset_version_id | text | ✱ FK | |
| entity_key | text | ✱ | stable slug across versions, e.g. `machine_a_offered`; CHECK `^[a-z0-9_]{1,64}$`; UQ(`dataset_version_id`,`entity_key`) |
| label | text | ✱ | display label as confirmed by user |
| kind | text | ✱ | `offered_machine` \| `customer_current_machine` \| `option` \| `configuration` \| `competitor` (competitor only if allowed, NCC) \| `other` |
| role | text | ○ | `baseline` or null |
| source | jsonb | ✱ | `{ sheet, cell }` where the label was found |

#### `metric` — IMMUTABLE (per dataset version)
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `met_…` |
| dataset_version_id | text | ✱ FK | |
| metric_key | text | ✱ | stable slug, e.g. `web_speed`; UQ(`dataset_version_id`,`metric_key`) |
| label | text | ✱ | |
| unit | text | ○ | canonical unit symbol (`m/min`, `mm`, `min`, `EUR/yr`) |
| currency | char(3) | ○ | ISO 4217 when monetary |
| category | text | ○ | e.g. `Performance` |
| better_direction | text | ✱ | `higher` \| `lower` \| `neutral` \| `unknown` |
| sensitivity | text | ✱ | `normal` \| `confidential_internal` |
| source | jsonb | ✱ | `{ sheet, row? , column? }` |

#### `fact` — IMMUTABLE
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `fct_` + 26 base32 chars = first 130 bits of `sha256(dataset_version_id ‖ file_version_id ‖ sheet ‖ cell)` (deterministic) |
| dataset_version_id | text | ✱ FK | |
| entity_id | text | ✱ FK → entity | |
| metric_id | text | ✱ FK → metric | |
| fact_key | text | ✱ | `{entity_key}:{metric_key}[:{qualifier_kind}]`, stable across dataset versions (AD-08) |
| value | jsonb | ✱ | `Value` (number/range/text/missing/error), numbers as decimal strings |
| unit | text | ○ | |
| currency | char(3) | ○ | |
| qualifier | jsonb | ○ | `Qualifier` `{ kind, text, source_cell }` |
| annotations | jsonb | ✱ default `[]` | comments, footnotes, notes (EXCEL_ANALYSIS §6.7a) |
| source | jsonb | ✱ | `{ file_version_id, file_sha256, sheet, cell, origin: "literal_value"\|"parsed_from_text"\|"excel_formula_cached_value", formula?, number_format?, excel_display?, parse_rule? }` |
| sensitivity | text | ✱ | inherited from metric; `confidential_internal` facts are never returned to editor/AI |
| status | text | ✱ | `confirmed` \| `needs_review` (e.g. formula uses empty cell, V-F04) |
| file_version_id | text | ✱ FK | denormalised from `source` for FK integrity |
| created_at | timestamptz | ✱ | |

Validation (CHECKs + schema):
- `value->>'type' IN ('number','range','text','missing','error')`.
- `number`: `value->>'number' ~ '^-?[0-9]+(\.[0-9]+)?$'`.
- `range`: `min ≤ max` (application check with decimal arithmetic).
- `unit` required when value type is `number` or `range`, unless the issue V-U01 was acknowledged.
- UQ(`dataset_version_id`,`fact_key`) **when** no duplicate was explicitly accepted (duplicates must be resolved under V-V07/V-X01 before confirmation).

Indexes: (`dataset_version_id`, `fact_key`), (`dataset_version_id`, `entity_id`, `metric_id`), (`file_version_id`, (`source->>'sheet'`), (`source->>'cell'`)).

#### `fact_precedent` — IMMUTABLE
| Column | Type | Req | Notes |
|---|---|---|---|
| fact_id | text | ✱ PK, FK → fact | |
| ordinal | smallint | ✱ PK | order in formula |
| ref | jsonb | ✱ | `{ sheet, cell }` or `{ defined_name, sheet, cell }` |
| precedent_fact_id | text | ○ FK → fact | when the referenced cell is itself a fact |
| precedent_state | text | ✱ | `value` \| `missing` \| `error` \| `not_mapped` |

#### `calculation` — IMMUTABLE
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `calc_…` |
| dataset_version_id | text | ✱ FK | |
| operation | text | ✱ | `difference_abs` \| `difference_pct` \| `ratio` \| `rank` \| `min` \| `max` (approved business formulas added later via registry, DA-14) |
| operation_version | text | ✱ | e.g. `1.0.0` |
| engine_version | text | ✱ | `calc@0.1.0` |
| params | jsonb | ✱ default `{}` | e.g. `{ baseline_entity_key }` |
| result | jsonb | ✱ | `{ status: "ok"\|"not_like_for_like"\|"not_computable", value?: decimal string, unit?, display_hint? }` |
| warnings | jsonb | ✱ default `[]` | e.g. `QUALIFIER_MISMATCH` |
| created_at | timestamptz | ✱ | |

Validation: `result.value` present only when `status='ok'`. Index: (`dataset_version_id`, `operation`).

#### `calculation_input` — IMMUTABLE
| Column | Type | Req | Notes |
|---|---|---|---|
| calculation_id | text | ✱ PK, FK | |
| role | text | ✱ PK | `subject` \| `baseline` \| `input_n` |
| fact_id | text | ✱ FK → fact | |
| value_used | jsonb | ✱ | snapshot of the `Value` used |

### 4.4 Templates and storylines

#### `template`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `tpl_…` |
| organization_id | text | ✱ FK | |
| name | text | ✱ | e.g. "W&H corporate 16:9" |
| active_version_id | text | ○ FK → template_version | |
| created_at / updated_at | timestamptz | ✱ | |

#### `template_version` — IMMUTABLE (except `status`)
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `tplv_…` |
| template_id | text | ✱ FK | |
| version_label | text | ✱ | e.g. `2026-12`; UQ(`template_id`,`version_label`) |
| blob_key | text | ✱ | `templates/{templateId}/{version}.pptx` |
| sha256 | char(64) | ✱ | |
| profile | jsonb | ✱ | `TemplateProfile`: slide size (EMU), layouts (`layout_key`, name, placeholders with `ph_key`, type, idx, geometry), theme colours/fonts, table styles |
| lint_report | jsonb | ✱ | `{ passed: bool, errors: [], warnings: [] }` |
| status | text | ✱ | `draft` \| `active` \| `retired` |
| created_by | text | ✱ FK | |
| created_at | timestamptz | ✱ | |

Validation: can become `active` only if `lint_report.passed = true`.

#### `storyline`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `sty_…` |
| template_id | text | ✱ FK | |
| key | text | ✱ | e.g. `machine_comparison` |
| version | integer | ✱ | UQ(`template_id`,`key`,`version`) |
| name | text | ✱ | |
| description | text | ○ | |
| blueprints | jsonb | ✱ | ordered `Blueprint[]`: `{ blueprint_id, layout_key, elements: [...recipes], selection_rules, max_rows, max_cols, ai_text: bool, mandatory: bool, fixed_position?: "first"\|"last" }` |
| status | text | ✱ | `draft` \| `active` \| `retired` |
| created_at | timestamptz | ✱ | |

Validation: every `layout_key` and `ph_key` in `blueprints` exists in the referenced template version's profile (checked at activation).

#### `glossary_term`, `phrase_rule`
| Table | Key columns |
|---|---|
| `glossary_term` | `id`, `organization_id`, `kind` (`entity_alias`\|`metric_alias`\|`unit`\|`qualifier`\|`missing_marker`\|`confidential_marker`), `term`, `canonical`, `language` (`en`\|`de`\|…), `active`, `created_by`, timestamps. UQ(`organization_id`,`kind`,`lower(term)`,`language`) |
| `phrase_rule` | `id`, `organization_id`, `pattern` (literal or regex), `match_type` (`literal`\|`regex`), `action` (`block`\|`warn`), `reason`, `active`, timestamps |

### 4.5 Decks, slides and versions

#### `deck`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `dck_…` |
| project_id | text | ✱ FK | |
| name | text | ✱ | 1–200 chars |
| template_version_id | text | ✱ FK → template_version | |
| storyline_id | text | ✱ FK → storyline | |
| locale | text | ✱ | number/date formatting, e.g. `en-GB` |
| language | text | ✱ | output language, `en` (MVP); others NCC |
| selection | jsonb | ✱ | `{ entity_keys: [], baseline_entity_key?, metric_keys: [] }` |
| status | text | ✱ | `composing` \| `draft` \| `failed` (`stale` and `exported` are derived, not stored) |
| current_version_id | text | ○ FK → deck_version | the head pointer |
| head_revision | integer | ✱ default 0 | incremented with every new version (concurrency guard) |
| created_by | text | ✱ FK | |
| created_at / updated_at | timestamptz | ✱ | |

#### `slide` — IMMUTABLE
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `sld_…`, stable identity, independent of position |
| deck_id | text | ✱ FK | |
| created_from_blueprint | text | ○ | e.g. `comparison_table@1` |
| created_at | timestamptz | ✱ | |

#### `slide_revision` — IMMUTABLE
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `rev_…` |
| slide_id | text | ✱ FK → slide | |
| parent_revision_id | text | ○ FK → slide_revision | |
| content_hash | char(64) | ✱ | `sha256` of canonical JSON of `model` (sorted keys, no whitespace) |
| model | jsonb | ✱ | `SlideModel`: `layout_key`, `elements[]` (text / fact_table / fact_chart / notes, each with stable `element_id`, `ph_key`, content, bindings with `rendered` text), `review` flags |
| template_version_id | text | ✱ FK | |
| dataset_version_id | text | ✱ FK | data snapshot the bindings refer to |
| text_fit | jsonb | ○ | `{ element_id: "fits"\|"overflow:2" }` from Doc Engine |
| created_by | text | ○ FK | null when system/AI-generated |
| author_kind | text | ✱ | `system` \| `user` \| `ai` |
| created_at | timestamptz | ✱ | |

Validation: `model` validates against `SlideModel` schema. Every element ID is unique within the slide. Every binding in `model` has a matching `binding` row (written in the same transaction). Index: UQ(`slide_id`,`content_hash`) — identical content reuses the same revision.

#### `binding` — IMMUTABLE (index of data used by a slide revision)
| Column | Type | Req | Notes |
|---|---|---|---|
| id | bigint identity | ✱ PK | |
| revision_id | text | ✱ FK → slide_revision | |
| element_id | text | ✱ | |
| locator | text | ✱ | where in the element: `run:2:3` (paragraph:run), `cell:0:1` (row:col), `series:ent_A:point:met_x`, `notes` |
| fact_id | text | ○ FK → fact | |
| calculation_id | text | ○ FK → calculation | |
| fact_key | text | ○ | copied from fact (for staleness queries) |
| rendered | text | ✱ | exact text shown (from `packages/format`) |
| override | jsonb | ○ | `{ value: decimal string, rendered, reason, by, at }` for an audited manual override (DA-07) |

Validation: CHECK exactly one of (`fact_id`, `calculation_id`) is not null. Override allowed only if organisation setting permits (application). **Facts with `sensitivity='confidential_internal'` cannot be bound** (trigger check, V-C02).
Indexes: (`revision_id`), (`fact_key`), (`fact_id`), (`calculation_id`).

#### `deck_version` — IMMUTABLE (except `name`, `note`)
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `dv_…` |
| deck_id | text | ✱ FK | |
| version_no | integer | ✱ | UQ(`deck_id`,`version_no`), starts at 1 |
| parent_version_id | text | ○ FK → deck_version | null only for v1 |
| dataset_version_id | text | ✱ FK | |
| template_version_id | text | ✱ FK | |
| cause | text | ✱ | `generated` \| `manual_edit` \| `ai_edit` \| `undo` \| `redo` \| `restore` \| `refresh` \| `review` |
| cause_ref | jsonb | ○ | `{ proposal_id }`, `{ undone_version_id }`, `{ restored_from_version_id }` … |
| changeset | jsonb | ○ | `{ operations: Operation[], inverse: Operation[] }` (null for `generated`) |
| changed_slide_ids | text[] | ✱ default `{}` | |
| name | text | ○ | user label, ≤ 120 chars |
| note | text | ○ | ≤ 1,000 chars |
| created_by | text | ✱ FK | |
| created_at | timestamptz | ✱ | |

Validation: `version_no = parent.version_no + 1` and the parent is the deck's previous head (enforced with `deck.head_revision` compare-and-set in the same transaction).

#### `deck_version_slide` — IMMUTABLE
| Column | Type | Req | Notes |
|---|---|---|---|
| deck_version_id | text | ✱ PK, FK | |
| position | smallint | ✱ PK | 0-based, contiguous |
| slide_id | text | ✱ FK → slide | UQ(`deck_version_id`,`slide_id`) |
| revision_id | text | ✱ FK → slide_revision | must belong to `slide_id` |

#### `edit_lock`
| Column | Type | Req | Notes |
|---|---|---|---|
| deck_id | text | ✱ PK, FK | one lock per deck |
| user_id | text | ✱ FK | |
| acquired_at / expires_at | timestamptz | ✱ | expires after 2 min without heartbeat |

### 4.6 AI editing

#### `chat_message`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `chm_…` |
| deck_id | text | ✱ FK | |
| role | text | ✱ | `user` \| `assistant` |
| content | text | ✱ | user instruction (≤ 2,000 chars) or assistant explanation |
| kind | text | ✱ | `instruction` \| `proposal` \| `clarification` \| `unavailable` \| `declined` \| `error` |
| scope | jsonb | ○ | `{ slide_ids: [], element_ids: [] }` (user messages) |
| base_version_id | text | ○ FK → deck_version | |
| proposal_id | text | ○ FK → edit_proposal | |
| author_id | text | ○ FK → app_user | user messages |
| created_at | timestamptz | ✱ | |

Retention: per organisation setting (NCC).

#### `edit_proposal` (AI modification request)
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `prp_…` |
| deck_id | text | ✱ FK | |
| request_message_id | text | ✱ FK → chat_message | |
| base_version_id | text | ✱ FK → deck_version | |
| status | text | ✱ | `pending` \| `ready` \| `failed` \| `applied` \| `discarded` \| `superseded` \| `expired` |
| operations | jsonb | ○ | validated `Operation[]` |
| inverse_operations | jsonb | ○ | |
| diff | jsonb | ○ | `{ slides: [{ slide_id, before_revision_id, proposed_model, element_changes: [...] }] }` |
| explanation | text | ○ | assistant's summary |
| validation | jsonb | ✱ default `{}` | `{ attempts, errors: [] }` |
| ai_call_ids | text[] | ✱ default `{}` | |
| applied_version_id | text | ○ FK → deck_version | |
| decided_by | text | ○ FK | |
| decided_at | timestamptz | ○ | |
| expires_at | timestamptz | ✱ | e.g. 24 h after creation |
| created_at / updated_at | timestamptz | ✱ | |

Validation: `operations` non-null when `status IN ('ready','applied')`. `applied_version_id` set exactly when `status='applied'`. **Operation types `override_value` and `refresh_slide` are rejected in proposals** (AI may not issue them).
Indexes: (`deck_id`, `status`, `created_at DESC`).

### 4.7 Exports and previews

#### `export`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `exp_…` |
| deck_id | text | ✱ FK | |
| deck_version_id | text | ✱ FK | |
| status | text | ✱ | `queued` \| `rendering` \| `verifying` \| `succeeded` \| `failed` |
| options | jsonb | ✱ | `{ speaker_notes_sources: bool, sources_appendix: bool }` |
| checklist_ack | jsonb | ✱ | `[{ item, acknowledged_by, at, note? }]` |
| blob_key | text | ○ | `exports/{projectId}/{deckId}/{exportId}.pptx` (when succeeded) |
| filename | text | ○ | e.g. `Demo_Opportunity_001_Machine_comparison_v4_2026-11-25.pptx` |
| sha256 | char(64) | ○ | |
| size_bytes | bigint | ○ | |
| verification | jsonb | ○ | `{ numbers_checked, mismatches: [], unknown_numbers: [], overrides: n, passed: bool }` |
| failure_reason | text | ○ | |
| job_id | text | ✱ FK → job | |
| requested_by | text | ✱ FK | |
| created_at / completed_at | timestamptz | ✱ / ○ | |

Validation: `status='succeeded'` requires `blob_key`, `sha256`, `verification.passed = true` (CHECK). Index: (`deck_id`, `created_at DESC`).

#### `preview_artifact`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `prv_…` |
| cache_key | char(64) | ✱ UQ | `sha256(content_hash or deck_version_id ‖ template_version ‖ renderer_version ‖ kind)` |
| kind | text | ✱ | `slide_png` \| `deck_pdf` |
| revision_id | text | ○ FK | for `slide_png` |
| deck_version_id | text | ○ FK | for `deck_pdf` |
| status | text | ✱ | `queued` \| `ready` \| `failed` |
| blob_key | text | ○ | `previews/{cache_key}.png\|pdf` |
| expires_at | timestamptz | ✱ | lifecycle (e.g. 14 days) |
| created_at | timestamptz | ✱ | |

### 4.8 Jobs, idempotency, audit, AI usage

#### `job` (business-level tracking; pg-boss holds the queue mechanics)
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `job_…` |
| type | text | ✱ | `ingest` \| `ai_mapping` \| `deck_compose` \| `ai_edit` \| `export` \| `preview` \| `refresh` \| `maintenance` |
| project_id | text | ○ FK | for authorisation of status reads |
| target | jsonb | ✱ | `{ kind: "file_version"\|"mapping"\|"deck"\|"proposal"\|"export"\|"preview", id }` |
| status | text | ✱ | `queued` \| `running` \| `succeeded` \| `failed` \| `cancelled` |
| progress | smallint | ✱ default 0 | 0–100 |
| stage | text | ○ | current stage label |
| error | jsonb | ○ | `{ code, message, error_id }` (user-safe) |
| pgboss_job_id | uuid | ○ | link to pg-boss |
| requested_by | text | ○ FK | |
| created_at / started_at / finished_at | timestamptz | ✱ / ○ / ○ | |

#### `job_event`
| Column | Type | Req | Notes |
|---|---|---|---|
| job_id | text | ✱ PK, FK | |
| seq | integer | ✱ PK | 1, 2, 3 … (SSE `id`) |
| stage | text | ✱ | |
| progress | smallint | ✱ | |
| message | text | ○ | user-safe |
| payload | jsonb | ○ | e.g. `{ proposal_id }` on completion |
| created_at | timestamptz | ✱ | |

Insert triggers `pg_notify('job_events', job_id)` for SSE fan-out. Retention: 7 days.

#### `idempotency_record`
| Column | Type | Req | Notes |
|---|---|---|---|
| key | text | ✱ PK | `{userId}:{Idempotency-Key header}` |
| request_hash | char(64) | ✱ | hash of method + path + body; a different body with the same key → `422` |
| response_status | smallint | ✱ | |
| response_body | jsonb | ✱ | |
| created_at | timestamptz | ✱ | expires after 24 h |

#### `audit_event` — IMMUTABLE, partitioned by month
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK (with `created_at`) | `aud_…` |
| organization_id | text | ✱ | |
| project_id | text | ○ | |
| actor_type | text | ✱ | `user` \| `system` \| `ai` |
| actor_id | text | ○ | user ID |
| action | text | ✱ | dotted name, e.g. `file.uploaded`, `mapping.confirmed`, `deck.version_created`, `binding.overridden`, `export.succeeded`, `member.added`, `template.activated` |
| target_type | text | ✱ | |
| target_id | text | ✱ | |
| details | jsonb | ✱ default `{}` | IDs and metadata only; **no business values except for overrides** (old/new value + reason are required there) |
| request_id | text | ○ | correlation / trace ID |
| ip_hash | text | ○ | salted hash (privacy) |
| created_at | timestamptz | ✱ | partition key |

Indexes: (`project_id`, `created_at DESC`), (`target_type`, `target_id`), (`action`, `created_at`).

#### `ai_call`
| Column | Type | Req | Notes |
|---|---|---|---|
| id | text | ✱ PK | `aic_…` |
| task | text | ✱ | `mapping` \| `insights` \| `edit` |
| prompt_id | text | ✱ | e.g. `edit@1.0.3` |
| provider | text | ✱ | `anthropic` \| `azure_foundry` \| `bedrock` \| `vertex` \| `azure_openai` |
| model | text | ✱ | e.g. `claude-opus-5-5` |
| project_id | text | ○ | |
| job_id | text | ○ FK | |
| user_id | text | ○ FK | |
| input_tokens / output_tokens / cache_read_tokens | integer | ✱ | |
| cost_estimate | numeric(12,6) | ✱ | in USD at list price (configured rates) |
| latency_ms | integer | ✱ | |
| stop_reason | text | ○ | |
| outcome | text | ✱ | `valid` \| `invalid_retried` \| `invalid_failed` \| `refused` \| `error` \| `timeout` |
| validation_errors | jsonb | ✱ default `[]` | |
| body_ref | text | ○ | blob key of encrypted request/response bodies **only if W&H allows** (NCC) |
| created_at | timestamptz | ✱ | |

Indexes: (`created_at`), (`task`, `prompt_id`), (`user_id`, `created_at`) for quotas.

---

## 5. Key JSONB shapes (summary)

Full JSON Schemas live in `packages/contracts` and in API_DOCUMENTATION.md §3.

**`Value`** (business values; numbers as decimal strings)
```json
{ "type": "number", "number": "600" }
{ "type": "range", "min": "1300", "max": "1650", "raw_text": "1,300–1,650" }
{ "type": "text", "text": "Servo drive" }
{ "type": "missing", "reason": "empty_cell" }
{ "type": "error", "error": "#VALUE!" }
```

**`Qualifier`**
```json
{ "kind": "maximum", "text": "max.", "source_cell": "Machine Comparison!E5" }
```
`kind` ∈ `maximum`, `minimum`, `up_to`, `approximate`, `typical`, `measured_average`, `estimate`, `configuration_dependent`, `note`, `other`.

**`SlideModel`**: see ARCHITECTURE §12.2 and API_DOCUMENTATION §3.6.

---

## 6. Roles and permissions (defined in code)

Platform roles come from Entra app roles. Project roles come from `project_member`. Enforcement is in API guards and CASL policies; every query is project-scoped.

| Action | SalesRep | Reviewer (NCC) | TemplateAdmin | SystemAdmin | Project role needed |
|---|:-:|:-:|:-:|:-:|---|
| Create project | ✅ | ✅ | — | — | — |
| View project, files, data, decks | ✅ | ✅ | — | — | viewer+ |
| Upload files, adjust regions, decide issues | ✅ | ✅ | — | — | editor+ |
| Edit / confirm mapping | ✅ | ✅ | — | — | editor+ |
| Generate deck, apply operations, AI chat, restore | ✅ | ✅ | — | — | editor+ |
| `override_value` | ✅ if org setting allows (NCC) | ✅ | — | — | editor+ |
| Export | ✅ | ✅ | — | — | editor+ |
| Manage members, rename/delete project | ✅ | ✅ | — | — | owner |
| Templates, storylines, glossary, phrase rules | — | — | ✅ | — | — |
| Users, settings, usage, organisation audit | — | — | — | ✅ | — |
| Read project content as admin | — | — | — | ❌ by default (FR-ROLE-02) | — |

A user with several platform roles gets the union of their permissions.

---

## 7. Immutability and grants

| Role | Tables | Privileges |
|---|---|---|
| `app_rw` (API and Worker) | mutable tables: `organization`, `app_user`, `project`, `project_member`, `source_file`, `file_version`, `region`, `validation_issue`, `mapping`, `template`, `storyline`, `glossary_term`, `phrase_rule`, `deck`, `edit_lock`, `chat_message`, `edit_proposal`, `export`, `preview_artifact`, `job`, `idempotency_record` | SELECT, INSERT, UPDATE, DELETE |
| `app_rw` | **IMMUTABLE**: `worksheet`, `dataset_version`, `entity`, `metric`, `fact`, `fact_precedent`, `calculation`, `calculation_input`, `template_version`*, `slide`, `slide_revision`, `binding`, `deck_version`*, `deck_version_slide`, `audit_event`, `ai_call`, `job_event` | SELECT, INSERT only |
| `app_purge` (maintenance job only) | all | DELETE, used only for retention/GDPR purges, every run audited |
| `app_migrate` (CI) | schema | DDL |
| `app_readonly` (support/analytics, optional) | selected views without business values | SELECT |

\* `template_version.status` and `deck_version.name/note` are updated through narrow `SECURITY DEFINER` functions only.

---

## 8. Index and performance notes

| Query | Supporting index |
|---|---|
| "My projects" | `project_member(user_id)` + `project(organization_id, deleted_at, updated_at DESC)` |
| Cells of a sheet (data preview) | Raw layer read from blob by range (not DB); `worksheet(file_version_id, sheet_index)` |
| Open issues of a file | `validation_issue(file_version_id, status, severity)` |
| Facts of a dataset for a deck | `fact(dataset_version_id, entity_id, metric_id)` |
| **Staleness**: which slides use changed fact keys | `binding(fact_key)` + `deck_version_slide(deck_version_id)` |
| Load a deck version | `deck_version_slide(deck_version_id, position)` + `slide_revision(id)` |
| Version list | `deck_version(deck_id, version_no DESC)` |
| AI quota check | `ai_call(user_id, created_at)` |
| Audit per project | `audit_event(project_id, created_at DESC)` (monthly partitions) |

Expected volumes (POC): ≤ 25 users, ≤ 100 projects, ≤ 10k facts, ≤ 5k slide revisions, ≤ 50k audit events. Far within a single small PostgreSQL instance. The design holds well past 100× this.

---

## 9. Retention and deletion (NCC: periods to be set with W&H)

| Data | Default proposal | Mechanism |
|---|---|---|
| Projects (soft-deleted) | purge after 30 days | `maintenance` job; cascade deletes rows and blobs; audit entry kept |
| Original files, raw layers | lifetime of the project | blob lifecycle bound to project |
| Exports | lifetime of the project (protected) | immutability policy on blob |
| Chat messages | 180 days | maintenance job |
| AI call bodies (if stored at all) | 30 days | blob lifecycle |
| Job events | 7 days | maintenance job |
| Previews | 14 days | blob lifecycle + `preview_artifact.expires_at` |
| Audit events | 3 years | partition drop |

---

## 10. Migration and seeding
- Prisma migrations in `packages/db/migrations`, applied by CI. Never edit an applied migration.
- Raw SQL migrations for what Prisma doesn't express: CHECK constraints with regex, partial unique indexes, partitioning, grants, triggers (`pg_notify`, confidential-binding guard).
- Seed (dev/test only): one organisation, demo users per role, the **synthetic** workbook from `test-data/synthetic/`, a placeholder template and the `machine_comparison` storyline. **No W&H data in seeds.**

## Change log
| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-11-25 | First data model based on approved ARCHITECTURE.md |
