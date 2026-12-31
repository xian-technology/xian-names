/** Everything the site reads from the node. */

import {
  accountName, avatarImage, fixedValueText, NAME_AUCTIONS, NAME_OFFERS, NAME_REGISTRY, nameAuction, nameAuctions, nameExpiry, nameHistory, nameOffer,
  nameRecords, nameStatistics, offersToBuy, ownedNames, ownedPictures, resolveName, XianClient, type HeldName, type NameAuction, type NameLookupClient, type NameOffer
} from "@xian-tech/client";
import { createXianRpcStore } from "@xian-tech/web-kit";

const store = createXianRpcStore({
  defaultRpcUrl: import.meta.env.VITE_XIAN_RPC_URL ?? "http://127.0.0.1:26657",
  storageKey: "xian-names.rpc",
  createClient: (rpcUrl) => new XianClient({ rpcUrl })
});
export const { getRpcUrl, setRpcUrl, subscribeRpcEpoch, getRpcEpoch, getClient } = store;

const NOBODY = "0".repeat(64);

/** A node answers only a few of these questions at a time, and a list asks one for every row. */
const AT_ONCE = 2;
let running = 0;
const waiting: (() => void)[] = [];

async function inTurn<T>(ask: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
  else running++;
  try {
    return await ask();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

const lookups: NameLookupClient = {
  call: (request) => inTurn(() => getClient().call(request)),
  getContractMethods: (contract) => getClient().getContractMethods(contract),
  getState: (contract, variable, keys) => getClient().getState(contract, variable, keys)
};

/** The node's index beside the lookups, for questions about everything that ever happened. */
const indexed = () => {
  const client = getClient();
  return {
    ...lookups,
    getEventPage: client.getEventPage.bind(client),
    getRecentEvents: client.getRecentEvents.bind(client),
    listTxsBySender: client.listTxsBySender.bind(client)
  };
};

/** A name as everybody can see it. */
export interface NameInfo {
  name: string;
  /** Null while nobody has the name. During an auction the auction contract has it. */
  owner: string | null;
  /** True for the name of a contract, which nobody can buy. */
  reserved: boolean;
  /** Null for a block or two after a purchase. */
  expires: HeldName["expires"];
  /** Whether wallets show the owner with this name. */
  primary: boolean;
  /** The `avatar` record, also when its picture does not show. */
  avatar: string;
  /** A picture stored on the chain, or null. One from the web would tell its server who looks. */
  image: string | null;
  about: string;
  website: string;
  auction: NameAuction | null;
}

export async function getName(name: string): Promise<NameInfo> {
  const owner = await resolveName(lookups, name);
  const nothing = { name, owner, reserved: false, expires: null, primary: false, avatar: "", image: null, about: "", website: "", auction: null };
  if (owner === null) return { ...nothing, reserved: (await lookups.getContractMethods(name)).length > 0 };
  if (owner === NAME_AUCTIONS) {
    return { ...nothing, expires: await nameExpiry(lookups, name), auction: await nameAuction(lookups, name) };
  }
  const [expires, records, primary] = await Promise.all([nameExpiry(lookups, name), nameRecords(lookups, name), accountName(lookups, owner)]);
  const image = await avatarImage(lookups, records.avatar, owner).catch(() => null);
  return {
    ...nothing,
    expires,
    primary: primary === name,
    avatar: text(records.avatar),
    image: image?.startsWith("data:") ? image : null,
    about: text(records.description),
    website: text(records.url)
  };
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** Prices and period, and what the registry may already take from the account. */
export async function getOffer(account: string | null): Promise<NameOffer> {
  const offer = await nameOffer(lookups, account ?? NOBODY);
  if (!offer) throw new Error("This network has no names.");
  return offer;
}

/** How much a contract may already take from the account. */
export async function getApproval(account: string, contract: string): Promise<string> {
  const approved = await getClient().getState("currency", "approvals", [account, contract]);
  return fixedValueText(approved) ?? String(approved ?? 0);
}

export async function getBalance(account: string): Promise<string> {
  const balance: unknown = await getClient().getBalance(account);
  return fixedValueText(balance) ?? String(balance);
}

/** Whether the registry lets a contract sell names. */
export async function isAllowed(contract: string): Promise<boolean> {
  const allowed = await getClient().getState(NAME_REGISTRY, "contracts_allowlist");
  return Array.isArray(allowed) && allowed.includes(contract);
}

/** The whole XIAN an account offers for a name right now, 0 without an offer. */
export async function getOffered(account: string, name: string): Promise<bigint> {
  const amount = await getClient().getState(NAME_OFFERS, "offers", [name, account]);
  return BigInt(String(amount ?? 0));
}

export const getOwnedNames = (account: string) => ownedNames(indexed(), account);
export const getPictures = (account: string) => ownedPictures(indexed(), account);
export const getStatistics = () => nameStatistics(indexed());
export const getHistory = (name: string) => nameHistory(indexed(), name);
/** The names bought last, the newest first. */
export async function getNewestNames(): Promise<string[]> {
  const events = await getClient().listEvents(NAME_REGISTRY, "NameRegistered", { limit: 12 });
  return [...new Set(events.flatMap(({ dataIndexed }) => (typeof dataIndexed?.name === "string" ? [dataIndexed.name] : [])))];
}
export const getOffers = (name?: string) => offersToBuy(indexed(), name);
export const getAuction = (name: string) => nameAuction(lookups, name);
export const getAuctions = () => nameAuctions(indexed());
export const getAccountName = (account: string) => accountName(lookups, account);
export const getAccount = (name: string) => resolveName(lookups, name);
export const getChainId = () => getClient().getChainId();
