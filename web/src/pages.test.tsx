/** The pages as a visitor sees them. Only the node and the wallet are stand-ins. */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ToastProvider } from "@xian-tech/web-kit";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { routesAt } from "./pages";

// A busy computer needs longer than the usual second.
configure({ asyncUtilTimeout: 4000 });

const ALICE = "a".repeat(64);
const BOB = "b".repeat(64);
const CAROL = "c".repeat(64);
const AUCTIONS = "con_name_auctions";
const OFFERS = "con_name_offers";
const DAY = 86_400_000;

interface StoredName { owner: string; expires?: string | null; records?: Record<string, unknown> }

const wallet = vi.hoisted(() => ({
  account: null as string | null, status: "ready", error: null as string | null, connect: vi.fn(), sent: [] as Record<string, any>[]
}));
const node = vi.hoisted(() => ({
  names: {} as Record<string, StoredName>,
  primary: {} as Record<string, string>,
  auctions: {} as Record<string, object>,
  state: {} as Record<string, unknown>,
  events: [] as object[],
  index: true,
  wouldFail: null as string | null,
  asking: 0,
  most: 0
}));

vi.mock("@xian-tech/client", async (original) => ({
  ...(await original<object>()),
  XianClient: class {
    async call({ function: method, kwargs }: { function: string; kwargs: { name: string; address: string } }) {
      node.most = Math.max(node.most, ++node.asking);
      await new Promise((resolve) => setTimeout(resolve, 5));
      node.asking--;
      const name = node.names[kwargs.name];
      switch (method) {
        case "resolve": return name?.owner ?? null;
        case "expiry_of": return name?.expires ?? null;
        case "get_records": return name?.records ?? {};
        case "primary_name": return node.primary[kwargs.address] ?? null;
        case "get_auction": return node.auctions[kwargs.name] ?? null;
      }
      throw new Error(`No answer for ${method}`);
    }
    async getContractMethods(contract: string) { return contract === "currency" || contract === "con_nameservice" ? [{ name: "transfer" }] : []; }
    async getState(contract: string, variable: string, keys: string[] = []) { return node.state[[contract, variable, ...keys].join(".")] ?? null; }
    async getBalance() { return node.state.balance; }
    async getEventPage(contract: string, event: string, filters: Record<string, string>) {
      if (!node.index) throw new Error("BDS service is not initialized");
      return {
        items: node.events.map((entry, id) => ({ id: id + 1, ...entry }) as any).filter((entry) => entry.contract === contract && entry.event === event
          && Object.entries(filters).every(([key, value]) => entry.dataIndexed[key] === value)),
        scannedId: 0, full: false
      };
    }
    async listEvents(contract: string, event: string) {
      return (await this.getEventPage(contract, event, {})).items.reverse();
    }
    async getRecentEvents() { return { items: [] }; }
    async listTxsBySender() { return []; }
    async getChainId() { return "xian-test"; }
    async getNonce() { return 4; }
    async estimateChi() { return { estimated: 1000, simulation: node.wouldFail ? { status: 1, result: node.wouldFail } : { status: 0, result: "None" } }; }
  }
}));
vi.mock("@xian-tech/web-kit", async (original) => ({
  ...(await original<object>()),
  useWallet: () => ({ ...wallet, connecting: false, disconnect: vi.fn(), chainId: "xian-test" }),
  sendCall: async (call: Record<string, unknown>) => {
    // The real wallet refuses a request for another account too.
    if (wallet.account && call.expectedSender !== wallet.account) throw new Error("This is another account");
    wallet.sent.push(call);
    return { submitted: true, accepted: true, finalized: true, receipt: { success: true } };
  }
}));

const registry = (event: string, dataIndexed: object, data: object = {}, at = "2026-12-01T00:00:00Z") =>
  ({ contract: "con_nameservice", event, dataIndexed, data, createdAt: at, txHash: "x" });
const auctionEvent = (event: string, dataIndexed: object, data: object = {}) =>
  ({ contract: AUCTIONS, event, dataIndexed, data, createdAt: "2026-12-02T00:00:00Z", txHash: "x" });
const offerEvent = (event: string, dataIndexed: object, data: object = {}) =>
  ({ contract: OFFERS, event, dataIndexed, data, createdAt: "2026-12-03T00:00:00Z", txHash: "x" });
