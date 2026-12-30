/** What the owner of a name can do with it. */

import { NAME_AUCTIONS, nameCalls, xianName } from "@xian-tech/client";
import { useWallet } from "@xian-tech/web-kit";
import { useState, type ReactNode } from "react";

import { addressOf, hostText } from "../lib/address";
import type { NameInfo } from "../lib/chain";
import { useAccountOf, useAllowed, useNow, usePictures, useSend, useSettled } from "../lib/hooks";
import { auctionSteps, only } from "../lib/steps";
import { endsSoon, lastsFor, parseAddress, parseWhole, plural, safeLink, wholeProblem, xian } from "../lib/text";
import { Buy } from "./Buy";
import { Dialog } from "./Dialog";
import { Field, Notice, SendButton, TextField, WalletSteps } from "./parts";
import { Tile } from "./Tile";

type Open = "page" | "renew" | "auction" | "give" | null;

export function OwnerSettings({ info }: { info: NameInfo }) {
  const { name, primary, expires } = info;
  const [open, setOpen] = useState<Open>(null);
  const { busy, run } = useSend();
  const now = useNow();
  const auctions = useAllowed(NAME_AUCTIONS);
  const close = () => setOpen(null);
  // A change right after a purchase would cost more than its simulation says.
  const starting = expires === null;
  const button = (which: Open, text: string, className = "button ghost compact") => (
    <button type="button" className={className} disabled={starting} onClick={() => setOpen(which)}>{text}</button>
  );
  return (
    <div className="section">
      <h2>Your settings</h2>
      <p className="muted small" style={{ margin: "-8px 0 16px" }}>{starting ? "The name is yours. In a few seconds you can change it here." : "Only you see this part."}</p>
      <ul className="settings">
        <Setting title="Picture, text and website" text={<>Shown at <a className="more" href={addressOf(name)}>{hostText(addressOf(name))}</a>. Wallets show the picture too.</>}>{button("page", "Edit")}</Setting>
        {primary
          ? <Setting title="Your main name" text="Wallets show it in place of your address."><span className="status good">In use</span></Setting>
          : (
            <Setting title="Use as my main name" text={`Wallets then show ${name} in place of your address.`}>
              <SendButton className="button ghost compact" waiting={busy !== null} disabled={starting} onClick={() => void run("choose", () => only("Use", nameCalls.choose(name)), `${name} is your main name`)}>Use</SendButton>
            </Setting>
          )}
        {expires !== "forever" && (
          <Setting title="Renew or keep forever" text="A name that is not renewed becomes free for everybody.">{button("renew", "Renew", `button compact${endsSoon(expires, now) ? "" : " ghost"}`)}</Setting>
        )}
        {auctions.data && <Setting title="Sell it in an auction" text="It goes to whoever bids the most.">{button("auction", "Sell")}</Setting>}
        <Setting title="Give it away" text="The new owner starts with an empty page. You cannot undo this.">{button("give", "Give away")}</Setting>
      </ul>
      {open === "page" && <PageDialog info={info} onClose={close} />}
      {open === "renew" && <Dialog title={`Keep ${name}`} onClose={close}><Buy name={name} renewal onDone={close} /></Dialog>}
      {open === "auction" && <AuctionDialog info={info} onClose={close} />}
      {open === "give" && <GiveDialog name={name} onClose={close} />}
    </div>
  );
}

