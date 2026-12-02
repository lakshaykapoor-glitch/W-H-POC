# EXCEL_ANALYSIS.md — Phase 3: Excel Data Analysis & Technical Feasibility

| Item | Value |
|---|---|
| Status | **DRAFT v0.1 — awaiting review/approval** |
| Date | 2026-11-25 |
| Phase | 3 — Excel Data Analysis & Technical Feasibility |
| Basis | **No W&H sample files available yet.** The analysis is based on (1) a **SYNTHETIC** test workbook we built to imitate common sales-spreadsheet patterns and (2) general knowledge of the Excel file format. |
| Decision | Project lead chose "generic analysis + synthetic test file" (DECISION_LOG DEC-004). |

> ⚠️ **Read this first.** No part of this document describes W&H's actual spreadsheets. §2 analyses *our own fictitious workbook*. §3–§9 describe *how* we will analyse and process real files. They are format-level conclusions that hold whatever the content is. §10 is an empty checklist to fill in once W&H files arrive. Every conclusion that depends on real files is marked **[PENDING W&H FILES]**.

---

## 1. Why this phase matters (plain language)

The platform's promise is simple: *every number on a slide is correct and can be traced back to Excel.* Excel files are flexible, though, and people use them very differently. One person writes "max. 800", another writes 800 in one cell and "max." in the next. Formulas can hide errors, and blank cells can quietly turn into zeros.

Before designing the parser we need to know:
1. **What can be read reliably by plain code** (cheap, exact, repeatable)?
2. **What needs interpretation** (where the AI helps, with the user confirming)?
3. **What must be calculated by our own tested code** (never by the AI)?
4. **Which checks catch problems** before they reach a customer?
5. **How to keep the link** from a slide number back to its exact Excel cell?

---

## 2. Analysis of the synthetic test workbook

**File:** [test-data/synthetic/SYNTHETIC_machine_comparison_v1.xlsx](test-data/synthetic/SYNTHETIC_machine_comparison_v1.xlsx)
**SHA-256:** `95299db1cc7aa1f00aad9c9bccebcb1632f8ae18b334037fcd336711999dd8b5` (the checksum is the same before and after inspection, so the inspection did not modify the file)
**All names and values are fictitious.** Generic names ("Machine A") were used on purpose so that no fake figure could be mistaken for a real W&H specification.

### 2.1 The workbook in business language

Imagine a sales rep preparing for a customer meeting. Their workbook has:

| Sheet | What it represents | Layout type |
|---|---|---|
| **Cover** | Deal information: project, customer, author, date, currency, version | Key → value list |
| **Machine Comparison** | Two offered machines (A, B) vs the customer's **current machine**: performance, changeover, energy, commercial figures, each with a "Note" column | **Matrix**: machines as columns, metrics as rows, two header rows |
| **Assumptions** | Inputs for the calculation: operating hours, changeovers per year, material cost, labour cost (some from the customer, some assumed) | Key → value list with unit and source |
| **Value Calculation** | Formulas that turn specs + assumptions into yearly effects (hours spent on changeovers, waste, waste cost, labour cost, energy) and a simple payback, plus a chart | Matrix with formulas across sheets |
| **Optionen** | Add-on options per machine with their effect and price, partly in German | **Long list**: one row per machine-option-metric (an Excel "Table") |
| **Lists** (hidden) | Dropdown values for the machine names | Lookup list |

### 2.2 Findings for the ten analysis points

| # | Topic | What we found in the synthetic file | Why it matters |
|---|---|---|---|
| 1 | **Worksheets** | 6 sheets: 5 visible, 1 hidden (`Lists`). | Hidden sheets may contain support data, or confidential data. They must be shown to the user but excluded by default. |
| 2 | **Column names & data types** | Cell types found: text, whole numbers, decimals, a date (`Cover!B6`), 27 formulas. Some numbers are **stored as text**: `Machine Comparison!H8 = "60"`, `Optionen!D9 = "1.250,5"` (German format). | Text that looks like a number must not be silently converted. "1.250" could mean 1.25 or 1,250 depending on language. |
| 3 | **Headers & nested headers** | `Machine Comparison` has **two header rows**: row 3 holds machine names (each merged over two columns) and row 4 holds "Value" / "Note". So the real header of column D is *"Machine A (offered) › Value"*. | A naive reader would see column D as "Value" and lose the machine name. Headers have to be combined into a "header path". |
| 4 | **Formulas & calculated fields** | 27 formulas in `Value Calculation`, referencing **another sheet** (`'Machine Comparison'!D8`) and **named cells** (`Changeovers` = `Assumptions!B5`). **4 formulas have an error as their stored result**: `D5`, `D6`, `D9` = `#VALUE!` and `C10` = `#DIV/0!`. **One cell in a formula row is a typed number**: `E7 = 58200`, while its neighbours `C7` and `D7` are formulas. | Errors **spread**: Machine B's waste is "n/a" (`Machine Comparison!F9`), so its waste (D5), waste cost (D6) and payback (D9) all fail. A typed number in a formula row usually means someone overwrote a formula by hand. This is a classic source of wrong numbers. |
| 5 | **Merged cells** | 11 merged ranges in `Machine Comparison`: title, nested headers, category labels spanning rows (`A5:A7` = "Performance"), and a footnote (`A15:I15`). | In a merged range only the top-left cell holds the value. The other cells read as empty. Category labels must be "filled down" to each row. |
| 6 | **Missing / inconsistent data** | Missing values appear in **three different ways**: a blank cell (`D10`, energy Machine A, with a note "to be provided"), the text "n/a" (`F9`), and "—" (`H11`). **Blank turns into zero:** `Value Calculation!C8 = 'Machine Comparison'!D10*Hours` gives **0 kWh/yr**, so `G8` shows **−100 % energy vs current machine**. | ⚠️ This is the most dangerous kind of error. A slide could say "Machine A uses 100 % less energy" when the real meaning is "we don't have the figure". Missing must never become zero. |
| 7 | **Units, currencies, %** | Units are kept in a **separate column** (`C`) in one sheet and in an `Einheit` column in another. **Mixed units**: max. web speed in m/min (`Machine Comparison`) but **ft/min** (`Optionen` row 8). **Mixed currencies**: option prices in EUR and **USD** in the same column. **Percentages** stored in three ways: as the number 0.25 formatted as % (`Optionen!D6`), as text "up to 30 %" (`Optionen!D4`), and 0.18 formatted as % (hidden margin row). Currency comes from the cell format `#,##0 [$€-de-DE]` and from `Cover!B7 = "EUR"`. | Units and currencies must be attached to each value. Comparing m/min with ft/min, or adding EUR to USD, must be blocked. A % format changes the meaning of a number (0.25 → 25 %). |
| 8 | **Relationships between sheets** | `Value Calculation` depends on `Machine Comparison` and `Assumptions` (via cell references and named ranges). `Optionen` uses the same machine names as `Machine Comparison`, but only through a dropdown list (hidden `Lists`), not through formulas. The chart reads `Machine Comparison!D5, F5, H5`. | Formula links can be traced exactly. Name-based links ("Machine A" in two sheets) need matching, which is a job for AI with user confirmation. |
| 9 | **Comparison structures** | Two layouts: a **matrix** (machines across, metrics down) and a **long list** (one row per machine-option-metric). One entity is the **customer's current machine**, a baseline rather than an offer. | The parser must recognise both layouts and convert both into the same internal structure (§6). |
| 10 | **Charts, formatting, existing calculations** | 1 native chart (column chart of max. web speed). A green fill on `D5` marks the "best" value. **Cell comment on D5:** "Mechanical maximum. Typical production speed approx. 480 m/min." A **footnote** in row 15 explains what "max." means. A **hidden row 13**, "Internal margin (do not show customer)", holds 18 % / 15 %. Freeze panes and an Excel Table (`tblOptionen`) with a dropdown validation are present. | Formatting and comments carry **meaning**: "best", "typical", "do not show". A comment can contain **a different number** (480 vs 600). The hidden margin row is **confidential** and must never reach a slide. |

