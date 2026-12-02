"""Validation rules (EXCEL_ANALYSIS.md §8). Each rule is a pure function returning findings.

Severity: blocking (stops confirmation) · warning (must be acknowledged) · info.
Messages are plain language, name the exact cell, and never invent a correction.
"""

import re
from collections import defaultdict
from collections.abc import Callable, Iterable
from decimal import Decimal

from app.excel.formulas import Ref, is_volatile, precedents
from app.excel.model import Cell, Workbook, ref
from app.excel.normalise import Normalised
from app.excel.regions import Region
from app.excel.values import CURRENCY_CODES, is_missing_marker, note_kind, numbers_in_text

CONFIDENTIAL = re.compile(
    r"\b(internal|intern|confidential|vertraulich|do not show|nicht zeigen|nur intern|margin|marge)\b",
    re.IGNORECASE,
)
# Qualifier kinds that must not be compared numerically with each other (V-Q02).
COMPARABILITY_KINDS = {"maximum", "minimum", "typical", "measured_average", "up_to"}

Issue = dict[str, object]


def issue(
    rule: str, severity: str, sheet: str, message: str, *, cell: str | None = None, range_: str | None = None,
    related: Iterable[str] = (), details: dict[str, object] | None = None,
) -> Issue:
    location: dict[str, str] = {"sheet": sheet}
    if cell:
        location["cell"] = cell
    if range_:
        location["range"] = range_
    return {
        "ruleId": rule, "severity": severity, "location": location, "related": list(related),
        "message": message, "details": details or {},
    }


def _addr(sheet: str, cell: str) -> str:
    return f"{sheet}!{cell}"


class RuleContext:
    def __init__(self, workbook: Workbook, regions: dict[int, list[Region]], normalised: list[Normalised]) -> None:
        self.workbook = workbook
        self.regions = regions
        self.normalised = normalised
        self._dependents: dict[Ref, list[Ref]] | None = None

    def cell(self, target: Ref) -> Cell | None:
        sheet = self.workbook.sheet(target[0])
        return sheet.get(target[1], target[2]) if sheet else None

    def dependents(self, target: Ref) -> list[Ref]:
        if self._dependents is None:
            self._dependents = defaultdict(list)
            for sheet in self.workbook.sheets:
                for cell in sheet.cells.values():
                    if cell.formula:
                        for p in precedents(cell.formula, sheet.name, self.workbook):
                            self._dependents[p].append((sheet.name, cell.row, cell.col))
        return self._dependents.get(target, [])


def _is_empty_or_missing(cell: Cell | None) -> bool:
    if cell is None or cell.effective_value is None:
        return True
    text = cell.text()
    return text is not None and is_missing_marker(text)


# --- Workbook and sheet structure (V-S) --------------------------------------------------------------

def rule_package(ctx: RuleContext) -> list[Issue]:
    out = []
    flags = ctx.workbook.flags
    first = ctx.workbook.sheets[0].name if ctx.workbook.sheets else ""
    if flags.get("hasMacros"):
        out.append(issue("V-S02", "info", first, "The workbook contains macros. They are never run; only stored values are read."))
    if flags.get("hasExternalLinks"):
        out.append(issue("V-S03", "warning", first,
                         "The workbook links to other workbooks. Linked values are used as last saved in Excel."))
    return out


def rule_hidden_sheets(ctx: RuleContext) -> list[Issue]:
    return [
        issue("V-S04", "info", s.name, f'Sheet "{s.name}" is hidden in Excel. It is shown here but excluded by default.')
        for s in ctx.workbook.sheets if s.visibility != "visible"
    ]


def rule_no_table(ctx: RuleContext) -> list[Issue]:
    return [
        issue("V-S08", "info", s.name, f'No table was found on sheet "{s.name}". Select a range manually if it holds data.')
        for s in ctx.workbook.sheets if s.cells and not ctx.regions.get(s.index)
    ]


