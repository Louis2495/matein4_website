import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Keyboard, MousePointer2 } from "lucide-react";
import { annotationColors } from "../lib/store";
import { useApp } from "../lib/context";
import { defaultControls, resolveControls } from "../lib/controls";
import { ChoiceSelect, Button, Card, PageTitle } from "../components/UI";
const arrowKeys = new Map([
  ["ArrowLeft", ArrowLeft],
  ["ArrowRight", ArrowRight],
  ["ArrowUp", ArrowUp],
  ["ArrowDown", ArrowDown],
]);

function keyLabel(key: string) {
  const Icon = arrowKeys.get(key);
  if (Icon) return (
    <Icon
      size={17}
      strokeWidth={2.5}
      aria-label={key.slice(5) + " arrow"}
      role="img"
      style={{ display: "block", marginInline: "auto" }}
    />
  );
  if (key === "Escape") return "Esc";
  if (key === " ") return "Space";
  return key || "Unassigned";
}

const labels: Record<string, string> = {
  clearArrows: "Clear arrows and highlights",
  flip: "Flip board",
  focusMode: "Board-only focus mode",
  newGame: "New game setup",
  analysis: "Open analysis",
  home: "Go Home",
  search: "Search",
  previous: "Previous move",
  next: "Next move",
  first: "First move",
  last: "Last move",
  autoplay: "Play / stop",
  clearMarks: "Clear annotations / cancel",
};
export default function Controls({ embedded = false }: { embedded?: boolean }) {
  const { appearance, setAppearance, notify } = useApp();
  const [capture, setCapture] = useState("");
  const keys = resolveControls(appearance.controls);
  return (
    <>
      {!embedded && <PageTitle title="Controls" />}
      <Card className="controls-card">
        <div className="card-heading">
          <h2>Keyboard</h2>
          <Keyboard size={22} />
        </div>
        <p className="caption">Select a shortcut and press a new key. Backspace clears it.</p>
        {Object.entries(labels).map(([key, label]) => (
          <div className="control-row" key={key}>
            <span>{label}</span>
            <button
              className="key-binding"
              onBlur={() => setCapture("")}
              onClick={() => setCapture(key)}
              onKeyDown={(e) => {
                if (capture !== key) return;
                if (e.key === "Tab") return;
                e.preventDefault();
                e.stopPropagation();
                if (e.key === "Backspace" || e.key === "Delete") {
                  setAppearance((a) => ({
                    ...a,
                    controls: { ...keys, [key]: "" },
                  }));
                  setCapture("");
                  return;
                }
                if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;
                if (
                  Object.entries(keys).some(
                    ([k, v]) =>
                      k !== key && !k.startsWith("mark") && v.toLowerCase() === e.key.toLowerCase(),
                  )
                ) {
                  notify("That key is already assigned.");
                  return;
                }
                setAppearance((a) => ({
                  ...a,
                  controls: { ...keys, [key]: e.key },
                }));
                setCapture("");
              }}
            >
              {capture === key ? "Press a key" : keyLabel(keys[key])}
            </button>
          </div>
        ))}
      </Card>
      <Card className="controls-card">
        <div className="card-heading">
          <h2>Right-click annotations</h2>
          <MousePointer2 size={20} />
        </div>
        <div className="control-row">
          <span>Cancel premoves</span>
          <kbd>Right click</kbd>
        </div>

        {[
          ["mark", "green", "Square / arrow"],
          ["markBlue", "blue", "Blue"],
          ["markRed", "red", "Rose"],
          ["markGold", "gold", "Gold"],
        ].map(([key, color, label]) => (
          <div className="control-row" key={key}>
            <label className="color-control">
              <input
                aria-label={`${label} annotation color`}
                type="color"
                value={
                  appearance.markColors?.[color as "green"] ||
                  annotationColors[color as keyof typeof annotationColors]
                }
                onChange={(e) =>
                  setAppearance((a) => ({
                    ...a,
                    markColors: {
                      ...annotationColors,
                      ...a.markColors,
                      [color]: e.target.value,
                    },
                  }))
                }
              />
              {label}
            </label>
            <ChoiceSelect
              aria-label={`${label} modifier`}
              value={keys[key as keyof typeof keys]}
              onChange={(e) => {
                const v = e.target.value;
                const conflicting = Object.entries(keys).find(
                  ([k, val]) => k.startsWith("mark") && k !== key && val === v,
                )?.[0];
                setAppearance((a) => ({
                  ...a,
                  controls: {
                    ...keys,
                    [key]: v,
                    ...(conflicting ? { [conflicting]: keys[key as keyof typeof keys] } : {}),
                  },
                }));
              }}
            >
              <option value="none">Right click</option>
              <option value="shift">Shift + right click</option>
              <option value="alt">Alt + right click</option>
              <option value="ctrl">Ctrl / ⌘ + right click</option>
            </ChoiceSelect>
          </div>
        ))}
        <p className="caption">Right-click a square to mark it. Hold and drag to draw an arrow.</p>
        <Button
          className="secondary"
          onClick={() => {
            setAppearance((a) => ({
              ...a,
              controls: defaultControls,
              markColors: undefined,
            }));
            setCapture("");
          }}
        >
          <RotateCcw size={16} />
          Reset controls
        </Button>
      </Card>
    </>
  );
}
