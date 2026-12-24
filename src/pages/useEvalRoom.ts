import { useEffect, useRef, useState } from "react";
import { online } from "../lib/online";

export type Result = {
  first: number;
  second: number;
  line: string;
  target: number;
};
export type Match = {
  seed: number;
  position: number | null;
  rounds: number;
  round: number;
  scores: [number, number];
  result: Result | null;
};
type Guest = {
  id: string;
  round: number;
  guess: number | null;
  ready: boolean;
};
const validEval = (n: number) => Number.isFinite(n) && Math.abs(n) <= 15;
function validMatch(m: Match, size: number) {
  return (
    m &&
    Number.isInteger(m.seed) &&
    m.seed >= 0 &&
    m.seed < size &&
    (m.position === null
      ? !m.result
      : Number.isInteger(m.position) && m.position >= 0 && m.position < size) &&
    Number.isInteger(m.rounds) &&
    m.rounds > 0 &&
    m.rounds <= size &&
    Number.isInteger(m.round) &&
    m.round >= 0 &&
    m.round < m.rounds &&
    Array.isArray(m.scores) &&
    m.scores.length === 2 &&
    m.scores.every(
      (n) => Number.isInteger(n) && n >= 0 && n <= 100 * m.rounds,
    ) &&
    (m.result === null ||
      (m.result &&
        typeof m.result.line === "string" &&
        m.result.line.length < 200 &&
        [m.result.first, m.result.second, m.result.target].every(validEval)))
  );
}

// Only the host runs Stockfish. Repeat the latest snapshot so missed messages
// during subscription or a short disconnect don't strand either player.
export function useEvalRoom(
  room: string,
  host: Match | null,
  guest: Guest,
  size: number,
) {
  const [peer, setPeer] = useState<Guest | null>(null);
  const [remote, setRemote] = useState<Match | null>(null);
  const [status, setStatus] = useState("Connecting…");
  const send = useRef<(() => void) | null>(null);
  const hosting = !!host;
  const outgoing = useRef<unknown>(null);
  useEffect(() => {
    outgoing.current = host ? { match: host, player: peer?.id } : guest;
    send.current?.();
  }, [host, peer?.id, guest.id, guest.round, guest.guess, guest.ready]);

  useEffect(() => {
    const client = online;
    if (!room || !client) return;
    let active = true,
      last = Date.now(),
      connected = false;
    const channel = client.channel("eval-" + room);
    const transmit = () => {
      if (connected)
        void channel.send({
          type: "broadcast",
          event: hosting ? "match" : "player",
          payload: outgoing.current,
        });
    };
    send.current = transmit;
    channel
      .on(
        "broadcast",
        { event: hosting ? "player" : "match" },
        ({ payload: p }) => {
          if (!active || !p) return;
          if (hosting) {
            if (
              typeof p.id !== "string" ||
              !Number.isInteger(p.round) ||
              !(p.guess === null || validEval(p.guess)) ||
              typeof p.ready !== "boolean"
            )
              return;
            setPeer((old) => {
              if (old && (old.id !== p.id || old.round > p.round)) return old;
              if (
                old &&
                old.round === p.round &&
                (old.ready || (old.guess !== null && !p.ready))
              )
                return old;
              return p;
            });
          } else {
            if (!validMatch(p.match, size) || !p.player) return;
            if (p.player !== guest.id) {
              setStatus("This match already has two players.");
              return;
            }
            setRemote((old) =>
              old &&
              (old.round > p.match.round ||
                (old.round === p.match.round && old.result))
                ? old
                : p.match,
            );
          }
          last = Date.now();
          setStatus("");
        },
      )
      .subscribe((s) => {
        if (!active) return;
        connected = s === "SUBSCRIBED";
        setStatus(connected ? "" : "Reconnecting…");
        transmit();
      });
    const timer = setInterval(() => {
      if (Date.now() - last > 15000)
        setStatus(
          hosting
            ? "Waiting for your friend to connect…"
            : "Check that your friend still has this match open.",
        );
      transmit();
    }, 2500);
    return () => {
      active = false;
      clearInterval(timer);
      send.current = null;
      void client.removeChannel(channel);
    };
  }, [room, hosting, guest.id, size]);
  return { peer, remote, status };
}
