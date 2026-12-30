"""Write the hashes of the contracts into contract-bundle.json. `--check` only compares.

uv run python scripts/update_bundle.py
"""

import argparse
import hashlib
import json
from pathlib import Path

BUNDLE = Path(__file__).resolve().parents[1] / "contract-bundle.json"


def updated(text: str) -> str:
    bundle = json.loads(text)
    for entry in bundle["contracts"]:
        entry["sha256"] = hashlib.sha256((BUNDLE.parent / entry["path"]).read_bytes()).hexdigest()
    return json.dumps(bundle, indent=2) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true")
    current = BUNDLE.read_text()
    if parser.parse_args().check:
        if updated(current) != current:
            raise SystemExit("contract-bundle.json is out of date. Run scripts/update_bundle.py.")
    else:
        BUNDLE.write_text(updated(current))


if __name__ == "__main__":
    main()
