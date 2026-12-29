// A tab owns its resume pointers. The larger batches live in IndexedDB, including
// when written by the Workshop worker, and are never part of account backups.
type Job = {
  research: { site: string; username: string; startDate: string; side: string };
  workshop: { accounts: string; days: number; since: number };
};
type Page = keyof Job;
type Import<K extends Page> = Job[K] & { id: string; started: number; active: boolean };
const lifetime = 86400000;
function pointer(page: Page, owner: string) {
  return "matein4-import:" + owner + ":" + page;
}
export function savedImport<K extends Page>(page: K, owner: string): Import<K> | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(pointer(page, owner)) ?? "null");
    if (value?.id && Date.now() - value.started < lifetime) return value;
  } catch { /* Storage may be disabled. */ }
}
export function saveImport<K extends Page>(page: K, owner: string, job?: Import<K>) {
  try {
    const key = pointer(page, owner);
    if (job) sessionStorage.setItem(key, JSON.stringify(job));
    else sessionStorage.removeItem(key);
  } catch { /* Continue without refresh support. */ }
}

let database: Promise<IDBDatabase | null> | undefined;
function open() {
  return database ??= new Promise<IDBDatabase | null>(resolve => {
    const req = indexedDB.open("matein4-import-batches", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("parts").createIndex("time","time");
    req.onerror = req.onblocked = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      resolve(db);
      const expired = db.transaction("parts","readwrite").objectStore("parts")
        .index("time").openCursor(IDBKeyRange.upperBound(Date.now() - lifetime));
      expired.onsuccess = () => {
        const cursor = expired.result;
        if (cursor) { cursor.delete(); cursor.continue(); }
      };
    };
  }).catch(() => null);
}
export async function readPart<T>(id: string, part: string, maxAge = Infinity): Promise<T | undefined> {
  try {
    const db = await open();
    if (!db) return;
    return await new Promise<T | undefined>(resolve => {
      const req = db.transaction("parts").objectStore("parts").get([id, part]);
      req.onsuccess = () => {
        const row = req.result;
        const age = row && Date.now() - row.time;
        resolve(row && age >= 0 && age < maxAge ? row.data : undefined);
      };
      req.onerror = () => resolve(undefined);
    });
  } catch { return; }
}
export async function writePart(id: string, part: string, data: unknown) {
  try {
    const db = await open();
    if (!db) return;
    await new Promise<void>(resolve => {
      const tx = db.transaction("parts","readwrite");
      tx.oncomplete = tx.onabort = () => resolve();
      tx.objectStore("parts").put({time: Date.now(), data}, [id, part]);
    });
  } catch { /* A quota error must not interrupt a live import. */ }
}

// Lichess exports newest first. Commit the cursor and parsed records together,
// then overlap the last timestamp on resume so tied games are not lost.
type Row = { id?: string; createdAt?: number };
type Batch<T> = { games: T[]; until?: number; boundary: string[]; done: boolean };
export async function streamLichess<R extends Row,T>(
  id: string, fetchPage: (until?: number) => Promise<Response>,
  consume: (rows: R[]) => Promise<T[]>, restore: (games: T[]) => void,
  signal?: AbortSignal,
) {
  let page = 0;
  let batch: Batch<T> = {games:[], boundary:[], done:false};
  const key = () => "lichess:" + page;
  while (true) {
    const saved = await readPart<Batch<T>>(id, key());
    signal?.throwIfAborted();
    if (!saved || (!saved.done && !saved.until)) break;
    restore(saved.games.slice());
    if (saved.done) return;
    batch = saved;
    if (batch.games.length < 100) break;
    page++;
    batch = {...batch, games:[]};
  }
  const resumedAt = batch.until;
  const response = await fetchPage(resumedAt);
  if (!response.body) throw Error("Game stream unavailable.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  while (true) {
    const {value, done} = await reader.read();
    pending += value ?? "";
    const lines = pending.split("\n");
    pending = done ? "" : lines.pop()!;
    const rows: R[] = [];
    for (const line of lines) {
      if (!line.trim()) continue;
      const row: R = JSON.parse(line);
      if (row.createdAt && row.id) {
        if (resumedAt && row.createdAt > resumedAt) continue;
        if (row.createdAt !== batch.until) batch.boundary = [];
        if (batch.boundary.includes(row.id)) continue;
        batch.until = row.createdAt;
        batch.boundary.push(row.id);
      }
      rows.push(row);
    }
    if (!rows.length && !done) continue;
    batch.games.push(...await consume(rows));
    signal?.throwIfAborted();
    batch.done = done;
    await writePart(id, key(), batch);
    if (done) return;
    if (batch.games.length >= 100) {
      page++;
      batch = {...batch, games:[]};
    }
  }
}
