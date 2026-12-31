/** The running auction of a name. */

import { nameCalls, type NameAuction } from "@xian-tech/client";
import { useWallet } from "@xian-tech/web-kit";
import { useState } from "react";

import { useAuction, useNow, useSend } from "../lib/hooks";
import { bidSteps, only } from "../lib/steps";
import { duration, parseWhole, wholeProblem, xian } from "../lib/text";
import { Count, Countdown } from "./motion";
import { Account, SendButton, TextField, WalletSteps } from "./parts";

export const AuctionStory = ({ name }: { name: string }) => (
  <p className="about">{name} goes to whoever bids the most. The winner starts with an empty page.</p>
);

/** What the name goes for right now, and how long that can change. */
export function AuctionStanding({ auction: { bidder, price, endsAt, ended } }: { auction: NameAuction }) {
  const now = useNow();
  return (
    <>
      <h2 className="title">{ended ? "This auction is over" : "Auction"}</h2>
      <div>
        <p className="muted small">{bidder ? "Highest bid" : "First bid from"}</p>
        <p className="big"><Count value={price} /><small>XIAN</small></p>
      </div>
      {!ended && (endsAt
        ? <div><p className="muted small">Ends in<span className="sr-only"> {duration(endsAt.getTime() - now)}</span></p><Countdown left={endsAt.getTime() - now} /></div>
        : <p className="muted small">In a moment you see here when it ends.</p>)}
    </>
  );
}

export function AuctionAside({ auction }: { auction: NameAuction }) {
  const { seller, bidder, ended } = auction;
  const { account } = useWallet();
  return (
    <div className="panel stack">
      <AuctionStanding auction={auction} />
      <dl>
        <div className="pair"><dt>Seller</dt><dd><Account address={seller} /></dd></div>
        <div className="pair"><dt>Highest bidder</dt><dd>{bidder ? <Account address={bidder} /> : "Nobody yet"}</dd></div>
      </dl>
      {ended ? <Finish auction={auction} /> : account === seller ? <Stop auction={auction} /> : <Bid auction={auction} own={bidder !== null && bidder === account} />}
    </div>
  );
}

function Bid({ auction: { name, minimumBid }, own }: { auction: NameAuction; own: boolean }) {
  const [text, setText] = useState("");
  const { busy, progress, run } = useSend();
  const typed = text || String(minimumBid);
  const problem = wholeProblem(typed, minimumBid);
  async function bid() {
    const amount = parseWhole(typed)!;
    if (await run("bid", (account) => bidSteps(account, name, amount), `Your bid of ${xian(amount)} is in`)) setText("");
  }
  return (
    <form className="stack" onSubmit={(event) => event.preventDefault()}>
      {own && <p className="status good">Your bid is the highest</p>}
      <TextField label="Your bid" value={text} onChange={setText} placeholder={String(minimumBid)} inputMode="numeric" unit="XIAN" hint={`At least ${xian(minimumBid)}`} problem={problem} />
      <SendButton className="button compact wide" waiting={busy !== null} disabled={problem !== null} onClick={() => void bid()}>Bid {problem ? "" : xian(parseWhole(typed)!)}</SendButton>
      <WalletSteps progress={progress} />
      <p className="hint">The auction holds your bid. You cannot take it back, but you get it at once if somebody bids more.</p>
    </form>
  );
}

function FinishButton({ name }: { name: string }) {
  const { busy, run } = useSend();
  return <SendButton className="button compact wide" waiting={busy !== null} onClick={() => void run("settle", () => only("Finish", nameCalls.settle(name)), "The auction is finished")}>Finish the auction</SendButton>;
}

// An expired lease no longer points at the auction, but it can still hold a bid.
export function ExpiredAuction({ name }: { name: string }) {
  const { data } = useAuction(name);
  if (!data?.ended) return null;
  return (
    <div className="panel stack">
      <h2 className="title">The name expired before the auction finished</h2>
      <p className="hint">{data.bidder ? `Finishing it returns the highest bid of ${xian(data.price)} to the bidder.` : "Nobody made a bid. Finish the auction to close it."} The current registration stays as it is.</p>
      <FinishButton name={name} />
    </div>
  );
}

function Finish({ auction: { name, bidder } }: { auction: NameAuction }) {
  return (
    <>
      <p className="hint">{bidder ? "Finish it, and the winner gets the name and the seller the money. Anybody can do that." : "Nobody made a bid. Finish it, and the name goes back to its seller."}</p>
      <FinishButton name={name} />
    </>
  );
}

function Stop({ auction: { name, bidder } }: { auction: NameAuction }) {
  const { busy, run } = useSend();
  if (bidder) return <p className="hint">Your auction has a bid, so it goes on until its end.</p>;
  return (
    <>
      <p className="hint">As long as nobody has made a bid, you can take the name back.</p>
      <SendButton className="button ghost compact wide" waiting={busy !== null} onClick={() => void run("cancel", () => only("Stop", nameCalls.cancel(name)), `${name} is yours again`)}>Stop the auction</SendButton>
    </>
  );
}