### 2.3 Three examples of how a naive tool would produce wrong slides

| Naive result | What's actually true | Rule that prevents it |
|---|---|---|
| "Machine A: **−100 % energy** vs your current machine" | Energy for Machine A is **unknown** (blank, "to be provided") | V-F04 (formula uses empty cell), DA-12 (missing ≠ zero) |
| "Machine A is **100 % faster** (600 vs 300 m/min)" | 600 is a **mechanical maximum**, 300 is a **measured average**, so the two are not comparable | V-Q02 (qualifier mismatch), FR-CMP-05 |
| "Payback: **34.3 years**" next to "Machine B: payback n/a", taken from the file | It's a workbook formula of unknown approval status, and B's value is an error caused by a "n/a" upstream | V-F01/V-F05, DA-14 (approved formulas only) |

---

## 3. What can be extracted programmatically (plain code, exact)

These items can be read **exactly and repeatably** from the file without AI, because the `.xlsx` format stores them explicitly.

| Item | How | Reliability |
|---|---|---|
| Sheet names, order, visibility (visible / hidden / very hidden) | Workbook structure | Exact |
| Every cell's address, raw value and type (number, text, date, boolean, error) | Cell layer | Exact |
| Formula text **and** last calculated (cached) value | Read the file twice: once for formulas, once for stored results | Exact, *if* the file was last saved by Excel (see §9) |
| Number format (%, currency, decimals, dates) | Cell style | Exact |
| Merged ranges | Sheet structure | Exact |
| Hidden rows, columns and sheets | Sheet structure | Exact |
| Cell comments / notes | Comment parts | Exact |
| Named ranges (`Changeovers` → `Assumptions!B5`) | Defined names | Exact |
| Excel Tables (name, range, headers) | Table parts | Exact |
| Data-validation dropdowns and their source lists | Sheet structure | Exact |
| Cell fill / font colour, conditional-formatting rules | Styles | Exact (the *meaning* is not) |
| Charts: type, title, and the **cell ranges** each series uses | Chart XML parts (read directly; common spreadsheet libraries drop them) | Exact for references; rendered look not needed |
| Presence of macros (`vbaProject.bin`), external links, pivot tables, images | Package contents | Exact |
| File fingerprint (SHA-256) | Whole file | Exact |
| **Formula dependencies** (which cells a formula uses, including other sheets and named ranges) | Parsing formula text | Exact for normal references; partial for dynamic functions (`INDIRECT`, `OFFSET`) |
| Numbers inside text using **fixed patterns** ("max. 800", "1,300–1,650", "up to 30 %") | Rule-based patterns plus a qualifier/unit word list | High, and anything ambiguous is flagged |
| Table regions using heuristics (blocks of filled cells, header rows by formatting) | Layout rules | Good for clean sheets, weaker for messy ones; the user confirms |

---

## 4. What requires AI interpretation (with user confirmation)

The AI is used where the question is **"what does this mean?"** rather than **"what is in this cell?"**. Every AI result is a *proposal* that a user confirms (PRD FR-AIU-03).

| Question | Example from the synthetic file | Why code alone isn't enough |
|---|---|---|
| Which items are the compared **entities**? | "Machine A (offered)", "Current machine (customer)" | Names vary freely. Customer vs offered machines are only distinguishable by wording. |
| Which rows/columns are **metrics**, and what is their standard meaning? | "Avg. job changeover time" = changeover time; "Energiebedarf" = energy demand | Synonyms, abbreviations, German/English mix |
| Which column holds **units / notes / qualifiers** for which value? | Column E = notes for column D | Depends on layout conventions |
| What is the **layout** (matrix, long list, key-value, mixed)? | `Machine Comparison` vs `Optionen` | Heuristics give candidates; meaning decides |
| **Cross-sheet entity matching** | "Machine A" in `Optionen` = "Machine A (offered)" | Text differs slightly |
| **Is a metric "higher is better"?** | Speed ↑ good; changeover time ↓ good | Domain knowledge |
| **Sensitivity hints** | "Internal margin (do not show customer)" | Natural-language warning |
| **Meaning of formatting / comments / footnotes** | Green fill = best; comment "typical 480"; footnote on "max." | Free text |
| **Which rows are inputs vs results vs assumptions** | `Assumptions!D` column "Customer input" / "Assumption" | Wording-based |

**Rules for AI use** (from PRD §10):
- The AI receives a **compact description** of the structure: headers, labels, units, formats, cell addresses, data types. It **does not need the actual values** for most tasks. Leaving values out reduces the confidential data sent to the AI provider (data minimisation) and removes the chance of the AI echoing or altering a number. Where a value is genuinely needed (e.g. "is 0.25 a percent?"), only that cell is sent.
- The AI answers in a **fixed JSON structure** that refers to **cell addresses**, never to values (§6.4).
- Spreadsheet text is treated as data, never as instructions (prompt-injection defence).

