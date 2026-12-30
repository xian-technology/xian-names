/** Sending a transaction through the wallet, and saying plainly how it ended. */

import { chiToSupply, type NameCall } from "@xian-tech/client";
import {
  assertSendCallSucceeded, ConnectionClosedError, failureNotice, sendCall, UnconfirmedError, walletFailure, type Toast
} from "@xian-tech/web-kit";

import { getClient } from "./chain";

export async function send(account: string, call: NameCall): Promise<void> {
  const client = getClient();
  const nonce = await client.getNonce(account);
  const { estimated, simulation } = await client.estimateChi({ sender: account, ...call, nonce });
  if (simulation.status) throw new Error(String(simulation.result));
  assertSendCallSucceeded(
    await sendCall({
      ...call,
      expectedSender: account,
      chainId: await client.getChainId(),
      chiSupplied: chiToSupply(estimated, undefined, call)
    })
  );
}

const PLAIN: [RegExp, string][] = [
  [/failed to fetch|request failed|network ?error|transport/i, "The Xian node does not answer. Check your connection and try again."],
  [/has not expired yet/i, "Somebody else has this name by now."],
  [/insufficient|balance too low/i, "You do not have enough XIAN for this."]
];

/** An error in words for the person at the screen, or null when they closed the wallet dialog. */
export function explain(error: unknown): string | null {
  if (error instanceof ConnectionClosedError) return null;
  const { message } = walletFailure(error);
  const known = PLAIN.find(([pattern]) => pattern.test(message));
  return known ? known[1] : message.replace(/^(\w*(Error|Exception)\s*:?\s*)+/, "").replace(/^['"(]+|['")]+$/g, "");
}

/** What to tell about a transaction that did not succeed, or null when there is nothing to tell. */
export function ending(error: unknown): Omit<Toast, "id"> | null {
  if (error instanceof UnconfirmedError) return failureNotice(error, "");
  const message = explain(error);
  return message ? failureNotice(message, "That did not work") : null;
}
