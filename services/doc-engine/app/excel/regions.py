"""Region (table) detection (EXCEL_ANALYSIS §9.2). Heuristic; users confirm or adjust.

A sheet is split into rectangles separated by fully empty rows and columns. Single-cell rows
become titles (above a table) or footnotes (below a table). Each table gets header rows, a
header path per column (merged headers expanded), column roles, row groups and excluded rows.
"""

import re
from dataclasses import dataclass, field

from openpyxl.utils import get_column_letter

from app.excel.model import Sheet, ref
from app.excel.values import parse_number_text

FOOTNOTE_START = re.compile(r"^\s*(\*|¹|²|³|note\b|notes\b|hinweis|anmerkung|source|quelle)", re.IGNORECASE)
NOTE_HEADER = re.compile(r"\b(note|notes|bemerkung|hinweis|comment|kommentar|remark)\b", re.IGNORECASE)
UNIT_HEADER = re.compile(r"\b(unit|units|einheit|uom)\b", re.IGNORECASE)


@dataclass
class Column:
    col: int
    header_path: list[str]
    role: str  # label | value | unit | note
    applies_to: int | None = None

    def to_json(self) -> dict[str, object]:
        out: dict[str, object] = {
            "col": get_column_letter(self.col),
            "headerPath": self.header_path,
            "role": self.role,
        }
        if self.applies_to:
            out["appliesTo"] = get_column_letter(self.applies_to)
        return out


@dataclass
class Region:
    sheet_index: int
    bounds: tuple[int, int, int, int]  # r1, c1, r2, c2
    layout: str
    confidence: str
    header_rows: list[int] = field(default_factory=list)
    columns: list[Column] = field(default_factory=list)
    row_groups: list[dict[str, object]] = field(default_factory=list)
    excluded_rows: list[dict[str, object]] = field(default_factory=list)
    footnotes: list[dict[str, str]] = field(default_factory=list)
    title: str | None = None
    table_name: str | None = None

    @property
    def range(self) -> str:
        r1, c1, r2, c2 = self.bounds
        return f"{ref(r1, c1)}:{ref(r2, c2)}"

    @property
    def data_rows(self) -> list[int]:
        r1, _, r2, _ = self.bounds
        return [r for r in range(r1, r2 + 1) if r not in self.header_rows]

    def column(self, col: int) -> Column | None:
        return next((c for c in self.columns if c.col == col), None)

    def to_json(self) -> dict[str, object]:
        return {
            "sheetIndex": self.sheet_index,
            "range": self.range,
            "layout": self.layout,
            "confidence": self.confidence,
            "structure": {
                "title": self.title,
                "tableName": self.table_name,
                "headerRows": self.header_rows,
                "columns": [c.to_json() for c in self.columns],
                "labelColumns": [get_column_letter(c.col) for c in self.columns if c.role == "label"],
                "rowGroups": self.row_groups,
                "excludedRows": self.excluded_rows,
                "footnotes": self.footnotes,
            },
        }


def _occupied(sheet: Sheet) -> set[tuple[int, int]]:
    cells = {key for key, c in sheet.cells.items() if (c.effective_value or c.type == "formula")}
    for r1, c1, r2, c2 in sheet.merged:
        if (r1, c1) in cells:
            cells.update((r, c) for r in range(r1, r2 + 1) for c in range(c1, c2 + 1))
    return cells


def _rectangles(occupied: set[tuple[int, int]]) -> list[tuple[int, int, int, int]]:
    """Split occupied cells into blocks separated by fully empty rows, then empty columns."""
    rows = sorted({r for r, _ in occupied})
    blocks: list[list[int]] = []
    for r in rows:
        if blocks and r == blocks[-1][-1] + 1:
            blocks[-1].append(r)
        else:
            blocks.append([r])
    rects = []
    for block in blocks:
        cols = sorted({c for r, c in occupied if r in block})
        segments: list[list[int]] = []
        for c in cols:
            if segments and c == segments[-1][-1] + 1:
                segments[-1].append(c)
            else:
                segments.append([c])
        for seg in segments:
            seg_rows = [r for r in block if any((r, c) in occupied for c in seg)]
            rects.append((seg_rows[0], seg[0], seg_rows[-1], seg[-1]))
    return rects


def _single_text(sheet: Sheet, rect: tuple[int, int, int, int]) -> str | None:
    r1, c1, r2, c2 = rect
    if r1 != r2:
        return None
    anchors = {sheet.merged_anchor(r1, c) or (r1, c) for c in range(c1, c2 + 1)}
    values = [sheet.get(*a) for a in anchors]
    texts = [v.text() for v in values if v is not None and v.effective_value]
    return texts[0] if len(texts) == 1 and texts[0] else None


def _header_text(sheet: Sheet, row: int, col: int) -> str | None:
    cell = sheet.display_cell(row, col)
    if cell is None or cell.effective_value is None:
        return None
    return cell.effective_value.strip() or None


def _is_numeric(sheet: Sheet, row: int, col: int) -> bool:
    cell = sheet.get(row, col)
    if cell is None:
        return False
    if cell.is_number():
        return True
    text = cell.text()
    return bool(text and parse_number_text(text))


