import { useEffect, useState } from "react";
import { online } from "../lib/online";
import { setPlayerBlock, usePlayerBlocks } from "../lib/playerSafety";
import { screenName } from "../lib/screenName";
import { Button } from "./UI";

export default function BlockedPlayers({ userId }: { userId: string }) {
  const { ids, error: loadError } = usePlayerBlocks(userId);
  const [names, setNames] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string>();

  useEffect(() => {
    if (!online || !ids.size) return;
    let active = true;
    void online.from("profiles").select("id,username,screen_name").in("id", [...ids]).then(({ data }) => {
      if (active) setNames(Object.fromEntries((data || []).map((player) => [player.id, screenName(player)])));
    });
    return () => { active = false; };
  }, [ids]);

  async function unblock(id: string) {
    setBusy(id);
    setError("");
    try {
      await setPlayerBlock(id, false);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <details>
      <summary>Blocked players</summary>
      {loadError && <p role="alert">Could not load blocked players. Try reopening Account.</p>}
      {error && <p role="alert">{error}</p>}
      {!ids.size && !loadError && <p>No blocked players.</p>}
      {[...ids].map((id) => (
        <div key={id} className="button-row">
          <span>{names[id] || "Blocked player"}</span>
          <Button className="secondary" disabled={!!busy} onClick={() => void unblock(id)}>Unblock</Button>
        </div>
      ))}
    </details>
  );
}
