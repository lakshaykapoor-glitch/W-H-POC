"""Two-pass workbook read: formulas and Excel's stored (cached) results (EXCEL_ANALYSIS §3)."""

import datetime as dt
import io
from decimal import Decimal

import openpyxl
from openpyxl.cell.cell import Cell as XlCell
from openpyxl.utils import column_index_from_string, range_boundaries
from openpyxl.worksheet.formula import ArrayFormula

from app.errors import EngineError
from app.excel.model import Cell, Sheet, Workbook, ref

NUMERIC = (int, float)


def to_decimal_string(value: float | int) -> str:
    """Exact decimal text of the stored number, without exponent. Never returns a float."""
    if isinstance(value, int):
        return str(value)
    text = format(Decimal(repr(value)), "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def _classify(value: object, data_type: str) -> tuple[str, str | None]:
    if value is None:
        return "none", None
    if data_type == "e":
        return "error", str(value)
    if isinstance(value, bool):
        return "bool", "true" if value else "false"
    if isinstance(value, NUMERIC):
        return "number", to_decimal_string(value)
    if isinstance(value, dt.datetime | dt.date | dt.time):
        return "date", value.isoformat()
    return "text", str(value)


def read_workbook(data: bytes, flags: dict[str, object], charts: list[dict[str, object]], max_cells: int) -> Workbook:
    try:
        wb_formulas = openpyxl.load_workbook(io.BytesIO(data), data_only=False, keep_links=False)
        wb_values = openpyxl.load_workbook(io.BytesIO(data), data_only=True, keep_links=False)
    except Exception as exc:  # openpyxl raises many types for damaged files
        raise EngineError("FILE_CORRUPT", 422, "File can't be read", "The workbook is damaged or unsupported.") from exc

    defined: dict[str, tuple[str, int, int]] = {}
    for name, definition in wb_formulas.defined_names.items():
        for sheet_name, cell_range in definition.destinations:
            min_col, min_row, max_col, max_row = range_boundaries(cell_range.replace("$", ""))
            if min_col == max_col and min_row == max_row and min_col and min_row:
                defined[name] = (sheet_name, min_row, min_col)

    sheets: list[Sheet] = []
    total_cells = 0
    formula_count = 0
    for index, ws in enumerate(wb_formulas.worksheets):
        values_ws = wb_values[ws.title]
        sheet = Sheet(index=index, name=ws.title, visibility=ws.sheet_state, used_range=ws.calculate_dimension())
        sheet.merged = [
            (m.min_row, m.min_col, m.max_row, m.max_col) for m in ws.merged_cells.ranges
        ]
        sheet.hidden_rows = {r for r, dim in ws.row_dimensions.items() if dim.hidden}
        for key, dim in ws.column_dimensions.items():
            if dim.hidden:
                lo = dim.min or column_index_from_string(key)
                hi = dim.max or lo
                sheet.hidden_cols.update(range(lo, hi + 1))
        for table_name, table in ws.tables.items():
            min_col, min_row, max_col, max_row = range_boundaries(table.ref if hasattr(table, "ref") else table)
            sheet.tables.append((table_name, (min_row, min_col, max_row, max_col)))

        for row in ws.iter_rows():
            for xl in row:
                if not isinstance(xl, XlCell):
                    continue  # merged non-anchor cells carry no value
                if xl.value is None and xl.comment is None:
                    continue
                total_cells += 1
                if total_cells > max_cells:
                    raise EngineError("LIMIT_EXCEEDED", 413, "Workbook too large", "Too many filled cells.")
                cell = _build_cell(xl, values_ws.cell(row=xl.row, column=xl.column), sheet)
                if cell.type == "formula":
                    formula_count += 1
                sheet.cells[(cell.row, cell.col)] = cell
        sheets.append(sheet)

    return Workbook(sheets=sheets, defined_names=defined, flags=flags, charts=charts, formula_count=formula_count)


def _build_cell(xl: XlCell, cached: XlCell, sheet: Sheet) -> Cell:
    row, col = xl.row, xl.column
    hidden = row in sheet.hidden_rows or col in sheet.hidden_cols
    comment = xl.comment.text if xl.comment else None
    value = xl.value
    if isinstance(value, ArrayFormula):
        value = value.text
    if xl.data_type == "f" or (isinstance(value, str) and value.startswith("=")):
        cached_type, cached_value = _classify(cached.value, cached.data_type)
        if cached_type == "date" or (cached_type == "number" and cached.is_date):
            cached_type = "date"
        return Cell(
            ref=ref(row, col), row=row, col=col, type="formula", value=None, formula=str(value),
            cached_type=cached_type, cached_value=cached_value, number_format=xl.number_format,
            comment=comment, hidden=hidden,
        )
    kind, text = _classify(value, xl.data_type)
    if kind == "number" and xl.is_date:
        kind = "date"
    return Cell(
        ref=ref(row, col), row=row, col=col, type="text" if kind == "none" else kind, value=text,
        number_format=xl.number_format, comment=comment, hidden=hidden,
    )
