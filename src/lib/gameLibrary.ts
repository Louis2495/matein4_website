import { useEffect, useRef, useState } from "react";
import { splitLibrary, useBackup } from "./accountBackup";
import { emptyLibrary } from "./store";
import type { Library } from "./types";

import { phoneApp } from "./phone";

// Older app versions used the unscoped browser archive. Keep both stores intact
// so the owner can switch back without merging histories or duplicating ratings.
const legacyKey = "novachess-library-v2";
const choice = "matein4-guest-archive";
function legacySelected() {
  try { return phoneApp && localStorage.getItem(choice) === "legacy"; }
  catch { return false; }
}
export const previousGuest = legacySelected();
const separateGuest = phoneApp && !previousGuest;
const storageKey = separateGuest ? "matein4-guest-library-v1" : legacyKey;
export function hasPreviousGuest() {
  try { return previousGuest || (phoneApp && !!localStorage.getItem(legacyKey)); }
  catch { return false; }
}
export function switchGuest() {
  localStorage.setItem(choice, previousGuest ? "app" : "legacy");
  location.reload();
}
type GameArchive = Pick<Library, "games" | "activeGame">;
let database: Promise<IDBDatabase> | undefined;

function openArchive() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(separateGuest ? "matein4-guest-games" : "novachess-game-library", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("archive");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function updateArchive(update: (archive?: GameArchive) => GameArchive) {
  const db = await openArchive();
  return new Promise<GameArchive>((resolve, reject) => {
    const transaction = db.transaction("archive", "readwrite");
    const store = transaction.objectStore("archive");
    let result: GameArchive;
    const request = store.get("games");
    request.onsuccess = () => {
      const stored = request.result;
      result = update(stored);
      // Loading an existing library must not rewrite every game or require spare quota.
      if (result !== stored) store.put(result, "games");
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(transaction.error);
  });
}

function mergeArchive(stored: GameArchive, previous: GameArchive, current: GameArchive): GameArchive {
  const old = new Map(previous.games.map(game => [game.id, game]));
  const currentIds = new Set(current.games.map(game => game.id));
  const changed = current.games.filter(game => old.get(game.id) !== game);
  const changedIds = new Set(changed.map(game => game.id));
  const untouched = stored.games.filter(game =>
    !changedIds.has(game.id) && (!old.has(game.id) || currentIds.has(game.id)));
  return {
    games: [...changed, ...untouched].sort((a, b) => b.created - a.created),
    activeGame: previous.activeGame === current.activeGame ? stored.activeGame : current.activeGame,
  };
}

function readLegacyLibrary(): Library {
  try {
    const snapshot = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return emptyLibrary;
    return {
      ...emptyLibrary, ...snapshot,
      progress: { ...emptyLibrary.progress, ...snapshot.progress },
      games: Array.isArray(snapshot.games) ? snapshot.games : [],
    };
  } catch {
    return emptyLibrary;
  }
}

export async function readDeviceLibrary() {
  const legacy = readLegacyLibrary();
  const db = await openArchive().catch(()=>null);
  if (!db) return legacy;
  const games = await new Promise<GameArchive | undefined>((resolve,reject) => {
    const req = db.transaction("archive").objectStore("archive").get("games");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  if (!games) return legacy;
  const ids = new Set(games.games.map(g=>g.id));
  return { ...legacy, ...games, games:[...games.games,...legacy.games.filter(g=>!ids.has(g.id))] };
}

export function useGameLibrary() {
  const backup = useBackup();
  const [library, setLibrary] = useState(() => backup ? backup.library(emptyLibrary) : readLegacyLibrary());
  const [ready, setReady] = useState(false);
  const [archiveAvailable, setArchiveAvailable] = useState(true);
  const initial = useRef(library);
  const previous = useRef<GameArchive>(library);
  const pendingWrite = useRef<Promise<unknown>>(Promise.resolve());
  const compactOnly = useRef(false);
  const latest = useRef(library);
  latest.current = library;

  useEffect(() => {
    if (backup) return;
    let active = true;
    const legacy = initial.current;
    void updateArchive(stored => stored ?? { games: legacy.games, activeGame: legacy.activeGame })
      .then(stored => {
        if (!active) return;
        previous.current = stored;
        setLibrary(current => ({
          ...current,
          ...(current.games === legacy.games && current.activeGame === legacy.activeGame
            ? stored : mergeArchive(stored, legacy, current)),
        }));
      })
      .catch(() => { if (active) setArchiveAvailable(false); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (backup) {
      const prev = splitLibrary(initial.current);
      const next = splitLibrary(library);
      for (const key of Object.keys(next) as (keyof typeof next)[]) {
        const a = prev[key], b = next[key];
        if (a === b) continue;
        if (a && b && Object.keys({...a,...b}).every(k => Reflect.get(a,k) === Reflect.get(b,k))) continue;
        backup.put(key,b);
      }
      initial.current = library;
      return;
    }
    if (!ready) return;
    const archive = { games: library.games, activeGame: library.activeGame };
    const baseline = previous.current;
    const changed = baseline.games !== archive.games || baseline.activeGame !== archive.activeGame;
    if (changed) previous.current = archive;

    function writeBrowserCopy(snapshot: Library) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(snapshot));
        return true;
      } catch {
        return false;
      }
    }
    function warn() {
      if (latest.current !== library) return;
      window.dispatchEvent(new CustomEvent("storage-warning", {
        detail: "Browser storage is full or unavailable. Export a backup before leaving.",
      }));
    }
    const fullCopySaved = (!archiveAvailable || !compactOnly.current) && writeBrowserCopy(library);
    if (!archiveAvailable) {
      if (!fullCopySaved) warn();
      return;
    }
    if (changed) {
      // Transactions merge per-game edits so another open tab's games survive.
      pendingWrite.current = updateArchive(stored => stored ? mergeArchive(stored, baseline, archive) : archive);
    }
    void pendingWrite.current.then(() => {
      if (latest.current !== library || fullCopySaved) return;
      compactOnly.current = true;
      if (!writeBrowserCopy({ ...library, ...emptyArchive })) warn();
    }).catch(() => {
      setArchiveAvailable(false);
      if (!fullCopySaved) warn();
    });
  }, [library, ready, archiveAvailable]);

  return [library, setLibrary] as const;
}

const emptyArchive: GameArchive = { games: [], activeGame: null };