---

## 5. What deterministic code must calculate

| Calculation | Rule |
|---|---|
| Normalising values: text → number, ranges → min/max, % formats → ratio, dates → ISO | Code with fixed, tested rules. Anything ambiguous is flagged, never guessed. |
| Differences: absolute and % vs baseline | Code. Only when units match and qualifiers are comparable (V-Q02). Baseline 0 or missing gives "n/a". |
| Rankings ("best value") | Code, using the confirmed "higher/lower is better" setting |
| Totals, averages (if ever needed) | Code; missing values excluded and disclosed |
| Rounding for display | Code. Keep full precision internally and round once at display. Rounding never hides a difference (DA-09). |
| Business-value formulas (ROI, TCO, payback, savings) | **Only** W&H-approved formulas implemented as tested code (DA-14). **None exist yet.** |
| Excel's own formulas | **We do not re-calculate them in the MVP.** We use the value Excel stored, show the formula as provenance, and flag errors, missing cached values and suspicious patterns. *(Optional later: re-check simple formulas with a formula evaluator to detect stale values.)* |
| Number verification of AI text and exported slides | Code: every number on a slide must match a fact or a calculation result |

**Why we don't re-calculate Excel formulas ourselves (MVP):** re-implementing Excel's calculation engine is large, error-prone, and would create a second "truth" that could disagree with what the rep sees in Excel. The stored result is what the author saw and accepted.

---

## 6. Standardised internal data structure (canonical model)

### 6.1 The idea in plain language

Every workbook, whatever its layout, is converted into the same **four layers**:

```
Layer 1  RAW CELLS        exactly what is in the file, cell by cell (lossless)
   │
Layer 2  STRUCTURE        detected tables, header paths, row groups, footnotes
   │
Layer 3  MAPPING          meaning: entities, metrics, units, qualifiers  ← AI proposes, user confirms
   │
Layer 4  FACTS            one record per (entity × metric) value, with full source reference
   │
   ├──► CALCULATIONS      deterministic results built only from facts
   └──► SLIDE BINDINGS    every number on a slide points to a fact or calculation
```

A matrix sheet and a long-list sheet look completely different in Excel, but both end up as identical **fact** records. All later features (comparison, insights, slides, chat edits) work **only** on facts.

### 6.2 Core objects

| Object | Purpose | Key fields |
|---|---|---|
| `SourceFile` | One uploaded workbook version | id, name, sha256, uploader, time, flags (macros, external links), sheets, defined names |
| `RawCell` | One non-empty cell, lossless | file, sheet, address, type, raw value, cached value, formula, number format, comment, merged-into, hidden, fill |
| `Region` | One detected table | sheet, range, layout type, header rows, header paths, row groups, excluded rows, footnotes |
| `Mapping` | Meaning of a region | entities, metrics, unit sources, qualifier sources, links; status *proposed / confirmed*; version |
| `Entity` | A thing being compared | id, label, kind (offered machine / current machine / option / competitor *if allowed*) |
| `Metric` | A measured property | id, label, standard key, unit, higher-is-better, category, sensitivity |
| `Fact` | One value of one metric for one entity | value object (number / range / text / missing / error), unit, qualifier, annotations, **source**, issues, status |
| `Calculation` | Our deterministic result | operation, inputs (fact ids), preconditions, result, warnings, engine version |
| `Issue` | A validation finding | rule, severity, location, message, status (open / acknowledged / resolved) |
| `SlideBinding` | Link from a slide element to facts | slide, element, template text, rendered text, bound fact/calculation ids, author (AI/user), review status |

### 6.3 Sample JSON: source file

```json
{
  "file_id": "file_01",
  "original_name": "SYNTHETIC_machine_comparison_v1.xlsx",
  "sha256": "95299db1cc7aa1f00aad9c9bccebcb1632f8ae18b334037fcd336711999dd8b5",
  "uploaded_by": "user_123",
  "uploaded_at": "2026-11-25T10:15:00Z",
  "format": "xlsx",
  "flags": { "has_macros": false, "has_external_links": false, "has_pivots": false, "has_charts": true },
  "sheets": [
    { "sheet_id": "sh_1", "name": "Cover",              "index": 0, "state": "visible", "used_range": "A1:F8" },
    { "sheet_id": "sh_2", "name": "Machine Comparison", "index": 1, "state": "visible", "used_range": "A1:I15" },
    { "sheet_id": "sh_3", "name": "Assumptions",        "index": 2, "state": "visible", "used_range": "A1:D9" },
    { "sheet_id": "sh_4", "name": "Value Calculation",  "index": 3, "state": "visible", "used_range": "A1:G12" },
    { "sheet_id": "sh_5", "name": "Optionen",           "index": 4, "state": "visible", "used_range": "A1:F11" },
    { "sheet_id": "sh_6", "name": "Lists",              "index": 5, "state": "hidden",  "used_range": "A1:A3" }
  ],
  "defined_names": { "Changeovers": "Assumptions!$B$5", "Hours": "Assumptions!$B$4", "SubstrateCost": "Assumptions!$B$6",
                     "LabourRate": "Assumptions!$B$8", "Efficiency": "Assumptions!$B$7", "NewJobTypes": "Assumptions!$B$9" },
  "charts": [
    { "chart_id": "ch_1", "sheet": "Value Calculation", "type": "column", "title": "Max. web speed (SYNTHETIC)",
      "series": [ { "values_ref": "('Machine Comparison'!$D$5,'Machine Comparison'!$F$5,'Machine Comparison'!$H$5)" } ] }
  ]
}
```

### 6.4 Sample JSON: raw cells (Layer 1, lossless)

