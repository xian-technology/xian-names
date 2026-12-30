# Scripts

## Purpose

Keep the bundle current and install the contracts.

## Contents

- `update_bundle.py` writes the hashes of the contracts into `contract-bundle.json`.
  `--check` only reports whether they are current.
- `deploy.py` installs both contracts on a chain that lacks them. Contracts that exist,
  from the genesis block or an earlier run, are left alone. With `--allow-auctions` the
  manager of the registry also allows the auctions to hold names.

## Notes

Transactions are signed with `XIAN_WALLET_PRIVATE_KEY`.
