import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { regions } from "../lib/regions";
import { base } from "../lib/store";
import "./countryFlag.css";

const names = new Map(regions.map(({ code, name }) => [code, name]));

export default function CountryFlag({ country }: { country?: string | null }) {
  const code = country?.trim().toUpperCase() ?? "";
  const name = names.get(code);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!anchor) return;
    const hide = () => setAnchor(null);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [anchor]);

  if (!name) return null;
  const rect = anchor?.getBoundingClientRect();
  return (
    <span
      className="player-country-flag"
      role="img"
      aria-label={name}
      tabIndex={0}
      style={{
        backgroundImage: `url("${base}flags/${code.toLowerCase()}.svg")`,
      }}
      onMouseEnter={(e) => setAnchor(e.currentTarget)}
      onMouseLeave={() => setAnchor(null)}
      onFocus={(e) => setAnchor(e.currentTarget)}
      onBlur={() => setAnchor(null)}
      onClick={(e) => {
        e.stopPropagation();
        e.currentTarget.focus({ preventScroll: true });
        setAnchor(e.currentTarget);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setAnchor(null);
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          setAnchor(e.currentTarget);
        }
      }}
    >
      {anchor &&
        rect &&
        createPortal(
          <span
            role="tooltip"
            className="player-country-tooltip"
            style={{
              left: Math.max(
                108,
                Math.min(innerWidth - 108, rect.left + rect.width / 2),
              ),
              ...(rect.top > 72
                ? { bottom: innerHeight - rect.top + 6 }
                : { top: rect.bottom + 6 }),
            }}
          >
            {name}
          </span>,
          anchor.closest("dialog") ?? document.body,
        )}
    </span>
  );
}