```json
[
  { "ref": { "file_id": "file_01", "sheet": "Machine Comparison", "cell": "D5" },
    "type": "number", "value": 600, "number_format": "#,##0", "formula": null,
    "comment": "Mechanical maximum. Typical production speed approx. 480 m/min.",
    "fill": "FFC6EFCE", "hidden": false, "merged_into": null },

  { "ref": { "file_id": "file_01", "sheet": "Machine Comparison", "cell": "D6" },
    "type": "text", "value": "1,300–1,650", "number_format": "General", "formula": null },

  { "ref": { "file_id": "file_01", "sheet": "Machine Comparison", "cell": "A6" },
    "type": "empty", "value": null, "merged_into": "A5:A7" },

  { "ref": { "file_id": "file_01", "sheet": "Value Calculation", "cell": "C4" },
    "type": "formula", "formula": "='Machine Comparison'!D8*Changeovers/60",
    "cached_type": "number", "cached_value": 500.0, "number_format": "#,##0" },

  { "ref": { "file_id": "file_01", "sheet": "Value Calculation", "cell": "C10" },
    "type": "formula", "formula": "=C4/NewJobTypes",
    "cached_type": "error", "cached_value": "#DIV/0!" }
]
```

### 6.5 Sample JSON: detected structure (Layer 2)

```json
{
  "region_id": "reg_mc_1",
  "sheet": "Machine Comparison",
  "range": "A3:I13",
  "layout": "matrix_entities_in_columns",
  "detected_by": "heuristic",
  "header_rows": [3, 4],
  "label_columns": { "category": "A", "parameter": "B", "unit": "C" },
  "columns": [
    { "col": "D", "header_path": ["Machine A (offered)", "Value"],          "role": "value" },
    { "col": "E", "header_path": ["Machine A (offered)", "Note"],           "role": "note", "applies_to": "D" },
    { "col": "F", "header_path": ["Machine B (offered)", "Value"],          "role": "value" },
    { "col": "G", "header_path": ["Machine B (offered)", "Note"],           "role": "note", "applies_to": "F" },
    { "col": "H", "header_path": ["Current machine (customer)", "Value"],   "role": "value" },
    { "col": "I", "header_path": ["Current machine (customer)", "Note"],    "role": "note", "applies_to": "H" }
  ],
  "row_groups": [
    { "label": "Performance", "rows": [5, 6, 7], "source": "A5:A7 (merged)" },
    { "label": "Changeover",  "rows": [8, 9],    "source": "A8:A9 (merged)" },
    { "label": "Energy",      "rows": [10],      "source": "A10" },
    { "label": "Commercial",  "rows": [11, 12],  "source": "A11:A12 (merged)" }
  ],
  "excluded_rows": [ { "row": 13, "reason": "hidden_row", "label": "Internal margin (do not show customer)" } ],
  "footnotes": [ { "cell": "A15", "text": "* Values marked 'max.' are mechanical maximum speeds; actual speed depends on job and material.",
                   "applies_to": "unresolved — user to confirm (likely rows with qualifier 'max.')" } ]
}
```

### 6.6 Sample JSON: AI mapping proposal (Layer 3)

The AI output contains **labels and cell addresses only, no values**. It is checked against a schema and then shown to the user for confirmation.

```json
{
  "mapping_id": "map_01",
  "region_id": "reg_mc_1",
  "status": "proposed",
  "proposed_by": { "type": "ai", "model": "<model-id>", "prompt_version": "map-v1" },
  "entities": [
    { "entity_id": "ent_A",   "label": "Machine A (offered)",        "kind": "offered_machine",          "source_cell": "D3", "confidence": "high" },
    { "entity_id": "ent_B",   "label": "Machine B (offered)",        "kind": "offered_machine",          "source_cell": "F3", "confidence": "high" },
    { "entity_id": "ent_CUR", "label": "Current machine (customer)", "kind": "customer_current_machine", "source_cell": "H3", "confidence": "high",
      "suggested_role": "baseline" }
  ],
  "metrics": [
    { "metric_id": "met_web_speed_max", "row": 5, "label": "Max. web speed", "standard_key": "web_speed",
      "unit_cell": "C5", "unit": "m/min", "higher_is_better": true, "category": "Performance", "confidence": "high" },
    { "metric_id": "met_print_width", "row": 6, "label": "Print width", "standard_key": "print_width",
      "unit_cell": "C6", "unit": "mm", "higher_is_better": null, "category": "Performance", "confidence": "high",
      "note": "Not obviously better/worse; depends on customer need — user to decide" },
    { "metric_id": "met_changeover_time", "row": 8, "label": "Avg. job changeover time", "standard_key": "changeover_time",
      "unit_cell": "C8", "unit": "min", "higher_is_better": false, "category": "Changeover", "confidence": "high" },
    { "metric_id": "met_internal_margin", "row": 13, "label": "Internal margin (do not show customer)",
      "sensitivity": "confidential_internal", "include": false, "confidence": "high",
      "reason": "Label says 'do not show customer' and row is hidden" }
  ],
  "qualifier_sources": [ { "note_column": "E", "for_value_column": "D" }, { "note_column": "G", "for_value_column": "F" },
                         { "note_column": "I", "for_value_column": "H" } ],
  "cross_sheet_links": [
    { "sheet": "Optionen", "column": "A", "header": "Maschine",
      "matches": { "Machine A": "ent_A", "Machine B": "ent_B" }, "confidence": "medium" }
  ],
  "questions_for_user": [
    "Does footnote A15 apply to all values marked 'max.'?",
    "Should the cell comment on D5 ('typical approx. 480 m/min') be ignored, shown as a note, or used as a separate fact?"
  ]
}
```

### 6.7 Sample JSON: facts (Layer 4)

**a) A plain value with a qualifier and a comment that contains a different number**
```json
{
  "fact_id": "fact_f01_mc_D5",
  "entity_id": "ent_A",
  "metric_id": "met_web_speed_max",
  "value": { "type": "number", "number": 600 },
  "unit": "m/min",
  "qualifier": { "kind": "maximum", "text": "max.", "source_cell": "Machine Comparison!E5" },
  "annotations": [
    { "kind": "cell_comment", "source_cell": "Machine Comparison!D5",
      "text": "Mechanical maximum. Typical production speed approx. 480 m/min.",
      "contains_other_numbers": [480],
      "handling": "shown to user; not a fact unless user promotes it" }
  ],
  "source": { "file_id": "file_01", "file_sha256": "95299db1…dd8b5", "sheet": "Machine Comparison",
              "cell": "D5", "origin": "literal_value", "excel_display": "600", "number_format": "#,##0" },
  "status": "confirmed", "mapping_id": "map_01", "mapping_version": 1,
  "confirmed_by": "user_123", "confirmed_at": "2026-11-25T10:22:00Z"
}
```

