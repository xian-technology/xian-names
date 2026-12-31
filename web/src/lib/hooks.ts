import { createUseRpcEpoch, useToasts, useWallet } from "@xian-tech/web-kit";
import { useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";

import * as chain from "./chain";
import { ending, send } from "./send";
import type { Step } from "./steps";

const useRpcEpoch = createUseRpcEpoch(chain);

/** A read from the chain. Another node starts over; open pages refresh themselves. */
function useRead<T>(key: unknown[], read: () => Promise<T>, options: Partial<UseQueryOptions<T>> = {}) {
  const epoch = useRpcEpoch();
  return useQuery<T>({ queryKey: [epoch, ...key], queryFn: read, ...options });
}

export const useName = (name: string | null) =>
  useRead(["name", name], () => chain.getName(name!), { enabled: name !== null, refetchInterval: 10_000 });
export const useOffer = (account: string | null) => useRead(["offer", account], () => chain.getOffer(account));
export const useOwnedNames = (account: string | null) =>
  useRead(["owned", account], () => chain.getOwnedNames(account!), { enabled: account !== null });
export const usePictures = (account: string) => useRead(["pictures", account], () => chain.getPictures(account));
export const useStatistics = () => useRead(["statistics"], chain.getStatistics, { refetchInterval: 60_000 });
export const useHistory = (name: string) => useRead(["history", name], () => chain.getHistory(name));
export const useAuctions = () => useRead(["auctions"], chain.getAuctions, { refetchInterval: 15_000 });
export const useAuction = (name: string) => useRead(["auction", name], () => chain.getAuction(name), { retry: false });
export const useNewestNames = () => useRead(["newest"], chain.getNewestNames, { refetchInterval: 30_000 });
export const useAllowed = (contract: string) => useRead(["allowed", contract], () => chain.isAllowed(contract));
/** The open offers for all names or for one, the newest first. */
export const useOffers = (name?: string) => useRead(["offers", name], () => chain.getOffers(name), { refetchInterval: 15_000 });
export const useOwnOffer = (account: string | null, name: string) =>
  useRead(["own offer", account, name], () => chain.getOffered(account!, name), { enabled: account !== null });
export const useAccountName = (account: string | null) =>
  useRead(["account name", account], () => chain.getAccountName(account!), { enabled: account !== null, staleTime: 60_000 });
export const useAccountOf = (name: string | null) =>
  useRead(["account of", name], () => chain.getAccount(name!), { enabled: name !== null });
export const useChainId = () => useRead(["chain"], chain.getChainId, { refetchInterval: 20_000 });

/** The time in milliseconds, once a second. One clock serves the page. */
let time = Date.now();
const watchers = new Set<() => void>();
let ticking: ReturnType<typeof setInterval> | undefined;

function watchClock(watcher: () => void) {
  watchers.add(watcher);
  if (ticking === undefined) {
    time = Date.now(); // The clock stood still while nobody watched it.
    ticking = setInterval(() => {
      time = Date.now();
      for (const each of watchers) each();
    }, 1000);
  }
  return () => {
    watchers.delete(watcher);
    if (watchers.size) return;
    clearInterval(ticking);
    ticking = undefined;
  };
}
export const useNow = () => useSyncExternalStore(watchClock, () => time);

/** Transactions on their way: `at` is the one that waits for the wallet or the chain. */
export interface Progress {
  steps: Step[];
  at: number;
}

/**
 * Sends the steps of an action one after another as the connected account, or
 * connects a wallet first. `busy` names the action that runs.
 */
export function useSend() {
  const wallet = useWallet();
  const toasts = useToasts();
  const queries = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);

  async function run(action: string, plan: (account: string) => Step[] | Promise<Step[]>, done: string): Promise<boolean> {
    setBusy(action);
    for (const { id } of toasts.toasts) toasts.dismiss(id);
    try {
      const account = wallet.account ?? (await wallet.connect());
      if (!account) return false;
      const steps = await plan(account);
      for (const [at, step] of steps.entries()) {
        setProgress({ steps, at });
        await send(account, step.call);
      }
      toasts.push({ kind: "success", title: done });
      return true;
    } catch (error) {
      const notice = ending(error);
      if (notice) toasts.push(notice);
      return false;
    } finally {
      setBusy(null);
      setProgress(null);
      void queries.invalidateQueries();
    }
  }
  return { busy, progress, run };
}

/** The title in the browser tab. */
export function useTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Xian Names` : "Xian Names: a name for your account";
  }, [title]);
}

/** The text after it stood still for a moment, so typing does not ask the node for every letter. */
export function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 300);
    return () => clearTimeout(timer);
  }, [text]);
  return settled;
}
