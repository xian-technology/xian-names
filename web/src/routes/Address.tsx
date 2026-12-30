/**
 * The page of a name at an address of its own. It only shows: whoever wants to
 * pay, bid or buy goes to the site, so that wallets connect in one place only.
 */

import type { ReactNode } from "react";

import { AuctionStanding, AuctionStory } from "../components/Auction";
import { CopyButton, Empty, Loading, Seal } from "../components/parts";
import { ThemeButton } from "../components/Shell";
import { Tile } from "../components/Tile";
import { siteUrl } from "../lib/address";
import type { NameInfo } from "../lib/chain";
import { useName, useTitle } from "../lib/hooks";
import { nameProblem } from "../lib/text";
import { Facts } from "./Name";

const Brand = () => <a className="brand" href={siteUrl()}><Seal /> Xian Names</a>;

export default function AddressPage({ label }: { label: string }) {
  if (nameProblem(label)) {
    return <Frame><div className="band page"><Empty page title="This page does not exist" actions={<a className="button compact" href={siteUrl()}>Find a name</a>} /></div></Frame>;
  }
  return <Name name={label} />;
}

function Frame({ children, note }: { children: ReactNode; note?: string | false | null }) {
  return (
    <>
      <header className="site-header"><div className="bar"><Brand /><div className="tools" style={{ marginLeft: "auto" }}><ThemeButton /></div></div></header>
      <main id="main">{children}</main>
      <footer className="site-footer alone"><div><Brand />{note && <span>{note}</span>}</div></footer>
    </>
  );
}

function Name({ name }: { name: string }) {
  useTitle(name);
  const { data, error, refetch } = useName(name);
  return (
    <Frame note={data?.owner && !data.auction && `The owner of ${name} made this page. Xian Names has not checked it.`}>
      <section className="wrap page block">
        <div className="who">
          <Tile name={name} image={data?.image} />
          <div><h1>{name}</h1>{data && <Facts info={data} own={false} />}</div>
        </div>
        {data ? <Body info={data} /> : <div className="section"><Loading error={error} retry={() => void refetch()} /></div>}
      </section>
    </Frame>
  );
}

function Body({ info: { name, owner, reserved, about, auction } }: { info: NameInfo }) {
  const page = siteUrl(`/${name}`);
  if (reserved) return <p className="about section">This name belongs to a part of the network. Nobody can buy it.</p>;
  if (owner === null) return <div className="section"><a className="button" href={page}>Get this name</a></div>;
  return (
    <div className="columns">
      <div>{auction ? <AuctionStory name={name} /> : about ? <p className="about">{about}</p> : <p className="muted">The owner has not added anything yet.</p>}</div>
      <aside className="first">
        <div className="panel stack">
          {auction ? <><AuctionStanding auction={auction} /><a className="button compact wide" href={page}>Go to the auction</a></> : (
            <>
              <h2 className="title">Pay {name}</h2>
              <p className="address">{owner}</p>
              <div className="actions"><a className="button compact" href={page}>Send XIAN</a><CopyButton text={owner}>Copy address</CopyButton></div>
              <p className="hint">A name does not prove who somebody is. Ask the person before you send a large amount.</p>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