**b) A range stored as text**
```json
{
  "fact_id": "fact_f01_mc_D6", "entity_id": "ent_A", "metric_id": "met_print_width",
  "value": { "type": "range", "min": 1300, "max": 1650, "raw_text": "1,300–1,650",
             "parse_rule": "range_en_thousands_dash" },
  "unit": "mm",
  "qualifier": { "kind": "configuration_dependent", "text": "range by config", "source_cell": "Machine Comparison!E6" },
  "source": { "file_id": "file_01", "sheet": "Machine Comparison", "cell": "D6", "origin": "parsed_from_text" },
  "issues": ["iss_003"], "status": "confirmed"
}
```

**c) Missing values: the three forms found**
```json
[
  { "fact_id": "fact_f01_mc_D10", "entity_id": "ent_A", "metric_id": "met_energy",
    "value": { "type": "missing", "reason": "empty_cell" },
    "qualifier": { "kind": "note", "text": "to be provided", "source_cell": "Machine Comparison!E10" },
    "source": { "sheet": "Machine Comparison", "cell": "D10" } },

  { "fact_id": "fact_f01_mc_F9", "entity_id": "ent_B", "metric_id": "met_startup_waste",
    "value": { "type": "missing", "reason": "marked_not_available", "raw_text": "n/a" },
    "source": { "sheet": "Machine Comparison", "cell": "F9" } },

  { "fact_id": "fact_f01_mc_H11", "entity_id": "ent_CUR", "metric_id": "met_investment",
    "value": { "type": "missing", "reason": "marked_not_applicable", "raw_text": "—" },
    "source": { "sheet": "Machine Comparison", "cell": "H11" } }
]
```

**d) A value calculated by an Excel formula (we keep Excel's result and record the formula's inputs)**
```json
{
  "fact_id": "fact_f01_vc_C4", "entity_id": "ent_A", "metric_id": "met_annual_changeover_time",
  "value": { "type": "number", "number": 500.0 },
  "unit": "h/yr",
  "source": {
    "file_id": "file_01", "sheet": "Value Calculation", "cell": "C4",
    "origin": "excel_formula_cached_value",
    "formula": "='Machine Comparison'!D8*Changeovers/60",
    "precedents": [
      { "sheet": "Machine Comparison", "cell": "D8", "fact_id": "fact_f01_mc_D8" },
      { "defined_name": "Changeovers", "sheet": "Assumptions", "cell": "B5", "fact_id": "fact_f01_as_B5" }
    ]
  },
  "formula_status": "workbook_formula_not_approved_by_wh",
  "status": "confirmed"
}
```

**e) An Excel formula that silently turned "missing" into 0**
```json
{
  "fact_id": "fact_f01_vc_C8", "entity_id": "ent_A", "metric_id": "met_annual_energy",
  "value": { "type": "number", "number": 0 },
  "source": { "sheet": "Value Calculation", "cell": "C8", "origin": "excel_formula_cached_value",
              "formula": "='Machine Comparison'!D10*Hours",
              "precedents": [ { "sheet": "Machine Comparison", "cell": "D10", "fact_id": "fact_f01_mc_D10", "precedent_state": "missing" } ] },
  "issues": ["iss_012"],
  "status": "blocked_until_reviewed"
}
```

**f) An Excel error result**
```json
{
  "fact_id": "fact_f01_vc_D5", "entity_id": "ent_B", "metric_id": "met_annual_startup_waste",
  "value": { "type": "error", "error": "#VALUE!" },
  "source": { "sheet": "Value Calculation", "cell": "D5", "formula": "='Machine Comparison'!F9*Changeovers" },
  "root_cause_hint": { "cell": "Machine Comparison!F9", "raw_text": "n/a" },
  "issues": ["iss_010"]
}
```

### 6.8 Sample JSON: a deterministic calculation (our code, not Excel)

```json
{
  "calc_id": "calc_0007",
  "operation": "difference_vs_baseline",
  "engine_version": "calc-lib 0.1.0",
  "inputs": [
    { "role": "subject",  "fact_id": "fact_f01_mc_D5", "value": 600, "unit": "m/min", "qualifier": "maximum" },
    { "role": "baseline", "fact_id": "fact_f01_mc_H5", "value": 300, "unit": "m/min", "qualifier": "measured_average" }
  ],
  "preconditions": { "same_unit": true, "comparable_qualifiers": false },
  "result": { "absolute": 300, "relative": 1.0 },
  "result_status": "not_like_for_like",
  "warnings": [ "QUALIFIER_MISMATCH: 'maximum' vs 'measured average' — difference must not be presented as a like-for-like gain" ]
}
```

### 6.9 Sample JSON: validation issue

```json
{
  "issue_id": "iss_012",
  "rule": "V-F04",
  "rule_name": "FORMULA_USES_EMPTY_CELL",
  "severity": "warning_blocking_use",
  "location": { "sheet": "Value Calculation", "cell": "C8" },
  "related": [ "Machine Comparison!D10" ],
  "message": "This formula uses an empty cell (Machine Comparison!D10, note: 'to be provided'). Excel treated it as 0, so the result 0 kWh/yr and the −100 % comparison in G8 are probably wrong.",
  "suggested_actions": [ "Fill in the value in Excel and re-upload", "Exclude this metric", "Acknowledge (requires reason)" ],
  "status": "open"
}
```

### 6.10 Sample JSON: slide binding (traceability on the slide)

```json
{
  "slide_id": "sld_03",
  "element_id": "txt_insight_1",
  "element_type": "text",
  "template_text": "{{fact:fact_f01_mc_D5}} vs {{fact:fact_f01_mc_F5}} maximum web speed",
  "rendered_text": "max. 600 m/min vs max. 500 m/min maximum web speed",
  "bindings": [
    { "token": "fact:fact_f01_mc_D5", "rendered": "max. 600 m/min", "source_label": "SYNTHETIC_machine_comparison_v1.xlsx › Machine Comparison › D5" },
    { "token": "fact:fact_f01_mc_F5", "rendered": "max. 500 m/min", "source_label": "SYNTHETIC_machine_comparison_v1.xlsx › Machine Comparison › F5" }
  ],
  "authored_by": "ai",
  "review_status": "unreviewed",
  "number_check": { "numbers_in_text": [600, 500], "all_bound": true }
}
```
The AI writes the sentence with **tokens** (`{{fact:…}}`). Code replaces each token with the formatted value, unit and qualifier. The AI therefore never types a number itself.

