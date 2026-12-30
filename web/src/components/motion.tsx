/** Parts that move. Whoever asked the system for less motion sees them at rest. */

import { useEffect, useState } from "react";

import { amountText } from "../lib/text";
import { Mark } from "./parts";

const COUNT_MS = 900;

/** Without `matchMedia` nothing is on a screen. */
export const calm = () => typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that counts up once when it appears, and to its new value after a change. */
export function Count({ value }: { value: bigint }) {
  const [shown, setShown] = useState(() => (calm() ? value : 0n));
  useEffect(() => {
    if (calm()) return setShown(value);
    const start = performance.now();
    const from = shown;
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.min(1, Math.max(0, time - start) / COUNT_MS);
      const eased = BigInt(Math.round((1 - (1 - part) ** 3) * 1000));
      setShown(from + ((value - from) * eased) / 1000n);
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
    // Where the count starts must not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <><span aria-hidden={shown !== value || undefined}>{amountText(shown)}</span>{shown !== value && <span className="sr-only">{amountText(value)}</span>}</>;
}

/** Shows the words one after the other and stays with the last one. */
export function useWords(words: string[], each: number): string {
  const [at, setAt] = useState(() => (calm() ? words.length - 1 : 0));
  useEffect(() => {
    if (at >= words.length - 1) return;
    const timer = setTimeout(() => setAt(at + 1), each);
    return () => clearTimeout(timer);
  }, [at, words.length, each]);
  return words[at]!;
}

/** The seal that lands on a name right after it was bought. */
export const Stamp = () => <span className="seal stamp" aria-hidden="true"><Mark /></span>;

const UNITS = [[86_400, "d"], [3600, "h"], [60, "m"], [1, "s"]] as const;

/** The time that is left, each second. `duration` says the same in words. */
export function Countdown({ left }: { left: number }) {
  const seconds = Math.max(0, Math.ceil(left / 1000));
  return (
    <div className={seconds < 600 ? "countdown last" : "countdown"} aria-hidden="true">
      {UNITS.map(([size, unit], index) => {
        const before = UNITS[index - 1]?.[0];
        const value = Math.floor((before ? seconds % before : seconds) / size);
        return <span key={unit}><b key={value}>{unit === "d" ? value : String(value).padStart(2, "0")}</b>{unit}</span>;
      })}
    </div>
  );
}
