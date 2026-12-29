import { createContext, useContext } from "react";
import { online } from "./online";
import type { Library } from "./types";

type Entry = { revision: number; data: { value: unknown }; pending?: boolean };
type Snapshot = Record<string, Entry>;
export type Version = { section: string; revision: number; date: string };
export const BackupContext = createContext<AccountBackup | null>(null);
export const useBackup = () => useContext(BackupContext);

let database: Promise<IDBDatabase> | undefined;
function open() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("matein4-accounts", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("sections");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

async function cached(owner: string) {
  const db = await open();
  return new Promise<Snapshot>((resolve, reject) => {
    const snapshot: Snapshot = {};
    const tx = db.transaction("sections");
    const cursor = tx
      .objectStore("sections")
      .openCursor(IDBKeyRange.bound([owner], [owner, []]));
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      snapshot[(row.key as string[])[1]] = row.value;
      row.continue();
    };
    tx.oncomplete = () => resolve(snapshot);
    tx.onabort = () => reject(tx.error);
  });
}

async function persist(owner: string, key: string, entry: Entry) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("sections", "readwrite");
    const store = tx.objectStore("sections");
    const request = store.get([owner, key]);
    request.onsuccess = () => {
      const prior: Entry | undefined = request.result;
      if (prior && prior.revision > entry.revision) return;
      if (prior?.pending && !entry.pending && prior.revision === entry.revision)
        return;
      store.put(entry, [owner, key]);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}

export function splitLibrary(library: Library) {
  const {
    games,
    folders,
    repertoire,
    repertoireCategories,
    activeGame,
    analysis,
    profile,
    ...progress
  } = library;
  return {
    games: { games, folders },
    repertoire: { repertoire, repertoireCategories },
    progress,
    personal: { friends: profile.friends, federations: profile.federations },
    activeGame,
    analysis,
  };
}

export class AccountBackup {
  private entries: Snapshot = {};
  private conflicts = new Set<string>();
  private offline = false;
  private deleted = false;
  private diskFailed = false;
  private listeners = new Set<() => void>();
  private timer?: number;
  private saving?: Promise<void>;
  private changed = () => this.listeners.forEach((fn) => fn());
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  status = () => {
    if (this.conflicts.size)
      return "Changes on another device. Choose which copy to keep in Account.";
    if (this.offline)
      return this.diskFailed
        ? "Storage unavailable. Download a backup now."
        : "Cloud unavailable. Changes queued on this device.";
    if (this.pending()) return "Saving to your account…";
    return this.diskFailed
      ? "Cloud connected. Browser storage unavailable."
      : "Synced with your account";
  };
  pending = () => Object.values(this.entries).some((entry) => entry.pending);
  conflictKeys = () => Array.from(this.conflicts);
  export = () => JSON.stringify(this.entries);
  constructor(readonly owner: string) {}

  async load() {
    const local = await cached(this.owner).catch(() => {
      this.diskFailed = true;
      return {} as Snapshot;
    });
    this.entries = local;
    try {
      const { data, error } = await online!
        .rpc("read_account_backups", { p_owner: this.owner })
        .abortSignal(AbortSignal.timeout(8000));
      if (error || !data || typeof data !== "object" || Array.isArray(data))
        throw Error();
      for (const [key, remote] of Object.entries(data as Snapshot)) {
        const copy = local[key];
        // Replay pending changes with their original revision. The server can
        // recognize an already committed write whose response never arrived.
        if (copy?.pending) continue;
        if (!copy || remote.revision > copy.revision) {
          this.entries[key] = remote;
          this.cache(key);
        }
      }
    } catch {
      this.offline = true;
    }
    return this;
  }

  read<T>(key: string, initial: T): T {
    const value = this.entries[key]?.data.value;
    if (value === undefined) return initial;
    if (
      value &&
      initial &&
      typeof initial === "object" &&
      !Array.isArray(initial)
    )
      return { ...initial, ...(value as T) };
    return value as T;
  }

