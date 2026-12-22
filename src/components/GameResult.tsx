import { Button } from "./UI";

export default function GameResult({ result, human, whiteName, blackName, onReview, onNewGame }: {
  result: string;
  human?: "w" | "b" | null;
  whiteName: string;
  blackName: string;
  onReview: () => void;
  onNewGame: () => void;
}) {
  if (result === "*") return null;

  const draw = result === "1/2-1/2";
  const winner = result === "1-0" ? "w" : "b";
  const won = !draw && human === winner;
  const title = draw ? "Draw" : won ? "You Won" : winner === "w" ? "White Wins" : "Black Wins";
  const score = draw ? "½ – ½" : winner === "w" ? "1 – 0" : "0 – 1";

  return (
    <div className="game-result-banner" role="status">
      {won && <span className="win-confetti" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <i key={i} style={{left: (3 + 6.25 * i) + "%", animationDelay: ((i * 7) % 11) * 28 + "ms"}} />
        ))}
      </span>}
      <strong>{title}</strong>
      <div className="result-score">
        <span title={whiteName}>{whiteName}</span>
        <b>{score}</b>
        <span title={blackName}>{blackName}</span>
      </div>
      <Button onClick={onReview}>Game review</Button>
      <Button className="secondary" onClick={onNewGame}>New game</Button>
    </div>
  );
}
