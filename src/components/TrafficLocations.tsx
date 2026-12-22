import { Globe2 } from "lucide-react";
import states from "../../supabase/functions/traffic-region/states.json";
import type { Day, Snapshot } from "../lib/trafficInsights";

const countries = new Intl.DisplayNames(["en"], { type: "region" });
const number = new Intl.NumberFormat();
const share = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });

function locationName(code: string) {
  if (code === "US") return "US · State unknown";
  if (code.startsWith("US-")) {
    const state = states[code.slice(3) as keyof typeof states];
    return state ? `${state}, US` : "US · State unknown";
  }
  return countries.of(code) ?? code;
}

export default function TrafficLocations({ snapshot, day }: { snapshot: Snapshot; day?: Day }) {
  const total = day?.views ?? snapshot.views;
  const counts = new Map<string, number>();
  let unknown = total;
  for (const row of snapshot.locations ?? []) {
    if (day && row.day !== day.day) continue;
    const name = locationName(row.region);
    counts.set(name, (counts.get(name) ?? 0) + row.views);
    unknown -= row.views;
  }
  const rows = [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  return <section className="traffic-locations" aria-label="Traffic by location">
    <div className="traffic-heading">
      <h3><Globe2 size={18}/> Traffic by location</h3>
      <span className="caption">{day ? day.day : "Full period"} · {number.format(total)} page views</span>
    </div>
    {rows.length > 0 && <ol>
      {rows.map(([name, views]) => <li key={name} title={`${name} · ${number.format(views)} views`}>
        <span>{name}</span>
        <div aria-hidden="true"><i style={{ width: `${100 * views / rows[0][1]}%` }}/></div>
        <strong>{number.format(views)}</strong>
        <small>{views / total < 0.001 ? "<0.1%" : share.format(views / total)}</small>
      </li>)}
    </ol>}
    {!total && <p className="caption">No page views in this period.</p>}
    {unknown > 0 && <p className="caption"><b>{number.format(unknown)} unlocated</b> · Includes older views and visits without a location estimate.</p>}
    <p className="caption">Percentages include all page views. VPNs can affect estimates. <a href="https://db-ip.com/">IP Geolocation by DB-IP</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></p>
  </section>;
}
