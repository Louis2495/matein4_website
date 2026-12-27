import { useState } from "react";
import { Ellipsis, Flag, UserMinus, UserX } from "lucide-react";
import { useApp } from "../lib/context";
import { reportContent, setPlayerBlock, type ReportSource } from "../lib/playerSafety";
import { Button, IconButton, Modal } from "./UI";

export default function PlayerSafetyActions({
  player, name, source, item, onBlocked, onRemoveFriend, disabled,
}: {
  player?: string;
  name: string;
  source: ReportSource;
  item: string | number;
  disabled?: boolean;
  onRemoveFriend?: () => void;
  onBlocked?: () => void;
}) {
  const { notify } = useApp();
  const [open, setOpen] = useState(false);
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
      {source === "profile" ? (
        <>
          <IconButton label={`More actions for ${name}`} aria-haspopup="dialog"
            disabled={busy || disabled} onClick={() => setOpen(true)}>
            <Ellipsis size={21} />
          </IconButton>
          {open && (
            <Modal title={name} onClose={() => setOpen(false)}>
              <div className="player-action-menu">
                {onRemoveFriend && (
                  <Button className="secondary" disabled={disabled} onClick={() => { setOpen(false); onRemoveFriend(); }}>
                    <UserMinus size={18} /> Remove friend
                  </Button>
                )}
                {player && (
                  <Button className="secondary" onClick={() => { setOpen(false); setConfirming(true); }}>
                    <UserX size={18} /> Block player
                  </Button>
                )}
                <Button className="secondary" onClick={() => { setOpen(false); void report(); }}>
                  <Flag size={18} /> Report player
                </Button>
              </div>
            </Modal>
          )}
        </>
      ) : (
        <>
          <IconButton label={label} disabled={busy} onClick={() => void report()}><Flag size={15} /></IconButton>
          {player && <IconButton label="Block player" disabled={busy} onClick={() => setConfirming(true)}><UserX size={15} /></IconButton>}
        </>
      )}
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
