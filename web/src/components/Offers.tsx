/** Offers to buy the name of somebody else. */

import { NAME_OFFERS, nameCalls, type OfferToBuy } from "@xian-tech/client";
import { useWallet } from "@xian-tech/web-kit";
import { useState } from "react";

import type { NameInfo } from "../lib/chain";
import { useAllowed, useNow, useOffers, useOwnOffer, useSend } from "../lib/hooks";
import { acceptSteps, offerSteps, only } from "../lib/steps";
import { dateText, lastsFor, parseWhole, wholeProblem, xian } from "../lib/text";
import { Dialog } from "./Dialog";
import { Account, Notice, SendButton, TextField, WalletSteps } from "./parts";

const highestFirst = (one: OfferToBuy, other: OfferToBuy) => (one.amount < other.amount ? 1 : -1);

/** Makes an offer, and shows the one that the connected account has made. */
export function MakeOffer({ name }: { name: string }) {
  const { account } = useWallet();
  const { data: allowed } = useAllowed(NAME_OFFERS);
  const { data: made } = useOwnOffer(account, name);
  if (!allowed && !made) return null;
  return (
    <div className="panel stack">
      <h2 className="title">Buy {name} from its owner</h2>
      {made && <OwnOffer name={name} amount={made} />}
      {allowed && <OfferForm name={name} />}
      <p className="hint">A contract holds your XIAN. You can take them back until the owner accepts.</p>
    </div>
  );
}

function OwnOffer({ name, amount }: { name: string; amount: bigint }) {
  const { busy, run } = useSend();
  return (
    <div className="actions">
      <p className="status good">You offer {xian(amount)}</p>
      <SendButton className="button ghost compact" waiting={busy !== null} onClick={() => void run("withdraw", () => only("Take it back", nameCalls.withdrawOffer(name)), `You have your ${xian(amount)} back`)}>Take it back</SendButton>
    </div>
  );
}

function OfferForm({ name }: { name: string }) {
  const [text, setText] = useState("");
  const { busy, progress, run } = useSend();
  const amount = parseWhole(text);
  async function offer() {
    if (await run("offer", (account) => offerSteps(account, name, amount!), `The owner of ${name} can now accept ${xian(amount!)}`)) setText("");
  }
  return (
    <form className="stack" onSubmit={(event) => event.preventDefault()}>
      <TextField label="Your offer" value={text} onChange={setText} inputMode="numeric" unit="XIAN" problem={wholeProblem(text)} />
      <SendButton className="button compact wide" waiting={busy !== null} disabled={amount === null} onClick={() => void offer()}>Offer{amount !== null && ` ${xian(amount)}`}</SendButton>
      <WalletSteps progress={progress} />
    </form>
  );
}

/** The offers for one name, the highest first. Its owner can accept one. */
export function OffersFor({ info, own }: { info: NameInfo; own: boolean }) {
  const { data } = useOffers(info.name);
  const [chosen, setChosen] = useState<OfferToBuy | null>(null);
  if (!data?.offers.length) return null;
  return (
    <div className="section">
      <h2>{own ? "Offers for your name" : "Offers so far"}</h2>
      <ul className="settings">
        {[...data.offers].sort(highestFirst).map((offer) => (
          <li key={offer.buyer}>
            <div><b>{xian(offer.amount)}</b><p>From <Account address={offer.buyer} />{offer.at && ` · ${dateText(offer.at)}`}</p></div>
            {own && <button type="button" className="button compact" disabled={info.expires === null} onClick={() => setChosen(offer)}>Accept</button>}
          </li>
        ))}
      </ul>
      {chosen && <AcceptDialog offer={chosen} info={info} onClose={() => setChosen(null)} />}
    </div>
  );
}

function AcceptDialog({ offer: { name, buyer, amount }, info: { expires }, onClose }: { offer: OfferToBuy; info: NameInfo; onClose: () => void }) {
  const { busy, progress, run } = useSend();
  const now = useNow();
  const lasts = lastsFor(expires, 0, now);
  async function accept() {
    if (await run("accept", () => acceptSteps(name, buyer, amount), `${name} is sold, and you have ${xian(amount)}`)) onClose();
  }
  return (
    <Dialog title={`Sell ${name}`} onClose={onClose}>
      <div className="stack">
        <p>You get <b>{xian(amount)}</b>, and <Account address={buyer} /> gets {name}.</p>
        {!lasts && <Notice alert>The name must be valid for 30 more days, so that the buyer has time to renew it. Renew it first.</Notice>}
        <Notice>Your picture, text and website are deleted, and it stops being your main name. You cannot undo this.</Notice>
        <SendButton className="button wide" waiting={busy !== null} disabled={!lasts} onClick={() => void accept()}>Sell for {xian(amount)}</SendButton>
        <WalletSteps progress={progress} />
      </div>
    </Dialog>
  );
}
