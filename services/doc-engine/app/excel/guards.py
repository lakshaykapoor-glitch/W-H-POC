"""Package checks before anything is parsed (EXCEL_ANALYSIS §9.4, ARCHITECTURE §20.1)."""

import io
import zipfile
from dataclasses import dataclass, field

from defusedxml import ElementTree

from app.errors import EngineError
from app.settings import Settings

CFB_SIGNATURE = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"  # OLE container: old .xls or encrypted OOXML
NS_MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
NS_CHART = "{http://schemas.openxmlformats.org/drawingml/2006/chart}"


@dataclass
class PackageInfo:
    flags: dict[str, object]
    charts: list[dict[str, object]] = field(default_factory=list)


def inspect_package(data: bytes, settings: Settings) -> PackageInfo:
    if len(data) > settings.max_file_bytes:
        raise EngineError("LIMIT_EXCEEDED", 413, "File too large", "The workbook exceeds the size limit.")

    if data.startswith(CFB_SIGNATURE):
        if b"E\x00n\x00c\x00r\x00y\x00p\x00t\x00e\x00d\x00P\x00a\x00c\x00k\x00a\x00g\x00e" in data:
            raise EngineError(
                "FILE_ENCRYPTED", 422, "Password-protected workbook",
                "Remove the password in Excel (File › Info › Protect Workbook), save, and upload again.",
            )
        raise EngineError(
            "FILE_CORRUPT", 422, "Unsupported Excel format",
            "This looks like an old .xls file. Open it in Excel and save it as .xlsx.",
        )

    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise EngineError("FILE_CORRUPT", 422, "File can't be read", "The file is not a valid .xlsx workbook.") from exc

    with archive:
        infos = archive.infolist()
        names = {info.filename for info in infos}
        if "xl/workbook.xml" not in names or "[Content_Types].xml" not in names:
            raise EngineError("FILE_CORRUPT", 422, "File can't be read", "The file is not an Excel workbook.")

        # Zip-bomb protection: total and per-member expansion.
        total = sum(info.file_size for info in infos)
        packed = max(1, sum(info.compress_size for info in infos))
        if total > settings.max_uncompressed_bytes or total / packed > settings.max_compression_ratio:
            raise EngineError("LIMIT_EXCEEDED", 413, "Workbook too large", "The workbook expands beyond the limit.")

        flags: dict[str, object] = {
            "hasMacros": "xl/vbaProject.bin" in names,
            "hasExternalLinks": any(n.startswith("xl/externalLinks/") for n in names),
            "hasPivots": any("pivotTable" in n or "pivotCache" in n for n in names),
            "hasCharts": any(n.startswith("xl/charts/chart") for n in names),
            "calcMode": "auto",
            "dateSystem": 1900,
        }
        workbook_xml = ElementTree.fromstring(archive.read("xl/workbook.xml"))
        calc = workbook_xml.find(f"{NS_MAIN}calcPr")
        if calc is not None and calc.get("calcMode") == "manual":
            flags["calcMode"] = "manual"
        props = workbook_xml.find(f"{NS_MAIN}workbookPr")
        if props is not None and props.get("date1904") in ("1", "true"):
            flags["dateSystem"] = 1904

        charts = []
        for name in sorted(n for n in names if n.startswith("xl/charts/chart") and n.endswith(".xml")):
            root = ElementTree.fromstring(archive.read(name))
            refs = [el.text for el in root.iter(f"{NS_CHART}f") if el.text]
            charts.append({"part": name, "refs": refs})

    return PackageInfo(flags=flags, charts=charts)
