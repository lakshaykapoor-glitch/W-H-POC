import pytest

from app.excel.reader import to_decimal_string
from app.excel.values import is_missing_marker, note_kind, parse_number_text, parse_qualified, parse_range


@pytest.mark.parametrize(
    ("text", "value", "ambiguous"),
    [
        ("60", "60", False),
        ("1,300.5", "1300.5", False),
        ("1.250,5", "1250.5", False),
        ("12,5", "12.5", False),
        ("0.12", "0.12", False),
        ("1.250", "1.25", True),     # 1.25 (EN) or 1250 (DE): never guessed
        ("1,300", "1300", True),     # 1300 (EN) or 1.3 (DE)
        ("−35", "-35", False),       # Unicode minus
    ],
)
def test_parse_number_text(text: str, value: str, ambiguous: bool) -> None:
    parsed = parse_number_text(text)
    assert parsed is not None
    assert parsed.value == value
    assert parsed.ambiguous is ambiguous


@pytest.mark.parametrize("text", ["Machine A", "v3", "Demo Opportunity 001", "", "1e3", "12 mm"])
def test_parse_number_text_rejects_non_numbers(text: str) -> None:
    assert parse_number_text(text) is None


def test_ambiguous_numbers_carry_both_readings() -> None:
    parsed = parse_number_text("1.250")
    assert parsed is not None and {parsed.value, parsed.alternative} == {"1.25", "1250"}


def test_range_and_qualifier() -> None:
    low_high = parse_range("1,300–1,650")
    assert low_high is not None and (low_high[0].value, low_high[1].value) == ("1300", "1650")
    assert parse_range("1650–1300") is None  # min must not exceed max
    qualified = parse_qualified("up to 30 %")
    assert qualified is not None and qualified[0] == "up_to" and qualified[2].value == "30" and qualified[2].percent
    assert parse_qualified("max. 800")[0] == "maximum"  # type: ignore[index]


def test_missing_markers_and_note_kinds() -> None:
    for marker in ["n/a", "—", "-", "tbd", "k.A."]:
        assert is_missing_marker(marker)
    assert not is_missing_marker("0")
    assert note_kind("measured avg") == "measured_average"
    assert note_kind("max.") == "maximum"
    assert note_kind("vendor estimate") == "estimate"


@pytest.mark.parametrize(("value", "text"), [(600, "600"), (0.12, "0.12"), (2400000.0, "2400000"), (-0.0, "0")])
def test_decimal_strings_never_use_floats_or_exponents(value: float, text: str) -> None:
    assert to_decimal_string(value) == text
