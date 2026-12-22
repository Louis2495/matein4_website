import { useEffect, useRef, useState, type ReactNode } from "react";
import { Clock3, Zap, ArrowUpRight, Search, X, LoaderCircle, GraduationCap } from "lucide-react";
import { Button } from "../components/UI";
import { findPlayer, pairingNames, profileUrl, type Account, type Findings } from "../lib/playerFinder";
import { countries, countryCode, matchesFilter, type Filters } from "../lib/detectiveFilters";
import "./playerFinder.css";

function Bullet() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M5.4 13.2 13 5.6c2.4-2.4 5.5-3.1 8.3-3-0.1 3.4-0.9 6.2-3.1 8.4l-7.5 7.5zM2 16.6l2.1-2.1 5.3 5.3L7.3 22z" />
    </svg>
  );
}
const ratingIcons = { bullet: Bullet, blitz: Zap, rapid: Clock3 };
const hiddenClues = new Set(["Name clues in username and profile", "Similar username"]);

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={14} aria-hidden="true" />
    </a>
  );
}
const emptyFilters: Filters = { countries: [], min: "", max: "" };
const countryName = (code: string) => countries.find((c) => c.code === countryCode(code))?.name || code;
const project = import.meta.env.VITE_SUPABASE_URL;
const bioEndpoint = project ? project.replace(/\/$/, "") + "/functions/v1/detective" : "";

