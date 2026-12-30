/** Choosing how long to have a name, and paying for it. */

import { namePrice, type NameOffer, type NameTerm } from "@xian-tech/client";
import { useWallet } from "@xian-tech/web-kit";
import { useId, useState } from "react";

import { useOffer, useSend } from "../lib/hooks";
import { buySteps } from "../lib/steps";
import { amountText, periodText, xian } from "../lib/text";
import { Loading, SendButton, WalletSteps } from "./parts";

interface BuyProps {
  name: string;
  /** For a name the account has already, for a period. */
  renewal?: boolean;
  onDone: () => void;
}

export function Buy({ name, renewal = false, onDone }: BuyProps) {
  const { account } = useWallet();
  const offer = useOffer(account);
  const [chosen, setTerm] = useState<NameTerm>("period");
  const { busy, progress, run } = useSend();
  if (!offer.data) return <Loading rows={1} height={150} error={offer.error} retry={() => void offer.refetch()} />;
  const { open, foreverPrice } = offer.data;
  if (!open && !renewal) return <p className="muted">Names are not for sale right now. Come back later.</p>;

  const term = foreverPrice === null ? "period" : chosen;
  const price = namePrice(offer.data, term);
  const done = term === "forever" ? `${name} is yours forever` : renewal ? `${name} is renewed` : `${name} is yours`;
  const buy = async () => {
    if (await run("buy", (sender) => buySteps(sender, name, term, renewal, price), done)) onDone();
  };
  return (
    <div className="offer">
      <Terms offer={offer.data} term={term} choose={setTerm} renewal={renewal} disabled={busy !== null} />
      {renewal && term === "forever" && <p className="hint">Forever costs the full price. The time you already paid for is not deducted.</p>}
      <div className="buy">
        <SendButton waiting={busy !== null} onClick={() => void buy()}>{renewal ? "Pay" : "Buy for"} {xian(price)}</SendButton>
        <p className="hint">Plus a small network fee. Your wallet asks you twice: once for the price, once for the name.</p>
      </div>
      <WalletSteps progress={progress} />
    </div>
  );
}

interface TermsProps {
  offer: NameOffer;
  term: NameTerm;
  choose: (term: NameTerm) => void;
  renewal: boolean;
  disabled: boolean;
}

function Terms({ offer, term, choose, renewal, disabled }: TermsProps) {
  const group = useId();
  const choices = [
    { value: "period" as const, title: periodText(offer.days), text: renewal ? "Added to the time that is left" : "Renew it whenever you like", price: offer.price },
    { value: "forever" as const, title: "Forever", text: "Pay once, never renew", price: offer.foreverPrice }
  ];
  return (
    <fieldset className="options" disabled={disabled}>
      <legend className="sr-only">How long</legend>
      {choices.map(({ value, title, text, price }) => price !== null && (
        <label key={value}>
          <input type="radio" name={group} value={value} checked={term === value} onChange={() => choose(value)} />
          <b>{title}</b><span>{text}</span>
          <div className="price">{amountText(price)} <small>XIAN</small></div>
        </label>
      ))}
    </fieldset>
  );
}
