import { useEffect, useRef } from "react";
import { useApp } from "./context";
import { loadData } from "./store";
import { createReviewSession, withRepertoire } from "./reviewSession";
import { repertoireIndex } from "./workshop";
import { restoreReviewHistory, type ReviewBook } from "./gameReview";
import type { ReviewRow, SavedGame } from "./types";

// Keep grades out of live game state, local storage and account sync. Only the
// finished game receives them. A move arriving during a search extends the
// queue without restarting Stockfish.
export function useReviewWarmup(game: SavedGame | null | undefined, online = false) {
  const { library, setLibrary } = useApp();
  const repertoire = useRef(library.repertoire);
  repertoire.current = library.repertoire;
  const update = useRef<((next: SavedGame) => void) | undefined>(undefined);
  const complete = game && game.result !== "*" && game.review?.length === game.moves.length;
  const id = game && !complete && ["chess", "blind", "blindtext"].includes(game.variant) && !game.special
    ? game.id : undefined;

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    const session = createReviewSession(signal, true);
    const book = loadData<ReviewBook>("review-book").catch(() => null);
    let latest: SavedGame;
    let running = false;
    const prepared: ReviewRow[] = [];
    let index: ReturnType<typeof repertoireIndex> | undefined;
    const rows: ReviewRow[] = [];

    function publish() {
      const finished = latest;
      if (signal.aborted || finished.result === "*" || rows.length <= prepared.length) return;
      const choices = index ??= repertoireIndex(repertoire.current);
      for (let i = prepared.length; i < rows.length; i++)
        prepared.push(withRepertoire(rows[i], finished, choices));
      const review = prepared.slice();
      setLibrary(current => {
        function attach(saved: SavedGame) {
          if (saved.id !== id || saved.result === "*" || (saved.review?.length ?? 0) >= review.length ||
              saved.initial !== finished.initial || saved.moves.length !== finished.moves.length ||
              !saved.moves.every((move, i) => move === finished.moves[i])) return saved;
          return { ...saved, review };
        }
        const games = current.games.map(attach);
        const activeGame = current.activeGame && attach(current.activeGame);
        if (activeGame === current.activeGame && games.every((g,i) => g === current.games[i])) return current;
        return { ...current, games, activeGame };
      });
    }

    function waitForComputer() {
      return !online && navigator.hardwareConcurrency <= 2 && latest.result === "*" &&
        latest.positions.at(-1)?.split(" ")[1] !== latest.human;
    }

    async function drain() {
      if (running || waitForComputer()) return;
      running = true;
      try {
        // Online, never ask Stockfish to solve the current playable position.
        if (!online && !latest.moves.length && latest.result === "*")
          await session.evaluate(latest.initial);
        const openings = await book;
        while (!signal.aborted && !waitForComputer()) {
          const snapshot = latest;
          const limit = snapshot.moves.length - (online && snapshot.result === "*" ? 1 : 0);
          const ply = rows.length;
          if (ply >= limit || !snapshot.positions[ply + 1]) break;
          const row = await session.grade(snapshot, ply, openings);
          // A takeback may have replaced the line while the worker was busy.
          if (rows.length !== ply || latest.moves[ply] !== snapshot.moves[ply] ||
              latest.positions[ply + 1] !== snapshot.positions[ply + 1]) continue;
          rows.push(row);
          publish();
        }
      } catch {
        // Game Review resumes at the first missing grade if background work fails.
        controller.abort();
      } finally {
        running = false;
        if (signal.aborted || latest.result !== "*") session.close();
      }
    }

    update.current = incoming => {
      if (signal.aborted) return;
      const next = restoreReviewHistory(incoming, latest);
      if (next.positions.length !== next.moves.length + 1) return;
      const changed = rows.findIndex(({ply}) => latest.moves[ply] !== next.moves[ply] ||
        latest.positions[ply + 1] !== next.positions[ply + 1]);
      if (changed >= 0) {
        rows.length = changed;
        prepared.length = Math.min(prepared.length, changed);
      }
      latest = next;
      publish();
      void drain();
    };
    return () => {
      update.current = undefined;
      controller.abort();
      session.close();
    };
  }, [id, online, setLibrary]);

  useEffect(() => {
    if (game && id) update.current?.(game);
  }, [id, online, game?.moves, game?.positions, game?.result]);
}