export default function PlayerFinder() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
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
      await findPlayer(input, controller.signal, setData, filters.countries, bioEndpoint);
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
          {account.country && <small>{countryName(account.country)}</small>}
          <Link href={profileUrl(account.site, account.username)}>{account.username}</Link>
          {account.source === profileUrl(account.site, account.username) ? (
            !hiddenClues.has(account.evidence) && <small>{account.evidence}</small>
          ) : (
            <small>
              <Link href={account.source}>{account.evidence}</Link>
            </small>
          )}
        </div>
        <dl className="finder-ratings" aria-label={account.username + " ratings"}>
          {(["bullet", "blitz", "rapid"] as const).map((speed) => {
            const Icon = ratingIcons[speed];
            const label = speed[0].toUpperCase() + speed.slice(1);
            return (
              <div key={speed} title={label}>
                <dt>
                  <Icon size={16} aria-hidden="true" />
                  <span className="sr-only">{label}</span>
                </dt>
                <dd>{account.ratings?.[speed] ?? (busy && !account.ratings ? "…" : "—")}</dd>
              </div>
            );
          })}
        </dl>
      </div>
    ));
  }
  const filtering = Boolean(filters.countries.length || filters.min || filters.max);
  const records =
    data?.records.filter((r) =>
      matchesFilter(filters, r.federation, { standard: r.standard, rapid: r.rapid, blitz: r.blitz }),
    ) || [];
  const visible = (a: Account) => matchesFilter(filters, a.country, a.ratings);
  const direct = data?.accounts.filter((a) => !a.possible && visible(a)) || [];
  function evidenceRank(account: Account) {
    if (account.evidence.includes("public bio")) return 1;
    if (account.evidence === "Similar username") return 3;
    return 2;
  }
  const possible =
    data?.accounts
      .filter((a) => a.possible && visible(a))
      .sort((a, b) => evidenceRank(a) - evidenceRank(b)) || [];
  const publications = (data?.publications || []).flatMap((p) => {
    const fide = p.fide && records.some((r) => String(r.id) === p.fide);
    const accounts = p.accounts.filter(
      (a) => visible(a) || (fide && !a.country && !Object.keys(a.ratings || {}).length),
    );
    return !filtering || fide || accounts.length ? [{ ...p, accounts }] : [];
  });
  const matches = [...direct, ...publications.flatMap((p) => p.accounts), ...possible];
  const unique = matches.filter(
    (item, i) =>
      matches.findIndex(
        (a) => a.site === item.site && a.username.toLowerCase() === item.username.toLowerCase(),
      ) === i,
  );
  const count = unique.length;
  const encoded = encodeURIComponent(name);
  return (
    <section className="player-finder" aria-labelledby="finder-title">
      <h1 id="finder-title">Detective</h1>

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
        <div className="detective-filters">
          <label>
            Countries
            <select
              aria-label="Countries"
              value=""
              onChange={(e) => {
                const code = e.target.value;
                if (code) setFilters({ ...filters, countries: [...filters.countries, code] });
              }}
            >
              <option value="">{filters.countries.length ? "Add country" : "All countries"}</option>
              {countries.map(({ code, name }) => (
                <option key={code} value={code} disabled={filters.countries.includes(code)}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Min rating
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max="5000"
              placeholder="Any"
              value={filters.min}
              onChange={(e) => setFilters({ ...filters, min: e.target.value })}
            />
          </label>
          <label>
            Max rating
            <input
              type="number"
              inputMode="numeric"
              min={filters.min || 0}
              max="5000"
              placeholder="Any"
              value={filters.max}
              onChange={(e) => setFilters({ ...filters, max: e.target.value })}
            />
          </label>
        </div>
        {filtering && (
          <div className="detective-selected">
            {filters.countries.map((code) => (
              <button
                key={code}
                type="button"
                aria-label={"Remove " + countryName(code)}
                onClick={() =>
                  setFilters({ ...filters, countries: filters.countries.filter((c) => c !== code) })
                }
              >
                {countryName(code)} <X size={14} />
              </button>
            ))}
            <button type="button" className="text-link" onClick={() => setFilters(emptyFilters)}>
              Reset filters
            </button>
          </div>
        )}
      </form>
      {busy && (
        <button
          className="text-link"
          onClick={() => {
            current.current?.abort();
            setBusy(false);
            setName("");
            setData(undefined);
          }}
        >
          Cancel search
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
            ) : filtering ? (
              "No usernames match these filters. Profiles missing the selected country or rating are hidden."
            ) : data?.unavailable.length ? (
              "No username could be confirmed from the available sources."
            ) : (
              "No public username match found. A player may use an unrelated handle."
            )}
          </p>
          {!busy && data?.apiBios && (
            <small>
              {data.bioCoverage?.checked || data.apiBios.chess || data.apiBios.lichess
                ? `Public bios read · Chess.com pages ${data.bioCoverage?.checked ?? 0} · Chess.com API ${data.apiBios.chess} · Lichess ${data.apiBios.lichess}`
                : "No readable bios were returned for the profiles checked."}{" "}
              Only profiles found during this search can be checked.
              {data.webSearches === 0 && " The public web index was unavailable."}
            </small>
          )}
          {data?.directoryFallback && (
            <p>
              Chess.com’s country list was unavailable. We searched members by name and filtered by
              profile country.
            </p>
          )}
          {!!data?.unavailable.length && (
            <p>Unavailable for this search — {data.unavailable.join(", ")}.</p>
          )}
          <div className="finder-platforms">
            {(["Chess.com", "Lichess"] as const).map((site) => {
              const players = unique.filter((account) => account.site === site);
              const heading = "Likely " + site + " usernames";
              return (
                <article key={site} aria-label={heading}>
                  <h4>
                    {heading}
                    <span>{players.length}</span>
                  </h4>
                  {players.length ? (
                    accounts(players)
                  ) : (
                    <small>
                      {busy
                        ? "Searching…"
                        : filtering
                          ? "No matches with these filters."
                          : "No matches found."}
                    </small>
                  )}
                </article>
              );
            })}
          </div>
          {publications.map((p) => (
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
              {p.university.map((school) => (
                <div className="finder-school" key={school}>
                  <h4>
                    <GraduationCap size={18} /> {school}
                  </h4>
                  <small>Listed education · Club links don’t imply membership.</small>
                  {data?.clubs[school]?.map((team) => (
                    <div className="finder-links" key={team.url}>
                      <Link href={team.url}>{team.name}</Link>
                      {team.invite && <Link href={team.invite}>Club Discord</Link>}
                    </div>
                  ))}
                  <div className="finder-links">
                    <Link href={"https://lichess.org/team/search?text=" + encodeURIComponent(school)}>
                      Lichess teams
                    </Link>
                    <Link
                      href={"https://www.chess.com/clubs/search?keyword=" + encodeURIComponent(school)}
                    >
                      Chess.com clubs
                    </Link>
                  </div>
                </div>
              ))}
            </article>
          ))}
          {!!records.length && (
            <article>
              <h4>FIDE records</h4>
              {records.slice(0, 10).map((r) => (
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
            <div className="finder-links">
              {[
                ["Chess.com", "https://www.chess.com/members/search?keyword=" + encoded],
                ["Lichess", "https://lichess.org/fide?q=" + encoded],
                ["FIDE", "https://ratings.fide.com/search.phtml?search=" + encoded],
                ["US Chess", "https://ratings.uschess.org/player/"],
                ["Tournament results", "https://chess-results.com/SpielerSuche.aspx?lan=1"],
                ["LinkedIn", "https://www.linkedin.com/search/results/people/?keywords=" + encoded],
              ].map(([label, url]) => (
                <Link key={label} href={url}>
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
