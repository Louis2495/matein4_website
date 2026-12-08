import { useEffect, useState } from "react";
import { online } from "./online";

const changed = "matein4-player-blocks-changed";
const empty = new Set<string>();
export type ReportSource = "global" | "room" | "puzzle" | "profile" | "repertoire";

export function usePlayerBlocks(userId?: string) {
  const [state, setState] = useState<{ userId: string; ids: Set<string>; error: boolean }>();
  useEffect(() => {
    if (!online || !userId) return;
    const client = online;
    const account = userId;
    let active = true;
    let revision = 0;
    async function load() {
      const current = ++revision;
      const { data, error } = await client.from("player_blocks").select("blocked").eq("blocker", account);
      if (!active || current !== revision) return;
      if (error) {
        setState((previous) => ({
          userId: account,
          ids: previous?.userId === account ? previous.ids : empty,
          error: true,
        }));
      } else {
        setState({ userId: account, ids: new Set((data || []).map((row) => row.blocked)), error: false });
      }
    }
    void load();
    window.addEventListener(changed, load);
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener(changed, load);
      window.removeEventListener("focus", load);
    };
  }, [userId]);
  return state?.userId === userId && state ? state : { ids: empty, error: false };
}

export async function setPlayerBlock(player: string, blocked: boolean) {
  if (!online) throw new Error("Sign in to manage blocked players.");
  const { error } = await online.rpc("set_player_block", { p_player: player, p_block: blocked });
  if (error) throw new Error(error.message);
  window.dispatchEvent(new Event(changed));
}

export async function reportContent(source: ReportSource, item: number | string) {
  if (!online) throw new Error("Sign in to report content.");
  const { error } = await online.rpc("report_community_content", { p_source: source, p_item: String(item) });
  if (error) throw new Error(error.message);
}
