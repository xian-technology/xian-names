"""Other repos copy the contracts by the hashes in the bundle."""

import hashlib
import json

from conftest import ROOT


def test_the_bundle_names_every_contract_with_its_current_hash():
    entries = json.loads((ROOT / "contract-bundle.json").read_text())["contracts"]
    assert {entry["path"]: entry["sha256"] for entry in entries} == {
        f"contracts/{path.name}": hashlib.sha256(path.read_bytes()).hexdigest()
        for path in (ROOT / "contracts").glob("*.py")
    }
