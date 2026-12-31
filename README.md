# xian-names

[![CI](https://github.com/xian-technology/xian-names/actions/workflows/validate.yml/badge.svg)](https://github.com/xian-technology/xian-names/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

`xian-names` gives accounts on Xian a name, so that people can pay `mila` instead of an
address with 64 characters. It contains the registry of names, the auctions and
offers with which names are sold, and the website for all of it.

The registry implements
[XSC-006](https://github.com/xian-technology/xian-xips/tree/main/XSC006_name_resolution),
so wallets, explorers and bots find names the same way. The
[guide](https://docs.xian.technology/products/nameservice) explains names for users.

## Overview

```mermaid
flowchart LR
  Account -->|buy, renew, give away, page| Registry["con_nameservice"]
  Account -->|start, bid, finish| Auctions["con_name_auctions"]
  Account -->|offer, accept, take back| Offers["con_name_offers"]
  Auctions & Offers -->|deliver the name| Registry
  Wallets["wallets, explorers, bots"] -->|name to account| Registry
  Website -->|reads| Registry & Auctions & Offers
  Website -->|who has what, who paid what| Index["events in the index of a node"]
```

1. **Buy.** A free name costs one price for a period and another one forever. Networks
   made with `xian-configs` start with 500 XIAN for a year and 10,000 XIAN forever.
2. **Use.** The owner can show a picture, a text and a website, choose the name as the
   main name of the account, renew it or give it away.
3. **Sell.** The owner puts the name into an auction. The contract holds the name and the
   highest bid, and returns a bid at once when somebody bids more.
4. **Ask.** Anybody can offer XIAN for a name that somebody else has. The contract holds the
   money until the owner accepts or the buyer takes it back.

[contracts/README.md](contracts/README.md) has all functions, rules and costs.

## Status

The contracts have not been audited by an outside party. Some properties are fixed by
design or depend on the network:

- The registry has a manager, who sets the prices, opens and closes the sale, and
  receives the payments. The manager cannot take a name away.
- Auctions and offers have no owner and no fee. They work only while the registry allows
  them, and its manager can stop new sales. Bids and offers can still be paid back.
- A name does not prove who somebody is. It shows who bought it first.
- Statistics, the lists of auctions and offers, and the history of a name need a node with an index (BDS).
  Without one the site still sells and shows names. It reads up to 20,000 events of each
  kind and says when there are more.

## Quick Start

You need Node.js and a built checkout of
[`xian-js`](https://github.com/xian-technology/xian-js) for the website. The contracts need
Python 3.14, [`uv`](https://docs.astral.sh/uv/), and sibling checkouts of
[`xian-contracting`](https://github.com/xian-technology/xian-contracting),
[`xian-configs`](https://github.com/xian-technology/xian-configs) and
[`xian-xips`](https://github.com/xian-technology/xian-xips).

Run the website against a node on this computer:

```bash
cd web
npm install
npm run dev      # http://localhost:5191
```

Test the contracts:

```bash
uv sync --group dev
uv run pytest -q
```

## Installing the Contracts

Networks created with [`xian-configs`](https://github.com/xian-technology/xian-configs)
have all three contracts in their genesis block, and the registry allows the other two there.
This installs them on a chain that lacks them:

```bash
export XIAN_WALLET_PRIVATE_KEY=...   # pays for it
uv run --group deploy python scripts/deploy.py --node-url http://127.0.0.1:26657
```

The manager of a registry installed that way adds `--allow-market` to let auctions and
offers hold names. Without that the site shows neither. On a network that wants accounts with
recovery keys, set `XIAN_ACTIVE_BACKUP_FILE`, `XIAN_BACKUP_PASSWORD` and `XIAN_CHAIN_ID` in
place of the key.

## Website

- **Find a name** says while you type if a name is free, and sells it. Below stand open
  auctions and the newest names.
- **The page of a name** shows its picture, text and website, sends XIAN to its account,
  takes offers and tells what happened to it. Its owner changes everything here.
  If a lease expired before an auction finished, anybody can finish it here to
  refund the highest bid, even if somebody registered the name again.
- **My names** lists the names of the connected account and when they end.
- **Auctions** lists the open ones.
- **Offers** lists what people would pay for names of others, and finds an offer by its name or
  buyer. Owners accept one on the page of their name.
- **Statistics** draws how many names were bought and what was paid over time, how long names
  are and when they end. It shows who has the most names, who paid the most, the newest names,
  those that end soon and the highest prices. Every account has a page with its names, what it
  paid and what it earned.

Everything can be read without a wallet. Changes are confirmed in the Xian browser wallet
or, through WalletConnect, in a wallet on a phone.

`npm run build` writes static files to `web/dist/`. It is a single-page app, so the web
server has to answer unknown paths with `index.html`. Send the security headers with every
page, so that it runs only its own scripts and no other site can put it into a frame.
Netlify and Cloudflare Pages read them from `web/dist/_headers`; for nginx, include
`web/nginx.conf` in the `server` block.

### An address for every name

With a domain for them, names get addresses such as `alice.example.com`. Such an address shows
the page of the name. It never connects a wallet: paying, bidding and buying lead to the site
at `example.com`.

Use a domain that people do not take for your own, because anybody can buy `support` or
`wallet`. Then:

1. Point `example.com` and `*.example.com` at the web server.
2. Get a certificate for both. One for `*.example.com` needs a DNS record as proof.
3. Build the site with `VITE_NAME_DOMAIN=example.com`.
4. Serve the same `web/dist/` at both. If the site lives at another domain, redirect
   `example.com` to it instead.

```nginx
server {
  listen 443 ssl;
  server_name example.com *.example.com;
  ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;
  root /srv/xian-names/dist;
  include /srv/xian-names/nginx.conf;
}
```

To try it on your computer, start the site with `VITE_NAME_DOMAIN=localhost:5191` and open
`http://alice.localhost:5191`.

## Configuration

The website reads these variables when it is built:

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_XIAN_RPC_URL` | `http://127.0.0.1:26657` | the node the site reads; visitors can choose another one in the footer |
| `VITE_NAME_DOMAIN` | none | the domain that gives every name an address of its own |
| `VITE_WALLETCONNECT_PROJECT_ID` | the project of this site | empty turns WalletConnect off |

## Principles

- **A name is worth nothing if it can be taken away.** Only its owner gives it to somebody
  else, as long as it is renewed.
- **You pay what you saw.** The site allows the registry exactly the price shown, and stops
  when the price has changed.
- **A buyer starts with an empty page.** Picture, text and website never move with a name.
- **Text of others is not trusted.** The site shows only pictures that are stored on Xian,
  and names the host of a website before anybody opens it.

## Key Directories

- `contracts/` — the registry, the auctions and the offers
- `contract-bundle.json` — the contracts with their hashes, for other tools
- `scripts/` — rebuild the hashes and install the contracts
- `web/` — the website; run all `npm` commands here
- `tests/` — contract tests

## Validation

```bash
uv sync --group dev
uv run ruff check .
uv run python scripts/update_bundle.py --check
uv run pytest -q
( cd web && npm install && npm test && npm run build )
```

After a change to a contract, run `uv run python scripts/update_bundle.py` to update the
hashes.

## Related Docs

- [AGENTS.md](AGENTS.md) — guidance for AI agents and contributors
- [contracts/README.md](contracts/README.md) — functions, rules, events and costs
- [scripts/README.md](scripts/README.md) — hashes and installation
- [web/src/README.md](web/src/README.md) — structure of the website
- [tests/README.md](tests/README.md) — what the tests cover
- [Names on the docs site](https://docs.xian.technology/products/nameservice) — guide for users

## License

MIT, see [LICENSE](LICENSE).
