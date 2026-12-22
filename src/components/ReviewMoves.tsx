import { Chess } from "chess.js";
import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Ellipsis, GitBranch } from "lucide-react";
import type { ReviewRow, SavedGame } from "../lib/types";
import { useControl } from "../lib/controls";
import { MoveBadge } from "./ReviewSymbols";
import { Card } from "./UI";

type Alternate = {
  parent?: Alternate;
  root: number;
  uci: string;
  san: string;
  fen: string;
  prefix: string;
};

function contains(node: Alternate | undefined, ancestor: Alternate) {
  for (let n = node; n; n = n.parent) if (n === ancestor) return true;
  return false;
}

// The cursor always indexes the recorded game. Temporary moves form a tree
// rooted at that ply, separate from the saved positions and review scores.
export function useReviewMoves(game: SavedGame) {
  const [cursor, setCursor] = useState(0);
  const [nodes, setNodes] = useState<Alternate[]>([]);
  const [active, setActive] = useState<Alternate>();
  const [future, setFuture] = useState<Alternate[]>([]);
  const [playing, setPlaying] = useState(false);
  const touched = useRef(false);
  const fen = active?.fen ?? game.positions[cursor] ?? game.initial;
  const next = future[0] ?? (active && nodes.find(n => n.parent === active));
  const atEnd = !next && (!!active || cursor === game.moves.length);

  function select(index: number, node?: Alternate) {
    touched.current = true;
    setPlaying(false);
    setFuture([]);
    setActive(node);
    setCursor(index);
  }
  function previous() {
    if (!active) return select(Math.max(0, cursor - 1));
    setPlaying(false);
    setFuture([active, ...future]);
    setActive(active.parent);
  }
  function advance() {
    if (next) {
      setActive(next);
      setFuture(future.slice(1));
    } else if (!atEnd) setCursor(cursor + 1);
  }
  function forward() {
    touched.current = true;
    setPlaying(false);
    advance();
  }
  function replay() {
    touched.current = true;
    if (atEnd) select(0);
    setPlaying(!playing);
  }
  useEffect(() => {
    if (!playing) return;
    if (atEnd) return setPlaying(false);
    const timer = setTimeout(advance, 650);
    return () => clearTimeout(timer);
  }, [playing, cursor, next, atEnd]);
  useControl("previous", previous);
  useControl("next", forward);
  useControl("first", () => select(0));
  useControl("last", () => select(game.moves.length));
  useControl("autoplay", replay);

  function play(from: string, to: string, promotion?: string) {
    const board = new Chess(fen);
    const prefix = fen.split(" ")[5] + (board.turn() === "w" ? "." : "…");
    const move = board.move({from, to, promotion: promotion || "q"});
    const uci = move.from + move.to + (move.promotion || "");
    if (!active && game.moves[cursor] === uci) return select(cursor + 1);
    const existing = nodes.find(n => n.root === cursor && n.parent === active && n.uci === uci);
    const node = existing ?? {parent: active, root: cursor, uci, san: move.san, fen: board.fen(), prefix};
    if (!existing) setNodes([...nodes, node]);
    select(cursor, node);
  }
  function remove(node?: Alternate) {
    setNodes(node ? nodes.filter(n => !contains(n, node)) : []);
    if (!node || contains(active, node)) select(cursor, node?.parent);
    else setFuture(future.filter(n => !contains(n, node)));
  }
  function finishReview() {
    if (!touched.current && game.moves.length) setCursor(1);
  }
  return {cursor, active, nodes, fen, playing, atEnd, previous, forward, replay, select, play, remove, finishReview};
}

