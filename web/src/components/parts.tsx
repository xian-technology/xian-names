/** Small parts used all over the site. */

import { copyToClipboard, shortAddress, useWallet } from "@xian-tech/web-kit";
import { AlertTriangle, Info, Loader2, Wallet } from "lucide-react";
import { useId, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";

import { useAccountName, type Progress } from "../lib/hooks";
import { explain } from "../lib/send";

export function Mark() {
  return (
    <svg viewBox="0 0 435 440" aria-hidden="true">
      <path d="M11 0L65.5 0L115 77.5L119.5 76L167 0L222.5 0L152.5 115L153.5 120.5L220.5 224L220.5 248.5L219 252.5L214 255.5L54.5 310.5L48.5 313.5L48 317.5L51.5 320L140.5 349L141.5 334L143 332.5L185.5 305.5L188.5 305L189.5 365L225.5 377.5L229.5 376.5L229.5 0L276 0L277 204L385 352.5L387.5 354L387.5 190.5L389 189L434.5 189.5L433.5 427.5L385 427.5L382.5 426L278 279L276.5 279L276.5 426L275 427.5L230 427.5L190 414.5L189 440L175.5 439.5L143.5 428L141.5 425L140.5 396.5L18 353.5L3 346.5L0 336L0 290L3.5 280.5L154 228.5L160.5 224.5L159 219.5L119 157L114.5 155.5L71 224L66 229.5L57 231.5L9.5 231L15.5 219L80.5 118L79 109.5Z" />
    </svg>
  );
}

export const Seal = () => <span className="seal"><Mark /></span>;

export function Spinner() {
  return <Loader2 size={18} className="spin" aria-hidden="true" />;
}

interface SendButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** True while this action waits for the wallet or the chain. */
  waiting: boolean;
}

/** A button whose action the wallet confirms. It offers to connect one when there is none. */
export function SendButton({ waiting, children, className = "button", disabled, onClick, ...rest }: SendButtonProps) {
  const { account, connect } = useWallet();
  // Without a wallet, connecting is possible before the form is filled in.
  const press = disabled && !account ? () => void connect() : onClick;
  return (
    <button type="button" {...rest} className={className} disabled={waiting || (disabled && account !== null)} aria-busy={waiting} onClick={press}>
      {waiting ? <><Spinner /> Check your wallet</> : account ? children : <><Wallet size={18} /> Connect wallet</>}
    </button>
  );
}

/** The transactions of an action, and which one the wallet asks for now. */
export function WalletSteps({ progress }: { progress: Progress | null }) {
  if (!progress || progress.steps.length < 2) return null;
  return (
    <ol className="wallet-steps" aria-label="Steps in your wallet">
      {progress.steps.map(({ title, hint }, index) => (
        <li key={title} className={index < progress.at ? "done" : undefined} aria-current={index === progress.at ? "step" : undefined}>
          <i>{index < progress.at ? "✓" : index + 1}</i>
          <div><b>{title}</b>{hint}</div>
        </li>
      ))}
    </ol>
  );
}

/** An account by its main name, or shortened. It leads to everything that account has. */
export function Account({ address }: { address: string }) {
  const { account } = useWallet();
  const { data: name } = useAccountName(address);
  return (
    <Link className="account-link" to={`/holder/${address}`} title={address} viewTransition>
      {name ?? <span className="address">{address.startsWith("con_") ? address : shortAddress(address)}</span>}{address === account && " (you)"}
    </Link>
  );
}

export function CopyButton({ text, children, className = "button ghost compact" }: { text: string; children: ReactNode; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={className} onBlur={() => setCopied(false)} onClick={async () => setCopied(await copyToClipboard(text))}>
      {copied ? "Copied" : children}
    </button>
  );
}

export function Notice({ alert = false, children }: { alert?: boolean; children: ReactNode }) {
  return (
    <div className={alert ? "notice alert" : "notice"} role={alert ? "alert" : undefined}>
      {alert ? <AlertTriangle size={18} aria-hidden="true" /> : <Info size={18} aria-hidden="true" />}
      <div>{children}</div>
    </div>
  );
}

/** What stands where there is nothing to show. `page` when that is all the page says. */
export function Empty({ title, page = false, children, actions }: { title: string; page?: boolean; children?: ReactNode; actions?: ReactNode }) {
  const Heading = page ? "h1" : "h2";
  return (
    <div className="empty">
      <Heading className="title">{title}</Heading>
      {children && <p>{children}</p>}
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

export function Missing() {
  return <div className="band page"><Empty page title="This page does not exist" actions={<Link className="button compact" to="/">Find a name</Link>} /></div>;
}

interface LoadingProps {
  error?: Error | null;
  retry?: () => void;
  height?: number;
  rows?: number;
  /** For what only a node with an index can answer. */
  indexed?: boolean;
}

/** Placeholder lines while something loads, and a way out when it does not. */
export function Loading({ error, retry, height = 88, rows = 3, indexed = false }: LoadingProps) {
  if (error) {
    return (
      <Empty title="This did not load" actions={<button type="button" className="button compact" onClick={retry}>Try again</button>}>
        {indexed ? "This page needs a node that keeps the whole history. This one may not. You can choose another node at the end of the page." : explain(error)}
      </Empty>
    );
  }
  return (
    <div className="stack" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, row) => <div key={row} className="skeleton" style={{ height }} />)}
    </div>
  );
}

interface FieldProps {
  label: string;
  hint?: ReactNode;
  problem?: string | null;
  children: (ids: { id: string; "aria-describedby": string; "aria-invalid": boolean }) => ReactNode;
}

/** A label, its input and one line below that explains or corrects. */
export function Field({ label, hint, problem, children }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": `${id}-note`, "aria-invalid": Boolean(problem) })}
      {(problem || hint) && <span id={`${id}-note`} className={problem ? "problem" : "hint"}>{problem || hint}</span>}
    </div>
  );
}

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  /** Said once the person has left the field, so nobody is corrected while typing. */
  problem?: string | null;
  unit?: string;
}

export function TextField({ label, value, onChange, hint, problem, unit, ...rest }: TextFieldProps) {
  const [left, setLeft] = useState(false);
  return (
    <Field label={label} hint={hint} problem={left && value ? problem : null}>
      {(ids) => (
        <div className={unit ? "with-unit" : undefined}>
          <input
            className="input" type="text" autoComplete="off" {...rest} {...ids}
            value={value} onChange={(event) => onChange(event.target.value)} onBlur={() => setLeft(true)}
          />
          {unit && <span>{unit}</span>}
        </div>
      )}
    </Field>
  );
}

/** For pages that are about the connected account. */
export function ConnectFirst({ children }: { children: ReactNode }) {
  const { connect, connecting } = useWallet();
  return (
    <Empty title="Connect your wallet" actions={(
      <button type="button" className="button compact" onClick={() => void connect()} disabled={connecting}>
        {connecting ? <Spinner /> : <Wallet size={18} />} {connecting ? "Connecting" : "Connect wallet"}
      </button>
    )}>
      {children}
    </Empty>
  );
}

export const BackLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link className="back" to={to} viewTransition><span aria-hidden="true">←</span> {children}</Link>
);
