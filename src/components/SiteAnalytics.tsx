import TrafficLocations from "./TrafficLocations";
import { useEffect, useState } from "react";
import { online } from "../lib/online";
import { Button, Card, Field, Toggle } from "./UI";

import { download } from "../lib/store";
import { compareActivity, dailyFiguresCsv, pageName, trafficInsights, type Snapshot } from "../lib/trafficInsights";
import { Download, Compass, ChartColumn, Eye, Lightbulb, Monitor, RefreshCw, SlidersHorizontal, Swords, UserPlus, Users } from "lucide-react";

const sourceNames: Record<string, string> = {
  direct: "Direct or untagged", search: "Search", referral: "Other websites", club: "Club links",
  newsletter: "Newsletters", reddit: "Reddit", social: "Social", share: "Shared links", unknown: "Unattributed",
};
const number = new Intl.NumberFormat();
const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const dateLabel = (value: string) => date.format(new Date(value));
const icons = { views: Eye, sessions: Monitor, signups: UserPlus, ratedGames: Swords };
const metrics = { views: "Page views", sessions: "Browser sessions", signups: "New accounts", ratedGames: "Rated games" };

function Trend({values}: {values: number[]}) {
  if (values.length < 2) return null;
  const high = Math.max(1, ...values);
  const points = values.map((v,i) => `${100*i/(values.length-1)},${26-24*v/high}`).join(" ");
  return <svg className="metric-trend" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
    <polygon points={`0,28 ${points} 100,28`} fill="currentColor" opacity=".17"/>
    <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
  </svg>;
}

const decimal = new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
const percent = new Intl.NumberFormat(undefined,{style:"percent",maximumFractionDigits:1});

