"""An auction holds the name and the highest bid until everybody got what is theirs."""

import random
from datetime import datetime, timedelta

import pytest
from conftest import checkpoint_time, contract_source, deploy_time_checkpoints
from contracting.local import ContractingClient
from test_nameservice import TOKEN_CODE
from xian_runtime_types.time import Datetime

AUCTIONS = "con_name_auctions"
SELLER, BOB, CAROL, STRANGER = (letter * 64 for letter in "abcd")
START = datetime(2027, 1, 1)
DAY = 24 * 60


class Market:
    """`wait` starts a new block; calls run in the current one."""

    def __init__(self, client):
        self.client = client
        self.height, self.time = 100, START
        deploy_time_checkpoints(client)
        client.submit(TOKEN_CODE, name="currency")
        client.submit(
            contract_source("con_nameservice"),
            name="con_nameservice",
            constructor_args={"price": 1, "price_forever": 20, "registration_open": True},
        )
        client.submit(contract_source(AUCTIONS), name=AUCTIONS)
        self.names("set_contract_allowlist", "sys", contracts=[AUCTIONS])
        for account in (SELLER, BOB, CAROL):
            self.call("currency", "transfer", "sys", amount=1000, to=account)
        for name, forever in (("gold", True), ("silver", False)):
            self.names("mint_name", SELLER, name=name, forever=forever)
        self.wait()

    @property
    def environment(self):
        t = self.time
        now = Datetime(t.year, t.month, t.day, t.hour, t.minute, t.second)
        return {"block_num": self.height, "now": now}

    def wait(self, minutes=0):
        self.height += 1
        self.time += timedelta(minutes=minutes)
        now = self.environment["now"]
        checkpoint_time(self.client, height=self.height, now=now)

    def call(self, contract, function, signer=STRANGER, /, **kwargs):
        proxy = self.client.get_contract_proxy(contract)
        return getattr(proxy, function)(signer=signer, environment=self.environment, **kwargs)

    def names(self, function, signer=STRANGER, /, **kwargs):
        return self.call("con_nameservice", function, signer, **kwargs)

    def auction(self, function, signer=STRANGER, /, **kwargs):
        return self.call(AUCTIONS, function, signer, **kwargs)

    def events(self, function, signer=STRANGER, /, **kwargs):
        output = self.auction(function, signer, return_full_output=True, **kwargs)
        assert output["status_code"] == 0, output["result"]
        return [
            (event["event"], event["data_indexed"] | event["data"])
            for event in output["events"]
            if event["contract"] == AUCTIONS
        ]

    def start(self, name="gold", price=100, days=1, signer=SELLER):
        self.names("approve", signer, name=name, to=AUCTIONS)
        self.auction("start_auction", signer, name=name, price=price, days=days)
        self.wait()

    def bid(self, amount, signer=BOB, name="gold"):
        self.auction("bid", signer, name=name, amount=amount)
        self.wait()

    def get(self, name="gold"):
        return self.auction("get_auction", name=name)

    def owner(self, name="gold"):
        return self.names("owner_of", name=name)

    def balance(self, account):
        return self.call("currency", "balance_of", address=account)


@pytest.fixture
def market(tmp_path):
    client = ContractingClient(storage_home=tmp_path)
    yield Market(client)
    client.close()


def time(minutes):
    t = START + timedelta(minutes=minutes)
    return Datetime(t.year, t.month, t.day, t.hour, t.minute, t.second)


def test_the_highest_bidder_gets_the_name_and_the_seller_the_money(market):
    market.start()
    assert market.owner() == AUCTIONS
    market.bid(100, BOB)
    market.bid(200, CAROL)
    assert (market.balance(BOB), market.balance(CAROL)) == (1000, 800)
    market.wait(DAY)
    before = market.balance(SELLER)
    # Anybody can finish it, so neither side can hold up the other.
    market.auction("settle", STRANGER, name="GOLD")
    assert market.owner() == CAROL
    assert market.balance(SELLER) == before + 200
    assert market.balance(AUCTIONS) == 0
    assert market.get() is None


def test_a_name_without_bids_goes_back(market):
    market.start()
    with pytest.raises(AssertionError, match="still running"):
        market.auction("settle", STRANGER, name="gold")
    market.wait(DAY)
    market.auction("settle", STRANGER, name="gold")
    assert market.owner() == SELLER


def test_the_seller_can_stop_only_before_the_first_bid(market):
    market.start()
    with pytest.raises(AssertionError, match="Only the seller"):
        market.auction("cancel", STRANGER, name="gold")
    market.auction("cancel", SELLER, name="gold")
    assert market.owner() == SELLER
    assert market.get() is None

    market.start()
    market.bid(100)
    with pytest.raises(AssertionError, match="has a bid"):
        market.auction("cancel", SELLER, name="gold")