---

## 7. Traceability design: from Excel cell to slide and back

### 7.1 The chain

```
Excel cell                Fact                     Calculation (optional)     Slide element            Exported PPTX
──────────────            ─────────────            ──────────────────────     ──────────────           ──────────────────
file sha256 + sheet  ──►  fact_id               ──► calc_id (inputs =    ──►   binding tokens     ──►   number + speaker
+ cell + raw value        value, unit,              fact_ids, engine            → rendered text          note "Source: file ›
+ formula + cached        qualifier,                version)                    review status            sheet › cell"
value                     mapping version
```

### 7.2 Design rules

| # | Rule |
|---|---|
| T-1 | **Immutable sources.** The original file is stored once and never changed. Its SHA-256 is part of every source reference. A re-upload creates a **new** file version. It never overwrites. |
| T-2 | **Stable IDs.** `fact_id` is derived from (file version, sheet, cell), so the same cell always maps to the same fact within a file version. |
| T-3 | **Formula lineage.** For formula cells we store the formula and its precedent cells, resolving named ranges and cross-sheet references. A slide value can then be explained in steps: *"500 h/yr = changeover 25 min (Machine Comparison D8) × 1,200 changeovers (Assumptions B5) ÷ 60"*. |
| T-4 | **Bindings, not copies.** Slides store references to facts plus rendered text. Re-rendering always comes from the fact store. |
| T-5 | **Snapshot per deck version.** Each deck version records the file versions and mapping version it used (PRD FR-VER-03). Old decks stay explainable after new uploads. |
| T-6 | **Visible in three places:** "show source" in the preview; speaker notes in the exported PPTX (optional); a sources appendix slide (optional). |
| T-7 | **Closed-loop verification.** After export, code re-reads the PPTX file, finds every number, and checks it against the bindings. Any number that doesn't match is reported (PRD FR-EXP-05). |
| T-8 | **Manual changes leave a trail.** Overrides and unsourced typed numbers carry user, time and reason (PRD DA-07). |

---

## 8. Validation rules

Severity: **B** = blocking, **W** = warning (must acknowledge or resolve), **I** = info. These rules refine PRD FR-VAL-01…12. New rules found through the synthetic analysis are marked ★.

### 8.1 File & structure (V-S)
| ID | Rule | Sev. | Synthetic example |
|---|---|---|---|
| V-S01 | Unsupported, corrupt or password-encrypted file | B | — |
| V-S02 | Macros present → values only, macros never run | I | — |
| V-S03 | External workbook links → cached values only, marked "external" | W | — |
| V-S04 | Hidden or very-hidden sheets → shown, excluded by default | I | `Lists` |
| V-S05 ★ | Hidden rows/columns **inside a selected table** → excluded by default, listed | W | Row 13 |
| V-S06 | Merged ranges → value taken from the top-left cell and applied across the range (headers, categories) | I | 11 ranges |
| V-S07 | Multi-row headers → combined into header paths; user confirms | I | Rows 3–4 |
| V-S08 | No table detected on a selected sheet | B | — |
| V-S09 | Pivot tables, images of tables or charts only (no cell data) | I | — |

### 8.2 Values (V-V)
| ID | Rule | Sev. | Synthetic example |
|---|---|---|---|
| V-V01 | Excel error values (`#VALUE!`, `#DIV/0!`, `#N/A`, `#REF!`, `#NAME?`, `#NUM!`, `#NULL!`, `#SPILL!`, `#CALC!`) | W | VC D5, D6, D9, C10 |
| V-V02 | Number stored as text → parsed with a rule, user confirms | W | MC H8 `"60"` |
| V-V03 | Ambiguous separators (`1.250` = 1.25 or 1250?) | W (B if unresolved) | Optionen D9 `"1.250,5"` (unambiguous, German format) |
| V-V04 | Range in text → stored as range | I | MC D6 |
| V-V05 | Qualifier inside text (`max.`, `up to`, `approx.`, `≥`, `bis zu`, `ca.`) → split into qualifier + number | I | Optionen D4 `"up to 30 %"` |
| V-V06 ★ | Different "missing" markers (blank, `n/a`, `—`, `-`, `tbd`, `k.A.`) → all become *missing*, with the reason kept | I | MC D10, F9, H11 |
| V-V07 | Duplicate entity × metric | W | — |
| V-V08 | Outlier (e.g. ≥ 10× the median of a metric) → info only, never corrected | I | — |
| V-V09 ★ | Percent ambiguity: 0.25 with % format vs 25 without format vs "25 %" text | W | Optionen D6 vs D4 |
| V-V10 ★ | Number inside a comment or note that differs from the cell value | I | MC D5 comment "480" |

### 8.3 Units, currency & qualifiers (V-U, V-Q)
| ID | Rule | Sev. | Synthetic example |
|---|---|---|---|
| V-U01 | Numeric metric without a unit | W | — |
| V-U02 | Mixed units within one metric across sources | W; no numeric comparison | m/min vs ft/min |
| V-U03 ★ | Mixed currencies in one metric or column | W; no sums or comparisons | Optionen EUR vs USD |
| V-U04 ★ | Currency defined in two places that disagree (cell format vs a "Currency" field) | W | — (both EUR here) |
| V-Q01 | Qualifier lost: a value with a qualifier is shown without it | B at export | — |
| V-Q02 ★ | Comparison between different qualifiers (max vs measured avg) | W; "not like-for-like" | MC D5 vs H5 |

### 8.4 Formulas (V-F)
| ID | Rule | Sev. | Synthetic example |
|---|---|---|---|
| V-F01 | Formula with error result | W | VC D5 … C10 |
| V-F02 | Formula with **no cached value** (file not last saved by Excel) | W; value unavailable | — (see §9) |
| V-F03 ★ | **Error propagation**: show the root-cause cell | I | VC D5 ← MC F9 "n/a" |
| V-F04 ★ | **Formula uses an empty or "missing" cell** (Excel treats it as 0) | W (blocks use of that value until reviewed) | VC C8 → G8 = −100 % |
| V-F05 ★ | **Inconsistent row/column**: typed value among formulas | W | VC E7 = 58200 |
| V-F06 | Volatile/dynamic references (`INDIRECT`, `OFFSET`, `NOW`, `TODAY`, `RAND`) → lineage incomplete or value may be stale | W | — |
| V-F07 | Formula references a hidden or confidential cell | W | — |

