import { useState, useSyncExternalStore } from "react";
import { useBackup, type Version } from "../lib/accountBackup";
import { Button } from "./UI";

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

export default function SyncConflict() {
  const backup = useBackup()!;
  const status = useSyncExternalStore(backup.subscribe, backup.status);
  const [versions, setVersions] = useState<Version[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const conflicts = backup.conflictKeys();
  if (!conflicts.length) return null;

  async function history() {
    setBusy(true);
    setError("");
    try {
      await backup.flush();
      const rows = await backup.history();
      setVersions(rows.filter((row, index) => conflicts.includes(row.section) &&
        rows.findIndex(v => v.section === row.section) === index));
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
          : "Replace this section on this device with the cloud copy and reload? Unsynced edits in this section will be lost.",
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
  return (
    <section className="sync-conflict">
      <p role="alert">{status}</p>
      <Button className="secondary" disabled={busy} onClick={history}>Choose a copy</Button>
      {error && <p role="alert">{error}</p>}
      <div className="backup-versions">
        {versions.filter(row => conflicts.includes(row.section)).map(row => (
          <div key={row.section}>
            <strong>{labels[row.section] ?? row.section.replace("novachess-special-", "")}</strong>
            <span>{new Date(row.date).toLocaleString()}</span>
            <Button className="secondary" disabled={busy} onClick={() => restore(row)}>Use cloud copy</Button>
            <Button className="secondary" disabled={busy} onClick={() => restore(row, true)}>Keep device copy</Button>
          </div>
        ))}
      </div>
    </section>
  );
}