def test_bids_start_at_the_price_and_rise_by_a_twentieth(market):
    market.start(price=100)
    assert market.get()["minimum_bid"] == 100
    with pytest.raises(AssertionError, match="at least 100"):
        market.bid(99)
    market.bid(101)
    assert market.get()["minimum_bid"] == 107
    with pytest.raises(AssertionError, match="at least 107"):
        market.bid(106, CAROL)
    # Raising the own bid pays the first one back.
    market.bid(107, BOB)
    assert market.balance(BOB) == 893

    market.start("silver", price=1)
    market.bid(1, name="silver")
    assert market.get("silver")["minimum_bid"] == 2


def test_the_seller_cannot_bid(market):
    market.start()
    with pytest.raises(AssertionError, match="your own"):
        market.bid(100, SELLER)


def test_a_bid_that_cannot_be_paid_changes_nothing(market):
    market.start()
    market.bid(100)
    with pytest.raises(AssertionError, match="Insufficient balance"):
        market.bid(5000, CAROL)
    assert market.get()["bidder"] == BOB
    assert market.balance(BOB) == 900


def test_a_late_bid_leaves_others_ten_minutes(market):
    market.start(days=1)
    assert market.get()["ends_at"] == time(DAY)
    market.wait(DAY - 11)
    market.bid(100)
    assert market.get()["ends_at"] == time(DAY)
    market.wait(6)
    market.bid(200, CAROL)
    assert market.get()["ends_at"] == time(DAY - 5 + 10)
    market.wait(9)
    market.bid(300, BOB)
    assert market.get()["ends_at"] == time(DAY + 4 + 10)
    market.wait(10)
    with pytest.raises(AssertionError, match="has ended"):
        market.bid(400, CAROL)
    market.auction("settle", STRANGER, name="gold")
    assert market.owner() == BOB


def test_after_a_halt_a_bid_counts_from_the_time_of_the_next_block(market):
    """The first block after a halt can still carry the old time."""
    market.start(days=1)
    market.auction("bid", BOB, name="gold", amount=100)
    assert market.get()["ends_at"] is None
    with pytest.raises(AssertionError, match="still running"):
        market.auction("settle", STRANGER, name="gold")
    market.wait(2 * DAY)
    assert market.get()["ends_at"] == time(2 * DAY + 10)
    market.bid(200, CAROL)
    assert market.get()["bidder"] == CAROL


def test_a_new_auction_has_no_end_until_its_clock_starts(market):
    market.names("approve", SELLER, name="gold", to=AUCTIONS)
    market.auction("start_auction", SELLER, name="gold", price=100, days=2)
    assert market.get()["ends_at"] is None
    market.wait(30)
    assert market.get()["ends_at"] == time(30 + 2 * DAY)


@pytest.mark.parametrize("price", [0, -1, True, 1.5, "5"])
def test_the_price_is_a_whole_positive_amount(market, price):
    with pytest.raises((AssertionError, TypeError)):
        market.start(price=price)
    assert market.owner() == SELLER


@pytest.mark.parametrize("days", [0, 15, True, 1.5])
def test_an_auction_takes_1_to_14_days(market, days):
    with pytest.raises((AssertionError, TypeError)):
        market.start(days=days)
    assert market.owner() == SELLER


@pytest.mark.parametrize("amount", [True, 150.5, "150"])
def test_a_bid_is_a_whole_amount(market, amount):
    market.start()
    with pytest.raises(TypeError):
        market.bid(amount)
    assert market.get()["bidder"] is None


def test_only_the_owner_can_sell_a_name(market):
    with pytest.raises(AssertionError, match="do not own"):
        market.auction("start_auction", BOB, name="gold", price=100, days=1)
    with pytest.raises(AssertionError, match="do not own"):
        market.auction("start_auction", BOB, name="nobody", price=100, days=1)
    with pytest.raises(AssertionError, match="not approved"):
        market.auction("start_auction", SELLER, name="gold", price=100, days=1)
    market.start()
    with pytest.raises(AssertionError, match="do not own"):
        market.auction("start_auction", SELLER, name="gold", price=1, days=1)


def test_the_name_must_outlast_the_auction_by_a_month(market):
    """A buyer needs time to renew. `silver` ends 365 days after the start."""
    market.wait((365 - 30 - 14) * DAY)
    market.start("silver", days=14)
    market.auction("cancel", SELLER, name="silver")
    market.wait(1)
    with pytest.raises(AssertionError, match="Renew"):
        market.start("silver", days=14)
    market.start("silver", days=13)
    assert market.owner("silver") == AUCTIONS


def test_a_name_just_registered_waits_for_its_start(market):
    market.names("mint_name", SELLER, name="fresh")
    market.names("approve", SELLER, name="fresh", to=AUCTIONS)
    with pytest.raises(AssertionError, match="next block"):
        market.auction("start_auction", SELLER, name="fresh", price=1, days=1)


