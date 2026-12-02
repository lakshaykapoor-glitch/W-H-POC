"""Extraction orchestrator: guards → two-pass read → regions → normalisation → rules → raw layer."""

import gzip
import json

from app import __version__
from app.excel.guards import inspect_package
from app.excel.model import Sheet, Workbook, ref
from app.excel.normalise import normalise_region
from app.excel.reader import read_workbook
from app.excel.regions import Region, detect_regions
from app.excel.rules import run_rules
from app.settings import Settings

ENGINE_VERSION = f"doc-engine@{__version__}"


def _sheet_stats(sheet: Sheet) -> dict[str, object]:
    return {
        "cells": len(sheet.cells),
        "formulas": sum(1 for c in sheet.cells.values() if c.type == "formula"),
        "errors": sum(1 for c in sheet.cells.values() if c.effective_type == "error"),
        "mergedRanges": len(sheet.merged),
        "hiddenRows": sorted(sheet.hidden_rows),
        "hiddenCols": sorted(sheet.hidden_cols),
        "comments": sum(1 for c in sheet.cells.values() if c.comment),
    }


def _raw_layer(workbook: Workbook, normalised: list[dict[str, object]], file_version_id: str) -> bytes:
    """Lossless cell layer (EXCEL_ANALYSIS §6.4), gzip-compressed JSON. Sorted for determinism."""
    sheets = []
    for sheet in workbook.sheets:
        cells = []
        for (row, col) in sorted(sheet.cells):
            c = sheet.cells[(row, col)]
            entry: dict[str, object] = {"ref": c.ref, "row": row, "col": col, "type": c.type, "value": c.value}
            if c.formula:
                entry.update(formula=c.formula, cachedType=c.cached_type, cachedValue=c.cached_value)
            if c.number_format != "General":
                entry["numberFormat"] = c.number_format
            if c.comment:
                entry["comment"] = c.comment
            if c.hidden:
                entry["hidden"] = True
            cells.append(entry)
        sheets.append({
            "index": sheet.index,
            "name": sheet.name,
            "merges": [f"{ref(r1, c1)}:{ref(r2, c2)}" for r1, c1, r2, c2 in sheet.merged],
            "hiddenRows": sorted(sheet.hidden_rows),
            "hiddenCols": sorted(sheet.hidden_cols),
            "cells": cells,
        })
    payload = {
        "engineVersion": ENGINE_VERSION,
        "fileVersionId": file_version_id,
        "sheets": sheets,
        "normalised": normalised,
    }
    return gzip.compress(json.dumps(payload, ensure_ascii=False, sort_keys=True).encode("utf-8"), mtime=0)


def extract(data: bytes, settings: Settings, file_version_id: str) -> tuple[dict[str, object], bytes]:
    """Returns (result for the worker, raw layer bytes to store)."""
    package = inspect_package(data, settings)
    workbook = read_workbook(data, package.flags, package.charts, settings.max_cells)

    regions: dict[int, list[Region]] = {s.index: detect_regions(s) for s in workbook.sheets}
    normalised = [
        n for sheet in workbook.sheets for region in regions[sheet.index] for n in normalise_region(sheet, region)
    ]
    issues = run_rules(workbook, regions, normalised)
    normalised_json = [n.to_json() for n in normalised]

    result: dict[str, object] = {
        "engineVersion": ENGINE_VERSION,
        "flags": workbook.flags,
        "workbookSummary": {
            "sheetCount": len(workbook.sheets),
            "hiddenSheetCount": sum(1 for s in workbook.sheets if s.visibility != "visible"),
            "formulaCount": workbook.formula_count,
            "formulaErrorCount": sum(
                1 for s in workbook.sheets for c in s.cells.values() if c.type == "formula" and c.cached_type == "error"
            ),
            "mergedRangeCount": sum(len(s.merged) for s in workbook.sheets),
            "definedNames": {
                name: f"{sheet}!{ref(row, col)}" for name, (sheet, row, col) in workbook.defined_names.items()
            },
            "tables": [name for s in workbook.sheets for name, _ in s.tables],
            "charts": len(workbook.charts),
        },
        "sheets": [
            {"index": s.index, "name": s.name, "visibility": s.visibility, "usedRange": s.used_range,
             "stats": _sheet_stats(s)}
            for s in workbook.sheets
        ],
        "regions": [r.to_json() for s in workbook.sheets for r in regions[s.index]],
        "issues": issues,
        "normalisedCount": len(normalised_json),
    }
    return result, _raw_layer(workbook, normalised_json, file_version_id)

