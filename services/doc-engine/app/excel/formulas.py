"""Formula reference parsing for lineage and formula rules (EXCEL_ANALYSIS §7.2 T-3).

Covers plain and cross-sheet cell references and single-cell defined names. Ranges contribute
their two corner cells; INDIRECT/OFFSET can't be resolved statically and are flagged (V-F06).
"""

import re

from openpyxl.utils import column_index_from_string

from app.excel.model import Workbook

STRING_LITERAL = re.compile(r'"(?:[^"]|"")*"')
CELL_REF = re.compile(r"(?:(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_.]*))!)?\$?([A-Z]{1,3})\$?(\d+)(?![\d(A-Za-z_])")
VOLATILE = re.compile(r"\b(INDIRECT|OFFSET|NOW|TODAY|RAND|RANDBETWEEN)\s*\(", re.IGNORECASE)

Ref = tuple[str, int, int]  # (sheet name, row, col)


def precedents(formula: str, current_sheet: str, workbook: Workbook) -> list[Ref]:
    body = STRING_LITERAL.sub('""', formula)
    found: list[Ref] = []
    for match in CELL_REF.finditer(body):
        quoted, bare, col_letters, row = match.groups()
        sheet = (quoted.replace("''", "'") if quoted else bare) or current_sheet
        found.append((sheet, int(row), column_index_from_string(col_letters)))
    for name, target in workbook.defined_names.items():
        if re.search(rf"(?<![A-Za-z0-9_.!]){re.escape(name)}(?![A-Za-z0-9_(])", body):
            found.append(target)
    # Keep order, drop duplicates.
    return list(dict.fromkeys(found))


def is_volatile(formula: str) -> bool:
    return bool(VOLATILE.search(STRING_LITERAL.sub('""', formula)))
