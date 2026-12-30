import type { OfferToBuy } from "@xian-tech/client";
import { useWallet } from "@xian-tech/web-kit";
import { Link } from "react-router-dom";

import { ConnectFirst, Empty, Loading, Notice } from "../components/parts";
import { Tile } from "../components/Tile";
import { useAuctions, useNow, useOffers, useOwnedNames, useTitle } from "../lib/hooks";
import { dateText, duration, endsSoon, plural, xian } from "../lib/text";

export default function MyNames() {
  useTitle("My names");
  const { account } = useWallet();
  return (
    <section className="wrap page block">
      <h1 className="heading-1">My names</h1>
      {account ? <Names account={account} /> : <ConnectFirst>Then you see the names of your account here.</ConnectFirst>}
    </section>
  );
}

function Names({ account }: { account: string }) {
  const { data, error, refetch } = useOwnedNames(account);
  const { data: running } = useAuctions();
  const { data: offered } = useOffers();
  const now = useNow();
  if (!data) return <Loading error={error} retry={() => void refetch()} />;
  const auctions = running?.auctions.filter(({ seller, bidder }) => seller === account || bidder === account) ?? [];
  return (
    <>
      {!data.complete && <div className="stack" style={{ marginBottom: 24 }}><Notice>This node cannot list all names, so some may be missing here. You can still open each of them under its own address.</Notice></div>}
      {data.names.length + auctions.length === 0
        ? <Empty title="No names yet" actions={<Link className="button compact" to="/">Find a name</Link>}>This account has no name so far.</Empty>
        : (
          <>
            <ul>
              {data.names.map(({ name, primary, expires, image }) => {
                const soon = endsSoon(expires, now);
                return (
                  <li key={name} className="row">
                    <Tile glides name={name} image={image?.startsWith("data:") ? image : null} />
                    <div>
                      <Link className="title" to={`/${name}`} viewTransition>{name}</Link>
                      <p>
                        {primary && "Main name · "}
                        {soon ? <span className="status needs-you">Ends in {duration((expires as Date).getTime() - now)}</span> : lease(expires)}
                        {offerNote(offered?.offers.filter((offer) => offer.name === name))}
                      </p>
                    </div>
                    <div className="actions"><Link className={`button compact${soon ? "" : " ghost"}`} to={`/${name}`} viewTransition>{soon ? "Renew" : "Manage"}</Link></div>
                  </li>
                );
              })}
              {auctions.map(({ name, seller, bidder, price, ended }) => (
                <li key={name} className="row">
                  <Tile name={name} glides />
                  <div>
                    <Link className="title" to={`/${name}`} viewTransition>{name}</Link>
                    <p>{seller !== account ? `Your bid of ${xian(price)} is the highest` : `In your auction · ${bidder ? `highest bid ${xian(price)}` : "no bid yet"}`}</p>
                  </div>
                  <div className="actions"><Link className={`button compact${ended ? "" : " ghost"}`} to={`/${name}`} viewTransition>{ended ? "Finish" : "Open"}</Link></div>
                </li>
              ))}
            </ul>
            <div className="actions" style={{ marginTop: 28 }}><Link className="button ghost" to="/">Get another name</Link></div>
          </>
        )}
    </>
  );
}

function offerNote(offers: OfferToBuy[] = []): string {
  if (!offers.length) return "";
  const highest = offers.reduce((most, { amount }) => (amount > most ? amount : most), 0n);
  return ` · ${plural(offers.length, "offer")}, up to ${xian(highest)}`;
}

function lease(expires: Date | "forever" | null): string {
  if (expires === null) return "Starts in a few seconds";
  return expires === "forever" ? "Yours forever" : `Yours until ${dateText(expires)}`;
}
