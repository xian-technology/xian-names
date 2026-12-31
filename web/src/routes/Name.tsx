import type { NameEvent } from "@xian-tech/client";
import { useWallet } from "@xian-tech/web-kit";
import { useState } from "react";
import { useLocation, useParams } from "react-router-dom";

import { AuctionAside, AuctionStory, ExpiredAuction } from "../components/Auction";
import { Buy } from "../components/Buy";
import { MakeOffer, OffersFor } from "../components/Offers";
import { OwnerSettings } from "../components/OwnerSettings";
import { Account, BackLink, CopyButton, Loading, Missing, SendButton, TextField } from "../components/parts";
import { Stamp } from "../components/motion";
import { Tile } from "../components/Tile";
import { addressOf } from "../lib/address";
import type { NameInfo } from "../lib/chain";
import { useHistory, useName, useNow, useSend, useTitle } from "../lib/hooks";
import { paySteps } from "../lib/steps";
import { dateText, endsSoon, nameProblem, parseAmount, periodText, safeLink, typedName, xian } from "../lib/text";

export default function NamePage() {
  const { name: text = "" } = useParams();
  const state = useLocation().state as { bought?: boolean } | null;
  const name = typedName(text);
  return nameProblem(text) ? <Missing /> : <Name key={name} name={name} justBought={state?.bought === true} />;
}

function Name({ name, justBought }: { name: string; justBought: boolean }) {
  useTitle(name);
  const { account } = useWallet();
  const { data, error, refetch } = useName(name);
  const [bought, setBought] = useState(justBought);
  const own = account !== null && data?.owner === account;
  return (
    <section className="wrap page block">
      {own ? <BackLink to="/my-names">My names</BackLink> : <BackLink to="/">Find a name</BackLink>}
      <div className="who">
        <span className="stamped"><Tile glides name={name} image={data?.image} />{bought && own && <Stamp />}</span>
        <div>
          <h1>{name}</h1>
          {data && <Facts info={data} own={own} />}
        </div>
      </div>
      {!data ? <div className="section"><Loading error={error} retry={() => void refetch()} /></div>
        : <NameActions info={data} own={own} onBought={() => setBought(true)} />}
    </section>
  );
}

function NameActions({ info, own, onBought }: { info: NameInfo; own: boolean; onBought: () => void }) {
  return (
    <>
      {!info.auction && <ExpiredAuction name={info.name} />}
      {info.reserved ? <p className="about" style={{ marginTop: 32 }}>This name belongs to a part of the network. Nobody can buy it.</p>
        : info.owner === null ? <div className="answer" style={{ marginTop: 32 }}><div className="panel"><Buy name={info.name} onDone={onBought} /></div></div>
          : <Taken info={info} own={own} />}
    </>
  );
}

export function Facts({ info, own }: { info: NameInfo; own: boolean }) {
  const now = useNow();
  const { name, owner, expires, auction, reserved } = info;
  const link = safeLink(info.website);
  if (owner === null) return <div className="line">{!reserved && <span className="status free">Nobody has this name yet</span>}</div>;
  const until = expires === null ? "Starts in a few seconds" : expires === "forever" ? "forever" : `until ${dateText(expires)}`;
  const status = expires === null ? until : `${own ? "Yours" : "Registered"} ${until}`;
  return (
    <div className="line">
      {auction
        ? <span className="status needs-you">In an auction</span>
        : own ? <span className={`status ${endsSoon(expires, now) ? "needs-you" : "good"}`}>{status}</span> : <span>{status}</span>}
      {link && <a className="more" href={link.href} target="_blank" rel="noreferrer nofollow">{link.host} ↗</a>}
      <CopyButton className="more" text={addressOf(name)}>Share this page</CopyButton>
    </div>
  );
}

function Taken({ info, own }: { info: NameInfo; own: boolean }) {
  const { name, about, auction } = info;
  const empty = !about && !info.website && !info.image;
  return (
    <div className="columns" style={own ? { gridTemplateColumns: "minmax(0, 1fr)" } : undefined}>
      <div>
        {auction ? <AuctionStory name={name} />
          : about ? <p className="about">{about}</p>
            : empty && <p className="muted">{own ? "Your page is still empty. Add a picture, a few words or your website." : "The owner has not added anything yet."}</p>}
        {own && <><OffersFor info={info} own /><OwnerSettings info={info} /></>}
        {!own && !auction && <OffersFor info={info} own={false} />}
        <History name={name} />
      </div>
      {!own && <aside className="first">{auction ? <AuctionAside auction={auction} /> : <><Pay name={name} owner={info.owner!} /><MakeOffer name={name} /></>}</aside>}
    </div>
  );
}

function Pay({ name, owner }: { name: string; owner: string }) {
  const [text, setText] = useState("");
  const { busy, run } = useSend();
  const amount = parseAmount(text);
  async function pay() {
    if (await run("pay", () => paySteps(name, owner, amount!), `${xian(amount!)} sent to ${name}`)) setText("");
  }
  return (
    <form className="panel stack" onSubmit={(event) => event.preventDefault()}>
      <h2 className="title">Send XIAN to {name}</h2>
      <p className="address">{owner}</p>
      <TextField label="Amount" value={text} onChange={setText} inputMode="decimal" unit="XIAN" problem={amount ? null : "Enter an amount above 0."} />
      <div className="actions">
        <SendButton className="button compact" waiting={busy !== null} disabled={amount === null} onClick={() => void pay()}>Send</SendButton>
        <CopyButton text={owner}>Copy address</CopyButton>
      </div>
      <p className="hint">A name does not prove who somebody is. Ask the person before you send a large amount.</p>
    </form>
  );
}

function History({ name }: { name: string }) {
  const { data } = useHistory(name);
  if (!data?.length) return null;
  return (
    <div className="section">
      <h2>What happened so far</h2>
      <ol className="story">
        {data.map((event, index) => (
          <li key={index}><span><Told event={event} /></span>{event.at && <time dateTime={event.at.toISOString()}>{dateText(event.at)}</time>}</li>
        ))}
      </ol>
    </div>
  );
}

function Told({ event: { kind, account, to, price, days } }: { event: NameEvent }) {
  const who = <Account address={account} />;
  const cost = price !== null && ` for ${xian(price)}`;
  const time = days === null ? "" : days === 0 ? " forever" : ` for ${periodText(days)}`;
  switch (kind) {
    case "registered": return <>{who} bought it{time}{price !== null && `, for ${xian(price)}`}</>;
    case "renewed": return days === 0 ? <>{who} kept it forever{cost}</> : <>{who} renewed it{time}{price !== null && `, for ${xian(price)}`}</>;
    case "given": return <>{who} gave it to <Account address={to!} /></>;
    case "offered": return <>{who} put it up for auction, from {xian(price ?? 0n)}</>;
    case "bid": return <>{who} bid {xian(price ?? 0n)}</>;
    case "sold": return <>{who} sold it to <Account address={to!} />{cost}</>;
    case "unsold": return <>The auction ended without a sale</>;
  }
}
