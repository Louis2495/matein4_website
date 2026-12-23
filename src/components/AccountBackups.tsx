import { useEffect, useState, useSyncExternalStore } from "react";
import { Cloud } from "lucide-react";
import { useBackup, type Version } from "../lib/accountBackup";
import { useApp } from "../lib/context";
import { readDeviceLibrary } from "../lib/gameLibrary";
import { defaults, download } from "../lib/store";
import type { Library } from "../lib/types";
import { Button } from "./UI";

function combine<T extends { id: string }>(current: T[], older: T[]) {
  const seen = new Set(current.map((item) => item.id));
  return [...current, ...older.filter((item) => !seen.has(item.id))];
}
const union = (a: string[] = [], b: string[] = []) => [
  ...new Set([...a, ...b]),
];

function recover(current: Library, device: Library): Library {
  const a = current.repertoireCategories,
    b = device.repertoireCategories;
  const p = current.progress,
    q = device.progress;
  return {
    ...current,
    games: combine(current.games, device.games),
    folders: union(current.folders, device.folders),
    repertoire: combine(current.repertoire, device.repertoire),
    repertoireCategories: {
      names: { ...b?.names, ...a?.names },
      locations: { ...b?.locations, ...a?.locations },
      folders: combine(a?.folders ?? [], b?.folders ?? []),
      added: union(a?.added, b?.added),
      order: union(a?.order, b?.order),
      lineOrder: { ...b?.lineOrder, ...a?.lineOrder },
    },
    activeGame: current.activeGame ?? device.activeGame,
    analysis: current.analysis ?? device.analysis,
    lastPlayedVariant: current.lastPlayedVariant ?? device.lastPlayedVariant,
    localRating: current.localRatedGames
      ? current.localRating
      : device.localRating,
    localRatedGames: current.localRatedGames || device.localRatedGames,
    profile: {
      ...current.profile,
      friends: combine(current.profile.friends, device.profile.friends ?? []),
      federations: {
        ...device.profile.federations,
        ...current.profile.federations,
      },
    },
    progress: {
      ...(p.attempts >= q.attempts ? p : q),
      completed: union(p.completed, q.completed),
      learned: union(p.learned, q.learned),
      endgames: union(p.endgames, q.endgames),
      mastered: union(p.mastered, q.mastered),
      famous: union(p.famous, q.famous),
      daily: { ...q.daily, ...p.daily },
      solved: Math.max(p.solved, q.solved),
      triviaCorrect: Math.max(p.triviaCorrect ?? 0, q.triviaCorrect ?? 0),
      triviaBest: Math.max(p.triviaBest ?? 0, q.triviaBest ?? 0),
      evalBest: Math.max(p.evalBest ?? 0, q.evalBest ?? 0),
      evalPerfect: Math.max(p.evalPerfect ?? 0, q.evalPerfect ?? 0),
    },
  };
}

const labels: Record<string, string> = {
  repertoire: "Repertoire",
  games: "Games and studies",
  personal: "Friends and federations",
  activeGame: "Current game",
  analysis: "Analysis",
  progress: "Progress and ratings",
  "novachess-appearance-v2": "Settings",
  "novachess-presets-v2": "Presets",
};

export default function AccountBackups() {
  const backup = useBackup()!;
  const status = useSyncExternalStore(backup.subscribe, backup.status);
  const { setLibrary, setAppearance, notify } = useApp();
  const [versions, setVersions] = useState<Version[]>([]);
  const [device, setDevice] = useState<Library>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void readDeviceLibrary()
      .then(setDevice)
      .catch(() => setError("Could not check the older browser archive."));
  }, []);
  async function history() {
    setBusy(true);
    setError("");
    try {
      await backup.flush();
      const rows = await backup.history();
      setVersions(rows);
      if (!rows.length) setError("No cloud saves yet.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function restore(row: Version, local = false) {
    if (
      !window.confirm(
        local
          ? "Save this device’s version to your account?"
          : "Replace this section with the selected cloud version and reload? Download a copy first if you have unsynced changes.",
      )
    )
      return;
    setBusy(true);
    try {
      await backup.restore(row, local);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  function importBrowser() {
    if (
      !device ||
      !window.confirm(
        "Copy this browser’s older games, repertoire, progress and preferences into this account? Only continue if these are yours.",
      )
    )
      return;
    setLibrary((current) => recover(current, device));
    for (const key of [
      "novachess-appearance-v2",
      "novachess-presets-v2",
      "novachess-special-dropping",
      "novachess-special-chaos",
      "novachess-special-random",
    ]) {
      if (backup.read(key, null) !== null) continue;
      try {
        const value = JSON.parse(localStorage.getItem(key) ?? "null");
        if (value && key === "novachess-appearance-v2")
          setAppearance({ ...defaults, ...value });
        else if (value) backup.put(key, value);
      } catch {
        setError("Some earlier preferences could not be read.");
      }
    }
    notify("Browser data copied. Check the sync status before leaving.");
  }
  const conflicts = backup.conflictKeys();
  return (
    <section className="account-backups">
      <div className="backup-heading">
        <Cloud size={18} />
        <strong>Account backups</strong>
        <span aria-live="polite">{status}</span>
      </div>
      <div className="button-row">
        <Button className="secondary" disabled={busy} onClick={history}>
          Restore history
        </Button>
        <Button
          className="secondary"
          onClick={() => download("matein4-backup.json", backup.export())}
        >
          Download backup
        </Button>
        {device && (
          <Button className="secondary" onClick={importBrowser}>
            Recover browser data
          </Button>
        )}
      </div>
      {device && (
        <p className="caption">
          Earlier data on {location.hostname} in this browser ·{" "}
          {device.repertoire.length} repertoire lines · {device.games.length}{" "}
          games and studies
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {!!versions.length && (
        <div className="backup-versions">
          {versions.map((row) => {
            const current =
              versions.find((v) => v.section === row.section) === row;
            const conflict = conflicts.includes(row.section);
            return (
              <div key={row.section + row.revision}>
                <strong>
                  {labels[row.section] ??
                    row.section.replace("novachess-special-", "")}
                </strong>
                <span>{new Date(row.date).toLocaleString()}</span>
                {current && !conflict ? (
                  <span>Latest</span>
                ) : (
                  <Button
                    className="secondary"
                    disabled={busy || (conflict && !current)}
                    onClick={() => restore(row)}
                  >
                    Restore
                  </Button>
                )}
                {current && conflict && (
                  <Button
                    className="secondary"
                    disabled={busy}
                    onClick={() => restore(row, true)}
                  >
                    Keep device copy
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