### 8.5 Cross-sheet & mapping (V-X, V-M)
| ID | Rule | Sev. | Synthetic example |
|---|---|---|---|
| V-X01 | Same entity × metric with different values in different sheets or files | W (must resolve) | — |
| V-X02 | Entity names that almost match across sheets ("Machine A" vs "Machine A (offered)") → match proposed, user confirms | I | Optionen ↔ MC |
| V-M01 | Mapping not confirmed | B (no generation) | — |
| V-M02 | Low-confidence mapping items not reviewed | W | — |

### 8.6 Confidentiality (V-C) ★
| ID | Rule | Sev. | Synthetic example |
|---|---|---|---|
| V-C01 ★ | Labels such as "internal", "do not show", "confidential", "margin", "intern", "vertraulich", "nicht zeigen" → metric marked confidential and excluded | W | MC row 13 |
| V-C02 ★ | Confidential facts can never be bound to a slide without an explicit, audited override (if W&H allows one at all) | B | — |

---

## 9. Supporting different Excel formats and layouts

### 9.1 File formats

| Format | Recommendation | Notes |
|---|---|---|
| `.xlsx` | **Must** | Native modern format; everything in §3 is readable. |
| `.xlsm` | **Should** | Same as `.xlsx` plus macros. **Macros are never executed.** Values only. |
| `.xltx` / `.xltm` (templates) | Could | Same reader. |
| `.xls` (Excel 97–2003) | Could (NCC) | Older binary format. Needs a different reader, or conversion in an isolated environment. Recommended answer: ask users to "Save as .xlsx". |
| `.xlsb` (binary) | Could (NCC) | Readers are limited (formats and comments often missing). Recommend "Save as .xlsx". |
| `.csv` | Could | No formulas, formats, units, merges or comments. German CSVs often use `;` as separator and `,` as the decimal mark, so they need detection plus user confirmation. |
| Google Sheets / LibreOffice | Via "Download as .xlsx" | Such files may lack cached formula values (V-F02). |
| Password-encrypted | Reject | The user removes the password. Sheet *protection* (no password needed to read) is fine. |

### 9.2 Layout types and how we handle each

| Layout | Example | Detection | Conversion to facts |
|---|---|---|---|
| **Matrix, entities in columns** | `Machine Comparison` | Heuristic + AI | Each value cell becomes a fact (entity = column header path, metric = row label) |
| **Matrix, entities in rows** (transposed) | Machines down, metrics across | Heuristic + AI | Same, with the axes swapped |
| **Long list / tidy** | `Optionen` (entity, option, metric, value, unit) | Excel Table headers + AI | Each row becomes a fact |
| **Key → value** | `Cover`, `Assumptions` | Two- to four-column pattern | Each row becomes a fact or a project-level parameter |
| **Several tables on one sheet** | Blocks separated by blank rows | Region detection | Each region is processed separately |
| **Free-form "report" sheet** | Text, merged blocks, scattered numbers | Low confidence | The user selects ranges by hand. Lower automation is accepted. |

### 9.3 Template fingerprinting (PROPOSED, Should)
If W&H uses recurring templates, we store a **fingerprint** of the structure (sheet names, header texts, positions) once the user confirms a mapping. When a file with the same fingerprint is uploaded, the confirmed mapping is suggested again. This saves time and makes results more consistent. The user still confirms each time. **[PENDING W&H FILES: are templates reused?]**

### 9.4 Processing pipeline (summary)

| Stage | Who | Output |
|---|---|---|
| 1. Ingest & security checks | Code | `SourceFile`, flags |
| 2. Read cells (formulas + cached values) | Code | `RawCell` layer |
| 3. Detect regions, merges, header paths | Code (heuristics) | `Region` candidates |
| 4. Normalise values (text-numbers, ranges, %, qualifiers, units) | Code (rules + word lists) | Normalised values + issues |
| 5. Interpret meaning | **AI** (structure only, minimal values) | `Mapping` proposal |
| 6. Validate | Code | `Issue` list |
| 7. Review & confirm | **User** | Confirmed `Mapping` |
| 8. Build facts | Code | `Fact` store (versioned) |

---

## 10. Edge cases and technical limitations

### 10.1 Edge cases (beyond PRD §13)

| # | Edge case | Handling |
|---|---|---|
| X-01 | Formula results missing because the file was produced by a tool other than Excel (e.g. generated by another system, exported from Google Sheets) | V-F02; value "unavailable"; ask the user to open and save in Excel |
| X-02 | Stale cached values (calculation set to manual in Excel) | Can't be fully detected without re-calculation. Flag files whose calc mode is "manual" (stored in the workbook). Optional future re-check. |
| X-03 | Dynamic arrays / spilled ranges / `LAMBDA` / `LET` | Read the cached values. Lineage may be partial (V-F06). |
| X-04 | `INDIRECT` / `OFFSET` references | Lineage can't be resolved statically, so flagged |
| X-05 | Shared formulas (Excel stores one formula for a block) | The reader must expand them per cell. Verify with real Excel-saved files. |
| X-06 | Dates stored as serial numbers; 1900 vs 1904 date system | Read via number format and the workbook date system |
| X-07 | Floating-point artefacts (`0.30000000000000004`) | Keep the raw value; round once for display using the cell's format |
| X-08 | Rich text (bold "max." inside a cell) | Use the plain text; keep formatting only if needed |
| X-09 | Unicode look-alikes: en dash `–`, minus `−`, non-breaking spaces, `≈` | Normalisation table |
| X-10 | Very large or wide files (e.g. > 100k cells) | Streaming read mode; region detection on samples; size limits |
| X-11 | Images of tables or screenshots inside Excel | Not extracted (no OCR in MVP); user informed |
| X-12 | Pivot tables | Read the displayed (cached) cells; no pivot logic |
| X-13 | Conditional formatting that carries meaning (red/green) | Recorded; meaning **not** inferred automatically; may be suggested by AI as a note |
| X-14 | Footnote markers (`*`, `¹`) linking values to notes | Detected; the link is proposed by AI and confirmed by the user |
| X-15 | Same file uploaded with small changes (v3 → v4) | New file version; cell-level change report (PRD J-ALT-1) |
| X-16 | German and English mixed in one workbook | AI maps both; glossary helps; display language chosen by the user |
| X-17 | Instructions hidden in cell text (prompt injection) | Treated as data (AI-04); test files include such text |
| X-18 | Confidential data in hidden rows/sheets or in comments | V-S05, V-C01, V-C02 |