  library(initial: Library): Library {
    const parts = splitLibrary(initial);
    const saved = this.read("progress", parts.progress);
    return {
      ...initial,
      ...this.read("games", parts.games),
      ...this.read("repertoire", parts.repertoire),
      ...saved,
      progress: { ...initial.progress, ...saved.progress },
      analysis: this.read("analysis", initial.analysis),
      activeGame: this.read("activeGame", initial.activeGame),
      profile: { ...initial.profile, ...this.read("personal", parts.personal) },
    };
  }

  async erase() {
    this.deleted = true;
    window.clearTimeout(this.timer);
    const db = await open();
    const tx = db.transaction("sections", "readwrite");
    tx.objectStore("sections").delete(
      IDBKeyRange.bound([this.owner], [this.owner, []]),
    );
    return new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  }
  private cache(key: string) {
    if (this.deleted) return;
    void persist(this.owner, key, this.entries[key]).catch(() => {
      this.diskFailed = true;
      this.changed();
    });
  }

  put(key: string, value: unknown) {
    if (this.deleted) return;
    const current = this.entries[key];
    if (current?.data.value === value) return;
    this.entries[key] = {
      data: { value },
      revision: current?.revision ?? 0,
      pending: true,
    };
    this.cache(key);
    this.changed();
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(this.flush, 600);
  }

  private async send(key: string, entry: Entry) {
    const { data, error } = await online!
      .rpc("save_account_backup", {
        p_owner: this.owner,
        p_section: key,
        p_revision: entry.revision,
        p_data: entry.data,
      })
      .abortSignal(AbortSignal.timeout(15000));
    if (error || !Number.isInteger(data)) throw Error();
    if (!data) {
      this.conflicts.add(key);
      window.dispatchEvent(
        new CustomEvent("storage-warning", {
          detail:
            "Another device has changed this backup. Choose which copy to keep in Account.",
        }),
      );
      return;
    }
    const latest = this.entries[key];
    this.entries[key] = {
      ...latest,
      revision: data,
      pending: latest !== entry,
    };
    this.cache(key);
  }

  flush = (): Promise<void> => {
    if (this.saving) return this.saving;
    this.saving = this.drain().finally(() => {
      this.saving = undefined;
      this.changed();
    });
    return this.saving;
  };
  private async drain() {
    try {
      while (!this.deleted) {
        const batch = Object.entries(this.entries).filter(
          ([k, v]) => v.pending && !this.conflicts.has(k),
        );
        if (!batch.length) return;
        const results = await Promise.allSettled(
          batch.map(([k, v]) => this.send(k, v)),
        );
        if (results.some((r) => r.status === "rejected")) throw Error();
        this.offline = false;
      }
    } catch {
      this.offline = true;
    }
  }
  async history(): Promise<Version[]> {
    const { data, error } = await online!.rpc("read_account_backups", {
      p_owner: this.owner,
      p_history: true,
    });
    if (error || !Array.isArray(data))
      throw Error("Could not load backup history.");
    return data;
  }
  async restore(version: Version, keepDevice = false) {
    await this.flush();
    const key = version.section;
    const current = this.entries[key];
    if (!current) throw Error("Reload to see this backup.");
    const conflict = this.conflicts.has(key);
    if (this.pending() && !conflict)
      throw Error("Finish syncing before restoring.");
    const { data, error } = await online!.rpc("save_account_backup", {
      p_owner: this.owner,
      p_section: key,
      p_revision: conflict ? version.revision : current.revision,
      p_data: current.data,
      p_restore: keepDevice ? null : version.revision,
    });
    if (error || !data)
      throw Error("Backup changed or unavailable. Refresh and try again.");
    const { data: latest, error: readError } = await online!.rpc(
      "read_account_backups",
      { p_owner: this.owner },
    );
    if (readError || !latest?.[key])
      throw Error("Cloud restore saved. Reload when connected.");
    await persist(this.owner, key, latest[key]);
    location.reload();
  }
}
