import { Button } from "./UI";

export default function GameResult({ result, human, onReview }: {
  result: string;
  human?: "w" | "b" | null;
  onReview?: () => void;
}) {
  if (result === "*") return null;

  const draw = result === "1/2-1/2";
  const winner = result === "1-0" ? "w" : "b";
  const title = draw ? "It’s a draw!" : human ? (human === winner ? "Nice win!" : "Tough loss")
    : winner === "w" ? "White wins" : "Black wins";
  const message = draw ? "Half a point each. Well played!"
    : !human ? "Good game, both of you!"
    : human === winner ? "Which move made the difference?"
    : "Let’s find a move to try next time.";
  const score = draw ? "½ – ½" : winner === "w" ? "1 – 0" : "0 – 1";

  return (
    <div className="game-result-banner" role="status">
      <strong>{title}</strong>
      <p className="result-message">{message}</p>
      <div className="result-score">
        <span>White</span>
        <b>{score}</b>
        <span>Black</span>
      </div>
      {onReview && <Button onClick={onReview}>Game review</Button>}
    </div>
  );
}
