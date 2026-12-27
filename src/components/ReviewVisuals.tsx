import { reviewQuality } from "../lib/gameReview";
import type { ReviewRow } from "../lib/types";
import { MoveBadge, moveLabels } from "./ReviewSymbols";

type PlayerMetrics = {
  side: string;
  computer: boolean;
  rating: number | null;
  loss: number | null;
  outcome?: string;
};

export function MoveBreakdown({ white, black, players }: {
  white: ReviewRow[]; black: ReviewRow[]; players: PlayerMetrics[];
}) {
  const ratingCell = ({ computer, rating, side }: PlayerMetrics) => {
    const label = computer ? "Computer rating" : "Estimated rating";
    const hint = rating == null ? "Needs 8 non-book moves." : "Playing strength in this game.";
    return <td title={computer ? label : label + ". " + hint}
      aria-label={label + " " + (rating ?? hint)} data-side={side}>{rating ?? "—"}</td>;
  };
  const counts = [white, black].map(rows => {
    const totals = { book: 0, brilliant: 0, best: 0, great: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
    for (const row of rows) totals[reviewQuality(row.label)]++;
    return totals;
  });
  return <table className="review-move-breakdown" aria-label="Move breakdown">
    <thead><tr>
      <th scope="col" aria-description={players[0].outcome} aria-label="White" />
      <th scope="col" aria-label="Category" />
      <th scope="col" aria-description={players[1].outcome} aria-label="Black" />
    </tr></thead>
    <tbody className="review-performance" aria-label="Player performance">
      <tr>
        {ratingCell(players[0])}
        <th scope="row">{players.some(p => p.computer) ? "Rating" : "Est. rating"}</th>
        {ratingCell(players[1])}
      </tr>
      <tr>
        <td>{players[0].loss ?? "—"}</td>
        <th scope="row" title="Average centipawn loss" aria-label="Average centipawn loss">Avg. loss (cp)</th>
        <td>{players[1].loss ?? "—"}</td>
      </tr>
    </tbody>
    <tbody className="review-categories">{moveLabels.map(label => (
      <tr key={label}>
        <td>{counts[0][reviewQuality(label)]}</td>
        <th scope="row"><MoveBadge label={label} /></th>
        <td>{counts[1][reviewQuality(label)]}</td>
      </tr>
    ))}</tbody>
  </table>;
}

export function EvaluationGraph({rows,total,cursor,onSelect,previewPly,onPreview}:{
  rows: ReviewRow[];
  total: number;
  cursor: number;
  onSelect: (n: number) => void;
  previewPly?: number;
  onPreview: (ply: number | null) => void;
}) {
  const samples=rows.length?[{index:0,score:rows[0].score},...rows.filter(r=>r.afterScore!==undefined).map(r=>({index:r.ply+1,score:r.afterScore!}))]:[];
  const x=(n:number)=>12+n/Math.max(1,total)*576, y=(s:number)=>75-Math.tanh(s/500)*61;
  const marker = previewPly ?? cursor;
  return <div className="evaluation-graph"
    onPointerMove={event => {
      if (event.pointerType !== "mouse" || event.buttons) return;
      const {left, width} = event.currentTarget.getBoundingClientRect();
      if (!width) return;
      // Invert the graph's x scale, including the padding at both ends.
      const fraction = ((event.clientX - left) * 600 / width - 12) / 576;
      const ply = Math.round(Math.max(0, Math.min(1, fraction)) * total);
      if (ply !== previewPly) onPreview(ply);
    }}
    onPointerLeave={() => onPreview(null)}
    onPointerCancel={() => onPreview(null)}
    onPointerDown={() => onPreview(null)}
  >
    <svg preserveAspectRatio="none" viewBox="0 0 600 150" role="img" aria-label="Game evaluation, White above the center and Black below">
      <rect x="12" y="10" width="576" height="65" fill="var(--text)" opacity=".07"/>
      <rect x="12" y="75" width="576" height="65" fill="#000" opacity=".15"/>
      <path d="M12 75H588" stroke="var(--muted)" strokeDasharray="4 5" opacity=".6"/>
      {samples.length>0 && <polyline points={samples.map(s=>`${x(s.index)},${y(s.score)}`).join(" ")} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinejoin="round"/>}
      <line x1={x(marker)} x2={x(marker)} y1="10" y2="140" stroke="var(--text)" opacity=".55"/>
      {samples.filter(s=>s.index===marker).map(s=><circle key={s.index} cx={x(s.index)} cy={y(s.score)} r="5" fill="var(--accent)"/>)}
    </svg>
    <input type="range" min={0} max={total} value={cursor} aria-label="Replay position" onChange={e=>{onPreview(null); onSelect(+e.target.value);}}/>
    <div className="graph-labels"><span>0</span><span>{Math.ceil(total/4)}</span><span>{Math.ceil(total/2)}</span></div>
  </div>;
}
