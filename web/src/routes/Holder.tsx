import type { HeldName } from "@xian-tech/client";
import { useParams } from "react-router-dom";
import { Link } from "react-router-dom";

import { BackLink, CopyButton, Empty, Loading, Missing } from "../components/parts";
import { Tile } from "../components/Tile";
import { useAccountName, useStatistics, useTitle } from "../lib/hooks";
import { dateText, parseAddress, plural, xian } from "../lib/text";

export default function Holder() {
  const { address: text = "" } = useParams();
  const address = parseAddress(text);
  return address ? <Page address={address} /> : <Missing />;
}

function Page({ address }: { address: string }) {
  const { data: main } = useAccountName(address);
  const { data, error, refetch } = useStatistics();
  useTitle(main ?? "An account");
  const account = data?.accounts.find((each) => each.account === address);
  const names = data?.names.filter(({ holder }) => holder === address) ?? [];
  const sold = data?.sales.filter(({ seller }) => seller === address) ?? [];
  return (
    <section className="wrap page block">
      <BackLink to="/name-statistics">Statistics</BackLink>
      <div className="who">
        <Tile name={main ?? address} />
        <div>
          <h1 className={main ? undefined : "address"}>{main ?? address}</h1>
          <div className="line">
            {main && <span className="address">{address}</span>}
            <CopyButton className="more" text={address}>Copy address</CopyButton>
          </div>
        </div>
      </div>
      {!data ? <div className="section"><Loading error={error} retry={() => void refetch()} indexed /></div> : (
        <>
          <dl className="facts">
            <div><dt>Names now</dt><dd>{names.length}</dd></div>
            <div><dt>Paid for names</dt><dd>{account?.paid === null ? "Unknown" : xian(account?.paid ?? 0n)}</dd></div>
            <div><dt>Names sold</dt><dd>{sold.length}</dd></div>
            <div><dt>Earned with them</dt><dd>{xian(sold.reduce((sum, { price }) => sum + price, 0n))}</dd></div>
          </dl>
          <div className="section">
            <h2>{plural(names.length, "name")}</h2>
            {names.length ? <NameList names={names} /> : <Empty title="No names">This account has no name right now.</Empty>}
          </div>
        </>
      )}
    </section>
  );
}

const NameList = ({ names }: { names: HeldName[] }) => (
  <ul>
    {names.map(({ name, expires, since }) => (
      <li key={name} className="row">
        <Tile name={name} />
        <div>
          <Link className="title" to={`/${name}`} viewTransition>{name}</Link>
          <p>{expires === "forever" ? "Forever" : expires ? `Until ${dateText(expires)}` : "For a limited time"}{since && ` · registered on ${dateText(since)}`}</p>
        </div>
        <div className="actions" />
      </li>
    ))}
  </ul>
);
