import { useEffect, useRef, useState } from "react";
import { Chess } from "chess.js";
import { useBackup } from "./accountBackup";
import { search } from "./engine";
import { classifyMove, reviewLabel } from "./gameReview";
import { savedImport, saveImport } from "./importProgress";
import { base, uid } from "./store";
import { standardGames, type Drill } from "./workshop";
import type { Candidate, Source } from "./workshopGames";
import type { Library, SavedGame } from "./types";

type Assessment = { best: string; label: string } | null;
type Update = {
  totals: Record<Source, number>;
  errors: string[];
  deviations: Drill[];
  size: number;
  checked: number;
  mistakes: Drill[];
  failed?: boolean;
};
const initial: Update = {
  totals: { "Chess.com": 0, Lichess: 0 },
  errors: [],
  deviations: [],
  size: -1,
  checked: 0,
  mistakes: [],
};

// Only position assessments are cached, never usernames or raw game records.
function cache() {
  return new Promise<IDBDatabase | undefined>((resolve) => {
    const req = indexedDB.open("matein4-workshop", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("scores");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(undefined);
    req.onblocked = () => resolve(undefined);
  }).catch(() => undefined);
}
async function assess(
  candidate: Candidate,
  worker: Worker,
  signal: AbortSignal,
): Promise<Assessment> {
  const { fen, move, played } = candidate;
  const board = new Chess(fen);
  const sign = board.turn() === "w" ? 1 : -1;
  board.move(move);
  if (board.isCheckmate()) return null;
  const options = { worker, signal, time: 130, depth: 11 };
  let before = await search(fen, options);
  let a = before.lines[0];
  if (before.best === move || !a || !before.best) return null;
  let b = board.isDraw()
    ? { score: 0 }
    : (await search(board.fen(), options)).lines[0];
  if (!b) return null;
  // Verify candidates on both sides of the move before assigning a drill.
  if (sign * (a.score - b.score) < 80) return null;
  const verify = { worker, signal, time: 750, depth: 18 };
  before = await search(fen, verify);
  a = before.lines[0];
  if (!a || a.moves[0] === move) return null;
  if (!board.isDraw()) b = (await search(board.fen(), verify)).lines[0];
  if (!b) return null;
  const loss = sign * (a.score - b.score);
  const label = reviewLabel(fen, played, classifyMove(false, loss, false));
  if (label !== "Mistake" && label !== "Blunder") return null;
  return { best: a.moves[0], label };
}

export function useWorkshopGames(
  records: SavedGame[],
  library: Library,
  since: number,
  days: number,
  reviewed: Drill[],
  visible: boolean,
) {
  const owner = useBackup()?.owner ?? "guest";
  const { workshopAccounts: accounts, repertoire } = library;
  const [state, update] = useState({ ...initial, since });
  const [run, reload] = useState(0);
  const refresh = useRef<((age: number) => void) | null>(null);
  const lastCheck = useRef(0);
  const active = useRef(visible);
  const [completed, setCompleted] = useState<typeof state>();
  useEffect(() => {
    active.current = visible;
    if (!visible) return;
    const onReturn = () => refresh.current?.(60_000);
    onReturn();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    const timer = window.setInterval(() => refresh.current?.(300_000), 30_000);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [visible]);
  useEffect(() => {
    update({ ...initial, since });
    const known = new Map(
      reviewed.map((d) => [d.key, { best: d.answers[0], label: d.label }]),
    );
    const local = standardGames(records)
      .filter((g) => g.review?.length !== g.moves.length)
      .map(({ id, created, human, initial, moves, review }) => ({
        id,
        created,
        human,
        initial,
        moves,
        reviewed: review?.map((r) => r.ply) ?? [],
      }));
    const linked = accounts?.chesscom || accounts?.lichess;
    if (!local.length && !linked) {
      saveImport("workshop",owner);
      update({ ...initial, since, size: 0 });
      return;
    }
    const previous = savedImport("workshop",owner);
    const inputs = JSON.stringify([accounts?.chesscom, accounts?.lichess]);
    const job = previous?.accounts === inputs && previous.since === since
      ? {...previous, active:true}
      : {id:uid(), accounts:inputs, days, since, started:Date.now(), active:true};
    saveImport("workshop",owner,job);
    const ctrl = new AbortController();
    const loader = new Worker(
      new URL("./workshop.worker.ts", import.meta.url),
      { type: "module" },
    );
    const database = cache();
    let worker: Worker | undefined;
    const found = new Map<string, Drill>();
    let preview = Promise.resolve();
    let imported = false;
    let checked = 0;
    let polling = false;
    function stop() {
      refresh.current = null;
      ctrl.abort();
      worker?.terminate();
      loader.terminate();
      void database.then((db) => db?.close());
    }
    function finish(failed = false) {
      if (ctrl.signal.aborted) return;
      saveImport("workshop",owner,{...job, active:false});
      if (failed || !linked) return stop();
      worker?.terminate();
      void database.then(db => db?.close());
      refresh.current = (age) => {
        if (document.hidden || polling || ctrl.signal.aborted ||
            Date.now() - Math.max(lastCheck.current, job.started) < age) return;
        lastCheck.current = Date.now();
        polling = true;
        if (!savedImport("workshop", owner)) reload(n => n + 1);
        else loader.postMessage("refresh");
      };
      if (active.current) refresh.current(previous && !previous.active ? 60_000 : 300_000);
    }
    function fail() {
      if (ctrl.signal.aborted) return;
      update((s) => ({ ...s, failed: true }));
      finish(true);
    }
    async function scan(batch: Candidate[], early = false) {
      const db = await database;
      if (ctrl.signal.aborted) return;
      const keys = batch.map((c) => [owner, "verified-v2", c.key]);
      const store = db?.transaction("scores").objectStore("scores");
      const saved: (Assessment | undefined)[] = await Promise.all(
        keys.map(
          (key) =>
            new Promise<Assessment | undefined>((resolve) => {
              if (!store) return resolve(undefined);
              const req = store.get(key);
              req.onsuccess = () => resolve(req.result);
              req.onerror = () => resolve(undefined);
            }),
        ),
      );
      for (const [i, c] of batch.entries()) {
        if (ctrl.signal.aborted || (early && imported)) return;
        let result = known.get(c.key) ?? saved[i];
        if (result === undefined) {
          worker ??= new Worker(
            new URL(
              base + "engine/stockfish-19-lite-single.js",
              document.baseURI,
            ),
          );
          result = await assess(c, worker, ctrl.signal);
          if (ctrl.signal.aborted) return;
          try {
            db
              ?.transaction("scores", "readwrite")
              .objectStore("scores")
              .put(result, keys[i]);
          } catch {
            /* Device cache unavailable. */
          }
        }
        if (result)
          found.set(c.key, {
            ...c,
            label: result.label,
            answers: [result.best],
            topic: "Workshop analysis",
          });
        if (!early) checked++;
        if (
          (result && saved[i] === undefined) ||
          (!early && checked % 25 === 0) ||
          i === batch.length - 1
        ) {
          const snapshot = { checked, mistakes: [...found.values()] };
          update((s) => ({ ...s, ...snapshot }));
        }
      }
      if (early) return;
      if (batch.length === 128) loader.postMessage("next");
      else finish();
    }
    loader.onerror = fail;
    loader.onmessage = ({ data }) => {
      if (ctrl.signal.aborted) return;
      if (data.failed) return fail();
      if (data.refreshed) {
        polling = false;
        if (data.changed) reload(n => n + 1);
        else update(s => ({...s, errors: [...s.errors.filter(e => !e.endsWith("Update failed.")), ...data.errors]}));
        return;
      }
      if (data.preview) {
        preview = scan(data.preview, true).catch(fail);
        return;
      }
      if (data.batch) {
        void scan(data.batch).catch(fail);
        return;
      }
      update((s) => ({ ...s, ...data }));
      if (data.size !== undefined) {
        imported = true;
        void preview.then(() => {
          if (!ctrl.signal.aborted) loader.postMessage("next");
        });
      }
    };
    loader.postMessage({
      job:job.id,
      started: job.started,
      accounts: accounts ?? {},
      local,
      repertoire,
      since,
      reviewedKeys: new Set(known.keys()),
    });
    return stop;
  }, [accounts, owner, records, repertoire, run, since, days, reviewed]);
  // Keep the active drill mounted while newer results are being checked.
  const ready = state.size >= 0 && state.checked >= state.size;
  useEffect(() => {
    if (ready) setCompleted(state);
  }, [ready, state]);
  const previous = !ready && completed?.since === since ? completed : undefined;
  return {
    ...(state.since === since ? state : initial),
    ...(previous && { mistakes: previous.mistakes, deviations: previous.deviations }),
    retry: () => reload((n) => n + 1),
  };
}
