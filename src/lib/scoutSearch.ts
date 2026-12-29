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

// Let the current position finish across filter changes. A replacement
// scan can join it, while the old scan stops before its next position.
const pending = new Map<string, Promise<Result>>();
const recent = new Map<string, Result>();

export function scoutSearch(signal: AbortSignal) {
  let worker: Worker | undefined;
  let busy = false;
  let closed = false;
  function close() {
    closed = true;
    if (!busy) { worker?.terminate(); worker = undefined; }
  }
  async function evaluate(fen: string, {depth, time, multiPV = 1}: Settings) {
    signal.throwIfAborted();
    const key = JSON.stringify(["stockfish-19-lite-v1",fen,depth,time,multiPV]);
    const cached = recent.get(key);
    if (cached) return cached;
    let task = pending.get(key);
    if (!task) {
      task = (async () => {
        const saved = await read(key);
        if (saved) return saved;
        busy = true;
        try {
          worker ??= new Worker(new URL(base + "engine/stockfish-19-lite-single.js", document.baseURI));
          const result = await search(fen, {worker, depth, time, multiPV});
          const best = result.lines[0];
          if (best?.moves.length && result.best && best.depth > 0) void save(key, result);
          return result;
        } finally {
          busy = false;
          if (closed) close();
        }
      })().then(result => {
        if (result.best && result.lines[0]?.moves.length) {
          recent.set(key, result);
          if (recent.size > 2048) recent.delete(recent.keys().next().value!);
        }
        return result;
      }).finally(() => pending.delete(key));
      pending.set(key, task);
    }
    const result = await task;
    signal.throwIfAborted();
    return result;
  }
  return {evaluate, close};
}