def rule_hidden_rows(ctx: RuleContext) -> list[Issue]:
    out = []
    for sheet in ctx.workbook.sheets:
        for region in ctx.regions.get(sheet.index, []):
            for excluded in region.excluded_rows:
                row = int(str(excluded["row"]))
                label = excluded.get("label") or f"row {row}"
                out.append(issue(
                    "V-S05", "warning", sheet.name,
                    f'Row {row} ("{label}") is hidden in Excel. It is excluded by default.',
                    range_=f"{ref(row, region.bounds[1])}:{ref(row, region.bounds[3])}",
                    details={"row": row},
                ))
    return out


def rule_confidential(ctx: RuleContext) -> list[Issue]:
    out = []
    for sheet in ctx.workbook.sheets:
        for region in ctx.regions.get(sheet.index, []):
            for row in region.data_rows:
                matches = [
                    (len(text), ref(row, column.col), text)
                    for column in region.columns
                    if column.role == "label"
                    and (cell := sheet.get(row, column.col)) is not None
                    and (text := cell.text())
                    and CONFIDENTIAL.search(text)
                ]
                if matches:
                    _, cell_ref, text = max(matches)  # the most descriptive label in the row
                    out.append(issue(
                        "V-C01", "warning", sheet.name,
                        f'"{text}" looks confidential. This row is excluded from slides and from the AI.',
                        cell=cell_ref, details={"row": row},
                    ))
    return out


# --- Values (V-V) ----------------------------------------------------------------------------------

def rule_values(ctx: RuleContext) -> list[Issue]:
    out: list[Issue] = []
    missing_by_region: dict[tuple[str, str], list[str]] = defaultdict(list)
    for n in ctx.normalised:
        sheet = n.sheet.name
        cell = n.sheet.get(n.row, n.col)
        raw = cell.effective_value if cell else None
        value_type = n.value["type"]
        if value_type == "error" and cell is not None and cell.type != "formula":
            out.append(issue("V-V01", "warning", sheet, f'{n.cell_ref} contains the Excel error {raw}.', cell=n.cell_ref))
        elif value_type == "missing":
            if n.row not in n.sheet.hidden_rows:
                missing_by_region[(sheet, n.region.range)].append(n.cell_ref)
        elif value_type == "range":
            out.append(issue("V-V04", "info", sheet,
                             f'"{raw}" in {n.cell_ref} is read as a range from {n.value["min"]} to {n.value["max"]}.',
                             cell=n.cell_ref, details={"min": n.value["min"], "max": n.value["max"]}))
        elif n.qualifier and n.number:
            pct = " %" if n.number.percent else ""
            out.append(issue("V-V05", "info", sheet,
                             f'"{raw}" in {n.cell_ref} is read as {n.number.value}{pct} with the qualifier "{n.qualifier["text"]}".',
                             cell=n.cell_ref, details={"qualifier": n.qualifier, "number": n.number.value,
                                                       "percent": n.number.percent}))
        elif n.number and n.number.ambiguous:
            out.append(issue("V-V03", "warning", sheet,
                             f'"{raw}" in {n.cell_ref} could mean {n.number.value} or {n.number.alternative}. '
                             "Confirm which one is meant.",
                             cell=n.cell_ref, details={"candidates": [n.number.value, n.number.alternative]}))
        elif n.number:
            out.append(issue("V-V02", "warning", sheet,
                             f'{n.cell_ref} holds the text "{raw}", not a number. It is read as {n.number.value}. Please confirm.',
                             cell=n.cell_ref, details={"interpretation": n.number.value, "rule": n.number.rule}))
    for (sheet, region_range), cells in missing_by_region.items():
        out.append(issue("V-V06", "info", sheet,
                         f"{len(cells)} value(s) are missing ({', '.join(cells)}). They are shown as n/a, never as 0.",
                         range_=region_range, related=[_addr(sheet, c) for c in cells], details={"cells": cells}))
    return out


def rule_comments(ctx: RuleContext) -> list[Issue]:
    out = []
    for sheet in ctx.workbook.sheets:
        for cell in sheet.cells.values():
            if not cell.comment or not cell.is_number():
                continue
            value = Decimal(str(cell.effective_value))
            others = [n for n in numbers_in_text(cell.comment) if Decimal(n) != value]
            if others:
                out.append(issue("V-V10", "info", sheet.name,
                                 f"The comment on {cell.ref} mentions {', '.join(others)}, which differs from the cell value. "
                                 "The comment is shown to you but not used as a value.",
                                 cell=cell.ref, details={"comment": cell.comment, "numbers": others}))
    return out


