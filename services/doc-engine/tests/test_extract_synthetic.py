"""Golden tests on the SYNTHETIC workbook (EXCEL_ANALYSIS §2). Any change in findings is deliberate."""

import gzip
import hashlib
import io
import json
import re
import zipfile
from decimal import Decimal
from xml.etree import ElementTree as ET  # noqa: S405 - parsing our own committed fixture

import pytest
from openpyxl.utils.datetime import from_excel

from app.excel.extract import extract
from app.settings import load_settings
from tests.conftest import SYNTHETIC_SHA256

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
FV = "fv_01JDX3Z9Y8X7W6V5T4S3R2Q1P0"


@pytest.fixture(scope="module")
def extraction(synthetic_bytes: bytes) -> tuple[dict, dict]:  # type: ignore[type-arg]
    result, raw = extract(synthetic_bytes, load_settings(), FV)
    return result, json.loads(gzip.decompress(raw))


def test_fixture_is_the_documented_synthetic_file(synthetic_bytes: bytes) -> None:
    assert hashlib.sha256(synthetic_bytes).hexdigest() == SYNTHETIC_SHA256


def test_workbook_summary(extraction: tuple[dict, dict]) -> None:  # type: ignore[type-arg]
    summary = extraction[0]["workbookSummary"]
    assert summary["sheetCount"] == 6
    assert summary["hiddenSheetCount"] == 1
    assert summary["formulaCount"] == 27
    assert summary["formulaErrorCount"] == 4
    assert summary["definedNames"]["Changeovers"] == "Assumptions!B5"
    assert summary["tables"] == ["tblOptionen"]


def test_regions(extraction: tuple[dict, dict]) -> None:  # type: ignore[type-arg]
    regions = {(r["sheetIndex"], r["range"]): r for r in extraction[0]["regions"]}
    assert {k: v["layout"] for k, v in regions.items()} == {
        (0, "A3:B8"): "key_value",
        (1, "A3:I13"): "matrix_entities_in_columns",
        (2, "A3:D9"): "key_value",
        (3, "A3:G10"): "matrix_entities_in_columns",
        (4, "A3:F11"): "long_list",
        (5, "A1:A3"): "free_form",
    }
    machine = regions[(1, "A3:I13")]["structure"]
    assert machine["headerRows"] == [3, 4]
    columns = {c["col"]: c for c in machine["columns"]}
    assert columns["D"]["headerPath"] == ["Machine A (offered)", "Value"]  # merged header expanded
    assert columns["E"]["role"] == "note" and columns["E"]["appliesTo"] == "D"
    assert columns["C"]["role"] == "unit"
    assert {g["label"]: g["rows"] for g in machine["rowGroups"]}["Performance"] == [5, 6, 7]
    assert machine["excludedRows"][0]["row"] == 13
    assert machine["footnotes"][0]["cell"] == "A15"


EXPECTED_FINDINGS = {
    ("V-S04", "Lists", None),
    ("V-S05", "Machine Comparison", "A13:I13"),          # hidden row
    ("V-C01", "Machine Comparison", "B13"),              # "do not show customer"
    ("V-V04", "Machine Comparison", "D6"),               # range as text
    ("V-V02", "Machine Comparison", "H8"),               # "60" stored as text
    ("V-V05", "Optionen", "D4"),                         # "up to 30 %"
    ("V-V02", "Optionen", "D9"),                         # "1.250,5" German text number
    ("V-V06", "Machine Comparison", "A3:I13"),
    ("V-V06", "Value Calculation", "A3:G10"),
    ("V-V10", "Machine Comparison", "D5"),               # comment mentions 480
    ("V-V09", "Optionen", "D6"),                         # 0.25 with unit %
    ("V-U03", "Optionen", "A3:F11"),                     # EUR and USD
    ("V-Q02", "Machine Comparison", "A5:I5"),            # max. vs measured average
    ("V-F01", "Value Calculation", "D5"),                # #VALUE! from "n/a"
    ("V-F01", "Value Calculation", "D6"),
    ("V-F01", "Value Calculation", "D9"),
    ("V-F01", "Value Calculation", "C10"),               # #DIV/0!
    ("V-F04", "Value Calculation", "C8"),                # empty input treated as 0
    ("V-F05", "Value Calculation", "E7"),                # typed over a formula
}


