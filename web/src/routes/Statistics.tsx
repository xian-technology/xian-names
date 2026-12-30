import type { NameAccount, NameStatistics } from "@xian-tech/client";
import { ArrowRight, Search } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Columns, GrowthChart, Switch } from "../components/charts";
import { Count } from "../components/motion";
import { Account, Loading, Notice } from "../components/parts";
import { Tile } from "../components/Tile";
import { useNow, useStatistics, useTitle } from "../lib/hooks";
import { getAccount } from "../lib/chain";
import { endings, lengths } from "../lib/series";
import { dateText, duration, endsSoon, parseAddress, plural, typedName, xian } from "../lib/text";

const ROWS = 10;
const LISTED = 6;
const NAMES_SHOWN = 6;

export default function Statistics() {
  useTitle("Statistics");
  const { data, error, refetch } = useStatistics();
  return (
    <section className="wrap page block">
      <div className="page-head"><h1 className="heading-1">Statistics</h1><FindAccount /></div>
      {data ? <Figures data={data} /> : <Loading error={error} retry={() => void refetch()} indexed />}
    </section>
  );
}

function FindAccount() {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  async function find() {
    const address = parseAddress(text) ?? (await getAccount(typedName(text)).catch(() => null));
    if (address) void navigate(`/holder/${address}`);
    else setProblem("Nobody has this name, and it is no address.");
  }
  return (
    <form role="search" className="find-account" onSubmit={(event) => { event.preventDefault(); if (text.trim()) void find(); }}>
      <div>
        <Search size={18} aria-hidden="true" />
        <input
          aria-label="Look up an account" aria-describedby="find-problem" placeholder="Name or address of an account" autoComplete="off" autoCapitalize="none" spellCheck={false}
          value={text} onChange={(event) => { setText(event.target.value); setProblem(null); }}
        />
        <button className="icon-button" aria-label="Look up"><ArrowRight size={18} /></button>
      </div>
      <p id="find-problem" className="problem" aria-live="polite">{problem}</p>
    </form>
  );
}

function Figures({ data }: { data: NameStatistics }) {
  const [now] = useState(Date.now);
  const { names, accounts, income, purchases, complete } = data;
  const forever = names.filter(({ expires }) => expires === "forever").length;
  const holders = accounts.filter((account) => account.names.length > 0);
  const { months, later } = endings(names.map(({ expires }) => expires), now);
  return (
    <>
      {!complete && <Notice>There are more events than this page can read, so the newest are missing here.</Notice>}
      <dl className="facts">
        <div><dt>Names in use</dt><dd><Count value={BigInt(names.length)} /></dd></div>
        <div><dt>Bought forever</dt><dd><Count value={BigInt(forever)} /></dd><Meter part={forever} whole={names.length} /></div>
        <div><dt>Accounts with a name</dt><dd><Count value={BigInt(holders.length)} /></dd></div>
        <div><dt>Paid for names so far</dt><dd>{income === null ? "Unknown" : <><Count value={income} /><small>XIAN</small></>}</dd></div>
      </dl>
      <GrowthChart purchases={purchases} />
      <Ranking accounts={accounts} />
      <div className="two">
        <Columns title="How long names are" note="Names in use, by their number of characters" bars={lengths(names.map(({ name }) => name))} />
        <Columns title="When names end" note={`Unless their owners renew them${later ? `. ${later} more end later` : ""}`} bars={months} highlight={0} />
      </div>
      <Lists data={data} />
    </>
  );
}

const Meter = ({ part, whole }: { part: number; whole: number }) => <span className="meter" aria-hidden="true"><i style={{ width: `${whole ? (part / whole) * 100 : 0}%` }} /></span>;

function Ranking({ accounts }: { accounts: NameAccount[] }) {
  const [by, setBy] = useState<"names" | "paid">("names");
  const [rows, setRows] = useState(ROWS);
  const paid = accounts.some((account) => account.paid !== null);
  const ranked = by === "names"
    ? accounts.filter(({ names }) => names.length > 0)
    : accounts.filter((account) => account.paid).sort((one, other) => (one.paid! < other.paid! ? 1 : one.paid! > other.paid! ? -1 : 0));
  const size = (account: NameAccount) => (by === "names" ? account.names.length : Number(account.paid));
  const most = ranked[0] ? size(ranked[0]) : 1;
  return (
    <div className="section reveal">
      <div className="list-head">
        <h2 className="title">{by === "names" ? "Who has the most names" : "Who paid the most"}</h2>
        {paid && <Switch label="Sort by" value={by} choose={setBy} options={[["names", "Names"], ["paid", "Paid"]]} />}
      </div>
      <table className="table ranking">
        <thead><tr><th>Account</th><th className="wide-only">Names</th><th className="right">Count</th><th className="right">Paid in total</th></tr></thead>
        <tbody>
          {ranked.slice(0, rows).map((entry, index) => (
            <tr key={entry.account} style={{ "--part": `${(size(entry) / most) * 100}%`, "--i": index } as React.CSSProperties}>
              <td><Account address={entry.account} /></td>
              <td className="wide-only names">
                {entry.names.slice(0, NAMES_SHOWN).map((name, position) => <span key={name}>{position > 0 && ", "}<Link to={`/${name}`} viewTransition>{name}</Link></span>)}
                {entry.names.length > NAMES_SHOWN && <> and <Link to={`/holder/${entry.account}`}>{plural(entry.names.length - NAMES_SHOWN, "other")}</Link></>}
              </td>
              <td className="right">{entry.names.length}</td>
              <td className="right">{entry.paid === null ? "Unknown" : xian(entry.paid)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows < ranked.length && <div className="actions" style={{ marginTop: 20 }}><button type="button" className="button ghost compact" onClick={() => setRows(rows + 25)}>Show more</button></div>}
    </div>
  );
}

function Lists({ data: { names, sales } }: { data: NameStatistics }) {
  const now = useNow();
  const newest = names.filter(({ since }) => since).sort((one, other) => other.since!.getTime() - one.since!.getTime()).slice(0, LISTED);
  const ending = names.filter(({ expires }) => endsSoon(expires, now))
    .sort((one, other) => (one.expires as Date).getTime() - (other.expires as Date).getTime()).slice(0, LISTED);
  const dearest = [...sales].sort((one, other) => (one.price < other.price ? 1 : -1)).slice(0, LISTED);
  return (
    <div className="three">
      <List title="Newest names" empty="No name yet." rows={newest.map(({ name, holder, since }) => ({ name, note: <Account address={holder} />, value: dateText(since!) }))} />
      <List title="Free soon" empty="No name ends in the next 30 days." rows={ending.map(({ name, expires }) => ({ name, note: "Unless its owner renews it", value: `in ${duration((expires as Date).getTime() - now).split(" ").slice(0, 2).join(" ")}` }))} />
      <List title="Highest auction prices" empty="No name was sold in an auction yet." rows={dearest.map(({ name, buyer, price }) => ({ name, note: <>To <Account address={buyer} /></>, value: xian(price) }))} />
    </div>
  );
}

const List = ({ title, empty, rows }: { title: string; empty: string; rows: { name: string; note: ReactNode; value: string }[] }) => (
  <div className="section reveal">
    <h2>{title}</h2>
    {rows.length === 0 ? <p className="muted">{empty}</p> : (
      <ul className="short-list">
        {rows.map(({ name, note, value }, index) => (
          <li key={`${name} ${index}`}>
            <Tile name={name} />
            <div><Link className="title" to={`/${name}`} viewTransition>{name}</Link><p>{note}</p></div>
            <span className="number">{value}</span>
          </li>
        ))}
      </ul>
    )}
  </div>
);
