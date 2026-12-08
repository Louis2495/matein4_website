import { useEffect, useState } from "react";
import { online } from "../lib/online";
import { Button, Card } from "./UI";

type Report = {
  id: number;
  source: string;
  excerpt: string;
  created_at: string;
};

export default function CommunityReports() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    if (!online) return;
    const { data, error } = await online.from("community_reports")
      .select("id,source,excerpt,created_at").order("created_at").limit(50);
    if (error) setError(error.message);
    else {
      setReports(data || []);
      setLoaded(true);
      setError("");
    }
  }

  useEffect(() => { void refresh(); }, []);

  async function review(id: number, action: "dismiss" | "remove" | "ban") {
    if (!online || busy) return;
    setBusy(true);
    try {
      const { error } = await online.rpc("review_community_report", { p_report: id, p_action: action });
      if (error) throw new Error(error.message);
      await refresh();
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card aria-label="Community reports">
      <div className="card-heading">
        <h2>Community reports</h2>
        <Button className="secondary" disabled={busy} onClick={() => void refresh()}>Refresh</Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {loaded && !reports.length && <p>No open reports.</p>}
      {reports.map((report) => (
        <article key={report.id}>
          <p className="caption">{report.source} · {new Date(report.created_at).toLocaleString()}</p>
          <p>{report.excerpt}</p>
          <div className="button-row">
            <Button className="secondary" disabled={busy} onClick={() => void review(report.id, "dismiss")}>Dismiss</Button>
            <Button className="secondary" disabled={busy} onClick={() => void review(report.id, "remove")}>Remove content</Button>
            <Button className="danger" disabled={busy} onClick={() => void review(report.id, "ban")}>Remove and suspend</Button>
          </div>
        </article>
      ))}
    </Card>
  );
}
