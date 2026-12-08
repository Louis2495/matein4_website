import { useState } from "react";
import { useApp } from "../lib/context";
import { online, onlineAction } from "../lib/online";
import { emptyLibrary } from "../lib/store";
import { Button, Modal } from "./UI";

export default function DeleteAccount() {
  const { navigate, notify, setLibrary } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function close() {
    if (!busy) {
      setConfirming(false);
      setError("");
    }
  }

  async function deleteAccount() {
    if (busy || !online) return;
    setBusy(true);
    setError("");
    try {
      const result = await onlineAction({ action: "delete_account", confirm: true });
      if (result?.deleted !== true) throw new Error("Account deletion could not be confirmed. Try again.");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Account deletion failed. Try again.");
      setBusy(false);
      return;
    }
    try {
      await online.auth.signOut({ scope: "local" });
    } catch {
      // The signed-in account has already been permanently deleted.
    } finally {
      setLibrary((library) => ({ ...library, profile: emptyLibrary.profile }));
    }
    setConfirming(false);
    setBusy(false);
    navigate("home");
    notify("Your Matein4 account was deleted.");
  }

  return (
    <>
      <Button type="button" className="danger" onClick={() => setConfirming(true)}>
        Delete account
      </Button>
      {confirming && (
        <Modal title="Delete your Matein4 account?" onClose={close}>
          <p>
            This permanently deletes your account, online profile, messages,
            friends, rankings and associated online game records. Games and
            training saved only on this device will stay here.
          </p>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <div className="button-row">
            <Button type="button" className="secondary" autoFocus disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button type="button" className="danger" disabled={busy} onClick={() => void deleteAccount()}>
              {busy ? "Deleting account…" : "Permanently delete account"}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
