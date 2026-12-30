import type { NameAccount, NameStatistics } from "@xian-tech/client";
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { Account, Loading, Notice, TextField } from "../components/parts";
import { useNow, useStatistics, useTitle } from "../lib/hooks";
import { getAccount } from "../lib/chain";
import { amountText, dateText, endsSoon, parseAddress, plural, typedName, xian } from "../lib/text";

const ROWS = 10;
const NAMES_SHOWN = 6;

export default function Statistics() {
  useTitle("Statistics");
  const { data, error, refetch } = useStatistics();
  return (
    <section className="wrap page block">
      <h1 className="heading-1">Statistics</h1>
      <FindAccount />
      {data ? <Figures data={data} /> : <div className="section"><Loading error={error} retry={() => void refetch()} indexed /></div>}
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
    <form className="stack" style={{ maxWidth: 560 }} onSubmit={(event) => { event.preventDefault(); if (text.trim()) void find(); }}>
      <TextField
        label="What does an account have?" placeholder="A name or an address" spellCheck={false} autoCapitalize="none"
        value={text} onChange={(value) => { setText(value); setProblem(null); }} hint={problem ?? "Its names, and what it paid for them."}
      />
      <button className="button compact" disabled={!text.trim()}>Show</button>
    </form>
  );
}

function Figures({ data }: { data: NameStatistics }) {
  const now = useNow();
  const { names, accounts, income, sales, complete } = data;
  const forever = names.filter(({ expires }) => expires === "forever").length;
  const holders = accounts.filter((account) => account.names.length > 0);
  const newest = [...names].filter(({ since }) => since).sort((one, other) => other.since!.getTime() - one.since!.getTime()).slice(0, ROWS);
  const ending = names.filter(({ expires }) => endsSoon(expires, now))
    .sort((one, other) => (one.expires as Date).getTime() - (other.expires as Date).getTime()).slice(0, ROWS);
  const dearest = [...sales].sort((one, other) => (one.price < other.price ? 1 : -1)).slice(0, ROWS);
  return (
    <>
      {!complete && <div className="section"><Notice>There are more events than this page can read, so the newest are missing here.</Notice></div>}
      <dl className="facts">
        <div><dt>Names in use</dt><dd>{amountText(BigInt(names.length))}</dd></div>
        <div><dt>Bought forever</dt><dd>{amountText(BigInt(forever))}</dd></div>
        <div><dt>Accounts with a name</dt><dd>{amountText(BigInt(holders.length))}</dd></div>
        <div><dt>Paid for names so far</dt><dd>{income === null ? "Unknown" : <>{amountText(income)}<small>XIAN</small></>}</dd></div>
      </dl>
      <Ranking accounts={accounts} />
      <div className="two">
        <div>
          <Section title="Newest names" empty="No name yet." rows={newest.map(({ name, holder, since }) => [name, <Account key="holder" address={holder} />, dateText(since!)])} />
        </div>
        <div>
          <Section title="Free soon, unless renewed" empty="No name ends in the next 30 days." rows={ending.map(({ name, holder, expires }) => [name, <Account key="holder" address={holder} />, dateText(expires as Date)])} />
          <Section title="Highest auction prices" empty="No name was sold in an auction yet." rows={dearest.map(({ name, buyer, price }) => [name, <Account key="buyer" address={buyer} />, xian(price)])} />
          <Section title="Names by length" empty="No name yet." rows={lengths(names.map(({ name }) => name))} plain />
        </div>
      </div>
    </>
  );
}

/** How many names there are of each length, long ones together. */
function lengths(names: string[]): [string, ReactNode, string][] {
  const counts = new Map<number, number>();
  for (const { length } of names) counts.set(Math.min(length, 10), (counts.get(Math.min(length, 10)) ?? 0) + 1);
  return [...counts].sort(([one], [other]) => one - other).map(([length, count]) => [length === 10 ? "10 characters or more" : `${length} characters`, null, amountText(BigInt(count))]);
}

function Ranking({ accounts }: { accounts: NameAccount[] }) {
  const [by, setBy] = useState<"names" | "paid">("names");
  const [rows, setRows] = useState(ROWS);
  const paid = accounts.some((account) => account.paid !== null);
  const ranked = by === "names"
    ? accounts.filter(({ names }) => names.length > 0)
    : accounts.filter((account) => account.paid).sort((one, other) => (one.paid! < other.paid! ? 1 : one.paid! > other.paid! ? -1 : 0));
  return (
    <div className="section">
      <div className="list-head">
        <h2 className="title">{by === "names" ? "Who has the most names" : "Who paid the most"}</h2>
        {paid && (
          <div className="switch" role="group" aria-label="Sort by">
            <button type="button" aria-pressed={by === "names"} onClick={() => setBy("names")}>Names</button>
            <button type="button" aria-pressed={by === "paid"} onClick={() => setBy("paid")}>Paid</button>
          </div>
        )}
      </div>
      <table className="table">
        <thead><tr><th>Account</th><th className="wide-only">Names</th><th className="right">Count</th><th className="right">Paid in total</th></tr></thead>
        <tbody>
          {ranked.slice(0, rows).map(({ account, names, paid: amount }) => (
            <tr key={account}>
              <td><Account address={account} /></td>
              <td className="wide-only names">
                {names.slice(0, NAMES_SHOWN).map((name, index) => <span key={name}>{index > 0 && ", "}<Link to={`/${name}`}>{name}</Link></span>)}
                {names.length > NAMES_SHOWN && <> and <Link to={`/holder/${account}`}>{plural(names.length - NAMES_SHOWN, "other")}</Link></>}
              </td>
              <td className="right">{names.length}</td>
              <td className="right">{amount === null ? "Unknown" : xian(amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows < ranked.length && <div className="actions" style={{ marginTop: 20 }}><button type="button" className="button ghost compact" onClick={() => setRows(rows + 25)}>Show more</button></div>}
    </div>
  );
}

interface SectionProps {
  title: string;
  empty: string;
  rows: [string, ReactNode, string][];
  /** Whether the first column is only text, not a name. */
  plain?: boolean;
}

const Section = ({ title, empty, rows, plain = false }: SectionProps) => (
  <div className="section">
    <h2>{title}</h2>
    {rows.length === 0 ? <p className="muted">{empty}</p> : (
      <table className="table">
        <tbody>
          {rows.map(([first, middle, last]) => (
            <tr key={first}><td>{plain ? first : <Link to={`/${first}`}>{first}</Link>}</td>{!plain && <td>{middle}</td>}<td className="right">{last}</td></tr>
          ))}
        </tbody>
      </table>
    )}
  </div>
);