def test_findings_match_the_documented_issues(extraction: tuple[dict, dict]) -> None:  # type: ignore[type-arg]
    found = {
        (i["ruleId"], i["location"]["sheet"], i["location"].get("cell") or i["location"].get("range"))
        for i in extraction[0]["issues"]
    }
    assert found == EXPECTED_FINDINGS


def test_blank_turned_zero_is_explained(extraction: tuple[dict, dict]) -> None:  # type: ignore[type-arg]
    finding = next(i for i in extraction[0]["issues"] if i["ruleId"] == "V-F04")
    assert "Machine Comparison!D10" in finding["related"]
    assert "Value Calculation!G8" in finding["related"]  # the −100 % that follows from it


def test_error_root_cause_is_traced(extraction: tuple[dict, dict]) -> None:  # type: ignore[type-arg]
    finding = next(i for i in extraction[0]["issues"] if i["ruleId"] == "V-F01" and i["location"]["cell"] == "D9")
    assert finding["related"] == ["Machine Comparison!F9"]


def test_missing_is_never_zero(extraction: tuple[dict, dict]) -> None:  # type: ignore[type-arg]
    normalised = {(n["sheet"], n["cell"]): n["value"] for n in extraction[1]["normalised"]}
    assert normalised[("Machine Comparison", "D10")] == {"type": "missing", "reason": "empty_cell"}
    assert normalised[("Machine Comparison", "F9")]["type"] == "missing"
    assert normalised[("Machine Comparison", "D5")] == {"type": "number", "number": "600"}
    assert normalised[("Machine Comparison", "D6")] == {
        "type": "range", "min": "1300", "max": "1650", "rawText": "1,300–1,650",
    }


def _xml_numbers(data: bytes) -> dict[tuple[str, str], str]:
    """Number text exactly as stored in the workbook XML, per (sheet name, cell)."""
    archive = zipfile.ZipFile(io.BytesIO(data))
    workbook = ET.fromstring(archive.read("xl/workbook.xml"))  # noqa: S314
    rels = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))  # noqa: S314
    targets = {r.get("Id"): r.get("Target") for r in rels}
    out = {}
    for sheet in workbook.iter(f"{NS}sheet"):
        rid = sheet.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
        part = "xl/" + re.sub(r"^/?xl/", "", targets[rid])
        for c in ET.fromstring(archive.read(part)).iter(f"{NS}c"):  # noqa: S314
            v = c.find(f"{NS}v")
            if v is not None and c.get("t") in (None, "n") and v.text:
                out[(sheet.get("name"), c.get("r"))] = v.text
    return out


def test_number_fidelity_every_extracted_number_equals_the_stored_value(
    synthetic_bytes: bytes, extraction: tuple[dict, dict],  # type: ignore[type-arg]
) -> None:
    """Release-gate seed (PRD DA-15): source cell → extracted value, 100 % exact."""
    stored = _xml_numbers(synthetic_bytes)
    checked = 0
    for sheet in extraction[1]["sheets"]:
        for cell in sheet["cells"]:
            if cell["type"] == "date":  # stored as a serial number, extracted as the date it means
                assert from_excel(float(stored[(sheet["name"], cell["ref"])])).isoformat() == cell["value"]
                checked += 1
                continue
            number = cell["value"] if cell["type"] == "number" else (
                cell.get("cachedValue") if cell.get("cachedType") == "number" else None
            )
            if number is None:
                continue
            xml_text = stored[(sheet["name"], cell["ref"])]
            assert float(number) == float(xml_text), (sheet["name"], cell["ref"])
            assert Decimal(number) == Decimal(repr(float(xml_text))), (sheet["name"], cell["ref"])
            checked += 1
    assert checked == len(stored) > 50


def test_extraction_is_deterministic(synthetic_bytes: bytes) -> None:
    first = extract(synthetic_bytes, load_settings(), FV)
    second = extract(synthetic_bytes, load_settings(), FV)
    assert first[1] == second[1]
    assert first[0] == second[0]
