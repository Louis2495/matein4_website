import { createContext, useContext, useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Square } from "lucide-react";

type Run = { source: string[]; moves: string[]; ply: number; playing: boolean };

export function useScoutPlayback() {
  const [run, setRun] = useState<Run>();
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!run?.playing) return;
    const timer = window.setTimeout(() => {
      const ply = run.ply + 1;
      setRun({ ...run, ply, playing: ply < run.moves.length });
    }, 850 / speed);
    return () => clearTimeout(timer);
  }, [run, speed]);

  function toggle(source: string[], end: number) {
    if (run?.source === source && run.ply < run.moves.length) {
      setRun({ ...run, playing: !run.playing });
    } else {
      setRun({ source, moves: source.slice(0, end), ply: 0, playing: true });
    }
  }
  return { run, speed, setSpeed, toggle, stop: () => setRun(undefined) };
}

export const Playback = createContext<ReturnType<typeof useScoutPlayback> | null>(null);

export function PlayLine({ moves, end = moves.length }: { moves: string[]; end?: number }) {
  const { run, toggle } = useContext(Playback)!;
  const active = run?.source === moves ? run : undefined;
  const finished = active?.ply === end;
  const Icon = active?.playing ? Pause : finished ? RotateCcw : Play;
  const label = active?.playing ? "Pause line" : finished ? "Replay line" : active ? "Resume line" : "Play line";
  return (
    <button type="button" className="scout-play" aria-label={label} title={label}
      onClick={() => toggle(moves, end)}>
      <Icon size={16} fill={finished ? "none" : "currentColor"} aria-hidden="true" />
    </button>
  );
}

export function PlaybackControls() {
  const { run, speed, setSpeed, stop } = useContext(Playback)!;
  if (!run) return null;
  return (
    <div className="scout-playback">
      <PlayLine moves={run.source} end={run.moves.length} />
      <select aria-label="Playback speed" title="Playback speed" value={speed}
        onChange={e => setSpeed(Number(e.target.value))}>
        {[0.5, 1, 1.5, 2, 3].map(n => <option key={n} value={n}>{n}×</option>)}
      </select>
      <button type="button" aria-label="Stop playback" title="Stop playback" onClick={stop}>
        <Square size={14} fill="currentColor" aria-hidden="true" />
      </button>
    </div>
  );
}
