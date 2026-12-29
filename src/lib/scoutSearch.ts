import { search } from "./engine";
import { base } from "./store";

type Result = Awaited<ReturnType<typeof search>>;
type Settings = { depth: number; time: number; multiPV?: number };
let database: Promise<IDBDatabase | null> | undefined;

// Only store engine output, never player names, game results or frequencies.
function open() {
  return database ??= new Promise<IDBDatabase | null>(resolve => {
    const request = indexedDB.open("matein4-scout-search", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("positions").createIndex("saved", "saved");
    request.onblocked = request.onerror = () => resolve(null);
    request.onsuccess = () => resolve(request.result);
  }).catch(() => null);
}

async function read(key: string): Promise<Result | undefined> {
  const db = await open();
  if (!db) return;
  return new Promise<Result | undefined>(resolve => {
    const request = db.transaction("positions").objectStore("positions").get(key);
    request.onsuccess = () => {
      const entry = request.result;
      resolve(entry && Date.now() < entry.expires ? entry.result : undefined);
    };
    request.onerror = () => resolve(undefined);
  }).catch(() => undefined);
}

async function save(key: string, result: Result) {
  const db = await open();
  if (!db) return;
  try {
    const store = db.transaction("positions","readwrite").objectStore("positions");
    const saved = Date.now();
    // Short timed searches on slower devices may finish below depth ten.
    // Reuse those within a day, then give the position another look.
    const best = result.lines[0];
    const days = best.mate || best.depth >= 10 ? 30 : 1;
    store.put({saved, expires: saved + days * 86400000, result}, key);
    const count = store.count();
    count.onsuccess = () => {
      if (count.result <= 8192) return;
      let remaining = 512;
      const oldest = store.index("saved").openKeyCursor();
      oldest.onsuccess = () => {
        const cursor = oldest.result;
        if (!cursor) return;
        store.delete(cursor.primaryKey);
        if (--remaining) cursor.continue();
      };
    };
  } catch { /* Offline storage is optional. */ }
}

// Searches in one scan are sequential. Start Stockfish only on the first miss.
export function scoutSearch(signal: AbortSignal) {
  let worker: Worker | undefined;
  function close() { worker?.terminate(); worker = undefined; }
  async function evaluate(fen: string, {depth, time, multiPV = 1}: Settings) {
    signal.throwIfAborted();
    const key = JSON.stringify(["stockfish-19-lite-v1",fen,depth,time,multiPV]);
    const saved = await read(key);
    signal.throwIfAborted();
    if (saved) return saved;
    worker ??= new Worker(new URL(base + "engine/stockfish-19-lite-single.js", document.baseURI));
    const result = await search(fen, {worker, signal, depth, time, multiPV});
    signal.throwIfAborted();
    const best = result.lines[0];
    if (best?.moves.length && result.best && best.depth > 0)
      void save(key, result);
    return result;
  }
  return {evaluate, close};
}
