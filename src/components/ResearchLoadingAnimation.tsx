import { useEffect, useRef, useState } from "react";
import { base } from "../lib/store";

const reduced = "(prefers-reduced-motion: reduce)";
const mobile = "(max-width: 1000px), (pointer: coarse)";

export default function ResearchLoadingAnimation() {
  const [failed, setFailed] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(() => matchMedia(reduced).matches);
  const [useImage] = useState(() => matchMedia(mobile).matches);
  const animation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = matchMedia(reduced);
    const change = () => setReduceMotion(media.matches);
    media.addEventListener("change", change);
    // On phones the loading area can open below the bottom of the screen.
    const frame = requestAnimationFrame(() => {
      if (useImage) animation.current?.scrollIntoView({ block: "nearest" });
    });
    return () => {
      cancelAnimationFrame(frame);
      media.removeEventListener("change", change);
    };
  }, [useImage]);

  const poster = base + "learn/research-reading-king.webp";
  const loop = base + "learn/research-reading-king-loop.webp";
  return (
    <div ref={animation} className="research-reading-animation" role="img"
      aria-label="A king wearing glasses flips through a book">
      {reduceMotion || useImage || failed ? (
        <img src={reduceMotion ? poster : loop} alt="" />
      ) : (
        <video autoPlay loop muted playsInline preload="auto" poster={poster}
          aria-hidden="true" onError={() => setFailed(true)}>
          <source src={base + "learn/research-reading-king.webm"} type="video/webm"
            onError={() => setFailed(true)} />
        </video>
      )}
    </div>
  );
}
