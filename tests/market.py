"""A registry with two names for sale, some buyers with money, and a clock."""

from datetime import datetime, timedelta

from conftest import checkpoint_time, contract_source, deploy_time_checkpoints
from test_nameservice import TOKEN_CODE
from xian_runtime_types.time import Datetime

AUCTIONS = "con_name_auctions"
OFFERS = "con_name_offers"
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
        for contract in (AUCTIONS, OFFERS):
            client.submit(contract_source(contract), name=contract)
        self.names("set_contract_allowlist", "sys", contracts=[AUCTIONS, OFFERS])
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

    def approve(self, name, owner, contract):
        self.names("approve", owner, name=name, to=contract)

    def names(self, function, signer=STRANGER, /, **kwargs):
        return self.call("con_nameservice", function, signer, **kwargs)

    def auction(self, function, signer=STRANGER, /, **kwargs):
        return self.call(AUCTIONS, function, signer, **kwargs)

    def events(self, contract, function, signer=STRANGER, /, **kwargs):
        output = self.call(contract, function, signer, return_full_output=True, **kwargs)
        assert output["status_code"] == 0, output["result"]
        return [
            (event["event"], event["data_indexed"] | event["data"])
            for event in output["events"]
            if event["contract"] == contract
        ]

    def start(self, name="gold", price=100, days=1, signer=SELLER):
        self.approve(name, signer, AUCTIONS)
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
