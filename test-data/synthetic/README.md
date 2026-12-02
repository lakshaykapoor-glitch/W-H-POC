# Synthetic test data — NOT W&H DATA

The files in this folder are **fictitious**. Every machine name, customer, value and formula was made up to imitate common spreadsheet patterns for parser and validation testing.

- They contain **no** W&H business data, real machine specifications or approved calculations.
- **Never** use them as a source for real presentations, and never quote their numbers as facts.
- Every sheet carries the banner "SYNTHETIC TEST DATA - NOT W&H DATA".

| File | SHA-256 | Purpose |
|---|---|---|
| `SYNTHETIC_machine_comparison_v1.xlsx` | `95299db1cc7aa1f00aad9c9bccebcb1632f8ae18b334037fcd336711999dd8b5` | Multi-sheet comparison workbook with deliberate edge cases (see EXCEL_ANALYSIS.md §2) |

The file was generated with the Python library `xlsxwriter` (not saved by Microsoft Excel). Files saved by Excel can differ internally, e.g. in how formulas are stored. See EXCEL_ANALYSIS.md §9.
