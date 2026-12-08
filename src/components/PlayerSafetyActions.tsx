import { useState } from "react";
import { Flag, UserX } from "lucide-react";
import { useApp } from "../lib/context";
import { reportContent, setPlayerBlock, type ReportSource } from "../lib/playerSafety";
import { Button, IconButton, Modal } from "./UI";

export default function PlayerSafetyActions({
  player, name, source, item, onBlocked,
}: {
  player?: string;
  name: string;
  source: ReportSource;
  item: string | number;
  onBlocked?: () => void;
}) {
  const { notify } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = source === "profile" ? "Report player" : source === "repertoire" ? "Report repertoire" : "Report message";

  async function report() {
    setBusy(true);
    try {
      await reportContent(source, item);
      notify("Reported for review.");
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function block() {
    if (!player || busy) return;
    setBusy(true);
    try {
      await setPlayerBlock(player, true);
      setConfirming(false);
      notify("Player blocked.");
      onBlocked?.();
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <IconButton label={label} disabled={busy} onClick={() => void report()}><Flag size={15} /></IconButton>
      {player && <IconButton label="Block player" disabled={busy} onClick={() => setConfirming(true)}><UserX size={15} /></IconButton>}
      {confirming && (
        <Modal title={`Block ${name}?`} onClose={() => { if (!busy) setConfirming(false); }}>
          <p>Blocking hides this player’s chat and stops direct invitations and friend requests. You can unblock them in Account settings.</p>
          <div className="button-row">
            <Button className="secondary" disabled={busy} onClick={() => setConfirming(false)}>Cancel</Button>
            <Button className="danger" disabled={busy} onClick={() => void block()}>{busy ? "Blocking…" : "Block player"}</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
