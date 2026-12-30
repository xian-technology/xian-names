"""An offer holds the money of the buyer until the owner of the name takes it."""

import random

import pytest
from market import BOB, CAROL, DAY, OFFERS, SELLER, STRANGER


def make(market, amount=100, buyer=BOB, name="gold"):
    market.call(OFFERS, "make_offer", buyer, name=name, amount=amount)


def withdraw(market, buyer=BOB, name="gold"):
    market.call(OFFERS, "withdraw", buyer, name=name)


def accept(market, amount=100, buyer=BOB, name="gold", owner=SELLER):
    market.call(OFFERS, "accept", owner, name=name, buyer=buyer, amount=amount)


def offered(market, buyer=BOB, name="gold"):
    return market.client.get_var(OFFERS, "offers", arguments=[name, buyer])


def test_the_owner_takes_an_offer(market):
    make(market, name="GOLD")
    assert (market.balance(BOB), market.balance(OFFERS)) == (900, 100)
    before = market.balance(SELLER)
    market.approve("gold", SELLER, OFFERS)
    accept(market, name="GOLD")
    assert market.owner() == BOB
    assert market.balance(SELLER) == before + 100
    assert market.balance(OFFERS) == 0
    assert offered(market) is None


def test_a_buyer_takes_the_money_back(market):
    make(market)
    withdraw(market, name="GOLD")
    assert market.balance(BOB) == 1000
    market.approve("gold", SELLER, OFFERS)
    with pytest.raises(AssertionError, match="gone or has changed"):
        accept(market)
    for buyer in (BOB, CAROL):
        with pytest.raises(AssertionError, match="no offer"):
            withdraw(market, buyer)
    assert market.owner() == SELLER


@pytest.mark.parametrize("amount", [40, 950])
def test_a_new_offer_replaces_the_one_before(market, amount):
    """The first 100 are free again before the new amount is taken."""
    make(market, 100)
    make(market, amount)
    assert (market.balance(BOB), market.balance(OFFERS)) == (1000 - amount, amount)


def test_an_offer_that_cannot_be_paid_changes_nothing(market):
    make(market, 100)
    with pytest.raises(AssertionError, match="Insufficient balance"):
        make(market, 1001)
    assert offered(market) == 100
    assert market.balance(BOB) == 900


def test_the_owner_gets_what_they_saw(market):
    """A buyer cannot lower the offer while the owner accepts it."""
    make(market, 100)
    make(market, 1)
    market.approve("gold", SELLER, OFFERS)
    with pytest.raises(AssertionError, match="gone or has changed"):
        accept(market, 100)
    assert market.owner() == SELLER


def test_other_offers_stay_and_count_for_the_new_owner(market):
    make(market, 100, BOB)
    make(market, 200, CAROL)
    market.approve("gold", SELLER, OFFERS)
    accept(market, 200, CAROL)
    assert offered(market, BOB) == 100
    market.approve("gold", CAROL, OFFERS)
    accept(market, 100, BOB, owner=CAROL)
    assert market.owner() == BOB
    assert market.balance(CAROL) == 900


def test_only_the_owner_accepts_and_only_with_approval(market):
    make(market)
    with pytest.raises(AssertionError, match="do not own"):
        accept(market, owner=STRANGER)
    with pytest.raises(AssertionError, match="not approved"):
        accept(market)
    assert offered(market) == 100
    assert market.owner() == SELLER


def test_nobody_else_can_put_the_name_into_the_contract(market):
    market.approve("gold", SELLER, OFFERS)
    with pytest.raises(AssertionError, match="fetches the name itself"):
        market.names("transfer_from", STRANGER, name="gold", to=OFFERS, main_account=SELLER)


def test_only_a_name_of_somebody_else_can_get_an_offer(market):
    with pytest.raises(AssertionError, match="Nobody has this name"):
        make(market, name="nobody")
    with pytest.raises(AssertionError, match="your own name"):
        make(market, buyer=SELLER)


