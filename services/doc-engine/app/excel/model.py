"""In-memory model of a workbook as read from the file (the "raw cell layer")."""

from dataclasses import dataclass, field

from openpyxl.utils import get_column_letter


def ref(row: int, col: int) -> str:
    return f"{get_column_letter(col)}{row}"


@dataclass
class Cell:
    ref: str
    row: int
    col: int
    # number | text | bool | date | error | formula
    type: str
    # Decimal string for numbers (never a float), text, ISO date, or the error code.
    value: str | None
    formula: str | None = None
    # For formulas: what Excel last calculated and stored (number | text | bool | date | error | none).
    cached_type: str | None = None
    cached_value: str | None = None
    number_format: str = "General"
    comment: str | None = None
    hidden: bool = False

    @property
    def effective_type(self) -> str:
        """Type of the value a reader sees in Excel (the cached result for formulas)."""
        return self.cached_type or "none" if self.type == "formula" else self.type

    @property
    def effective_value(self) -> str | None:
        return self.cached_value if self.type == "formula" else self.value

    def is_number(self) -> bool:
        return self.effective_type == "number"

    def text(self) -> str | None:
        return self.effective_value if self.effective_type == "text" else None


@dataclass
class Sheet:
    index: int
    name: str
    visibility: str
    used_range: str | None
    cells: dict[tuple[int, int], Cell] = field(default_factory=dict)
    merged: list[tuple[int, int, int, int]] = field(default_factory=list)  # (r1, c1, r2, c2)
    hidden_rows: set[int] = field(default_factory=set)
    hidden_cols: set[int] = field(default_factory=set)
    tables: list[tuple[str, tuple[int, int, int, int]]] = field(default_factory=list)

    def get(self, row: int, col: int) -> Cell | None:
        return self.cells.get((row, col))

    def merged_anchor(self, row: int, col: int) -> tuple[int, int] | None:
        """Top-left cell of the merged range containing (row, col), if any."""
        for r1, c1, r2, c2 in self.merged:
            if r1 <= row <= r2 and c1 <= col <= c2:
                return (r1, c1)
        return None

    def display_cell(self, row: int, col: int) -> Cell | None:
        """The cell whose value is shown at (row, col): merged areas show their anchor's value."""
        anchor = self.merged_anchor(row, col)
        return self.get(*anchor) if anchor else self.get(row, col)


@dataclass
class Workbook:
    sheets: list[Sheet]
    defined_names: dict[str, tuple[str, int, int]]  # name → (sheet, row, col) for single-cell names
    flags: dict[str, object]
    charts: list[dict[str, object]]
    formula_count: int = 0

    def sheet(self, name: str) -> Sheet | None:
        return next((s for s in self.sheets if s.name == name), None)
