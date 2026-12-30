"""Install the contracts on a chain: the registry of names, then the auctions and the offers.

    export XIAN_WALLET_PRIVATE_KEY=...   # who pays
    uv run --group deploy python scripts/deploy.py --node-url http://127.0.0.1:26657

A registry installed here is managed by the paying account and starts closed. Contracts
that exist are left alone. A network that wants accounts with recovery keys takes
XIAN_ACTIVE_BACKUP_FILE, XIAN_BACKUP_PASSWORD and XIAN_CHAIN_ID in place of the key.

Auctions and offers also need the permission of the registry's manager:

    uv run --group deploy python scripts/deploy.py --allow-market
"""

import argparse
import hashlib
import json
import os
from pathlib import Path

from xian_py import Xian
from xian_py.signers import load_signing_wallet

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = "con_nameservice"
MARKET = ["con_name_auctions", "con_name_offers"]
PRICES = {"price": 500, "price_forever": 10000}


def bundled_sources() -> dict[str, str]:
    """The contracts to install, in order, checked against the hashes in the bundle."""
    sources = {}
    bundle = json.loads((ROOT / "contract-bundle.json").read_text())
    for entry in sorted(bundle["contracts"], key=lambda entry: entry["deploy_order"]):
        source = (ROOT / entry["path"]).read_text()
        if hashlib.sha256(source.encode()).hexdigest() != entry["sha256"]:
            raise SystemExit(f"{entry['path']} differs from contract-bundle.json.")
        sources[entry["name"]] = source
    return sources


def require_success(label: str, submission) -> None:
    receipt = submission.receipt
    if receipt is None or not receipt.success:
        raise SystemExit(f"{label}: {receipt.message if receipt else submission.message}")


def deploy(client: Xian, name: str, source: str) -> str:
    if client.get_contract_source(name) is not None:
        return "already there"
    arguments = PRICES if name == REGISTRY else {}
    submission = client.deploy_contract(
        name=name, source=source, args=arguments, mode="checktx", wait_for_tx=True
    )
    require_success(name, submission)
    return "installed"


def allow_market(client: Xian) -> str:
    """Add auctions and offers to the contracts that may deliver names, and keep the others."""
    allowed = client.get_state(REGISTRY, "contracts_allowlist") or []
    missing = [contract for contract in MARKET if contract not in allowed]
    if not missing:
        return "already allowed"
    submission = client.contract(REGISTRY).send(
        "set_contract_allowlist", kwargs={"contracts": [*allowed, *missing]}, wait_for_tx=True
    )
    require_success("allowing auctions and offers", submission)
    return "allowed"


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--node-url", default="http://127.0.0.1:26657")
    parser.add_argument(
        "--allow-market",
        action="store_true",
        help="as the manager, let auctions and offers hold names",
    )
    options = parser.parse_args()
    try:
        wallet = load_signing_wallet(
            private_key=os.environ.get("XIAN_WALLET_PRIVATE_KEY"),
            active_backup_file=os.environ.get("XIAN_ACTIVE_BACKUP_FILE"),
            backup_password=os.environ.get("XIAN_BACKUP_PASSWORD"),
            chain_id=os.environ.get("XIAN_CHAIN_ID"),
        )
    except ValueError as error:
        raise SystemExit(f"No account to pay with: {error}") from error
    with Xian(options.node_url, wallet=wallet) as client:
        for name, source in bundled_sources().items():
            print(f"{name}: {deploy(client, name, source)}")
        if options.allow_market:
            print(f"auctions and offers: {allow_market(client)}")


if __name__ == "__main__":
    main()
