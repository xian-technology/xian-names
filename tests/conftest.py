"""Contracts on the native VM, with the node's clock contract from `xian-configs`."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

import pytest
from contracting import constants
from contracting.local import ContractingClient
from xian_runtime_types.time import Datetime

ROOT = Path(__file__).resolve().parents[1]
CONTRACTS = ROOT / "contracts"
CONFIGS = Path(os.environ.get("XIAN_CONFIGS_DIR", ROOT.parent / "xian-configs"))


def pytest_configure(config):
    storage = TemporaryDirectory(prefix="xian-names-tests-")
    config.add_cleanup(storage.cleanup)
    patch = pytest.MonkeyPatch()
    patch.setattr(constants, "STORAGE_HOME", Path(storage.name))
    config.add_cleanup(patch.undo)


def contract_source(name):
    return (CONTRACTS / f"{name}.py").read_text()


def deploy_time_checkpoints(client, *, ready=True):
    source = (CONFIGS / "contracts/time_checkpoints.s.py").read_text()
    client.submit(source, name="time_checkpoints", owner=None)
    if ready:
        checkpoint_time(client, height=1, now=Datetime(1970, 1, 1))
    return client.get_contract_proxy("time_checkpoints")


def checkpoint_time(client, *, height, now):
    """What the node does at the start of every block: it notes the time of earlier ones."""
    return client.get_contract_proxy("time_checkpoints").process_time_anchors(
        signer="__time_checkpoints__", environment={"block_num": height, "now": now}
    )


@pytest.fixture
def market(tmp_path):
    from market import Market

    client = ContractingClient(storage_home=tmp_path)
    yield Market(client)
    client.close()
