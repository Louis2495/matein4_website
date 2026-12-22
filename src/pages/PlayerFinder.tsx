import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Search, LoaderCircle, ArrowRight, GraduationCap } from "lucide-react";
import { Button } from "../components/UI";
import { findPlayer, pairingNames, profileUrl, type Account, type Findings } from "../lib/playerFinder";
import "./playerFinder.css";

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={14} aria-hidden="true" />
    </a>
  );
}
const search = (q: string) => "https://www.google.com/search?q=" + encodeURIComponent(q);

export default function PlayerFinder({ open }: { open: (account: Account) => void }) {
  const [input, setInput] = useState("");
  const [name, setName] = useState("");
  const [data, setData] = useState<Findings>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  async function submit() {
    const player = pairingNames(input).full;
    if (!/^[\p{L}\p{Mark} .’‘ʻʼ·'\-]+$/u.test(player) || (player.match(/\p{L}/gu)?.length || 0) < 2) {
      setError("Enter a player name, such as Taylor A. Morgan or Morgan, Taylor A.");
      return;
    }
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    setError("");
    setName(player);
    setData(undefined);
    setBusy(true);
    try {
      await findPlayer(input, controller.signal, setData);
    } catch {
      if (!controller.signal.aborted)
        setError("A directory returned an unexpected response. Try the search links below.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  function accounts(items: Account[]) {
    return items.map((account) => (
      <div className="finder-account" key={account.site + account.username}>
        <div>
          <small>{account.site}</small>
          <Link href={profileUrl(account.site, account.username)}>{account.username}</Link>
          {account.source === profileUrl(account.site, account.username) ? (
            <small>{account.evidence}</small>
          ) : (
            <small>
              <Link href={account.source}>{account.evidence}</Link>
            </small>
          )}
        </div>
        <Button className="secondary" onClick={() => open(account)}>
          Open in Research <ArrowRight size={15} />
        </Button>
      </div>
    ));
  }
  const count =
    (data?.accounts.length || 0) + (data?.publications.reduce((n, p) => n + p.accounts.length, 0) || 0);
  return (
    <section className="player-finder" aria-labelledby="finder-title">
      <h1 id="finder-title">Player Finder</h1>
      <p>Paste a name from your pairing sheet in either order. Middle names and initials are welcome.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label htmlFor="finder-name">Player name</label>
        <input
          id="finder-name"
          autoComplete="off"
          maxLength={150}
          placeholder="Last, First or First Last"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError("");
          }}
        />
        <Button type="submit" disabled={!input.trim() || (busy && pairingNames(input).full === name)}>
          <Search size={17} /> Search
        </Button>
      </form>
      <small>
        Searches Lichess, Chess.com and Wikimedia. Results stay in this tab until you clear them or
        reload.
      </small>
      {name && (
        <button
          className="text-link finder-clear"
          onClick={() => {
            current.current?.abort();
            setInput("");
            setName("");
            setData(undefined);
            setBusy(false);
            setError("");
          }}
        >
          {busy ? "Cancel search" : "Clear results"}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {name && (
        <div className="finder-results">
          <h3>{name}</h3>
          {data?.alternative && <small>Also searched for {data.alternative}</small>}
          <p role="status">
            {busy ? (
              <>
                <LoaderCircle className="spin" size={16} /> Checking public records…
              </>
            ) : count ? (
              "Possible matches. Check the source and federation before using a username."
            ) : data?.unavailable.length ? (
              "No username could be confirmed from the available sources."
            ) : (
              "No public username match found. A player may use an unrelated handle."
            )}
          </p>
          {!!data?.unavailable.length && (
            <p>Unavailable for this search — {data.unavailable.join(", ")}.</p>
          )}
          {!!data?.accounts.length && (
            <article>
              <h4>Public profile matches</h4>
              {accounts(data.accounts)}
            </article>
          )}
          {data?.publications.map((p) => (
            <article key={p.source}>
              <h4>{p.name}</h4>
              <div className="finder-links">
                <Link href={p.source}>Wikidata</Link>
                {p.fide && (
                  <Link href={"https://ratings.fide.com/profile/" + p.fide}>FIDE {p.fide}</Link>
                )}
                {p.records.map((r) => (
                  <Link key={r.url} href={r.url}>
                    {r.label}
                  </Link>
                ))}
                {p.linkedin && <Link href={p.linkedin}>LinkedIn</Link>}
              </div>
              {accounts(p.accounts)}
              {p.university.map((school) => (
                <div className="finder-school" key={school}>
                  <h4>
                    <GraduationCap size={18} /> {school}
                  </h4>
                  <small>Listed education · Club links don’t imply membership.</small>
                  {data.clubs[school]?.map((team) => (
                    <div className="finder-links" key={team.url}>
                      <Link href={team.url}>{team.name}</Link>
                      {team.invite && <Link href={team.invite}>Club Discord</Link>}
                    </div>
                  ))}
                  <div className="finder-links">
                    <Link href={search('"' + school + '" chess club')}>Find chess club</Link>
                    <Link href={search('"' + school + '" chess club Discord')}>Search for Discord</Link>
                  </div>
                </div>
              ))}
            </article>
          ))}
          {!!data?.records.length && (
            <article>
              <h4>FIDE records</h4>
              {data.records.map((r) => (
                <div className="finder-record" key={r.id}>
                  <div>
                    <Link href={"https://ratings.fide.com/profile/" + r.id}>
                      {[r.title, r.name].filter(Boolean).join(" ")}
                    </Link>
                    <small>
                      {r.federation} · FIDE {r.id}
                    </small>
                  </div>
                  <div>
                    {(["standard", "rapid", "blitz"] as const).map((k) =>
                      r[k] ? (
                        <span key={k}>
                          {k} <b>{r[k]}</b>
                        </span>
                      ) : null,
                    )}
                  </div>
                </div>
              ))}
            </article>
          )}
          <article>
            <h4>Check other sources</h4>
            <p>
              Search Google for “{name}” on each site. Compare federation IDs and event results to
              distinguish players who share a name.
            </p>
            <div className="finder-links">
              {[
                ["Chess.com", "site:chess.com/member/"],
                ["Lichess", "site:lichess.org/@/"],
                ["FIDE", "site:ratings.fide.com/profile/"],
                ["US Chess", "site:uschess.org"],
                ["Tournament results", "site:chess-results.com"],
                ["University chess", "chess university team roster"],
                ["LinkedIn", "site:linkedin.com/in/ chess"],
              ].map(([label, scope]) => (
                <Link key={label} href={search('"' + name + '" ' + scope)}>
                  {label}
                </Link>
              ))}
            </div>
          </article>
        </div>
      )}
    </section>
  );
}