def rule_duplicates(ctx: RuleContext) -> list[Issue]:
    out = []
    for sheet in ctx.workbook.sheets:
        for region in ctx.regions.get(sheet.index, []):
            label_cols = [c.col for c in region.columns if c.role == "label"]
            if not label_cols or region.layout == "free_form":
                continue
            seen: dict[tuple[str, ...], int] = {}
            for row in region.data_rows:
                key = tuple(
                    (c.effective_value or "") if (c := sheet.display_cell(row, col)) else "" for col in label_cols
                )
                if not any(key):
                    continue
                if key in seen:
                    out.append(issue("V-V07", "warning", sheet.name,
                                     f'Rows {seen[key]} and {row} have the same label "{" › ".join(k for k in key if k)}".',
                                     cell=ref(row, label_cols[-1]), details={"rows": [seen[key], row]}))
                else:
                    seen[key] = row
    return out


# --- Units, currency and qualifiers (V-U, V-Q) -----------------------------------------------------

def rule_units(ctx: RuleContext) -> list[Issue]:
    out = []
    for sheet in ctx.workbook.sheets:
        for region in ctx.regions.get(sheet.index, []):
            unit_cols = [c.col for c in region.columns if c.role == "unit"]
            value_cols = [c.col for c in region.columns if c.role == "value"]
            for ucol in unit_cols:
                currencies: dict[str, list[str]] = defaultdict(list)
                for row in region.data_rows:
                    unit = (c.text() or "").strip() if (c := sheet.get(row, ucol)) else ""
                    code = unit.split("/")[0].upper()
                    if code in CURRENCY_CODES:
                        currencies[code].append(ref(row, ucol))
                    if unit == "%":  # V-V09: a fraction stored without % format next to a % unit
                        for vcol in value_cols:
                            cell = sheet.get(row, vcol)
                            if cell and cell.is_number() and "%" not in cell.number_format:
                                v = Decimal(str(cell.effective_value))
                                if 0 < abs(v) < 1:
                                    as_percent = format((v * 100).normalize(), "f")
                                    out.append(issue(
                                        "V-V09", "warning", sheet.name,
                                        f"{cell.ref} is {v} with the unit %. Is it {as_percent} % or {v} %?",
                                        cell=cell.ref, details={"candidates": [as_percent, str(v)]},
                                    ))
                if len(currencies) > 1:
                    cells = [c for cs in currencies.values() for c in cs]
                    out.append(issue("V-U03", "warning", sheet.name,
                                     f"The unit column mixes currencies ({', '.join(sorted(currencies))}). "
                                     "These values won't be added up or compared.",
                                     range_=region.range, related=[_addr(sheet.name, c) for c in cells],
                                     details={"currencies": sorted(currencies)}))
    return out


def rule_qualifier_mismatch(ctx: RuleContext) -> list[Issue]:
    out = []
    for sheet in ctx.workbook.sheets:
        for region in ctx.regions.get(sheet.index, []):
            notes = [c for c in region.columns if c.role == "note" and c.applies_to]
            if len(notes) < 2:
                continue
            for row in region.data_rows:
                kinds: dict[str, list[str]] = defaultdict(list)
                for note in notes:
                    cell = sheet.get(row, note.col)
                    kind = note_kind(cell.text() if cell else None)
                    if kind in COMPARABILITY_KINDS and note.applies_to:
                        kinds[kind].append(ref(row, note.applies_to))
                if len(kinds) > 1:
                    described = "; ".join(f"{', '.join(cells)}: {kind.replace('_', ' ')}" for kind, cells in kinds.items())
                    out.append(issue("V-Q02", "warning", sheet.name,
                                     f"Row {row} mixes different kinds of values ({described}). "
                                     "They will be flagged as not like-for-like wherever compared.",
                                     range_=f"{ref(row, region.bounds[1])}:{ref(row, region.bounds[3])}",
                                     details={"kinds": dict(kinds)}))
    return out


# --- Formulas (V-F) --------------------------------------------------------------------------------

