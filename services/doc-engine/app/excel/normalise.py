"""Normalised values for value cells inside detected tables (EXCEL_ANALYSIS §10).

Produces the contract `Value` shape (numbers as decimal strings; missing is never zero) plus
the parse rule used, so every value can be explained. Nothing here guesses: ambiguous text
is flagged for the user.
"""

from dataclasses import dataclass

from app.excel.model import Cell, Sheet, ref
from app.excel.regions import Region
from app.excel.values import NumberText, is_missing_marker, parse_number_text, parse_qualified, parse_range


@dataclass
class Normalised:
    sheet: Sheet
    region: Region
    cell_ref: str
    row: int
    col: int
    value: dict[str, object]
    parse_rule: str
    qualifier: dict[str, str] | None = None
    number: NumberText | None = None  # set for text that was parsed as a number

    def to_json(self) -> dict[str, object]:
        out: dict[str, object] = {
            "sheet": self.sheet.name, "cell": self.cell_ref, "value": self.value, "parseRule": self.parse_rule,
        }
        if self.qualifier:
            out["qualifier"] = self.qualifier
        if self.number and self.number.ambiguous:
            out["alternatives"] = [self.number.value, self.number.alternative]
        return out


def _number_value(number: NumberText) -> dict[str, object]:
    return {"type": "number", "number": number.value}


def normalise_cell(sheet: Sheet, region: Region, cell: Cell | None, row: int, col: int) -> Normalised | None:
    cell_ref = ref(row, col)
    if cell is None or cell.effective_value is None or cell.effective_type == "none":
        if cell is not None and cell.type == "formula":
            return Normalised(sheet, region, cell_ref, row, col, {"type": "missing", "reason": "empty_cell"},
                              "formula_without_cached_value")
        return Normalised(sheet, region, cell_ref, row, col, {"type": "missing", "reason": "empty_cell"}, "empty")

    kind, raw = cell.effective_type, cell.effective_value
    if kind == "number":
        return Normalised(sheet, region, cell_ref, row, col, {"type": "number", "number": raw},
                          "formula_cached_value" if cell.type == "formula" else "literal_number")
    if kind == "error":
        return Normalised(sheet, region, cell_ref, row, col, {"type": "error", "error": raw}, "error")
    if kind != "text":
        return Normalised(sheet, region, cell_ref, row, col, {"type": "text", "text": raw}, kind)

    if is_missing_marker(raw):
        reason = "marked_not_applicable" if raw.strip() in ("-", "—", "–") else "marked_not_available"
        return Normalised(sheet, region, cell_ref, row, col,
                          {"type": "missing", "reason": reason, "rawText": raw}, "missing_marker")
    rng = parse_range(raw)
    if rng:
        low, high = rng
        return Normalised(sheet, region, cell_ref, row, col,
                          {"type": "range", "min": low.value, "max": high.value, "rawText": raw}, "range_text")
    qualified = parse_qualified(raw)
    if qualified:
        kind_name, text, number = qualified
        return Normalised(sheet, region, cell_ref, row, col, _number_value(number), f"qualified_{number.rule}",
                          qualifier={"kind": kind_name, "text": text}, number=number)
    number = parse_number_text(raw)
    if number:
        return Normalised(sheet, region, cell_ref, row, col, _number_value(number), f"text_{number.rule}",
                          number=number)
    return Normalised(sheet, region, cell_ref, row, col, {"type": "text", "text": raw}, "text")


def normalise_region(sheet: Sheet, region: Region) -> list[Normalised]:
    """Normalises every value cell in the table's data rows. Rows without any label are skipped."""
    out = []
    label_cols = [c.col for c in region.columns if c.role == "label"]
    value_cols = [c.col for c in region.columns if c.role == "value"]
    for row in region.data_rows:
        has_label = any((c := sheet.display_cell(row, col)) is not None and c.effective_value for col in label_cols)
        if not has_label:
            continue
        for col in value_cols:
            normalised = normalise_cell(sheet, region, sheet.get(row, col), row, col)
            if normalised:
                out.append(normalised)
    return out
