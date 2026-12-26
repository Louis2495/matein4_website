import CountryFlag from "../components/CountryFlag";
import { useEffect, useState } from "react";
import TimeControlPicker from "../components/TimeControlPicker";
import TimeCategoryIcon from "../components/TimeCategoryIcon";
import { timeControls } from "../lib/timeControls";
import { Button } from "../components/UI";
import { useApp } from "../lib/context";
import { online, onlineAction, useOnlineSession } from "../lib/online";
import { screenName } from "../lib/screenName";

import { computerVariants } from "../lib/variantCatalog";

const lobbyVariants = [{ id: "chess", name: "Standard" },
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

export default function Lobby({ timeControl, onTimeChange }: { timeControl: string; onTimeChange: (id: string) => void }) {
  const [variant, setVariant] = useState("chess");
  const [creating, setCreating] = useState(false);
  const { navigate } = useApp();
  const { session, ready } = useOnlineSession();
  const uid = session?.user.id;
  const [games, setGames] = useState<Challenge[] | null>(null);
  const [countries, setCountries] = useState<Record<string, string>>({});
  const hosts = [...new Set(games?.map(game => game.host))].sort().join(",");
  // Refresh flags only when the list of hosts changes, outside the lobby poll.
  useEffect(() => {
    if (!online || !hosts) return;
    const controller = new AbortController();
    void online.from("profiles").select("id,country").in("id", hosts.split(","))
      .abortSignal(controller.signal).then(({data}) => {
        if (!controller.signal.aborted && Array.isArray(data))
          setCountries(Object.fromEntries(data.map(p => [p.id, p.country])));
      });
    return () => controller.abort();
  }, [hosts]);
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
      query.or(`variant.eq.${variant},host.eq.${uid}`);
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
        : { action: "create", mode: "standard", variant, name: "Open challenge",
            lobby: true, bot: false, ...(variant === "chess" ? { timeControlSeconds, incrementSeconds } : {}) });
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
  const visible = games?.filter(game => game.host !== uid && game.variant === variant);
  return <section className="challenge-lobby" aria-label="Lobby">
    <div className="lobby-tabs" role="group" aria-label="Lobby view">
      {[false,true].map(post => <button key={String(post)} disabled={busy} aria-pressed={creating === post}
        onClick={() => { setCreating(post); setError(""); }}>
        {post ? "Create challenge" : "Open challenges"}
      </button>)}
    </div>
    <select className="lobby-variant" aria-label="Lobby variant" value={variant} disabled={busy}
      onChange={event => { setVariant(event.target.value); setGames(null); setError(""); }}>
      {lobbyVariants.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
    </select>
    {error && <p role="alert">{error}</p>}
    {offline ? <p role="status">Lobby unavailable. Reconnecting…</p>
      : creating ? <>
          {!own && variant === "chess" && <TimeControlPicker value={timeControl} onChange={onTimeChange}/>}
          <Button disabled={busy || !games} onClick={() => own ? navigate(gameTab(own.variant),"online/"+own.id) : void play()}>
            {busy ? "Connecting…" : own ? "Return to challenge" : "Play"}
          </Button>
        </>
      : !visible ? <p role="status">Loading challenges…</p>
      : !visible.length ? <p className="caption">No open challenges yet.</p>
      : <div className="challenge-list">{visible.map(game =>
        <div key={game.id} className="challenge-row">
          <div><strong>{screenName(game)}<CountryFlag country={countries[game.host]}/></strong>
            <span className="caption">{game.rating}</span></div>
          <div className="challenge-format">
            <strong>{variantName(game.variant)}</strong>
            {game.seconds > 0 && <ChallengeClock game={game}/>}
          </div>
          <Button disabled={busy || !!own} onClick={() => void play(game.id)}>Accept</Button>
        </div>)}</div>}
  </section>;
}
