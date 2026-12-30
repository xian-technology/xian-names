/** The charts of the statistics. One ink for the data, the seal for what is pointed at. */

import type { NamePurchase } from "@xian-tech/client";
import { useMemo, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { axisTicks, growth, type Bar, type GrowthPoint } from "../lib/series";
import { amountText, dateText, plural, timeText, xian } from "../lib/text";

type Measure = "names" | "paid";

const TABLE_ROWS = 6;
const DAYS_WITH_TIMES = 3 * 86_400_000;

export function Switch<T extends string>({ label, value, choose, options }: { label: string; value: T; choose: (value: T) => void; options: [T, string][] }) {
  return (
    <div className="switch" role="group" aria-label={label}>
      {options.map(([option, text]) => <button key={option} type="button" aria-pressed={option === value} onClick={() => choose(option)}>{text}</button>)}
    </div>
  );
}

/** Names bought and XIAN paid, added up from the first purchase until now. */
export function GrowthChart({ purchases }: { purchases: NamePurchase[] }) {
  const points = useMemo(() => growth(purchases, Date.now()), [purchases]);
  const [measure, setMeasure] = useState<Measure>("names");
  const last = points.at(-1);
  if (!last) return null;
  return (
    <figure className="chart reveal">
      <figcaption className="list-head">
        <div>
          <h2 className="title">{measure === "names" ? "Names bought so far" : "XIAN paid so far"}</h2>
          <p className="small muted">{measure === "names" ? "Without renewals, with names that ended since" : "To the registry, with renewals"}</p>
        </div>
        {last.paid !== null && <Switch label="Show" value={measure} choose={setMeasure} options={[["names", "Names"], ["paid", "XIAN"]]} />}
      </figcaption>
      <Line key={measure} points={points} measure={measure} />
    </figure>
  );
}

function Line({ points, measure }: { points: GrowthPoint[]; measure: Measure }) {
  const [at, setAt] = useState<number | null>(null);
  const last = points.length - 1;
  const values = points.map((point) => Number(point[measure] ?? 0));
  const ticks = axisTicks(values[last]!);
  const top = ticks.at(-1)!;
  const x = (index: number) => (index / last) * 100;
  const y = (index: number) => 100 - (values[index]! / top) * 100;
  const path = values.map((_, index) => `${index ? "L" : "M"}${x(index)} ${y(index)}`).join("");
  const withTimes = points[last]!.at - points[0]!.at < DAYS_WITH_TIMES;
  const when = (point: GrowthPoint) => (withTimes ? timeText : dateText)(new Date(point.at));
  const what = (point: GrowthPoint) => (measure === "names" ? plural(point.names, "name") : xian(point.paid ?? 0n));
  const shown = at ?? last;

  function point(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setAt(Math.min(last, Math.max(0, Math.round(((event.clientX - left) / width) * last))));
  }
  function step(event: KeyboardEvent) {
    const change = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!change) return;
    event.preventDefault();
    setAt(Math.min(last, Math.max(0, shown + change)));
  }
  return (
    <>
      <div className="plot">
        <div className="ticks" aria-hidden="true">{ticks.map((tick) => <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }}>{amountText(BigInt(tick))}</span>)}</div>
        <div
          className="canvas" tabIndex={0} role="img" aria-label={`From ${when(points[0]!)} to ${when(points[last]!)}: ${what(points[last]!)}`}
          onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)} onKeyDown={step} onBlur={() => setAt(null)}
        >
          {ticks.map((tick) => <i key={tick} style={{ bottom: `${(tick / top) * 100}%` }} />)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path className="wash" d={`${path}L100 100L0 100Z`} />
            <path className="line" d={path} vectorEffect="non-scaling-stroke" />
          </svg>
          {at !== null && <span className="cross" style={{ left: `${x(at)}%` }} />}
          <span className={at === null ? "dot" : "dot on"} style={{ left: `${x(shown)}%`, top: `${y(shown)}%` }} />
          {at !== null && <div className="tip" style={{ left: `${x(at)}%`, translate: `${-x(at)}% 0` }}><b>{what(points[at]!)}</b>{when(points[at]!)}</div>}
        </div>
        <div className="ends" aria-hidden="true"><span>{when(points[0]!)}</span><span>Now</span></div>
      </div>
      <table className="sr-only">
        <thead><tr><th>Until</th><th>{measure === "names" ? "Names" : "XIAN"}</th></tr></thead>
        <tbody>
          {points.filter((_, index) => index % Math.ceil(last / TABLE_ROWS) === 0).map((each) => <tr key={each.at}><td>{when(each)}</td><td>{what(each)}</td></tr>)}
        </tbody>
      </table>
    </>
  );
}

/** Small numbers side by side. Every bar has its number, so nothing hides behind a pointer. */
export function Columns({ title, note, bars, highlight }: { title: string; note: ReactNode; bars: Bar[]; highlight?: number }) {
  const top = Math.max(1, ...bars.map(({ value }) => value));
  return (
    <figure className="chart reveal">
      <figcaption><h2 className="title">{title}</h2><p className="small muted">{note}</p></figcaption>
      <ul className="columns-chart">
        {bars.map(({ label, title: full, value }, index) => (
          <li key={full} title={`${full}: ${value}`} className={index === highlight ? "now" : undefined}>
            <span className="track" aria-hidden="true">
              <b style={{ bottom: `${(value / top) * 100}%` }}>{value || ""}</b>
              <i style={{ height: `${(value / top) * 100}%`, "--i": index } as React.CSSProperties} />
            </span>
            <span aria-hidden="true">{label}</span>
            <span className="sr-only">{full}: {value}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