const Setting = ({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) => (
  <li><div><b>{title}</b><p>{text}</p></div>{children}</li>
);

const LONGEST = 256;

function PageDialog({ info, onClose }: { info: NameInfo; onClose: () => void }) {
  const [avatar, setAvatar] = useState(info.avatar);
  const [about, setAbout] = useState(info.about);
  const [website, setWebsite] = useState(info.website);
  const { busy, run } = useSend();
  const site = website.trim();
  const problem = !site || (safeLink(site) && site.length <= LONGEST) ? null : "Starts with https://.";
  const now = { avatar, description: about.trim(), url: site };
  const before = { avatar: info.avatar, description: info.about, url: info.website };
  const changes = Object.fromEntries(Object.entries(now).filter(([key, value]) => value !== before[key as keyof typeof before]));
  async function save() {
    if (await run("page", () => only("Save", nameCalls.records(info.name, changes)), "Your page is saved")) onClose();
  }
  return (
    <Dialog title="Your page" onClose={onClose}>
      <form className="stack" onSubmit={(event) => event.preventDefault()}>
        <Pictures info={info} chosen={avatar} choose={setAvatar} />
        <Field label="About you" hint={`${about.length} of ${LONGEST} characters`}>
          {(ids) => <textarea {...ids} maxLength={LONGEST} style={{ minHeight: 90 }} value={about} onChange={(event) => setAbout(event.target.value)} />}
        </Field>
        <TextField label="Website" value={website} onChange={setWebsite} placeholder="https://" inputMode="url" spellCheck={false} problem={problem} />
        <p className="hint">Everybody can read this, and older versions stay visible in the history of the network.</p>
        <SendButton className="button wide" waiting={busy !== null} disabled={problem !== null || Object.keys(changes).length === 0} onClick={() => void save()}>Save</SendButton>
      </form>
    </Dialog>
  );
}

function Pictures({ info, chosen, choose }: { info: NameInfo; chosen: string; choose: (avatar: string) => void }) {
  const { data: found, isPending } = usePictures(info.owner!);
  const pictures = [...(found ?? [])];
  if (info.image && !pictures.some(({ avatar }) => avatar === info.avatar)) pictures.unshift({ avatar: info.avatar, title: "Your picture", image: info.image });
  return (
    <div className="field">
      <span className="label">Picture</span>
      <div className="pictures">
        <button type="button" aria-pressed={chosen === ""} aria-label="No picture" onClick={() => choose("")}><Tile name={info.name} /></button>
        {pictures.map(({ avatar, title, image }) => (
          <button key={avatar} type="button" aria-pressed={chosen === avatar} aria-label={title} title={title} onClick={() => choose(avatar)}><Tile name={info.name} image={image} /></button>
        ))}
      </div>
      <span className="hint">{isPending ? "Looking for your NFTs" : pictures.length ? "One of your NFTs, or the pattern of your name." : "NFTs of your account that are stored on Xian appear here."}</span>
    </div>
  );
}

const DAYS = [1, 3, 7, 14];

function AuctionDialog({ info: { name, expires }, onClose }: { info: NameInfo; onClose: () => void }) {
  const [text, setText] = useState("");
  const [days, setDays] = useState(7);
  const { busy, progress, run } = useSend();
  const now = useNow();
  const price = parseWhole(text);
  const lasts = lastsFor(expires, days, now);
  async function start() {
    if (await run("auction", () => auctionSteps(name, price!, days), `The auction of ${name} has started`)) onClose();
  }
  return (
    <Dialog title={`Sell ${name}`} onClose={onClose}>
      <form className="stack" onSubmit={(event) => event.preventDefault()}>
        <TextField label="Lowest price" value={text} onChange={setText} inputMode="numeric" unit="XIAN" hint="The first bid is at least this much." problem={text ? wholeProblem(text) : null} />
        <Field label="How long">
          {(ids) => <select {...ids} value={days} onChange={(event) => setDays(Number(event.target.value))}>{DAYS.map((value) => <option key={value} value={value}>{plural(value, "day")}</option>)}</select>}
        </Field>
        {!lasts && <Notice alert>The name must be yours for 30 days after the auction, so that the buyer has time to renew it. Renew it first.</Notice>}
        <Notice>Your picture, text and website are deleted, and it stops being your main name, also if nobody bids. You can stop the auction only before the first bid.</Notice>
        <SendButton className="button wide" waiting={busy !== null} disabled={price === null || !lasts} onClick={() => void start()}>Start the auction{price !== null && ` from ${xian(price)}`}</SendButton>
        <WalletSteps progress={progress} />
      </form>
    </Dialog>
  );
}

function GiveDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const { account } = useWallet();
  const [text, setText] = useState("");
  const [sure, setSure] = useState(false);
  const { busy, run } = useSend();
  const settled = useSettled(text);
  const typed = xianName(settled);
  const found = useAccountOf(typed);
  const to = typed ? found.data ?? null : parseAddress(settled);
  const problem = to === account ? "That is your own account." : to ? null : typed ? (found.data === null ? "Nobody has this name." : null) : "This is no name and no whole address.";
  async function give() {
    if (await run("give", () => only("Give away", nameCalls.give(name, to!)), `${name} has a new owner`)) onClose();
  }
  return (
    <Dialog title={`Give ${name} away`} onClose={onClose}>
      <form className="stack" onSubmit={(event) => event.preventDefault()}>
        <TextField label="New owner" value={text} onChange={(value) => { setText(value); setSure(false); }} placeholder="A name or an address" spellCheck={false} autoCapitalize="none" problem={settled === text ? problem : null} />
        {typed && to && <p className="hint">{typed} is <span className="address">{to}</span></p>}
        <label className="check"><input type="checkbox" checked={sure} onChange={(event) => setSure(event.target.checked)} /><span>I know that my picture, text and website are deleted, and that only the new owner can give {name} back.</span></label>
        <SendButton className="button wide" waiting={busy !== null} disabled={!sure || !to || to === account || settled !== text} onClick={() => void give()}>Give away</SendButton>
      </form>
    </Dialog>
  );
}
