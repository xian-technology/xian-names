import { NAME_OFFERS, type OfferToBuy } from "@xian-tech/client";
import { useWallet } from "@xian-tech/web-kit";
import { Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { Account, Empty, Loading } from "../components/parts";
import { Tile } from "../components/Tile";
import { useAllowed, useOffers, useOwnedNames, useTitle } from "../lib/hooks";
import { dateText, typedName, xian } from "../lib/text";

const SHOWN = 30;
const VIEWS = { all: "All", received: "For my names", made: "Mine" };
type View = keyof typeof VIEWS;

export default function Offers() {
  useTitle("Offers");
  const allowed = useAllowed(NAME_OFFERS);
  const { data, error, refetch } = useOffers();
  return (
    <section className="wrap page block">
      <h1 className="heading-1">Offers</h1>
      {allowed.data === false && !data?.offers.length
        ? <Empty title="No offers here yet">This network does not have offers for names so far.</Empty>
        : !data
          ? <Loading error={error} retry={() => void refetch()} indexed />
          : data.offers.length === 0
            ? <Empty title="Nobody has made an offer yet" actions={<Link className="button compact" to="/">Find a name</Link>}>Open a name that somebody has, and offer XIAN for it.</Empty>
            : <Found offers={data.offers} />}
      <Rules />
    </section>
  );
}

function Found({ offers }: { offers: OfferToBuy[] }) {
  const { account } = useWallet();
  const { data: owned } = useOwnedNames(account);
  const [text, setText] = useState("");
  const [view, setView] = useState<View>("all");
  const [shown, setShown] = useState(SHOWN);
  const wanted = typedName(text);
  const own = new Set(owned?.names.map(({ name }) => name));
  const inView = { all: () => true, received: ({ name }: OfferToBuy) => own.has(name), made: ({ buyer }: OfferToBuy) => buyer === account };
  const found = offers.filter(inView[account ? view : "all"]).filter(({ name, buyer }) => name.includes(wanted) || buyer === wanted);
  return (
    <>
      <div className="filters">
        <div className="find-account">
          <div>
            <Search size={18} aria-hidden="true" />
            <input aria-label="Find an offer" placeholder="A name, or the address of a buyer" autoComplete="off" autoCapitalize="none" spellCheck={false} value={text} onChange={(event) => setText(event.target.value)} />
          </div>
        </div>
        {account && (
          <div className="switch" role="group" aria-label="Which offers">
            {Object.entries(VIEWS).map(([key, words]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key as View)}>{words}</button>)}
          </div>
        )}
      </div>
      {found.length === 0 ? <Empty title="No offer matches" /> : (
        <ul>
          {found.slice(0, shown).map(({ name, buyer, amount, at }) => (
            <li key={`${name} ${buyer}`} className="row">
              <Tile name={name} />
              <div>
                <Link className="title" to={`/${name}`} viewTransition>{name}</Link>
                <p>From <Account address={buyer} />{at && ` · ${dateText(at)}`}</p>
              </div>
              <div className="actions">
                <b className="number">{xian(amount)}</b>
                <Link className="button ghost compact" to={`/${name}`} viewTransition>{own.has(name) ? "Answer" : buyer === account ? "Change" : "Offer more"}</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {found.length > shown && <div className="actions" style={{ marginTop: 28 }}><button type="button" className="button ghost" onClick={() => setShown(shown + SHOWN)}>Show more</button></div>}
    </>
  );
}

function Rules() {
  return (
    <div className="section">
      <h2>How an offer works</h2>
      <dl className="asked">
        <div><dt>Is my money safe?</dt><dd>A contract holds it. Only you can take it back, and only the owner of the name can accept it, in exchange for the name.</dd></div>
        <div><dt>How long is an offer open?</dt><dd>Until you take it back or the owner accepts. If the name gets another owner, that one can accept it too.</dd></div>
        <div><dt>Does the owner have to answer?</dt><dd>No. An offer that nobody accepts costs you only the network fee.</dd></div>
        <div><dt>What do I get?</dt><dd>The name with an empty page. A name bought for a limited time is valid for at least 30 more days.</dd></div>
      </dl>
    </div>
  );
}
