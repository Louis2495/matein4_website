import { useEffect, useRef, useState } from "react";
import { useApp } from "./context";
import { previewPremoves, premoveOptions, type PremoveHighlight, type PremoveSide } from "./premoves";
export function usePremoves({
  fen,
  side,
  legal,
  enabled = true,
  active = true,
  identity,
  execute,
  chaos = false,
  variant = "chess",
  blocked = [],
  ignoreOccupancy = false,
}: {
  fen: string;
  side: PremoveSide;
  legal: string[];
  enabled?: boolean;
  active?: boolean;
  identity?: string;
  execute: (move: string) => void | Promise<unknown>;
  chaos?: boolean;
  variant?: string;
  blocked?: string[];
  ignoreOccupancy?: boolean;
}) {
  const { appearance, notify } = useApp();
  const [queue, setQueue] = useState<string[]>([]),
    [sent, setSent] = useState<{ fen: string; move: string } | null>(null);
  const generation = useRef(0);
  const last = useRef(""),
    fn = useRef(execute);
  fn.current = execute;
  const allowed = enabled && appearance.premoves && active,
    turn = fen.split(" ")[1];
  useEffect(() => {
    setQueue([]);
    setSent(null);
    last.current = "";
    generation.current++;
    return () => {
      generation.current++;
    };
  }, [identity]);
  useEffect(() => {
    if (!allowed) {
      setQueue([]);
      setSent(null);
    }
  }, [allowed]);
  useEffect(() => {
    if (!allowed || turn !== side || !queue.length || last.current === fen)
      return;
    const wanted = queue[0],
      move = legal.find((m) => m === wanted || m === wanted + "q");
    if (!move) {
      setQueue([]);
      setSent(null);
      return;
    }
    last.current = fen;
    const epoch = generation.current,
      run = fn.current;
    // Dequeue when submitted, not when HTTP responds: a verified opponent reply
    // can arrive first, and the next premove must not be mistaken for this one.
    setQueue((q) => (q[0] === wanted ? q.slice(1) : q));
    setSent({ fen, move });
    Promise.resolve()
      .then(() => {
        if (epoch === generation.current) return run(move);
      })
      .catch((e) => {
        if (epoch !== generation.current) return;
        setQueue([]);
        setSent(null);
        notify((e as Error).message);
      });
  }, [allowed, turn, side, fen, legal, queue]);
  const pending = sent?.fen === fen ? [sent.move, ...queue] : queue,
    highlights = new Map<string, PremoveHighlight>(),
    preview =
      allowed && (pending.length || turn !== side)
        ? previewPremoves(fen, pending, side, variant, highlights)
        : fen;
  return {
    queue,
    setQueue,
    cancelOnRightClick: (latestOnly = false) => {
      if (latestOnly) {
        if (!queue.length) return false;
        setQueue((q) => q.slice(0, -1));
        return true;
      }
      if (!queue.length && sent?.fen !== fen) return false;
      setQueue([]);
      setSent(null);
      return true;
    },
    enqueue: (m: string) => {
      if (!allowed) return;
      setQueue((q) => (q.length < 32 ? [...q, m] : q));
    },
    preview,
    highlights,
    options: premoveOptions(preview, side, chaos, blocked, variant, ignoreOccupancy),
    clear: () => {
      setQueue([]);
      setSent(null);
    },
  };
}
