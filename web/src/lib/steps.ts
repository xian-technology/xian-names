/** What the wallet is asked to confirm, one transaction after the other. */

import { fixed, nameCalls, namePrice, type NameCall, type NameTerm } from "@xian-tech/client";

import { getBalance, getBidApproval, getName, getOffer } from "./chain";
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
  return covers(await getBidApproval(account), amount) ? [last] : [
    { title: `Allow ${xian(amount)}`, hint: "The auction may take exactly your bid, nothing more.", call: nameCalls.approveBid(String(amount)) },
    last
  ];
}

export const auctionSteps = (name: string, price: bigint, days: number): Step[] => [
  { title: "Allow the auction to take the name", hint: "It holds the name until the auction is over.", call: nameCalls.offer(name) },
  { title: "Start the auction", hint: "From now on everybody can bid.", call: nameCalls.auction(name, String(price), days) }
];

/** A payment to whoever has the name right now, and only if that is still who the page showed. */
export async function paySteps(name: string, shown: string, amount: string): Promise<Step[]> {
  if ((await getName(name)).owner !== shown) throw new Error(`${name} has a new owner. Reload the page before you send anything.`);
  return only("Send", { contract: "currency", function: "transfer", kwargs: { amount: fixed(amount), to: shown } });
}

/** A single transaction, which needs no explanation of its own. */
export const only = (title: string, call: NameCall): Step[] => [{ title, hint: "", call }];
