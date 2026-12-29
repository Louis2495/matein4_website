type RecordCounts = { wins: number; losses: number; draws: number };

export function ResultCounts({ wins, losses, draws }: RecordCounts) {
  return (
    <span className="result-counts" role="img" aria-label={`${wins} wins, ${losses} losses, ${draws} draws`}>
      <b title="Wins">{wins}</b> / <b title="Losses">{losses}</b> / <b title="Draws">{draws}</b>
    </span>
  );
}