export default function SiteAnalytics() {
  const [includeArizona, setIncludeArizona] = useState(false);
  const [period, setPeriod] = useState(30);
  const [metric, setMetric] = useState<keyof typeof metrics>("views");
  const [selected, setSelected] = useState("");
  const [hover, setHover] = useState("");
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [email, setEmail] = useState("");
  const [savingFilter, setSavingFilter] = useState(false);
  const [filterError, setFilterError] = useState("");

  async function saveFilter(params: { p_enabled?: boolean; p_email?: string; p_remove?: boolean }) {
    if (!online) return;
    setSavingFilter(true);
    setFilterError("");
    try {
      const { error } = await online.rpc("set_owner_analytics_filter", params);
      if (error) throw error;
      if (params.p_email && !params.p_remove) setEmail("");
      setRevision(value => value + 1);
    } catch (error) {
      setFilterError((error as Error).message);
    } finally {
      setSavingFilter(false);
    }
  }

  useEffect(() => {
    if (!online) return;
    let active = true;
    setError("");
    setSnapshot(undefined);
    setSelected("");
    setHover("");
    void online.rpc("owner_site_analytics", { p_days: period, p_include_arizona: includeArizona }).then(({ data, error }) => {
      if (!active) return;
      if (error || !Array.isArray(data?.days)) setError(error?.message || "Analytics are unavailable.");
      else setSnapshot(data);
    }, () => {
      if (active) setError("Analytics could not be loaded.");
    });
    return () => { active = false; };
  }, [period, revision, includeArizona]);

  const [sourceSort, setSourceSort] = useState("sessions");
  const toolShare = (row: NonNullable<Snapshot["sources"]>[number]) => row.sessions ? row.tools / row.sessions : 0;
  const sources = [...(snapshot?.sources ?? [])].sort((a,b) =>
    sourceSort === "share" ? toolShare(b)-toolShare(a) || b.sessions-a.sessions : b.sessions-a.sessions);
  const comparison = snapshot && compareActivity(snapshot.days, metric);
  const busiest = snapshot?.days.reduce<Snapshot["days"][number] | undefined>(
    (best,d) => !best || d[metric] > best[metric] ? d : best, undefined);
  const peak = Math.max(1, ...(snapshot?.days.map(day => day[metric]) ?? []));
  const day = snapshot?.days.find(d => d.day === selected);
  const pages = day && snapshot?.pageDays ? snapshot.pageDays.filter(p => p.day === day.day) : snapshot?.pages ?? [];
  const pageMetric = metric === "sessions" && pages.every(p => p.sessions !== undefined) ? "sessions" : "views";
  const ranked = [...pages].sort((a,b) => b[pageMetric]! - a[pageMetric]!);
  const wide = (snapshot?.days.length ?? 0) > 30;
  const shown = snapshot?.days.find(d => d.day === hover) ?? day;
  const keys = Object.keys(metrics) as (keyof typeof metrics)[];
  return <Card className="site-analytics" aria-label="Website analytics">
    <div className="site-analytics-heading">
      <div><h2>Website analytics</h2><p className="caption">Daily activity in UTC · Today is partial</p></div>
      <div className="site-analytics-controls">
        <select aria-label="Date range" value={period} onChange={event => setPeriod(Number(event.target.value))}>
          {[7, 30, 90].map(days => <option key={days} value={days}>Last {days} days</option>)}
        </select>
        <Button className="secondary" onClick={() => setRevision(value => value + 1)}><RefreshCw size={15}/> Refresh</Button>
        <Button className="secondary export-traffic" disabled={!snapshot?.days.length} aria-label="Download daily CSV"
          onClick={() => snapshot && download(`matein4-daily-${snapshot.days[0].day}-${snapshot.days.at(-1)!.day}.csv`,
            new Blob([dailyFiguresCsv(snapshot.days)], {type:"text/csv;charset=utf-8"}))}><Download size={15}/> CSV</Button>
      </div>
    </div>
    {error ? <p role="alert">{error}</p> : !snapshot ? <p role="status">Loading analytics…</p> : <>
      <div className="site-analytics-totals" role="group" aria-label="Chart metric">
        {keys.map(key => {
          const Icon = icons[key];
          return <button key={key} data-metric={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
            <span><Icon size={17}/> {metrics[key]}</span>
            <strong>{number.format(key === "views" || key === "sessions" ? snapshot[key] :
              snapshot.days.reduce((sum,d) => sum + d[key],0))}</strong>
            <Trend values={snapshot.days.map(d=>d[key])}/>
          </button>;
        })}
        <div data-metric="accounts"><span><Users size={17}/> Total accounts</span><strong>{number.format(snapshot.accounts)}</strong><small>All time</small></div>
      </div>
      <div className="site-analytics-panels">
        <section aria-label="Daily activity" data-metric={metric}>
          <div className="traffic-heading">
            <h3><ChartColumn size={18}/> {metrics[metric]}</h3>
            {busiest && busiest[metric] > 0 && <button className="peak-day" onClick={()=>{
              setSelected(busiest.day);
              setHover("");
              document.querySelector<HTMLElement>(".site-analytics-bars [data-date='"+busiest.day+"']")?.scrollIntoView({block:"nearest",inline:"center"});
            }}>Peak · {dateLabel(busiest.day)} · {number.format(busiest[metric])}</button>}
          </div>
          {comparison && <div className="metric-comparison">
            <strong>{decimal.format(comparison.recent)}/day</strong>
            {comparison.change !== null && <b data-direction={Math.sign(comparison.change)}>
              {comparison.change > 0 ? "+" : ""}{comparison.change}%
            </b>}
            <span>Last {comparison.size} full days vs. {decimal.format(comparison.before)}/day in the previous {comparison.size}</span>
          </div>}
          {wide && <div className="traffic-readout">
            {shown ? <span role="tooltip">{dateLabel(shown.day)} · {number.format(shown[metric])}</span>
              : "Scroll through the chart to explore all 90 days."}
          </div>}
          <div className={wide ? "traffic-scroll wide" : "traffic-scroll"}>
            <div style={{minWidth:wide ? snapshot.days.length * 14 : 0}}>
            <div className="site-analytics-bars">
              {snapshot.days.map((d,i) => {
                const label = dateLabel(d.day);
                const percent = d[metric] / peak * 100;
                return <button key={d.day} data-date={d.day} data-peak={d === busiest && d[metric] > 0 || undefined} type="button" aria-pressed={selected === d.day}
                  aria-label={`${label} · ${number.format(d[metric])} ${metrics[metric].toLowerCase()}`}
                  onMouseEnter={() => setHover(d.day)} onMouseLeave={() => setHover("")}
                  onFocus={() => setHover(d.day)} onBlur={() => setHover("")}
                  onClick={() => setSelected(selected === d.day ? "" : d.day)}>
                  <span className="traffic-fill" style={{height:`${percent}%`}}/>
                  {!wide && shown === d && <span role="tooltip" className={i < snapshot.days.length * 0.24 ? "first" : i >= snapshot.days.length * 0.76 ? "last" : ""}
                    style={{bottom:`calc(${percent}% + 6px)`}}>{label} · {number.format(d[metric])}</span>}
                </button>;
              })}
            </div>
            {!!snapshot.days.length && <div className="site-analytics-dates">
              <span>{dateLabel(snapshot.days[0].day)}</span>
              {wide && snapshot.days.filter((_,index) => index > 0 && index % 10 === 0).map(d =>
                <span key={d.day}>{dateLabel(d.day)}</span>)}
              <span>{dateLabel(snapshot.days.at(-1)!.day)}</span>
            </div>}
            </div>
          </div>
          {day ? <div className="traffic-detail">
            <div className="traffic-heading"><strong>{dateLabel(day.day)}</strong>
              <button onClick={() => {setSelected("");setHover("");}}>Show full period</button></div>
            <div>{keys.map(key => <span key={key} data-metric={key}>{metrics[key]} <b>{number.format(day[key])}</b></span>)}</div>
          </div> : <p className="caption">Select a bar to explore that day’s activity and top pages.</p>}
          <details><summary>Daily figures</summary><div className="admin-account-table">
            <table><thead><tr><th>Date (UTC)</th><th>Views</th><th>Sessions</th><th>New accounts</th><th>Rated games</th></tr></thead>
              <tbody>{[...snapshot.days].reverse().map(day => <tr key={day.day}><th scope="row">{day.day}</th>
                <td>{number.format(day.views)}</td><td>{number.format(day.sessions)}</td>
                <td>{number.format(day.signups)}</td><td>{number.format(day.ratedGames)}</td>
              </tr>)}</tbody>
            </table>
          </div></details>
        </section>
        <section className="traffic-pages" aria-label="Top pages" data-metric={pageMetric}>
          <div className="traffic-heading"><h3>Top pages</h3>
            <span className="caption">{day && snapshot.pageDays ? dateLabel(day.day) : "Full period"} · {pageMetric}</span>
          </div>
          {ranked.length ? <ol>{ranked.map(p => <li key={p.page}>
            <span>{pageName(p.page)}</span><strong>{number.format(p[pageMetric]!)}</strong>
            <i style={{width:`${100 * p[pageMetric]! / Math.max(1,ranked[0][pageMetric]!)}%`}}/>
          </li>)}</ol> : <p className="caption">No traffic recorded in this period.</p>}
        </section>
      </div>
      {!!snapshot.sources?.length && <section className="traffic-sources" aria-label="Traffic sources">
        <div className="traffic-heading"><h3><Compass size={18}/> Traffic sources</h3>
          <select aria-label="Sort traffic sources" value={sourceSort} onChange={e=>setSourceSort(e.target.value)}>
            <option value="sessions">Most sessions</option><option value="share">Highest tool use</option>
          </select>
        </div>
        <p className="caption">Full period · Tool use is the share of sessions that opened Play, Variants, Analysis, Puzzles, Learn or Research.</p>
        <div><table>
          <thead><tr><th>Source</th><th>Sessions</th><th>Tools</th><th>Guides</th><th>Both</th><th>Tool use</th></tr></thead>
          <tbody>{sources.map(row => <tr key={row.source} data-source={row.source}>
            <th scope="row">{sourceNames[row.source] ?? "Unattributed"}</th>
            <td>{number.format(row.sessions)}</td><td>{number.format(row.tools)}</td>
            <td>{number.format(row.guides)}</td><td>{number.format(row.both_pages)}</td>
            <td><span className="source-rate">{row.sessions ? percent.format(toolShare(row)) : "—"}</span></td>
          </tr>)}</tbody>
        </table></div>
      </section>}
      <TrafficLocations snapshot={snapshot} day={day}/>
      <section className="traffic-ideas" aria-label="Traffic insights">
        <h3><Lightbulb size={18}/> Traffic insights</h3>
        <div>{trafficInsights(snapshot).map(note => <article key={note.title}>
          <strong>{note.title}</strong><p>{note.text}</p>
        </article>)}</div>
      </section>
      <p className="caption">Sessions include guests. One person may start multiple sessions. Sources reflect the first link opened in each tab.</p>
    </>}
    <section className="site-analytics-filters" aria-label="Analytics exclusions">
      <h3><SlidersHorizontal size={17}/> Traffic filters</h3>
      <Toggle label="Include Arizona traffic" checked={includeArizona} onChange={setIncludeArizona}
        description="Uses the estimated state when available, otherwise the device’s Phoenix time zone. Older views without either stay included." />
      {snapshot?.filters && <>
        <fieldset disabled={savingFilter}>
          <Toggle label="Exclude my account and added accounts" checked={snapshot.filters.enabled}
            onChange={enabled => void saveFilter({ p_enabled: enabled })} />
          <form className="site-analytics-add-email" onSubmit={event => {
            event.preventDefault();
            void saveFilter({ p_email: email.trim() });
          }}>
            <Field label="Email to exclude"><input type="email" value={email} required maxLength={254}
              onChange={event => setEmail(event.target.value)} /></Field>
            <Button className="secondary">Add email</Button>
          </form>
          {!!snapshot.filters.emails.length && <ul>
            {snapshot.filters.emails.map(address => <li key={address}><span>{address}</span>
              <Button className="secondary" aria-label={`Remove ${address}`}
                onClick={() => void saveFilter({ p_email: address, p_remove: true })}>Remove</Button>
            </li>)}
          </ul>}
        </fieldset>
        <p className="caption">This filter hides selected accounts, their rated games, and browser sessions linked to them. Unlinked guest traffic stays in the totals.</p>
        {filterError && <p role="alert">{filterError}</p>}
      </>}
    </section>
  </Card>;
}
