"""Normalisers: text → number/range/qualifier/missing (EXCEL_ANALYSIS §10). Pure functions.

Ambiguity is reported, never guessed: "1.250" may be 1.25 (English) or 1250 (German).
"""

import re
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation

MISSING_MARKERS = {"n/a", "na", "n.a.", "-", "—", "–", "tbd", "tba", "k.a.", "k. a.", "?", "none"}
DASHES = "–—−-"  # en dash, em dash, minus sign, hyphen

# Qualifier words (EN/DE), longest first so "up to" wins over "up".
QUALIFIER_PREFIXES: list[tuple[str, str]] = [
    ("up to", "up_to"), ("bis zu", "up_to"), ("max.", "maximum"), ("max", "maximum"),
    ("min.", "minimum"), ("min", "minimum"), ("approx.", "approximate"), ("approx", "approximate"),
    ("ca.", "approximate"), ("ca", "approximate"), ("~", "approximate"), ("≈", "approximate"),
    ("≥", "minimum"), (">=", "minimum"), ("≤", "up_to"), ("<=", "up_to"),
]

# Note-column vocabulary → qualifier kind (used to compare like with like, V-Q02).
NOTE_KINDS: list[tuple[str, str]] = [
    (r"measured\s+(avg|average)|gemessen", "measured_average"),
    (r"\bmax(imum)?\b\.?", "maximum"),
    (r"\bmin(imum)?\b\.?", "minimum"),
    (r"\btypical\b|\btypisch", "typical"),
    (r"\bestimate|\bschätz", "estimate"),
    (r"\bup to\b|\bbis zu\b", "up_to"),
    (r"by config|\bkonfiguration", "configuration_dependent"),
]

CURRENCY_CODES = {"EUR", "USD", "GBP", "CHF", "CNY", "JPY", "INR", "PLN", "CZK", "SEK", "TRY", "BRL", "MXN"}


@dataclass
class NumberText:
    value: str            # decimal string
    rule: str             # which pattern matched
    percent: bool = False
    ambiguous: bool = False
    alternative: str | None = None  # the other reading when ambiguous


def _decimal(text: str) -> str | None:
    try:
        value = Decimal(text)
    except InvalidOperation:
        return None
    out = format(value, "f")
    if "." in out:
        out = out.rstrip("0").rstrip(".")
    return out


def parse_number_text(raw: str) -> NumberText | None:
    """Parses a number written as text. Returns None if the text isn't a plain number."""
    text = raw.strip().replace(" ", " ").replace(" ", "")
    percent = text.endswith("%")
    if percent:
        text = text[:-1]
    if text and text[0] in DASHES[:3]:
        text = "-" + text[1:]
    if not re.fullmatch(r"-?[\d.,]+", text) or not re.search(r"\d", text):
        return None

    def done(value: str | None, rule: str, ambiguous: bool = False, alt: str | None = None) -> NumberText | None:
        return NumberText(value, rule, percent, ambiguous, alt) if value is not None else None

    if re.fullmatch(r"-?\d+", text):
        return done(_decimal(text), "integer")
    if re.fullmatch(r"-?\d{1,3}(,\d{3})+(\.\d+)?", text):  # 1,300 or 1,300.5
        en = _decimal(text.replace(",", ""))
        if "." not in text and text.count(",") == 1:      # "1,300": 1300 (EN) or 1.3 (DE)
            return done(en, "ambiguous_comma", True, _decimal(text.replace(",", ".")))
        return done(en, "en_thousands")
    if re.fullmatch(r"-?\d{1,3}(\.\d{3})+(,\d+)?", text):  # 1.300 or 1.250,5
        de = _decimal(text.replace(".", "").replace(",", "."))
        if "," not in text and text.count(".") == 1:      # "1.250": 1250 (DE) or 1.25 (EN)
            return done(_decimal(text), "ambiguous_dot", True, de)
        return done(de, "de_thousands")
    if re.fullmatch(r"-?\d+\.\d+", text):
        return done(_decimal(text), "en_decimal")
    if re.fullmatch(r"-?\d+,\d+", text):
        return done(_decimal(text.replace(",", ".")), "de_decimal")
    return None


def parse_range(raw: str) -> tuple[NumberText, NumberText] | None:
    match = re.fullmatch(rf"\s*(-?[\d.,]+)\s*[{DASHES}]\s*(-?[\d.,]+)\s*", raw)
    if not match:
        return None
    low, high = parse_number_text(match.group(1)), parse_number_text(match.group(2))
    if low and high and Decimal(low.value) <= Decimal(high.value):
        return low, high
    return None


def parse_qualified(raw: str) -> tuple[str, str, NumberText] | None:
    """'max. 800' → ('maximum', 'max.', 800). Unit text after the number is ignored here."""
    text = raw.strip()
    lowered = text.lower()
    for prefix, kind in QUALIFIER_PREFIXES:
        if lowered.startswith(prefix):
            rest = text[len(prefix):].strip()
            match = re.match(r"(-?[\d.,]+\s*%?)", rest)
            if match:
                number = parse_number_text(match.group(1))
                if number:
                    return kind, text[: len(prefix)], number
    return None


def is_missing_marker(raw: str) -> bool:
    return raw.strip().lower() in MISSING_MARKERS


def note_kind(note: str | None) -> str | None:
    if not note:
        return None
    lowered = note.lower()
    for pattern, kind in NOTE_KINDS:
        if re.search(pattern, lowered):
            return kind
    return None


def numbers_in_text(text: str) -> list[str]:
    """Plain numbers mentioned in free text (comments). Used to flag comments with other numbers."""
    found = []
    for token in re.findall(r"-?\d[\d.,]*", text):
        parsed = parse_number_text(token.rstrip(".,"))
        if parsed:
            found.append(parsed.value)
    return found
