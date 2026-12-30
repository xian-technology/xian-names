import { useWallet } from "@xian-tech/web-kit";
import { ArrowUp, IdCard, Search, WalletCards } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Buy } from "../components/Buy";
import { Loading } from "../components/parts";
import { useName, useOffer, useSettled, useTitle } from "../lib/hooks";
import { dateText, nameProblem, parseAddress, periodText, typedName, xian } from "../lib/text";

const EXAMPLE = "7613d1dfac6e8c1e0e008f2e1fc080789ec980ad87527ffb8fd24b48d4cab36a";

export default function Home() {
  useTitle(undefined);
  const { account } = useWallet();
  const [typed, setTyped] = useState("");
  const shown = typedName(typed).replace(/[^a-z0-9]/g, "").slice(0, 32) || "you";
  return (
    <>
      <section className="wrap opening">
        <h1>Get paid as <span className={`inked${shown.length > 18 ? " longer" : shown.length > 9 ? " long" : ""}`}>{shown}</span></h1>
        <p className="instead">instead of <code>{account ?? EXAMPLE}</code></p>
        <div className="finder">
          <Search size={24} aria-hidden="true" />
          <input
            aria-label="Find a name" placeholder="Find your name" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={70}
            value={typed} onChange={(event) => setTyped(event.target.value)}
          />
        </div>
        <div className="answer" aria-live="polite"><Answer typed={typed} account={account} /></div>
      </section>

      <section className="wrap">
        <div className="ruled">
          <div className="cell"><ArrowUp size={26} aria-hidden="true" /><h3>Get paid by name</h3><p>People type your name into their wallet. It finds your address and shows it to them before they send.</p></div>
          <div className="cell"><WalletCards size={26} aria-hidden="true" /><h3>Be recognised</h3><p>Wallets show your name and picture in place of your address.</p></div>
          <div className="cell"><IdCard size={26} aria-hidden="true" /><h3>Have a page to share</h3><p>Your picture, a few words and your website, at {location.host}/yourname.</p></div>
        </div>
      </section>
      <Questions />
    </>
  );
}

function Answer({ typed, account }: { typed: string; account: string | null }) {
  const text = useSettled(typed);
  const address = parseAddress(text);
  const problem = nameProblem(text);
  const name = problem ? null : typedName(text);
  const { data, error, refetch } = useName(name);
  const navigate = useNavigate();

  if (address) return <p>This is an address. <Link className="more" to={`/holder/${address}`}>See its names</Link></p>;
  if (name === null) return <p>{typed ? problem : "3 to 32 characters: a to z and digits."}</p>;
  if (!data) return <Loading rows={1} height={210} error={error} retry={() => void refetch()} />;
  if (data.reserved) return <p>This name belongs to a part of the network. Nobody can buy it.</p>;
  if (data.owner === null) {
    return (
      <div className="panel offer">
        <header><h2>{name}</h2><span className="status free">Free</span></header>
        <Buy key={name} name={name} onDone={() => void navigate(`/${name}`)} />
      </div>
    );
  }
  const own = data.owner === account;
  return (
    <div className="panel offer">
      <header><h2>{name}</h2><span className="status taken">{own ? "Yours" : data.auction ? "In an auction" : "Taken"}</span></header>
      <div className="buy">
        <Link className="button ghost" to={`/${name}`} viewTransition>{own ? "Manage" : data.auction ? "Go to the auction" : `Open the page of ${name}`}</Link>
        {!own && !data.auction && (
          <p className="hint">
            {data.expires instanceof Date ? `It becomes free on ${dateText(data.expires)}, unless its owner renews it.` : data.expires === "forever" ? "Its owner has it forever." : ""}
          </p>
        )}
      </div>
    </div>
  );
}

function Questions() {
  const { data: offer } = useOffer(null);
  const period = offer ? periodText(offer.days) : "a year";
  return (
    <section className="wrap block">
      <h2>Before you buy</h2>
      <dl className="asked">
        <div><dt>What happens after {period}?</dt><dd>Renew it, or it becomes free and anyone can buy it.{offer?.foreverPrice && " A name bought forever never becomes free."}</dd></div>
        {offer?.foreverPrice && <div><dt>Can I decide later to keep it forever?</dt><dd>Yes. It then costs the full {xian(offer.foreverPrice)}.</dd></div>}
        <div><dt>Can somebody take my name away?</dt><dd>No. Only your account can give it to somebody else, as long as you renew it in time.</dd></div>
        <div><dt>Does a name prove who somebody is?</dt><dd>No. It shows who bought it first. Check a name with the person before you send a large amount.</dd></div>
      </dl>
    </section>
  );
}