def test_if_the_name_expired_the_bidder_gets_the_money_back(market):
    """Nobody finished the auction for months."""
    market.start("silver")
    market.bid(100, name="silver")
    market.wait(400 * DAY)
    assert market.owner("silver") is None
    market.names("mint_name", CAROL, name="silver")
    market.auction("settle", STRANGER, name="silver")
    assert market.owner("silver") == CAROL
    assert market.balance(BOB) == 1000
    assert market.get("silver") is None


def test_an_expired_name_can_be_auctioned_again_by_its_new_owner(market):
    """The old auction, never finished, must not keep the name or the bid."""
    market.start("silver")
    market.bid(100, name="silver")
    market.wait(400 * DAY)
    market.names("mint_name", CAROL, name="silver")
    market.wait()
    market.start("silver", signer=CAROL)
    assert market.balance(BOB) == 1000
    assert market.get("silver")["seller"] == CAROL
    assert market.get("silver")["bidder"] is None


def test_actions_need_an_auction(market):
    for function, more in (("bid", {"amount": 1}), ("settle", {}), ("cancel", {})):
        with pytest.raises(AssertionError, match="no auction"):
            market.auction(function, BOB, name="gold", **more)


def test_events_tell_the_whole_story(market):
    market.names("approve", SELLER, name="gold", to=AUCTIONS)
    assert market.events("start_auction", SELLER, name="Gold", price=100, days=3) == [
        ("AuctionStarted", {"name": "gold", "seller": SELLER, "price": 100, "days": 3})
    ]
    market.wait()
    assert market.events("bid", BOB, name="Gold", amount=100) == [
        ("BidPlaced", {"name": "gold", "bidder": BOB, "amount": 100})
    ]
    market.wait()
    market.wait(3 * DAY)
    assert market.events("settle", name="gold") == [
        ("NameSold", {"name": "gold", "seller": SELLER, "buyer": BOB, "price": 100})
    ]
    market.wait()
    market.start("silver")
    assert market.events("cancel", SELLER, name="silver") == [
        ("AuctionEnded", {"name": "silver", "seller": SELLER})
    ]


def test_many_auctions_keep_their_money_apart(market):
    market.start("gold")
    market.start("silver")
    market.bid(100, BOB, "gold")
    market.bid(300, CAROL, "silver")
    assert market.balance(AUCTIONS) == 400
    market.wait(2 * DAY)
    market.auction("settle", name="gold")
    assert market.balance(AUCTIONS) == 300
    market.auction("settle", name="silver")
    assert (market.owner("gold"), market.owner("silver")) == (BOB, CAROL)


@pytest.mark.parametrize("seed", range(4))
def test_random_play_never_loses_money_or_names(market, seed):
    """Whatever people try, the contract holds exactly the open bids and auctioned names."""
    chance = random.Random(seed)
    people, names = (SELLER, BOB, CAROL), ("gold", "silver")
    total = sum(market.balance(person) for person in people) + market.balance("sys")
    sold = 0
    for _ in range(250):
        name, person = chance.choice(names), chance.choice(people)
        action = chance.choice(("start", "bid", "bid", "settle", "settle", "cancel", "wait"))
        auction = market.get(name)
        try:
            if action == "start":
                market.start(name, chance.randint(1, 40), chance.randint(1, 3), person)
            elif action == "bid":
                lowest = auction["minimum_bid"] if auction else 1
                market.bid(lowest + chance.randint(-1, 9), person, name)
            elif action == "wait":
                market.wait(chance.choice((3, DAY, 2 * DAY)))
            else:
                market.auction(action, person, name=name)
            sold += action == "settle" and auction["bidder"] is not None
        except AssertionError:
            pass
        open_auctions = {each: market.get(each) for each in names if market.get(each)}
        held = sum(each["amount"] for each in open_auctions.values())
        assert market.balance(AUCTIONS) == held
        assert sum(map(market.balance, (*people, "sys", AUCTIONS))) == total
        for each in names:
            assert (market.owner(each) == AUCTIONS) == (each in open_auctions)
    assert sold > 0


def test_a_running_auction_ends_even_if_the_manager_closes_everything(market):
    market.start()
    market.bid(100)
    market.names("set_contract_allowlist", "sys", contracts=[])
    market.names("set_enabled", "sys", state=False)
    market.wait(2 * DAY)
    market.auction("settle", name="gold")
    assert market.owner() == BOB
    market.names("approve", BOB, name="gold", to=AUCTIONS)
    with pytest.raises(AssertionError, match="not allowed"):
        market.auction("start_auction", BOB, name="gold", price=1, days=1)
    assert market.owner() == BOB
