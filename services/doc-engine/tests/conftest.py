import os
from pathlib import Path

import pytest

# Used only when no token is configured (developer machine); containers use their configured token.
os.environ.setdefault("DOC_ENGINE_SERVICE_TOKEN", "test-service-token-123456")

FIXTURES = Path(__file__).parent / "fixtures"
SYNTHETIC = FIXTURES / "SYNTHETIC_machine_comparison_v1.xlsx"
SYNTHETIC_SHA256 = "95299db1cc7aa1f00aad9c9bccebcb1632f8ae18b334037fcd336711999dd8b5"


@pytest.fixture(scope="session")
def synthetic_bytes() -> bytes:
    return SYNTHETIC.read_bytes()