def _root_cause(ctx: RuleContext, start: Ref, depth: int = 0) -> Ref | None:
    """Follows formula inputs to the first input that is text, missing or a literal error."""
    if depth > 6:
        return None
    for p in precedents(ctx.cell(start).formula or "", start[0], ctx.workbook) if ctx.cell(start) else []:
        cell = ctx.cell(p)
        if cell is None:
            continue
        if cell.type == "formula" and cell.effective_type == "error":
            return _root_cause(ctx, p, depth + 1) or p
        if cell.type in ("text", "error"):
            return p
    return None


def rule_formulas(ctx: RuleContext) -> list[Issue]:
    out = []
    for sheet in ctx.workbook.sheets:
        for cell in sheet.cells.values():
            if cell.type != "formula" or not cell.formula:
                continue
            here: Ref = (sheet.name, cell.row, cell.col)
            if cell.cached_type == "none":
                out.append(issue("V-F02", "warning", sheet.name,
                                 f"{cell.ref} is a formula without a stored result (the file was not last saved by Excel). "
                                 "Open and save it in Excel, then upload again.", cell=cell.ref))
            elif cell.cached_type == "error":
                root = _root_cause(ctx, here)
                related = [_addr(root[0], ref(root[1], root[2]))] if root else []
                cause = ""
                if root:
                    root_cell = ctx.cell(root)
                    shown = f' ("{root_cell.effective_value}")' if root_cell and root_cell.effective_value else ""
                    cause = f" It comes from {related[0]}{shown}."
                out.append(issue("V-F01", "warning", sheet.name,
                                 f"{cell.ref} shows the error {cell.cached_value}.{cause}",
                                 cell=cell.ref, related=related, details={"error": cell.cached_value}))
            elif cell.cached_type == "number":
                empties = [p for p in precedents(cell.formula, sheet.name, ctx.workbook)
                           if ctx.workbook.sheet(p[0]) and _is_empty_or_missing(ctx.cell(p))]
                if empties:
                    inputs = [_addr(p[0], ref(p[1], p[2])) for p in empties]
                    deps = [_addr(d[0], ref(d[1], d[2])) for d in ctx.dependents(here)]
                    also = f" This also affects {', '.join(deps)}." if deps else ""
                    out.append(issue("V-F04", "warning", sheet.name,
                                     f"{cell.ref} uses an empty or missing value ({', '.join(inputs)}). Excel treated it as 0, "
                                     f"so the result {cell.cached_value} is probably wrong.{also}",
                                     cell=cell.ref, related=inputs + deps, details={"result": cell.cached_value}))
            if is_volatile(cell.formula):
                out.append(issue("V-F06", "warning", sheet.name,
                                 f"{cell.ref} uses a function whose result can change or whose inputs can't be traced "
                                 "(e.g. INDIRECT, OFFSET, TODAY).", cell=cell.ref))
    return out


def rule_typed_over_formula(ctx: RuleContext) -> list[Issue]:
    out = []
    for sheet in ctx.workbook.sheets:
        for region in ctx.regions.get(sheet.index, []):
            value_cols = [c.col for c in region.columns if c.role == "value"]
            for row in region.data_rows:
                cells = [sheet.get(row, c) for c in value_cols]
                formulas = [c for c in cells if c and c.type == "formula"]
                literals = [c for c in cells if c and c.type == "number"]
                if len(formulas) >= 2 and literals:
                    for c in literals:
                        out.append(issue("V-F05", "warning", sheet.name,
                                         f"{c.ref} is a typed number in a row of formulas. It may have overwritten a formula.",
                                         cell=c.ref, details={"value": c.value}))
    return out


RULES: list[Callable[[RuleContext], list[Issue]]] = [
    rule_package, rule_hidden_sheets, rule_no_table, rule_hidden_rows, rule_confidential, rule_values,
    rule_comments, rule_duplicates, rule_units, rule_qualifier_mismatch, rule_formulas, rule_typed_over_formula,
]


def run_rules(workbook: Workbook, regions: dict[int, list[Region]], normalised: list[Normalised]) -> list[Issue]:
    ctx = RuleContext(workbook, regions, normalised)
    findings: list[Issue] = []
    for rule in RULES:
        findings.extend(rule(ctx))
    return findings
