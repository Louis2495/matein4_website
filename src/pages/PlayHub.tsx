import { useEffect, useRef, useState } from "react";
import { useApp } from "../lib/context";
import { online as backend } from "../lib/online";
import Play from "./Play";
import Lobby, { lobbyVariants } from "./Lobby";
import Community from "./Community";
import {computerVariants} from "../lib/variantCatalog";
import {base} from "../lib/store";
import {clampSpeedrunRating} from "../lib/speedrun";
import VariantIcon from "../components/VariantIcon";
import MultiplayerPicture from "../components/MultiplayerPicture";

const onlineVariants = [
  ["throne", "Throne"], ["vote", "Vote Chess"], ["team", "Team Chess"],
  ...computerVariants.map(v=>[v.id,v.name]),
].sort((a,b)=>a[1].localeCompare(b[1], "en"));
const teamModes = ["throne", "vote", "team"];
export default function PlayHub({ variants = false }: { variants?: boolean }) {
  const { detail, library, navigate } = useApp();
  const variantResume = !variants && detail === "resume" && library.activeGame &&
    (library.activeGame.variant !== "chess" || !!library.activeGame.speedrun);
  useEffect(() => {
    if (variantResume) navigate("variants", "resume");
  }, [variantResume, navigate]);
  const choice = variants ? /^choose\/(online\/)?([^/]+)$/.exec(detail) : null;
  const selectedVariant = onlineVariants.find(([id]) => id === choice?.[2])?.[0];
  const onlineOnly = selectedVariant && teamModes.includes(selectedVariant);
  const [opponent, setOpponent] = useState((!variants && !backend) || (selectedVariant && !onlineOnly && !choice?.[1]) ? "computer" : "online"),
    [mode, setMode] = useState(selectedVariant ?? onlineVariants[0][0]),
    [playing, setPlaying] = useState(false),[timeControl,setTimeControl]=useState("180:0");
  const [friendSettingsHost,setFriendSettingsHost]=useState<HTMLDivElement|null>(null);
  // Community remounts on selection. Keep the chosen card in view.
  const galleryScroll = useRef(0);
  const online = opponent === "online";
  const [lobbyVariant, setLobbyVariant] = useState("");
  const lobby = online && !variants && detail === "lobby";
  if (detail.startsWith("online/")) return <Community />;
  const speedrunMatch = /^speedrun\/(\d+)$/.exec(detail);
  if(variants && speedrunMatch)return <Play speedrunElo={clampSpeedrunRating(Number(speedrunMatch[1]))}/>;
  if (variantResume) return null;
  if (detail === "resume") return <Play variantsOnly={variants} />;
  return <div data-online-variant={variants && online ? mode : undefined} className={`play-hub ${variants ? "variants-hub" : "standard-play-hub"} ${playing ? "match-active" : "setup-active"} ${online ? "online-opponent" : "computer-opponent"}`}>
    {!playing && <div className="play-hub-heading">
      {variants ? <h1>Variants</h1> : online ? <h1>New game</h1> : <div className="game-heading">New game</div>}
      {!variants && online && (!lobby || !lobbyVariant || lobbyVariant === "chess") && <div className="time-control-toggle" role="group" aria-label="Time control">{[["180:0","3"],["180:2","3|2"],["300:0","5"],["600:0","10"]].map(([id,label])=><button key={id} aria-pressed={timeControl===id} onClick={()=>setTimeControl(id)}>{label}</button>)}</div>}
      <div className="play-opponent-toggle" role="group" aria-label="Opponent">
        {[["online", "Online"], ["computer", "Computer"]].map(([id, label]) =>
          <button key={id} aria-pressed={opponent === id} onClick={() => setOpponent(id)}>{label}</button>)}
      </div>
      {online && !variants && <div className="online-modes" role="group" aria-label="Online play">
        <button aria-pressed={!lobby} onClick={()=>navigate("play")}>Search</button>
        <button aria-pressed={lobby} onClick={()=>navigate("play","lobby")}>Lobby</button>
      </div>}
      {lobby && <select className="lobby-variant" aria-label="Lobby variant" value={lobbyVariant} onChange={e=>setLobbyVariant(e.target.value)}>
        <option value="">All variants</option>
        {lobbyVariants.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}
      </select>}
      {online && !variants && !lobby && <div className="friend-settings-slot" ref={setFriendSettingsHost}/>}
    </div>}


    {lobby ? <Lobby key={lobbyVariant} variant={lobbyVariant} timeControl={timeControl}/> : online ? <Community key={variants ? mode : "standard"}
      friendSettingsHost={friendSettingsHost}
      timeControlSeconds={+timeControl.split(":")[0]} incrementSeconds={+timeControl.split(":")[1]}
      presetMode={variants && teamModes.includes(mode) ? mode : "standard"}
      presetVariant={variants && !teamModes.includes(mode) ? mode : "chess"}>
    {variants && online && <div className="variant-gallery online-variant-gallery" role="group" aria-label="Online variants"
      ref={node => { if (node) node.scrollTop = galleryScroll.current; }}
      onScroll={event => { galleryScroll.current = event.currentTarget.scrollTop; }}>
      {onlineVariants.map(([id, label]) => <button key={id} aria-pressed={mode === id} onClick={() => setMode(id)}>
        {teamModes.includes(id) ? <MultiplayerPicture mode={id} /> : id === "speedrun" ? <img className="speedrun-picture" src={`${base}variants/speedrun.webp`} alt=""/> : <VariantIcon id={id} size={118} />}
        <span>{label}</span>
      </button>)}
    </div>}
    </Community>
      : <Play variantsOnly={variants} initialVariant={onlineOnly ? undefined : selectedVariant} onPlayingChange={setPlaying} />}
  </div>;
}
