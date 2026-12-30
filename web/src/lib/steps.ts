/** What the wallet is asked to confirm, one transaction after the other. */

import { fixed, NAME_AUCTIONS, NAME_OFFERS, nameCalls, namePrice, type NameCall, type NameTerm } from "@xian-tech/client";

import { getApproval, getBalance, getName, getOffer, getOffered } from "./chain";
import { termText, xian } from "./text";

export interface Step {
  title: string;
  hint: string;
  call: NameCall;
}

/** Whether `amount` whole XIAN are covered by the canonical text `available`. */
const covers = (available: string, amount: bigint) => BigInt(available.split(".")[0] || "0") >= amount;

async function requireBalance(account: string, amount: bigint) {
  const balance = await getBalance(account);
  if (!covers(balance, amount)) throw new Error(`This costs ${xian(amount)}, and you have ${xian(balance)}.`);
}

/** The registry takes the price itself, so it needs leave for exactly that first. */
export async function buySteps(account: string, name: string, term: NameTerm, renewal: boolean, agreed: string): Promise<Step[]> {
  const offer = await getOffer(account);
  const price = namePrice(offer, term);
  if (price !== agreed) throw new Error(`The price has changed to ${xian(price)}. Look at it again.`);
  await requireBalance(account, BigInt(price));
  const time = termText(term, offer.days);
  const last = renewal
    ? { title: term === "forever" ? "Keep it forever" : `Add ${time}`, hint: "Only now the price is paid.", call: nameCalls.renew(name, term) }
    : { title: "Register the name", hint: "Only now the price is paid. If somebody was faster, you pay nothing but the fee.", call: nameCalls.register(name, term) };
  return covers(offer.approved, BigInt(price)) ? [last] : [
    { title: `Allow ${xian(price)}`, hint: "The registry may take exactly the price, nothing more.", call: nameCalls.approve(price) },
    last
  ];
}

export async function bidSteps(account: string, name: string, amount: bigint): Promise<Step[]> {
  await requireBalance(account, amount);
  const last = { title: `Bid ${xian(amount)}`, hint: "You get it back at once if somebody bids more.", call: nameCalls.bid(name, String(amount)) };
  return covers(await getApproval(account, NAME_AUCTIONS), amount) ? [last] : [
    { title: `Allow ${xian(amount)}`, hint: "The auction may take exactly your bid, nothing more.", call: nameCalls.approveBid(String(amount)) },
    last
  ];
}

export const auctionSteps = (name: string, price: bigint, days: number): Step[] => [
  { title: "Allow the auction to take the name", hint: "It holds the name until the auction is over.", call: nameCalls.offer(name) },
  { title: "Start the auction", hint: "From now on everybody can bid.", call: nameCalls.auction(name, String(price), days) }
];

export async function offerSteps(account: string, name: string, amount: bigint): Promise<Step[]> {
  // The contract gives an earlier offer back before it takes the new one.
  const before = await getOffered(account, name);
  if (amount > before) await requireBalance(account, amount - before);
  const last = { title: `Offer ${xian(amount)}`, hint: "You can take it back until the owner accepts.", call: nameCalls.makeOffer(name, String(amount)) };
  return covers(await getApproval(account, NAME_OFFERS), amount) ? [last] : [
    { title: `Allow ${xian(amount)}`, hint: "The contract may take exactly your offer, nothing more.", call: nameCalls.approveOffer(String(amount)) },
    last
  ];
}

/** Sells for what the page showed: the buyer can change the offer at any time. */
export async function acceptSteps(name: string, buyer: string, amount: bigint): Promise<Step[]> {
  if ((await getOffered(buyer, name)) !== amount) throw new Error("This offer is gone or has changed. Look at the offers again.");
  return [
    { title: "Allow the sale of the name", hint: "You still have the name after this step.", call: nameCalls.allowSale(name) },
    { title: `Sell it for ${xian(amount)}`, hint: "Name and money change hands in one step.", call: nameCalls.acceptOffer(name, buyer, String(amount)) }
  ];
}

/** A payment to whoever has the name right now, and only if that is still who the page showed. */
export async function paySteps(name: string, shown: string, amount: string): Promise<Step[]> {
  if ((await getName(name)).owner !== shown) throw new Error(`${name} has a new owner. Reload the page before you send anything.`);
  return only("Send", { contract: "currency", function: "transfer", kwargs: { amount: fixed(amount), to: shown } });
}

/** A single transaction, which needs no explanation of its own. */
export const only = (title: string, call: NameCall): Step[] => [{ title, hint: "", call }];
