import { Button } from "./UI";

export default function GameResult({ result, human, onReview }: {
  result: string;
  human?: "w" | "b" | null;
  onReview?: () => void;
}) {
  if (result === "*") return null;

  const draw = result === "1/2-1/2";
  const winner = result === "1-0" ? "w" : "b";
  const title = draw ? "Draw" : human ? (human === winner ? "Victory" : "Defeat")
    : winner === "w" ? "White wins" : "Black wins";
  const score = draw ? "½ – ½" : winner === "w" ? "1 – 0" : "0 – 1";

  return (
    <div className="game-result-banner" role="status">
      <strong>{title}</strong>
      <div className="result-score">
        <span>White</span>
        <b>{score}</b>
        <span>Black</span>
      </div>
      {onReview && <Button onClick={onReview}>Game review</Button>}
    </div>
  );
}
