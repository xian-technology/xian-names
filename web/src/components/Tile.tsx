import { useViewTransitionState } from "react-router-dom";

interface TileProps {
  name: string;
  image?: string | null;
  /** Glides between a list and the page of the name. Only for a tile that is on its page once. */
  glides?: boolean;
}

/** The picture of a name, or a pattern that is always the same for that name. */
export function Tile({ name, image = null, glides = false }: TileProps) {
  const moving = useViewTransitionState(`/${name}`) && glides;
  return <span className="tile" style={moving ? { viewTransitionName: "name-tile" } : undefined}>{image ? <img src={image} alt="" /> : <Pattern name={name} />}</span>;
}

/** Five by five cells, mirrored like an ink blot. */
function Pattern({ name }: { name: string }) {
  let state = 7;
  for (const letter of name) state = (state * 31 + letter.charCodeAt(0)) >>> 0;
  const cells: string[] = [];
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      state = (Math.imul(state, 1103515245) + 12345) >>> 0;
      if ((state >>> 16) & 1) for (const column of new Set([x, 4 - x])) cells.push(`M${column} ${y}h1.02v1.02h-1.02z`);
    }
  }
  return <svg viewBox="0 0 5 5" fill="currentColor" aria-hidden="true"><path d={cells.join("")} /></svg>;
}