const chainTime = (offset: number) => new Date(Date.now() + offset).toISOString().slice(0, 19).replace("T", " ");
const running = (changes: object = {}) => ({
  seller: ALICE, price: 100, bidder: BOB, amount: 120, minimum_bid: 126, ends_at: chainTime(2 * DAY), ended: false, ...changes
});
const sent = () => wallet.sent.map(({ contract, function: method, kwargs }) => [contract, method, kwargs]);

function open(path: string, host = "localhost") {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routesAt(host), { initialEntries: [path] });
  render(<QueryClientProvider client={queries}><ToastProvider><RouterProvider router={router} /></ToastProvider></QueryClientProvider>);
  return router;
}
const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole("button", { name }));
const type = async (label: string, value: string) => {
  const field = await screen.findByLabelText(label);
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field);
};

beforeEach(() => {
  // jsdom has no dialogs yet.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  window.scrollTo = vi.fn() as never;
  Object.assign(wallet, { account: ALICE, status: "ready", error: null, sent: [] });
  wallet.connect.mockReset();
  Object.assign(node, {
    names: {}, primary: {}, auctions: {}, events: [], index: true, wouldFail: null, asking: 0, most: 0,
    state: {
      "con_nameservice.enabled": true, "con_nameservice.mint_price": 500, "con_nameservice.forever_price": 10000,
      "con_nameservice.registration_period": 365, "con_nameservice.contracts_allowlist": [AUCTIONS, OFFERS], balance: 20000
    }
  });
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

it("sells a free name in two steps and opens its page", async () => {
  const router = open("/");
  await type("Find a name", " @Mila");
  await screen.findByText("Free");
  await press("Buy for 500 XIAN");
  await waitFor(() => expect(router.state.location.pathname).toBe("/mila"));
  expect(sent()).toEqual([
    ["currency", "approve", { amount: { __fixed__: "500" }, to: "con_nameservice" }],
    ["con_nameservice", "mint_name", { name: "mila" }]
  ]);
  expect(await screen.findByText("mila is yours")).toBeTruthy();
});

it("sells a name forever and skips what is allowed already", async () => {
  node.state[`currency.approvals.${ALICE}.con_nameservice`] = { __fixed__: "10000.5" };
  open("/mila");
  fireEvent.click(await screen.findByRole("radio", { name: /Forever/ }));
  await press("Buy for 10,000 XIAN");
  await waitFor(() => expect(sent()).toEqual([["con_nameservice", "mint_name", { name: "mila", forever: true }]]));
});

it("asks for nothing when the money is missing or the price has changed", async () => {
  node.state.balance = { __fixed__: "499.99" };
  open("/mila");
  await press("Buy for 500 XIAN");
  expect(await screen.findByText("This costs 500 XIAN, and you have 499.99 XIAN.")).toBeTruthy();
  node.state.balance = 20000;
  node.state["con_nameservice.mint_price"] = 700;
  await press("Buy for 500 XIAN");
  expect(await screen.findByText(/The price has changed to 700 XIAN/)).toBeTruthy();
  expect(wallet.sent).toEqual([]);
});

it("explains a purchase that would fail before the wallet opens", async () => {
  node.wouldFail = "AssertionError: Name already exists and has not expired yet.";
  open("/mila");
  await press("Buy for 500 XIAN");
  expect(await screen.findByText("Somebody else has this name by now.")).toBeTruthy();
  expect(wallet.sent).toEqual([]);
});

it("offers no choice on a network that sells names for a period only", async () => {
  delete node.state["con_nameservice.forever_price"];
  open("/mila");
  await screen.findByRole("button", { name: "Buy for 500 XIAN" });
  expect(screen.queryByText("Forever")).toBeNull();
});

it("says when names are not for sale", async () => {
  node.state["con_nameservice.enabled"] = false;
  open("/mila");
  expect(await screen.findByText(/not for sale right now/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Buy/ })).toBeNull();
});

it("answers what is typed", async () => {
  node.names.taken = { owner: BOB, expires: "2030-01-02 00:00:00" };
  open("/");
  await type("Find a name", "ab");
  expect(await screen.findByText("A name has at least 3 characters.")).toBeTruthy();
  await type("Find a name", "taken");
  expect(await screen.findByText(/becomes free on 2 Jan 2030/)).toBeTruthy();
  await type("Find a name", "currency");
  expect(await screen.findByText(/Nobody can buy it/)).toBeTruthy();
  await type("Find a name", BOB);
  expect((await screen.findByRole("link", { name: "See its names" })).getAttribute("href")).toBe(`/holder/${BOB}`);
});

it("shows a stranger's page without trusting it", async () => {
  node.names.bob = { owner: BOB, expires: "2030-01-02 00:00:00", records: { description: "<b>Hi</b>", url: "javascript:alert(1)", avatar: "https://spy.example/x.png" } };
  open("/bob");
  expect(await screen.findByText("<b>Hi</b>")).toBeTruthy();
  expect(document.querySelector("img")).toBeNull();
  expect(document.querySelector('a[href^="javascript"]')).toBeNull();
  expect(screen.queryByText("Your settings")).toBeNull();
});

it("links to the website of a name and names its host", async () => {
  node.names.bob = { owner: BOB, records: { url: "https://bob.example/shop" } };
  open("/bob");
  const link = await screen.findByRole("link", { name: /bob\.example/ });
  expect(link.getAttribute("href")).toBe("https://bob.example/shop");
  expect(link.getAttribute("rel")).toContain("noreferrer");
});

it("sends XIAN to the account the page shows, but not to a new owner", async () => {
  node.names.bob = { owner: BOB };
  open("/bob");
  await type("Amount", "12.5");
  await press("Send");
  await waitFor(() => expect(sent()).toEqual([["currency", "transfer", { amount: { __fixed__: "12.5" }, to: BOB }]]));

  await waitFor(() => expect(screen.getByLabelText("Amount")).toHaveProperty("value", ""));
  node.names.bob = { owner: CAROL };
  await type("Amount", "3");
  await press("Send");
  expect(await screen.findByText(/bob has a new owner/)).toBeTruthy();
  expect(wallet.sent).toHaveLength(1);
});

it("saves only what the owner changed", async () => {
  node.names.alice = { owner: ALICE, expires: "2030-01-02 00:00:00", records: { description: "Old", url: "https://a.example" } };
  open("/alice");
  await press("Edit");
  const save = await screen.findByRole("button", { name: "Save" });
  expect(save).toHaveProperty("disabled", true);
  await type("Website", "http://a.example");
  expect(await screen.findByText("Starts with https://.")).toBeTruthy();
  await type("Website", "https://a.example");
  await type("About you", " New words ");
  fireEvent.click(save);
  await waitFor(() => expect(sent()).toEqual([["con_nameservice", "set_records", { name: "alice", records: { description: "New words" } }]]));
});

it("lets the owner choose the main name, renew and keep it forever", async () => {
  node.names.alice = { owner: ALICE, expires: chainTime(10 * DAY) };
  open("/alice");
  await press("Use");
  await waitFor(() => expect(sent()).toEqual([["con_nameservice", "set_primary_name", { name: "alice" }]]));
  await press("Renew");
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(await within(dialog).findByRole("radio", { name: /Forever/ }));
  fireEvent.click(await within(dialog).findByRole("button", { name: "Pay 10,000 XIAN" }));
  await waitFor(() => expect(sent().at(-1)).toEqual(["con_nameservice", "renew_name", { name: "alice", forever: true }]));
});

it("holds everything back until a new name has started", async () => {
  node.names.alice = { owner: ALICE, expires: null };
  open("/alice");
  await screen.findByText(/In a few seconds/);
  for (const name of ["Edit", "Use", "Renew", "Give away"]) expect(screen.getByRole("button", { name })).toHaveProperty("disabled", true);
});

it("gives a name away only to a real account and after a warning", async () => {
  node.names.alice = { owner: ALICE, expires: "2030-01-02 00:00:00" };
  node.names.bob = { owner: BOB };
  open("/alice");
  await press("Give away");
  const dialog = await screen.findByRole("dialog");
  const give = within(dialog).getByRole("button", { name: "Give away" });
  await type("New owner", "nobody");
  expect(await within(dialog).findByText("Nobody has this name.")).toBeTruthy();
  await type("New owner", ALICE);
  expect(await within(dialog).findByText("That is your own account.")).toBeTruthy();
  await type("New owner", "bob");
  await within(dialog).findByText(BOB);
  expect(give).toHaveProperty("disabled", true);
  fireEvent.click(within(dialog).getByRole("checkbox"));
  fireEvent.click(give);
  await waitFor(() => expect(sent()).toEqual([["con_nameservice", "transfer", { name: "alice", to: BOB }]]));
});

it("starts an auction after the two steps, if the name lasts long enough", async () => {
  node.names.alice = { owner: ALICE, expires: chainTime(35 * DAY) };
  open("/alice");
  await press("Sell");
  await type("Lowest price", "250");
  const start = await screen.findByRole("button", { name: "Start the auction from 250 XIAN" });
  expect(start).toHaveProperty("disabled", true);
  expect(screen.getByText(/Renew it first/)).toBeTruthy();
  await type("How long", "3");
  fireEvent.click(start);
  await waitFor(() => expect(sent()).toEqual([
    ["con_nameservice", "approve", { name: "alice", to: AUCTIONS }],
    [AUCTIONS, "start_auction", { name: "alice", price: 250n, days: 3 }]
  ]));
});

it("offers no auction where the registry does not allow them", async () => {
  node.state["con_nameservice.contracts_allowlist"] = [];
  node.names.alice = { owner: ALICE, expires: "2030-01-02 00:00:00" };
  open("/alice");
  await screen.findByRole("button", { name: "Give away" });
  expect(screen.queryByRole("button", { name: "Sell" })).toBeNull();
});

it("takes a bid that is high enough", async () => {
  Object.assign(node, { names: { gold: { owner: AUCTIONS } }, auctions: { gold: running() } });
  wallet.account = CAROL;
  open("/gold");
  await type("Your bid", "125");
  expect(await screen.findByText("At least 126 XIAN.")).toBeTruthy();
  node.state.balance = 125;
  await type("Your bid", "");
  await press("Bid 126 XIAN");
  expect(await screen.findByText("This costs 126 XIAN, and you have 125 XIAN.")).toBeTruthy();
  node.state.balance = 20000;
  await press("Bid 126 XIAN");
  await waitFor(() => expect(sent()).toEqual([
    ["currency", "approve", { amount: { __fixed__: "126" }, to: AUCTIONS }],
    [AUCTIONS, "bid", { name: "gold", amount: 126n }]
  ]));
  expect(screen.getByText(/^(1 day 23 hours|2 days)$/)).toBeTruthy();
});

it("lets the seller stop only without a bid, and everybody finish", async () => {
  Object.assign(node, { names: { gold: { owner: AUCTIONS } }, auctions: { gold: running() } });
  open("/gold");
  expect(await screen.findByText(/has a bid, so it goes on/)).toBeTruthy();
  cleanup();
  node.auctions.gold = running({ bidder: null });
  open("/gold");
  await press("Stop the auction");
  await waitFor(() => expect(sent().at(-1)).toEqual([AUCTIONS, "cancel", { name: "gold" }]));
  cleanup();
  node.auctions.gold = running({ ended: true });
  wallet.account = CAROL;
  open("/gold");
  await press("Finish the auction");
  await waitFor(() => expect(sent().at(-1)).toEqual([AUCTIONS, "settle", { name: "gold" }]));
});

it.each([null, CAROL])("lets a bidder recover after the name expired, now owned by %s", async (owner) => {
  if (owner) node.names.gold = { owner };
  node.auctions.gold = running({ ended: true });
  node.index = false;
  wallet.account = BOB;
  open("/gold");
  expect(await screen.findByText(/returns the highest bid of 120 XIAN/)).toBeTruthy();
  expect(screen.queryByLabelText("Your bid")).toBeNull();
  await press("Finish the auction");
  await waitFor(() => expect(sent()).toEqual([[AUCTIONS, "settle", { name: "gold" }]]));
});

it("closes an expired auction without promising the previous owner the name back", async () => {
  node.auctions.gold = running({ ended: true, bidder: null });
  wallet.account = ALICE;
  open("/gold");
  expect(await screen.findByText(/Nobody made a bid. Finish the auction to close it/)).toBeTruthy();
  await press("Finish the auction");
  await waitFor(() => expect(sent()).toEqual([[AUCTIONS, "settle", { name: "gold" }]]));
});

it("lists open auctions and the names of an account", async () => {
  Object.assign(node, {
    names: { gold: { owner: AUCTIONS }, soon: { owner: ALICE, expires: chainTime(5.5 * DAY) }, alice: { owner: ALICE, expires: "2030-01-02 00:00:00" } },
    primary: { [ALICE]: "alice" }, auctions: { gold: running() },
    events: [registry("NameRegistered", { name: "soon", owner: ALICE }), auctionEvent("AuctionStarted", { name: "gold", seller: ALICE }, { price: 100, days: 2 })]
  });
  open("/name-auctions");
  const row = (await screen.findByRole("link", { name: "gold" })).closest("li")!;
  expect(row.textContent).toMatch(/120 XIANHighest bid/);
  cleanup();
  wallet.account = BOB;
  open("/my-names");
  expect((await screen.findByRole("link", { name: "gold" })).closest("li")!.textContent).toMatch(/Your bid of 120 XIAN is the highest/);
  cleanup();
  wallet.account = ALICE;
  open("/my-names");
  await screen.findByRole("link", { name: "gold" });
  expect(await screen.findByRole("button", { name: "alice" })).toBeTruthy();
  const names = screen.getAllByRole("listitem").map((item) => item.textContent);
  expect(names).toEqual([
    expect.stringMatching(/^aliceMain name · Yours until 2 Jan 2030Manage/), expect.stringMatching(/^soonEnds in 5 days .*Renew/), expect.stringMatching(/^goldIn your auction · highest bid 120 XIAN/)
  ]);
});

const HISTORY = [
  registry("NameRegistered", { name: "alice", owner: ALICE }, { price: 10000, days: 0 }),
  registry("NameRegistered", { name: "bob", owner: BOB }, { price: 500, days: 365 }),
  registry("NameRegistered", { name: "bobby", owner: BOB }, { price: 500, days: 365 }),
  registry("NameTransferred", { name: "bobby", from: BOB, to: AUCTIONS }),
  auctionEvent("AuctionStarted", { name: "bobby", seller: BOB }, { price: 50, days: 1 }),
  auctionEvent("BidPlaced", { name: "bobby", bidder: CAROL }, { amount: 70 }),
  registry("NameTransferred", { name: "bobby", from: AUCTIONS, to: CAROL }),
  auctionEvent("NameSold", { name: "bobby", seller: BOB, buyer: CAROL }, { price: 70 })
];

it("tells who holds and paid the most", async () => {
  const dave = "d".repeat(64);
  const events = [...HISTORY, registry("NameRegistered", { name: "dave", owner: dave }, { price: 500, days: 365 }), registry("NameTransferred", { name: "dave", from: dave, to: ALICE })];
  Object.assign(node, { events, primary: { [ALICE]: "alice" } });
  open("/name-statistics");
  const figures = (await screen.findByText("Names in use")).closest("dl")!;
  expect(figures.textContent).toBe("Names in use4Bought forever1Accounts with a name3Paid for names so far11,500XIAN");
  await press("Paid");
  await screen.findByText("Who paid the most");
  const rows = screen.getByRole("columnheader", { name: "Paid in total" }).closest("table")!.querySelectorAll("tbody tr");
  await waitFor(() => expect([...rows].map((row) => row.textContent)).toEqual([
    "alice (you)alice, dave210,000 XIAN", "bbbbbb…bbbbbob11,000 XIAN", "dddddd…dddd0500 XIAN", "cccccc…ccccbobby170 XIAN"
  ]));
  expect(node.most).toBeLessThanOrEqual(2);
});

it("draws what was bought, how long names are and when they end", async () => {
  node.events = [...HISTORY, registry("NameRenewed", { name: "bob", owner: BOB }, { price: 500, days: 365 })];
  open("/name-statistics");
  expect((await screen.findByRole("img", { name: /^From 1 Dec 2026/ })).getAttribute("aria-label")).toMatch(/: 3 names$/);
  await press("XIAN");
  expect(screen.getByRole("img", { name: /^From 1 Dec 2026/ }).getAttribute("aria-label")).toMatch(/: 11,500 XIAN$/);
  expect(screen.getByText("3 characters: 1")).toBeTruthy();
  expect(screen.getByText("5 characters: 2")).toBeTruthy();
  expect(screen.getByText("December 2027: 1")).toBeTruthy();
  expect(screen.getByText(/1 more end later/)).toBeTruthy();
});

it("reads the growth with the arrow keys", async () => {
  node.events = HISTORY;
  open("/name-statistics");
  const chart = await screen.findByRole("img", { name: /^From/ });
  fireEvent.keyDown(chart, { key: "ArrowLeft" });
  expect(within(chart).getByText("3 names")).toBeTruthy();
  fireEvent.blur(chart);
  expect(within(chart).queryByText("3 names")).toBeNull();
});

it("finds an account by its name", async () => {
  node.names.bob = { owner: BOB };
  const router = open("/name-statistics");
  await type("Look up an account", "nobody");
  await press("Look up");
  expect(await screen.findByText("Nobody has this name, and it is no address.")).toBeTruthy();
  await type("Look up an account", "Bob");
  await press("Look up");
  await waitFor(() => expect(router.state.location.pathname).toBe(`/holder/${BOB}`));
});

it("shows on the first page what is new, and nothing without an index", async () => {
  Object.assign(node, { events: HISTORY.slice(0, 5), names: { bobby: { owner: AUCTIONS } }, auctions: { bobby: running() } });
  open("/");
  const newest = (await screen.findByText("Newest names")).closest("section")!;
  expect((await within(newest).findByText("In an auction now")).closest("section")!.querySelector(".offered")!.textContent).toMatch(/^bobbyEnds in .*120 XIANHighest bid$/);
  expect([...newest.querySelectorAll(".newest a")].map((link) => link.getAttribute("href"))).toEqual(["/bobby", "/bob", "/alice"]);
  expect(await screen.findByText(/500 XIAN for 1 year, or 10,000 XIAN forever/)).toBeTruthy();
  cleanup();
  node.index = false;
  open("/");
  await screen.findByText(/500 XIAN for 1 year/);
  expect(screen.queryByText("Newest names")).toBeNull();
});

it("stamps a name that was just bought, and no other", async () => {
  open("/mila");
  await press("Buy for 500 XIAN");
  await screen.findByText("mila is yours");
  expect(document.querySelector(".stamp")).toBeNull();
  node.names.mila = { owner: ALICE, expires: "2030-01-02 00:00:00" };
  await waitFor(() => expect(document.querySelector(".stamp")).toBeTruthy(), { timeout: 12_000 });
}, 15_000);

it("tells what an account has and what happened to a name", async () => {
  Object.assign(node, { events: HISTORY, names: { bobby: { owner: CAROL, expires: "2030-01-02 00:00:00" } } });
  open(`/holder/${BOB}`);
  const figures = (await screen.findByText("Names sold")).closest("dl")!;
  expect(figures.textContent).toBe("Names now1Paid for names1,000 XIANNames sold1Earned with them70 XIAN");
  cleanup();
  open("/bobby");
  const story = (await screen.findByText("What happened so far")).parentElement!;
  await waitFor(() => expect([...story.querySelectorAll("li")].map((item) => item.querySelector("span")!.textContent)).toEqual([
    "bbbbbb…bbbb sold it to cccccc…cccc for 70 XIAN", "cccccc…cccc bid 70 XIAN", "bbbbbb…bbbb put it up for auction, from 50 XIAN", "bbbbbb…bbbb bought it for 1 year, for 500 XIAN"
  ]));
});

it("works without an index, and says which pages need one", async () => {
  node.index = false;
  node.names.alice = { owner: ALICE, expires: "2030-01-02 00:00:00" };
  open("/alice");
  await screen.findByRole("button", { name: "Give away" });
  cleanup();
  open("/name-statistics");
  expect(await screen.findByText(/needs a node that keeps the whole history/)).toBeTruthy();
});

it("makes an offer for the name of somebody else, changes it and takes it back", async () => {
  node.names.bob = { owner: BOB };
  open("/bob");
  await type("Your offer", "1.5");
  expect(await screen.findByText("Enter whole XIAN, without decimals.")).toBeTruthy();
  await type("Your offer", "300");
  await press("Offer 300 XIAN");
  await waitFor(() => expect(sent()).toEqual([
    ["currency", "approve", { amount: { __fixed__: "300" }, to: OFFERS }],
    [OFFERS, "make_offer", { name: "bob", amount: 300n }]
  ]));
  cleanup();
  wallet.sent = [];
  node.state[`${OFFERS}.offers.bob.${ALICE}`] = 300;
  // The first 300 come back before the new offer is taken.
  Object.assign(node.state, { balance: 100, [`currency.approvals.${ALICE}.${OFFERS}`]: 400 });
  open("/bob");
  expect(await screen.findByText("You offer 300 XIAN")).toBeTruthy();
  await type("Your offer", "401");
  await press("Offer 401 XIAN");
  expect(await screen.findByText("This costs 101 XIAN, and you have 100 XIAN.")).toBeTruthy();
  await type("Your offer", "400");
  await press("Offer 400 XIAN");
  await waitFor(() => expect(sent()).toEqual([[OFFERS, "make_offer", { name: "bob", amount: 400n }]]));
  await press("Take it back");
  await waitFor(() => expect(sent().at(-1)).toEqual([OFFERS, "withdraw", { name: "bob" }]));
});

it("lets the owner take the best offer after a warning, and only as it was shown", async () => {
  Object.assign(node, {
    names: { alice: { owner: ALICE, expires: "2030-01-02 00:00:00" } },
    events: [offerEvent("OfferMade", { name: "alice", buyer: BOB }, { amount: 50 }), offerEvent("OfferMade", { name: "alice", buyer: CAROL }, { amount: 900 })]
  });
  node.state[`${OFFERS}.offers.alice.${CAROL}`] = 1;
  open("/alice");
  const best = (await screen.findAllByRole("button", { name: "Accept" }))[0]!;
  expect(best.closest("li")!.textContent).toMatch(/^900 XIAN/);
  fireEvent.click(best);
  const sell = await screen.findByRole("button", { name: "Sell for 900 XIAN" });
  expect(screen.getByText(/picture, text and website are deleted/)).toBeTruthy();
  fireEvent.click(sell);
  expect(await screen.findByText(/This offer is gone or has changed/)).toBeTruthy();
  expect(wallet.sent).toEqual([]);
  node.state[`${OFFERS}.offers.alice.${CAROL}`] = 900;
  fireEvent.click(await screen.findByRole("button", { name: "Sell for 900 XIAN" }));
  await waitFor(() => expect(sent()).toEqual([
    ["con_nameservice", "approve", { name: "alice", to: OFFERS }],
    [OFFERS, "accept", { name: "alice", buyer: CAROL, amount: 900n }]
  ]));
});

it("asks the owner to renew before a sale when little time is left", async () => {
  Object.assign(node, {
    names: { alice: { owner: ALICE, expires: chainTime(29 * DAY) } },
    events: [offerEvent("OfferMade", { name: "alice", buyer: BOB }, { amount: 50 })]
  });
  open("/alice");
  await press("Accept");
  expect(await screen.findByText(/Renew it first/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Sell for 50 XIAN" })).toHaveProperty("disabled", true);
});

it("lists all offers and finds one by its name or its buyer", async () => {
  Object.assign(node, {
    names: { alice: { owner: ALICE, expires: "2030-01-02 00:00:00" } }, primary: { [ALICE]: "alice" },
    events: [
      registry("NameRegistered", { name: "alice", owner: ALICE }), offerEvent("OfferMade", { name: "alice", buyer: BOB }, { amount: 50 }),
      offerEvent("OfferMade", { name: "shop", buyer: ALICE }, { amount: 70 }), offerEvent("OfferMade", { name: "shoes", buyer: CAROL }, { amount: 90 }),
      offerEvent("OfferMade", { name: "gone", buyer: CAROL }, { amount: 90 }), offerEvent("OfferWithdrawn", { name: "gone", buyer: CAROL })
    ]
  });
  open("/name-offers");
  const names = () => screen.queryAllByRole("listitem").map((item) => item.querySelector(".title")!.textContent);
  await screen.findByRole("link", { name: "shoes" });
  expect(names()).toEqual(["shoes", "shop", "alice"]);
  await type("Find an offer", " @Sho");
  expect(names()).toEqual(["shoes", "shop"]);
  await type("Find an offer", BOB);
  expect(names()).toEqual(["alice"]);
  await type("Find an offer", "nothing");
  expect(screen.getByText("No offer matches")).toBeTruthy();
  await type("Find an offer", "");
  await press("For my names");
  await waitFor(() => expect(names()).toEqual(["alice"]));
  await press("Mine");
  expect(names()).toEqual(["shop"]);
  cleanup();
  open("/my-names");
  expect(await screen.findByText(/1 offer, up to 50 XIAN/)).toBeTruthy();
});

it("shows a long list of offers in parts", async () => {
  node.events = Array.from({ length: 45 }, (_, index) => offerEvent("OfferMade", { name: `name${index}`, buyer: BOB }, { amount: 5 }));
  open("/name-offers");
  await screen.findByRole("link", { name: "name44" });
  expect(screen.getAllByRole("listitem")).toHaveLength(30);
  await press("Show more");
  expect(screen.getAllByRole("listitem")).toHaveLength(45);
});

it("has no offers where the registry does not allow them, but gives money back", async () => {
  node.state["con_nameservice.contracts_allowlist"] = [AUCTIONS];
  node.names.bob = { owner: BOB };
  open("/bob");
  await screen.findByRole("button", { name: "Send" });
  expect(screen.queryByLabelText("Your offer")).toBeNull();
  cleanup();
  node.state[`${OFFERS}.offers.bob.${ALICE}`] = 300;
  open("/bob");
  await press("Take it back");
  await waitFor(() => expect(sent()).toEqual([[OFFERS, "withdraw", { name: "bob" }]]));
});

it("draws a wallet on the first page without a button that does nothing", async () => {
  open("/");
  const picture = (await screen.findByText("In the wallet of a friend")).closest(".preview")!;
  expect(picture.querySelector(".button")).toBeNull();
  node.names.bob = { owner: BOB };
  await type("Find a name", "bob");
  expect((await screen.findByRole("link", { name: "Send XIAN or make an offer" })).getAttribute("href")).toBe("/bob");
});

it("has no page for what cannot be a name", async () => {
  for (const path of ["/no-name", "/ab", "/holder/bob", "/a/b/c"]) {
    open(path);
    expect(await screen.findByText("This page does not exist")).toBeTruthy();
    cleanup();
  }
});

it("connects a wallet first", async () => {
  wallet.account = null;
  wallet.connect.mockResolvedValue(ALICE);
  open("/mila");
  await press("Connect wallet");
  await waitFor(() => expect(sent()).toHaveLength(2));
});

it("connects a wallet also while nothing is filled in yet", async () => {
  wallet.account = null;
  node.names.bob = { owner: BOB };
  open("/bob");
  const [send] = await screen.findAllByRole("button", { name: "Connect wallet" });
  fireEvent.click(send!);
  expect(wallet.connect).toHaveBeenCalledTimes(1);
  expect(wallet.sent).toEqual([]);
});

it("shows a name at its own address, and leads to the site for everything else", async () => {
  vi.stubEnv("VITE_NAME_DOMAIN", "names.test");
  node.names.mila = { owner: BOB, expires: chainTime(200 * DAY), records: { description: "Bread and cakes", url: "https://mila.test/" } };
  open("/", "mila.names.test");
  expect(await screen.findByText("Bread and cakes")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 1, name: "mila" })).toBeTruthy();
  expect(screen.getByRole("link", { name: /^mila\.test/ }).getAttribute("href")).toBe("https://mila.test/");
  expect(screen.getByText(BOB)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Send XIAN" }).getAttribute("href")).toBe("http://names.test/mila");
  expect(screen.getByText(/Xian Names has not checked it/)).toBeTruthy();
  // Every other link has to leave this address too, and no wallet connects to it.
  for (const link of screen.getAllByRole("link")) expect(link.getAttribute("href")).toMatch(/^https?:/);
  expect(screen.queryByRole("button", { name: /wallet|Connect/ })).toBeNull();
});

it("leads from the address of a name to its auction or its purchase", async () => {
  vi.stubEnv("VITE_NAME_DOMAIN", "names.test");
  node.names.moon = { owner: AUCTIONS, expires: chainTime(200 * DAY) };
  node.auctions.moon = running();
  open("/", "moon.names.test");
  expect((await screen.findByRole("link", { name: "Go to the auction" })).getAttribute("href")).toBe("http://names.test/moon");
  expect(screen.getByText("Highest bid")).toBeTruthy();
  expect(screen.queryByText(AUCTIONS)).toBeNull();
  expect(screen.queryByText(/has not checked/)).toBeNull();
  cleanup();
  open("/", "sunflower.names.test");
  expect((await screen.findByRole("link", { name: "Get this name" })).getAttribute("href")).toBe("http://names.test/sunflower");
  expect(screen.queryByText(/has not checked/)).toBeNull();
  cleanup();
  open("/", "currency.names.test");
  expect(await screen.findByText(/belongs to a part of the network/)).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Get this name" })).toBeNull();
});

it("says so when an address cannot be a name", async () => {
  vi.stubEnv("VITE_NAME_DOMAIN", "names.test");
  open("/", "a.mila.names.test");
  expect(await screen.findByText("This page does not exist")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Find a name" }).getAttribute("href")).toBe("http://names.test");
});

it("tells people about the address of their name", async () => {
  vi.stubEnv("VITE_NAME_DOMAIN", "names.test");
  node.names.mila = { owner: ALICE, expires: chainTime(200 * DAY) };
  open("/");
  expect(await screen.findByText(/at yourname\.names\.test/)).toBeTruthy();
  cleanup();
  open("/mila");
  expect((await screen.findByRole("link", { name: /mila\.names\.test/ })).getAttribute("href")).toBe("http://mila.names.test");
});
