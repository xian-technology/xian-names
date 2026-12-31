# Contracts

## Purpose

`con_nameservice.py` is the registry: it sells names and says which account a name stands
for. `con_name_auctions.py` sells a name of an account to the highest bidder.
`con_name_offers.py` holds what accounts offer for names of others. The registry works
without both.

After any change run `uv run python scripts/update_bundle.py`. It writes the hashes into
`contract-bundle.json`; the tests fail when they are out of date. `xian-configs` deploys
the contracts in the genesis block and pins their hashes. After a change, run
`python3 scripts/sync-product-contracts.py` in `../xian-configs`.

## Required Platform Service

The registry and the auctions need the system contract `time_checkpoints`, protocol version 1, and a node
that keeps it. The first block after a halt can still carry the old time. So a paid period
and an auction start with the block after the transaction, whose time is right. Tests
drive the service themselves.

## Registry

It implements [XSC-0006](https://github.com/xian-technology/xian-xips/tree/main/XSC006_name_resolution),
which wallets, bots and explorers use to look up names.

| Constructor argument | Default | Meaning |
| --- | --- | --- |
| `manager_account` | the deployer | the account or contract that manages the registry and receives the payments |
| `price` | `1` | the whole-token price of a registration period |
| `price_forever` | `20` | the whole-token price of a name that never ends |
| `registration_open` | `False` | whether names can be registered right away |
| `allowed_contracts` | none | the contracts that may register names and deliver approved ones, such as `con_name_auctions` and `con_name_offers` |

A genesis block deploys contracts as `sys`, an account nobody can sign for, so
`manager_account` is required there.

| Function | Who | Effect |
| --- | --- | --- |
| `resolve(name)`, `owner_of(name)` | everyone | the owner's account |
| `primary_name(address)` | everyone | the name an account chose to be shown with |
| `expiry_of(name)` | everyone | when the name expires |
| `get_records(name)` | everyone | the public records, such as `avatar` and `url` |
| `mint_name(name, forever=False)` | everyone | registers a free or expired name for a period, or forever |
| `renew_name(name, forever=False)` | owner | adds one registration period, or makes the name permanent |
| `transfer(name, to)` | owner | gives the name to another account |
| `approve(name, to)`, `revoke_approval(name, to)` | owner | allows or stops delivery to one account |
| `transfer_from(name, to, main_account)` | everyone | delivers an approved name |
| `set_primary_name(name)` | owner | shows the caller's account with this name |
| `set_records(name, records)` | owner | changes the given records and keeps the others |

An unknown, invalid or expired name finds nothing: the lookups return `None`.

To use an NFT as the picture of a name, set
`{"avatar": "xsc005:<collection contract>/<token ID>"}`. The contract stores the text as
it is. Clients check that the account behind the name owns the token whenever they show
it, because it can be sold later.

| Event | Fields |
| --- | --- |
| `NameRegistered` | `name`, `owner`, `price`, `days` |
| `NameRenewed` | `name`, `owner`, `price`, `days` |
| `NameTransferred` | `name`, `from`, `to` |
| `PrimaryNameChanged` | `address`, `name` |
| `RecordChanged` | `name`, `key`, `value` |

`price` is what was paid and `days` the period bought with it, `0` for a name that never
ends. Together the events are the full history of the registry, from which the website
makes its statistics.

- Names have 3 to 32 letters (a-z) and digits. Every function accepts capital
  letters and stores the name in lowercase.
- The name of an existing contract, such as `currency` or `governance`, cannot
  be registered.
- A name resolves to its owner, whether or not it is the owner's primary name.
- Records, primary names and approvals end when the name gets a new owner, and
  do not come back with a later transfer. A renewal keeps them.
- A name holds up to 20 records. A key has up to 64 characters (a-z, 0-9, `.`,
  `_`, `-`), a value up to 256. Empty text removes a record.
- Minting captures the paid registration period and waits for the shared
  immutable successor checkpoint. `expiry_of` returns `None` while
  pending; the owner remains valid, and the name cannot expire or be
  reassigned during that wait. No separate activation payment or transaction
  is required.
- A renewal resolves to `max(existing expiry, successor checkpoint) + captured
  period`, so a stale first-after-idle renewal cannot backdate newly paid
  service. Ordinary future-expiry renewals retain their existing extension.
  Pending renewals combine unserved paid days and use the latest captured
  request height, with constant work and no history scan.
- `permanent[name]` is `True` for a name that was bought forever. It has no
  expiry: `expiry_of` returns `None`, and nobody can register it again. It stays
  permanent when it gets a new owner, and cannot be renewed. Making a leased name
  permanent costs the full price; paid time is not refunded.
- Transfers keep the lease clock and paid term. The registration of an expired
  name starts a new lease.
- Periods must be positive integers. Configuration, individual terms and
  accumulated pending terms are checked for representable calendar arithmetic
  before payment. The eventual checkpoint plus term must fit the VM datetime
  calendar (years 1–9999); these checks do not expand that calendar or turn an
  overflow into an available or silently nonexpiring name.
- The manager hands the role over in two steps. `set_manager(new_manager)` names
  the successor, who takes over with `accept_manager_role()`. Until then the
  current manager keeps the role and the payments, and can name someone else or
  stop with `cancel_manager_handover()`. `get_pending_manager()` returns the
  named successor. This is how the DEX and the foundation change owners too.
- The manager controls both prices, registration period, contract allowlist, and
  whether the registry is enabled. Mint and renewal pricing uses a positive
  whole-token amount within the VM's decimal range.
- Transfer recipients, approval destinations, and replacement managers must
  be nonempty. Hex public keys must use lowercase spelling without surrounding whitespace, and
  named contract accounts retain their exact spelling.
- Callers whose names start with `con_` need an explicit allowlist entry to
  register a name or deliver an approved transfer. The prefix applies to the
  start of the caller name. Existing ownership and approval checks still apply.
- An approval allows delivery to one recipient. Any permitted caller can perform
  that delivery, but not to another recipient. Only a contract itself can fetch a
  name approved for it: put there by a stranger, the name would be stuck.

## Auctions

| Function | Who | Effect |
| --- | --- | --- |
| `start_auction(name, price, days)` | owner | takes the name and offers it for 1 to 14 days, from `price` whole XIAN |
| `bid(name, amount)` | everyone but the seller | takes the amount and pays the bid before it back |
| `settle(name)` | everyone, after the end | gives the name to the highest bidder and the money to the seller, or the name back |
| `cancel(name)` | seller, before the first bid | gives the name back |
| `get_auction(name)` | everyone | seller, highest bid, lowest next bid and end of the auction, or `None` |

Before an auction, the owner approves the name for `con_name_auctions` with the registry's
`approve`. Before a bid, the bidder approves exactly the amount in `currency`.

- **The contract holds the name and the highest bid.** So a seller cannot sell the name
  elsewhere in the meantime, and a bidder cannot run out of money.
- **There is no owner, no fee and no upgrade function.** Nobody can take a name or a bid.
- **Anybody can finish an auction,** so neither side can hold up the other.
- **A bid is at least a twentieth higher** than the one before, rounded up.
- **A late bid leaves ten minutes to answer.** The auction ends ten minutes after the last
  bid if that is later than its planned end.
- **`ends_at` is `None`** in the block of the start and of each bid, because the time that
  counts is that of the next block. The auction is open then.
- **A name bought for a period** must have at least the planned auction duration plus
  30 days left at listing. Late bids and delays can leave less time to renew it. If the
  name expires, bidding stops immediately, even when a halt delayed the auction clock.
  `ended` then takes precedence over the planned `ends_at`. Anybody can call `settle`
  to refund the highest bid, even after another account registers the name.
- **The page of the name is emptied.** For the registry an auction is a change of owner,
  so records and primary name end, also when the name goes back unsold.
- **The registry must allow the auctions,** with `allowed_contracts` when it is deployed or
  later with `set_contract_allowlist`. Until then `start_auction` fails and the name stays
  where it is. If the manager takes the permission back or closes the registry, running
  auctions can still end.

Events: `AuctionStarted` (`name`, `seller`, `price`, `days`), `BidPlaced` (`name`, `bidder`,
`amount`), `NameSold` (`name`, `seller`, `buyer`, `price`) and `AuctionEnded` (`name`,
`seller`) for an auction without a sale.

## Offers

| Function | Who | Effect |
| --- | --- | --- |
| `make_offer(name, amount)` | everyone but the owner | takes whole XIAN, and first pays back the caller's earlier offer for this name |
| `withdraw(name)` | the buyer, at any time | pays the offer back |
| `accept(name, buyer, amount)` | owner | gives the name to the buyer and the money to the owner |

Before an offer, the buyer approves the amount in `currency`. Before accepting one, the owner
approves the name for `con_name_offers` with the registry's `approve`. The state
`offers[name, buyer]` is the amount of an open offer.

- **The contract holds the money,** so every open offer can be paid.
- **The owner gets what they saw.** `accept` names the amount and fails if the buyer has
  changed the offer since then.
- **An offer is for the name, whoever has it.** It stays open when the name gets another
  owner, who can accept it too. It has no end; the buyer can take it back at any time, also
  after the name expired.
- **A buyer gets at least 30 days.** A name bought for a period must be valid that long when
  its owner accepts.
- **There is no owner, no fee and no upgrade function.** If the manager of the registry takes
  the permission back, nobody can accept any more, but every buyer gets the money back.
- **The page of the name is emptied,** as with every change of owner.

Events: `OfferMade` (`name`, `buyer`, `amount`), `OfferWithdrawn` (`name`, `buyer`) and
`NameSold` (`name`, `seller`, `buyer`, `price`).
