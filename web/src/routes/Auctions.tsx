import { NAME_AUCTIONS } from "@xian-tech/client";
import { Link } from "react-router-dom";

import { Account, Empty, Loading } from "../components/parts";
import { Tile } from "../components/Tile";
import { useAllowed, useAuctions, useNow, useTitle } from "../lib/hooks";
import { duration, xian } from "../lib/text";

export default function Auctions() {
  useTitle("Auctions");
  const allowed = useAllowed(NAME_AUCTIONS);
  const { data, error, refetch } = useAuctions();
  const now = useNow();
  return (
    <section className="wrap page block">
      <h1 className="heading-1">Auctions</h1>
      {allowed.data === false && !data?.auctions.length
        ? <Empty title="No auctions here yet">This network does not have auctions of names so far.</Empty>
        : !data
          ? <Loading error={error} retry={() => void refetch()} indexed />
          : data.auctions.length === 0
            ? <Empty title="Nothing on offer right now" actions={<Link className="button compact" to="/my-names">Offer a name</Link>}>Open one of your names to start an auction.</Empty>
            : (
              <ul>
                {data.auctions.map(({ name, seller, bidder, price, endsAt, ended }) => (
                  <li key={name} className="row">
                    <Tile name={name} glides />
                    <div>
                      <Link className="title" to={`/${name}`} viewTransition>{name}</Link>
                      <p>From <Account address={seller} /> · {ended ? "over" : endsAt ? `ends in ${duration(endsAt.getTime() - now)}` : "a bid just came in"}</p>
                    </div>
                    <div className="actions">
                      <div><b className="number">{xian(price)}</b><p>{bidder ? "Highest bid" : "First bid from"}</p></div>
                      <Link className="button ghost compact" to={`/${name}`} viewTransition>{ended ? "Finish" : "Bid"}</Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
      <Rules />
    </section>
  );
}

function Rules() {
  return (
    <div className="section">
      <h2>How an auction works</h2>
      <dl className="asked">
        <div><dt>Is my bid safe?</dt><dd>A contract holds it, and nobody else can take it. If somebody bids more, you get yours back at once.</dd></div>
        <div><dt>When is it over?</dt><dd>At the time you see. A bid in the last ten minutes gives everybody ten more minutes to answer.</dd></div>
        <div><dt>How does the winner get the name?</dt><dd>Anybody can finish an auction that is over. Name and money then change hands in one step.</dd></div>
        <div><dt>What does it cost?</dt><dd>Only the network fee. Nobody takes a share of the price.</dd></div>
      </dl>
    </div>
  );
}
