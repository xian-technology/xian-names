/** What surrounds every page: header, notices, footer, toasts. */

import { copyToClipboard, shortAddress, useToasts, useWallet } from "@xian-tech/web-kit";
import { AlertTriangle, ChartNoAxesColumn, CheckCircle2, Gavel, HandCoins, LogOut, Moon, Search, Sun, Tag, Wallet, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration } from "react-router-dom";

import { getRpcUrl, setRpcUrl } from "../lib/chain";
import { useAccountName, useChainId } from "../lib/hooks";
import { explain } from "../lib/send";
import { Dialog } from "./Dialog";
import { Notice, Seal, Spinner, TextField } from "./parts";

export const WALLET_DOCS = "https://docs.xian.technology/tools/xian-wallet-browser";

export function Shell() {
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <NetworkNotice />
      <main id="main"><Outlet /></main>
      <Footer />
      <WalletProblems />
      <Toasts />
      <ScrollRestoration />
    </>
  );
}

const Brand = () => <Link className="brand" to="/" viewTransition><Seal /> Xian Names</Link>;

const PAGES: { to: string; text: string; icon: LucideIcon }[] = [
  { to: "/", text: "Find a name", icon: Search },
  { to: "/my-names", text: "My names", icon: Tag },
  { to: "/name-auctions", text: "Auctions", icon: Gavel },
  { to: "/name-offers", text: "Offers", icon: HandCoins },
  { to: "/name-statistics", text: "Statistics", icon: ChartNoAxesColumn }
];

function Header() {
  return (
    <header className="site-header">
      <div className="bar">
        <Brand />
        <nav aria-label="Main">
          {PAGES.map(({ to, text, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === "/"} viewTransition><i><Icon size={21} aria-hidden="true" /></i>{text}</NavLink>
          ))}
        </nav>
        <div className="tools">
          <ThemeButton />
          <WalletButton />
        </div>
      </div>
    </header>
  );
}

export function ThemeButton() {
  function toggle() {
    const { classList } = document.documentElement;
    const dark = classList.toggle("dark");
    classList.toggle("light", !dark);
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch { /* The choice lasts for this visit. */ }
  }
  return (
    <button type="button" className="icon-button" onClick={toggle} aria-label="Switch between light and dark">
      <Moon className="moon" size={19} /><Sun className="sun" size={19} />
    </button>
  );
}

function WalletButton() {
  const { account, chainId, info, connecting, connect, disconnect } = useWallet();
  const { data: name } = useAccountName(account);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!account) {
    return (
      <button type="button" className="button compact" onClick={() => void connect()} disabled={connecting}>
        {connecting ? <Spinner /> : <Wallet size={17} />}
        {connecting ? "Connecting" : info?.locked ? "Unlock wallet" : "Connect"}
      </button>
    );
  }
  return (
    <div className="menu" ref={menu}>
      <button type="button" className="button ghost compact" aria-expanded={open} onClick={() => setOpen(!open)}>
        {name ?? shortAddress(account)}
      </button>
      {open && (
        <div className="panel">
          <code>{account}</code>
          <Link className="more" to={`/holder/${account}`} onClick={() => setOpen(false)}>What others see</Link>
          <p className="small muted">Network: {chainId ?? "unknown"}</p>
          <div className="actions">
            <button type="button" className="button ghost compact" onClick={() => void copyToClipboard(account).then(() => setOpen(false))}>Copy</button>
            <button type="button" className="button ghost compact" onClick={() => { setOpen(false); void disconnect(); }}><LogOut size={16} /> Disconnect</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Says why a page can be empty or a name can seem free: no node, or another network. */
function NetworkNotice() {
  const { account, chainId } = useWallet();
  const node = useChainId();
  const mismatch = account && chainId && node.data && chainId !== node.data;
  if (!node.isError && !mismatch) return null;
  return (
    <div className="band" style={{ paddingBlock: "16px 0" }}>
      <Notice alert>
        {node.isError
          ? <>The Xian node at <code>{getRpcUrl()}</code> does not answer. <button type="button" className="text-button" onClick={() => void node.refetch()}>Try again</button></>
          : <>Your wallet is on <b>{chainId}</b>, but this site shows <b>{node.data}</b>. Switch the network in your wallet before you send anything.</>}
      </Notice>
    </div>
  );
}

function Footer() {
  const [editing, setEditing] = useState(false);
  const node = useChainId();
  return (
    <footer className="site-footer">
      <div>
        <Brand />
        <a href="https://xian.technology">xian.technology</a>
        <a href="https://docs.xian.technology">Documentation</a>
        <button type="button" onClick={() => setEditing(true)}>{node.data ? `Network: ${node.data}` : "Choose a node"}</button>
      </div>
      {editing && <NodeDialog onClose={() => setEditing(false)} />}
    </footer>
  );
}

function NodeDialog({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState(getRpcUrl());
  const valid = /^https?:\/\/\S+$/.test(url.trim());
  return (
    <Dialog title="Xian node" onClose={onClose}>
      <p className="muted">This site reads everything from one node. Your wallet uses its own.</p>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); if (valid) { setRpcUrl(url.trim()); onClose(); } }}>
        <TextField label="Address" value={url} onChange={setUrl} inputMode="url" spellCheck={false} problem={valid ? null : "Starts with http:// or https://."} />
        <div className="actions"><button className="button compact" disabled={!valid}>Use this node</button></div>
      </form>
    </Dialog>
  );
}

/** Explains a connection that failed, wherever on the site it was started. */
function WalletProblems() {
  const { error, status } = useWallet();
  const { push } = useToasts();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!error) return;
    if (status === "missing") setMissing(true);
    else push({ kind: "error", title: "Wallet not connected", message: explain(new Error(error)) ?? undefined });
  }, [error, status, push]);
  if (!missing) return null;
  return (
    <Dialog title="You need a Xian wallet" onClose={() => setMissing(false)}>
      <p className="muted">It holds your XIAN and confirms every purchase. No wallet was found in this browser. You can look at everything without one.</p>
      <div className="actions">
        <a className="button compact" href={WALLET_DOCS} target="_blank" rel="noreferrer">Get the wallet</a>
        <button type="button" className="button ghost compact" onClick={() => setMissing(false)}>Keep looking</button>
      </div>
    </Dialog>
  );
}

function Toasts() {
  const { toasts, dismiss } = useToasts();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map(({ id, kind, title, message }) => (
        <div key={id} className="toast">
          {kind === "error" || kind === "warning" ? <AlertTriangle size={19} aria-hidden="true" /> : <CheckCircle2 size={19} aria-hidden="true" />}
          <div><b>{title}</b>{message && <p>{message}</p>}</div>
          <button type="button" className="icon-button" onClick={() => dismiss(id)} aria-label="Dismiss"><X size={16} /></button>
        </div>
      ))}
    </div>
  );
}