### 10.2 Technical limitations (honest list)

| # | Limitation | Consequence | Mitigation |
|---|---|---|---|
| L-1 | We **trust Excel's stored results** and don't re-calculate | If the stored value is stale, we show a stale value | Flag manual calc mode; optional verification later; the rep owns the source file |
| L-2 | Common spreadsheet libraries **don't load existing charts** | Chart info must be read from the file's internal XML | Planned: read chart references directly (verified on the synthetic file) |
| L-3 | Some libraries return Excel **errors as plain text** (e.g. `"#VALUE!"`) | An error could be confused with a cell that literally contains that text | Use the cell's stored type ("error") from the file, not just the text |
| L-4 | Layout detection is **heuristic** | Messy sheets need manual range selection | Confirmation step; template fingerprinting |
| L-5 | AI interpretation is **probabilistic** | Mislabelled metrics possible | Confidence display, mandatory confirmation, test sets, glossary |
| L-6 | **Formatting meaning** (colours) and **free-text notes** can't be interpreted with certainty | Information could be missed | Show them to the user; never act on them automatically |
| L-7 | Our synthetic file was written by `xlsxwriter`, **not by Excel** (its workbook settings include `fullCalcOnLoad="1"`, i.e. "recalculate everything when opened") | Real Excel files may store things differently (shared formulas, extra metadata, calc chains) | **Must be re-validated on real W&H files** |
| L-8 | The simple text-to-number check produced **false positives** in our inspection (`"Demo Opportunity 001"`, `"v3"` looked numeric) | Over-warning | Restrict checks to selected data regions and use AI/context for labels |
| L-9 | `.xls` / `.xlsb` / CSV lose information | Lower fidelity | Recommend `.xlsx` |

---

## 11. Feasibility verdict

| Capability | Feasibility | Confidence | Depends on |
|---|---|---|---|
| Lossless cell extraction (values, formulas, cached results, formats, merges, comments, hidden, names, tables) | ✅ Feasible | **High** | Files saved by Excel |
| Cell-level traceability end-to-end (cell → fact → slide → PPTX) | ✅ Feasible | **High** | Design in §6–§7 |
| Detection of the issues found (errors, blanks-as-zero, typed-over formulas, mixed units/currency, hidden confidential rows) | ✅ Feasible | **High** | Rule catalogue §8 |
| Layout detection for clean matrix / list / key-value sheets | ✅ Feasible | **Medium–High** | **[PENDING W&H FILES]** real variety |
| AI interpretation of entities, metrics, units, qualifiers | ✅ Feasible with confirmation step | **Medium** | Label quality, language mix, glossary |
| Fully automatic processing without user confirmation | ❌ Not recommended | — | Conflicts with accuracy principle |
| Re-calculating Excel formulas ourselves | ⚠️ Possible but not recommended for MVP | Low value / high risk | — |
| Business-value calculations (ROI, TCO, payback) | ⏸ Blocked | — | W&H-approved formulas |

**Overall:** extracting the data, validating it and tracing it end to end is **technically feasible**, and the risks are known and manageable. The **biggest remaining uncertainty is how varied and messy W&H's real files are.** That decides how much interpretation is automated and how much the user does by hand.

---

## 12. Checklist for analysing real W&H files [PENDING W&H FILES]

To be filled in per file once samples arrive. The originals stay untouched: we record their checksums and work on copies only.

| # | Item | File 1 | File 2 | File 3 |
|---|---|---|---|---|
| 0 | File name, size, SHA-256, last saved by (app/version) | | | |
| 1 | Number of sheets (visible / hidden / very hidden) | | | |
| 2 | Column names and data types per sheet | | | |
| 3 | Header structure (single / nested / transposed) | | | |
| 4 | Formulas: count, cross-sheet, named ranges, errors, missing caches, typed-over cells, volatile functions | | | |
| 5 | Merged cells: where and why | | | |
| 6 | Missing / inconsistent data: markers used | | | |
| 7 | Units, currencies, %: where stored, mixed? | | | |
| 8 | Relationships between sheets (formula links, name links) | | | |
| 9 | Comparison structure (matrix / long / key-value / free-form; baseline?) | | | |
| 10 | Charts, formatting with meaning, comments, footnotes | | | |
| 11 | Confidential content (prices, margins, customer data, internal notes) | | | |
| 12 | Language(s) and number locale | | | |
| 13 | Is it a reused template? (fingerprint) | | | |
| 14 | Issues found (rule IDs) | | | |

---

## 13. Excel-specific questions for W&H

1. Which Excel version is used, and are files ever produced by other tools (SAP export, Google Sheets, generated reports)?
2. Do the files use **macros**, **external links**, **Power Query** or **pivot tables**?
3. Is there a **standard template**, and is it versioned? Who maintains it?
4. How are **missing values** written (blank, n/a, —, tbd, k.A.)?
5. Where are **units and currencies** stored? Are imperial units or non-EUR currencies used?
6. How are **qualifiers** ("max.", "up to", "typical", "measured") written, and are footnotes or comments used for conditions?
7. Do files contain **internal-only data** (margins, internal prices, notes)? How is it marked?
8. Are the **calculation sheets** (savings, payback) approved by anyone? Can we treat their results as "W&H-approved", or only as "rep's workbook calculation"?
9. Which **languages** and **number formats** appear (German `1.250,5` vs English `1,250.5`)?
10. Is calculation mode ever set to **manual** in these workbooks?
11. Roughly how large are the files (sheets, rows, MB)?
12. Are files stored centrally (SharePoint/Teams) or locally by each rep?

---

## Appendix A: How the synthetic analysis was done
- The synthetic workbook was generated by a throwaway script (Python + `xlsxwriter`) in the session scratchpad, **outside** the project.
- A throwaway read-only inspection script (Python + `openpyxl`, plus reading the file's internal XML parts) produced the profile used in §2. The file checksum was the same before and after.
- Neither script is part of the product, and no parser code has been written (as instructed).

## Change log
| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-11-25 | First draft: generic feasibility + synthetic workbook analysis; awaiting W&H files |