def detect_regions(sheet: Sheet) -> list[Region]:
    rects = _rectangles(_occupied(sheet))
    regions: list[Region] = []
    pending_title: str | None = None

    for rect in rects:
        text = _single_text(sheet, rect)
        if text is not None and rect[0] == rect[2]:
            if FOOTNOTE_START.match(text) and regions:
                regions[-1].footnotes.append({"cell": ref(rect[0], rect[1]), "text": text})
            else:
                pending_title = text
            continue
        region = _build_region(sheet, rect)
        region.title, pending_title = pending_title, None
        regions.append(region)
    return regions


def _build_region(sheet: Sheet, rect: tuple[int, int, int, int]) -> Region:
    r1, c1, r2, c2 = rect
    table = next(
        (name for name, (tr1, tc1, _, _) in sheet.tables if tr1 == r1 and tc1 == c1),
        None,
    )

    # Header rows: leading rows with text and no numbers (max 3), unless an Excel Table says so.
    width = c2 - c1 + 1
    header_rows: list[int] = []
    if table:
        header_rows = [r1]
    elif width <= 2:
        pass  # a one/two-column list (label → value) has no header row
    else:
        for r in range(r1, min(r1 + 3, r2)):
            row_cols = [c for c in range(c1, c2 + 1) if _header_text(sheet, r, c)]
            if any(_is_numeric(sheet, r, c) for c in range(c1, c2 + 1)) or not row_cols:
                break
            header_rows.append(r)
        if header_rows and header_rows[-1] == r2:
            header_rows = []

    region = Region(sheet_index=sheet.index, bounds=rect, layout="free_form", confidence="low",
                    header_rows=header_rows, table_name=table)
    data_rows = [r for r in region.data_rows if r not in sheet.hidden_rows]

    for c in range(c1, c2 + 1):
        path: list[str] = []
        for r in header_rows:
            text = _header_text(sheet, r, c)
            if text and (not path or path[-1] != text):
                path.append(text)
        joined = " ".join(path)
        filled = [r for r in data_rows if (cell := sheet.get(r, c)) is not None and cell.effective_value]
        numeric = sum(1 for r in filled if _is_numeric(sheet, r, c))
        if NOTE_HEADER.search(joined):
            role = "note"
        elif UNIT_HEADER.search(joined):
            role = "unit"
        elif filled and numeric / len(filled) >= 0.5:
            role = "value"
        else:
            role = "label"
        region.columns.append(Column(col=c, header_path=path, role=role))

    if not table and width == 2:
        region.columns[0].role, region.columns[1].role = "label", "value"
    elif not table and width == 1:
        region.columns[0].role = "label"

    # A note column describes the value column to its left (e.g. "Machine A › Note").
    for i, column in enumerate(region.columns):
        if column.role == "note":
            left = next((c for c in reversed(region.columns[:i]) if c.role == "value"), None)
            column.applies_to = left.col if left else None

    value_columns = [c for c in region.columns if c.role == "value"]
    if width == 1:
        region.layout, region.confidence = "free_form", "low"
    elif table:
        region.layout, region.confidence = "long_list", "high"
    elif width <= 2 or len(value_columns) == 1:
        region.layout, region.confidence = "key_value", "medium"
    elif len(value_columns) >= 2 and header_rows:
        region.layout, region.confidence = "matrix_entities_in_columns", "high"
    elif len(value_columns) >= 2:
        region.layout, region.confidence = "matrix_entities_in_columns", "medium"

    _row_groups(sheet, region)
    region.excluded_rows = [
        {"row": r, "reason": "hidden_row", "label": _row_label(sheet, region, r)}
        for r in region.data_rows if r in sheet.hidden_rows
    ]
    return region


def _row_label(sheet: Sheet, region: Region, row: int) -> str | None:
    labels = [
        text for c in region.columns if c.role == "label" and (text := _header_text(sheet, row, c.col))
    ]
    return " › ".join(labels) if labels else None


def _row_groups(sheet: Sheet, region: Region) -> None:
    """Category labels in the first label column apply to the rows below them (merged or filled down)."""
    label_cols = [c.col for c in region.columns if c.role == "label"]
    if len(label_cols) < 2:
        return
    first = label_cols[0]
    current: dict[str, object] | None = None
    for r in region.data_rows:
        anchor = sheet.merged_anchor(r, first)
        cell = sheet.get(*(anchor or (r, first)))
        text = cell.text() if cell else None
        starts_here = text and (anchor is None or anchor == (r, first))
        if starts_here:
            current = {"label": text, "rows": [r], "source": ref(r, first)}
            region.row_groups.append(current)
        elif current is not None:
            rows = current["rows"]
            assert isinstance(rows, list)
            rows.append(r)
    # One group per row is not a grouping (e.g. a long list); keep groups only if any spans rows.
    if all(len(g["rows"]) == 1 for g in region.row_groups):  # type: ignore[arg-type]
        region.row_groups = []
