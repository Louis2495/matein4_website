import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import { Button } from "../components/UI";
import { useApp } from "../lib/context";
import { online, onlineAction, useOnlineSession } from "../lib/online";
import { screenName } from "../lib/screenName";

type Challenge = {
  id: string;
  host: string;
  screen_name: string | null;
  username: string;
  rating: number;
  seconds: number;
  increment: number;
};

export default function Lobby({ timeControl }: { timeControl: string }) {
  const { navigate } = useApp();
  const { session, ready } = useOnlineSession();
  const uid = session?.user.id;
  const [games, setGames] = useState<Challenge[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const client = online;
    if (!client || !uid) return;
    const controller = new AbortController();
    let timer: number;
    async function load() {
      if (document.hidden) return;
      const { data, error } = await client!.from("open_challenges").select("*")
        .order("created_at", { ascending: false }).limit(100).abortSignal(controller.signal);
      if (controller.signal.aborted) return;
      setOffline(!!error);
      if (!error) setGames(data);
      timer = window.setTimeout(load, error ? 8000 : 4000);
    }
    const resume = () => {
      if (!document.hidden) setRefresh(n => n + 1);
    };
    document.addEventListener("visibilitychange", resume);
    void load();
    return () => {
      document.removeEventListener("visibilitychange", resume);
      controller.abort();
      clearTimeout(timer);
    };
  }, [uid, refresh]);

  async function play(room?: string) {
    setBusy(true);
    setError("");
    const [timeControlSeconds, incrementSeconds] = timeControl.split(":").map(Number);
    try {
      const result = await onlineAction(room
        ? { action: "join", lobby: true, matchmaking: true, room }
        : { action: "create", mode: "standard", variant: "chess", name: "Open challenge",
            lobby: true, bot: false, timeControlSeconds, incrementSeconds });
      navigate("play", "online/" + result.id);
    } catch (e) {
      const message = (e as Error).message;
      setError(/seat is taken|Position changed|canceled|no longer open/.test(message)
        ? "That challenge closed. Try another one." : message);
      setRefresh(n => n + 1);
      setBusy(false);
    }
  }

  if (!ready) return <p role="status">Loading…</p>;
  if (!online) return <p>Online play is unavailable.</p>;
  if (!uid) return <Button onClick={() => navigate("signin")}>Sign in to play online</Button>;
  const own = games?.find(game => game.host === uid);
  return <section className="challenge-lobby" aria-label="Lobby">
    <Button disabled={busy || !games || offline} onClick={() => own ? navigate("play","online/"+own.id) : void play()}>
      {busy ? "Connecting…" : own ? "Return to challenge" : "Post challenge"}
    </Button>
    {error && <p role="alert">{error}</p>}
    <h2>Open challenges</h2>
    {offline ? <p role="status">Lobby unavailable. Reconnecting…</p>
      : !games ? <p role="status">Loading challenges…</p>
      : !games.length ? <p className="caption">No open challenges yet. Post the first one!</p>
      : <div className="challenge-list">{games.map(game =>
        <div key={game.id} className="challenge-row">
          <div><strong>{game.host === uid ? "You" : screenName(game)}</strong>
            <span className="caption">{game.rating}</span></div>
          <span><Clock3 size={15}/>{game.seconds / 60} + {game.increment}</span>
          {game.host === uid ? <span>Waiting</span> :
            <Button disabled={busy || !!own} onClick={() => void play(game.id)}>Accept</Button>}
        </div>)}</div>}
  </section>;
}
