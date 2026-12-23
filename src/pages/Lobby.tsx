import { useEffect, useState } from "react";
import TimeCategoryIcon from "../components/TimeCategoryIcon";
import { timeControls } from "../lib/timeControls";
import { Button } from "../components/UI";
import { useApp } from "../lib/context";
import { online, onlineAction, useOnlineSession } from "../lib/online";
import { screenName } from "../lib/screenName";

import { computerVariants } from "../lib/variantCatalog";

export const lobbyVariants = [{ id: "chess", name: "Standard" },
  ...computerVariants.filter(v => v.id !== "bughouse")];
const variantName = (id: string) => lobbyVariants.find(v => v.id === id)?.name ?? "Standard";
const gameTab = (id: string) => id && id !== "chess" ? "variants" : "play";

type Challenge = {
  variant: string;
  id: string;
  host: string;
  screen_name: string | null;
  username: string;
  rating: number;
  seconds: number;
  increment: number;
};

function ChallengeClock({game}: {game: Challenge}) {
  const clock = timeControls.find(c => c.seconds === game.seconds && c.increment === game.increment);
  return <span className="caption" title={clock?.group}>
    {clock && <TimeCategoryIcon group={clock.group} size={15}/>}
    {game.seconds < 60 ? game.seconds + "s" : game.seconds / 60 + " + " + game.increment}
  </span>;
}

export default function Lobby({ timeControl, variant }: { timeControl: string; variant: string }) {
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
      const query = client!.from("open_challenges").select("*");
      // Keep the host's own listing available for returning to a pending game.
      if (variant) query.or(`variant.eq.${variant},host.eq.${uid}`);
      const { data, error } = await query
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
  }, [uid, refresh, variant]);

  async function play(room?: string) {
    setBusy(true);
    setError("");
    const [timeControlSeconds, incrementSeconds] = timeControl.split(":").map(Number);
    try {
      const result = await onlineAction(room
        ? { action: "join", lobby: true, matchmaking: true, room }
        : { action: "create", mode: "standard", variant: variant || "chess", name: "Open challenge",
            lobby: true, bot: false, ...(!variant || variant === "chess" ? { timeControlSeconds, incrementSeconds } : {}) });
      navigate(gameTab(result.variant), "online/" + result.id);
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
  const visible = games?.filter(game => !variant || game.variant === variant);
  return <section className="challenge-lobby" aria-label="Lobby">
    <Button disabled={busy || !games || offline} onClick={() => own ? navigate(gameTab(own.variant),"online/"+own.id) : void play()}>
      {busy ? "Connecting…" : own ? "Return to challenge" : variant ? "Post challenge" : "Post challenge · Standard"}
    </Button>
    {error && <p role="alert">{error}</p>}
    <h2>Open challenges</h2>
    {offline ? <p role="status">Lobby unavailable. Reconnecting…</p>
      : !visible ? <p role="status">Loading challenges…</p>
      : !visible.length ? <p className="caption">No open challenges yet. Post the first one!</p>
      : <div className="challenge-list">{visible.map(game =>
        <div key={game.id} className="challenge-row">
          <div><strong>{game.host === uid ? "You" : screenName(game)}</strong>
            <span className="caption">{game.rating}</span></div>
          <div className="challenge-format">
            <strong>{variantName(game.variant)}</strong>
            {game.seconds > 0 && <ChallengeClock game={game}/>}
          </div>
          {game.host === uid ? <span>Waiting</span> :
            <Button disabled={busy || !!own} onClick={() => void play(game.id)}>Accept</Button>}
        </div>)}</div>}
  </section>;
}