def test_who_got_the_name_another_way_takes_the_money_back(market):
    make(market)
    market.names("transfer", SELLER, name="gold", to=BOB)
    market.approve("gold", BOB, OFFERS)
    with pytest.raises(AssertionError, match="your own offer"):
        accept(market, owner=BOB)
    withdraw(market)
    assert market.balance(BOB) == 1000


@pytest.mark.parametrize("amount", [0, -1, True, 1.5, "5", 10**60])
def test_an_offer_is_a_whole_positive_amount(market, amount):
    with pytest.raises((AssertionError, TypeError), match="more than 0|int|binary float"):
        make(market, amount)
    assert market.balance(OFFERS) == 0


def test_a_buyer_gets_at_least_a_month(market):
    """`silver` ends 365 days after the start."""
    make(market, name="silver")
    market.approve("silver", SELLER, OFFERS)
    market.wait(335 * DAY + 1)
    with pytest.raises(AssertionError, match="Renew this name first"):
        accept(market, name="silver")
    market.wait(-1)
    accept(market, name="silver")
    assert market.owner("silver") == BOB


def test_a_name_just_registered_waits_for_its_start(market):
    market.names("mint_name", SELLER, name="fresh")
    make(market, name="fresh")
    market.approve("fresh", SELLER, OFFERS)
    with pytest.raises(AssertionError, match="next block"):
        accept(market, name="fresh")


def test_an_offer_can_be_taken_back_after_the_name_ended(market):
    make(market, name="silver")
    market.wait(400 * DAY)
    assert market.owner("silver") is None
    withdraw(market, name="silver")
    assert market.balance(BOB) == 1000


def test_events_tell_the_whole_story(market):
    assert market.events(OFFERS, "make_offer", BOB, name="Gold", amount=100) == [
        ("OfferMade", {"name": "gold", "buyer": BOB, "amount": 100})
    ]
    assert market.events(OFFERS, "withdraw", BOB, name="Gold") == [
        ("OfferWithdrawn", {"name": "gold", "buyer": BOB})
    ]
    make(market)
    market.approve("gold", SELLER, OFFERS)
    assert market.events(OFFERS, "accept", SELLER, name="Gold", buyer=BOB, amount=100) == [
        ("NameSold", {"name": "gold", "seller": SELLER, "buyer": BOB, "price": 100})
    ]


def test_buyers_get_their_money_even_if_the_manager_closes_everything(market):
    make(market)
    market.names("set_contract_allowlist", "sys", contracts=[])
    market.names("set_enabled", "sys", state=False)
    market.approve("gold", SELLER, OFFERS)
    with pytest.raises(AssertionError, match="not allowed"):
        accept(market)
    withdraw(market)
    assert market.balance(BOB) == 1000


@pytest.mark.parametrize("seed", range(4))
def test_random_play_never_loses_money_or_names(market, seed):
    """Whatever people try, the contract holds exactly the open offers and no name."""
    chance = random.Random(seed)
    people, names = (SELLER, BOB, CAROL), ("gold", "silver")
    total = sum(market.balance(person) for person in people)
    sold = 0
    for _ in range(250):
        name, person = chance.choice(names), chance.choice(people)
        try:
            if (action := chance.choice(("make", "make", "withdraw", "accept"))) == "make":
                make(market, chance.randint(1, 600), person, name)
            elif action == "withdraw":
                withdraw(market, person, name)
            else:
                owner = market.owner(name)
                market.approve(name, owner, OFFERS)
                accept(market, offered(market, person, name) or 1, person, name, owner)
                assert market.owner(name) == person
                sold += 1
        except AssertionError:
            pass
        held = sum(offered(market, each, of) or 0 for each in people for of in names)
        assert market.balance(OFFERS) == held
        assert sum(map(market.balance, (*people, OFFERS))) == total
        assert all(market.owner(each) in people for each in names)
    assert sold > 0
