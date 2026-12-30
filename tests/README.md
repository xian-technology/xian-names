# Contract Tests

## Purpose

Tests of the contracts in the native VM (`xian_vm_v2`), with the `time_checkpoints`
contract of `xian-configs` as the clock.

## Contents

- `test_nameservice.py`, `_forever`, `_lookups`, `_setup` and `_checkpoints` test the
  registry: buying, prices, XSC-0006, setup and time
- `test_name_auctions.py` tests the auctions. One test plays at random and checks after
  every step that no money and no name is lost.
- `test_name_offers.py` tests the offers, also with random play
- `market.py` has a registry with names, buyers with money and a clock for both
- `test_bundle.py` compares the hashes in `contract-bundle.json`
- `conftest.py` loads contracts and moves the clock

## Notes

- Run `uv run pytest -q` from the repo root.
- Set `XIAN_CONFIGS_DIR` or `XIAN_XIPS_ROOT` if those repos are not sibling checkouts.
- The tests of the website are next to its code in `web/src/`.
