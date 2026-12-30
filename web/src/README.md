# src

## Purpose

The website: React and TypeScript, plain CSS, no server of its own.

## Contents

- `main.tsx` starts the site; `pages.tsx` lists every page and its address.
- `routes/` has one file per page. `Address.tsx` is what a name shows at its own address.
- `components/` has the shared parts. `parts.tsx` holds the small ones, `Buy.tsx` the
  purchase and renewal, `Auction.tsx` a running auction, `Offers.tsx` offers for a name, `OwnerSettings.tsx` what an owner
  can change, `Tile.tsx` the picture of a name, `Shell.tsx` what surrounds each page,
  `charts.tsx` the charts and `motion.tsx` what moves.
- `lib/` has everything without markup:
  - `address.ts` knows the web address of a name, and which name an address shows.
  - `chain.ts` reads the chain, two questions at a time.
  - `hooks.ts` connects those reads to the pages, and `useSend` sends an action.
  - `steps.ts` turns an action into the transactions the wallet asks for.
  - `send.ts` sends one of them and puts errors into words.
  - `series.ts` turns the statistics into what the charts draw.
  - `text.ts` checks and formats names, amounts, dates and links.
- `styles/base.css` has the design tokens and shared parts, `styles/pages.css` the pages.

## Notes

- Reading and calling the contracts, and the statistics, come from `@xian-tech/client`,
  which the wallets use too. Change them there.
- Every plain word can be a name. Other pages need a hyphen or a slash in their address,
  and built files are under `/_assets`.
- Amounts are whole XIAN as `bigint`, or decimal text. Never turn one into a JavaScript
  number to compare or send it.
- `steps.ts` reads the price or the owner once more right before the wallet opens, and
  stops if it is not what the page showed.
- `pages.test.tsx` opens the real pages with a stand-in node and wallet.