export function ReviewNotation({game, rows, moves}: {
  game: SavedGame; rows: ReviewRow[]; moves: ReturnType<typeof useReviewMoves>;
}) {
  const {cursor, active, nodes, select, remove} = moves;
  const [menu, setMenu] = useState<{node: Alternate; x: number; y: number}>();
  const table = useRef<HTMLTableElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const current = table.current?.querySelector(".current");
    const panel = table.current?.parentElement;
    if (!current || !panel) return;
    const box = current.getBoundingClientRect(), bounds = panel.getBoundingClientRect();
    if (box.bottom > bounds.bottom || box.top < bounds.top + 44)
      panel.scrollTop += box.top - bounds.top - panel.clientHeight / 2;
  }, [cursor, active]);
  useEffect(() => {
    if (!menu) return;
    popup.current?.querySelector("button")?.focus({preventScroll:true});
    function close() { setMenu(undefined); }
    function outside(e: PointerEvent) { if (!popup.current?.contains(e.target as Node)) close(); }
    function escape(e: KeyboardEvent) { if (e.key === "Escape") close(); }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("resize", close);
    };
  }, [menu]);
  function options(node: Alternate, target: HTMLElement) {
    const rect = target.getBoundingClientRect();
    setMenu({node, x:Math.max(4,Math.min(innerWidth-196,rect.left)), y:Math.max(4,Math.min(innerHeight-112,rect.bottom))});
  }
  const children = new Map<Alternate | number, Alternate[]>();
  for (const node of nodes) {
    const key = node.parent ?? node.root;
    if (!children.has(key)) children.set(key, []);
    children.get(key)!.push(node);
  }
  function branches(parent: Alternate | number, level = 0): React.ReactNode {
    const siblings = children.get(parent);
    return siblings?.map(node => {
      const indent = Math.min(3, level + (node.parent && siblings.length > 1 ? 1 : 0));
      return <Fragment key={node.uci}>
        <div className="review-alternate" style={{marginLeft:indent*10}}
          onContextMenu={e => {e.preventDefault(); options(node, e.currentTarget);}}>
          <button className={node === active ? "current" : ""} onClick={() => select(node.root, node)}>
            {(!node.parent || siblings.length > 1) && <GitBranch size={13}/>}
            <span>{node.prefix}</span><span>{node.san}</span>
          </button>
          <button aria-label={`Options for ${node.san}`} onClick={e => options(node,e.currentTarget)}><Ellipsis size={16}/></button>
        </div>
        {branches(node, indent)}
      </Fragment>;
    });
  }
  const blackStart = game.initial.split(" ")[1] === "b" ? 1 : 0;
  const first = Number(game.initial.split(" ")[5] || 1);
  return <Card className="review-notation-card" aria-label="Moves">
    {!!nodes.length && <button className="clear-review" onClick={() => remove()}>Clear eval</button>}
    <table ref={table} className="review-notation">
      <thead><tr><th>#</th><th>White</th><th>Black</th></tr></thead>
      <tbody>{Array.from({length:Math.max(1, Math.ceil((game.moves.length+blackStart)/2))}, (_,i) => {
        const start = i*2-blackStart;
        const roots = i === 0 && !blackStart ? [0,1,2] : [start+1,start+2];
        return <Fragment key={i}>
          <tr><td>{first+i}</td>{[start,start+1].map(index => {
            const row = rows.find(r => r.ply === index);
            return <td key={index}>{index>=0 && index<game.moves.length &&
              <button className={!active && cursor===index+1?"current":""} onClick={() => select(index+1)}>
                {row && <MoveBadge label={row.label}/>}<span>{game.notation[index]}</span>
              </button>}</td>;
          })}</tr>
          {roots.map(root => children.has(root) &&
            <tr key={root}><td aria-hidden="true" /><td colSpan={2}>{branches(root)}</td></tr>)}
        </Fragment>;
      })}</tbody>
    </table>
    {menu && createPortal(<div className="review-menu" ref={popup} role="group" aria-label="Alternate move options"
      style={{left:menu.x,top:menu.y}}>
      <button onClick={() => {remove(menu.node);setMenu(undefined);}}>Delete move</button>
      <button onClick={() => {remove();setMenu(undefined);}}>Clear all alternates</button>
    </div>, document.body)}
  </Card>;
}
