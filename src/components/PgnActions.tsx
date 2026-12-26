import { useEffect, useState } from "react";
import { Copy, Download } from "lucide-react";
import { copyText, download } from "../lib/store";
import { Button } from "./UI";

export function PgnActions({ getPgn, filename, disabled, className = "secondary" }: {
  getPgn: () => string;
  filename: string;
  disabled?: boolean;
  className?: string;
}) {
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);
  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus(null), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  return <>
    <Button className={className} disabled={disabled}
      onClick={async () => setStatus(await copyText(getPgn()) ? "copied" : "manual")}>
      <Copy size={16} /><span aria-live="polite">{status === "copied" ? "PGN copied" : "Copy PGN"}</span>
    </Button>
    <Button className={className} disabled={disabled}
      onClick={() => download(filename, getPgn(), "application/x-chess-pgn")}>
      <Download size={16} />Download PGN
    </Button>
    {status === "manual" && <label style={{ gridColumn: "1 / -1", width: "100%" }}>
      Clipboard unavailable. Copy the PGN below.
      <textarea readOnly autoFocus value={getPgn()} onFocus={event => event.target.select()} />
    </label>}
  </>;
}
