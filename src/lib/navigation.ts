import { useEffect, useRef, useState } from "react";
import { online } from "./online";
import {
  House,
  Users,
  Dices,
  Telescope,
  UserRoundSearch,
  Puzzle,
  Swords,
  BookOpen,
  Wrench,
  LibraryBig,
  ChartNoAxesCombined,
  Search,
} from "lucide-react";

export const mainNav = [
  { id: "home", label: "Home", icon: House },
  { id: "play", label: "Play", icon: Swords },
  { id: "variants", label: "Variants", icon: Dices },
  { id: "analysis", label: "Analysis", icon: Search },
  { id: "puzzles", label: "Puzzles", icon: Puzzle },
  { id: "learn", label: "Learn", icon: BookOpen },
  { id: "workshop", label: "Workshop", icon: Wrench },
  { id: "research", label: "Research", icon: Telescope },
  { id: "detective", label: "Detective", icon: UserRoundSearch },
  { id: "library", label: "Library", icon: LibraryBig },
  { id: "stats", label: "Stats", icon: ChartNoAxesCombined },
  { id: "players", label: "Players", icon: Users },
] as const;

export const navigationControls = [...mainNav, { id: "puzzle_chat", label: "Daily puzzle chat" }] as const;
type TabId = typeof navigationControls[number]["id"];
type Visibility = Partial<Record<TabId, boolean>>;

export function useNavigation() {
  const [settings, setSettings] = useState<Visibility | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const version = useRef(0);
  const writing = useRef(false);
  useEffect(() => {
    const client = online;
    if (!client) return;
    const refresh = async () => {
      if (writing.current) return;
      const request = ++version.current;
      const { data, error } = await client.rpc("navigation_visibility");
      if (request !== version.current) return;
      if (error || !data) {
        setError("Could not refresh navigation settings.");
        return;
      }
      setSettings(previous => previous && navigationControls.every(({ id }) => previous[id] === data[id])
        ? previous : data);
      setError("");
    };
    void refresh();
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 30000);
    return () => {
      version.current++;
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, []);

  async function change(id: TabId, enabled: boolean) {
    if (!online || writing.current) return;
    writing.current = true;
    version.current++;
    setSaving(true);
    try {
      const { data, error } = await online.rpc("set_navigation_tab", { p_tab: id, p_enabled: enabled });
      if (error) throw error;
      setSettings(data);
      setError("");
    } catch {
      setError("Could not save this tab. Please try again.");
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }
  return {
    visible: (id: TabId) => settings?.[id] ?? (id !== "detective" && id !== "puzzle_chat"),
    change,
    disabled: saving || !settings,
    error,
  };
}
