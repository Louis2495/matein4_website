import "./appearance.css";
import { useState } from "react";
import {
  Palette,
  ImagePlus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Volume2,
  Move,
  Check,
  Pipette,
} from "lucide-react";
import { useApp } from "../lib/context";
import {
  themes,
  boards,
  pieceSets,
  backgrounds,
  defaults,
  imageFile,

  initialFen,
  contrast,
} from "../lib/store";
import { regions } from "../lib/regions";
import type { Appearance as AppearanceType } from "../lib/types";
import { ChoiceSelect, Modal, Button, Field, Toggle } from "./UI";
import { Board, Piece } from "./Board";
const sections = [
  ["Colors", Palette],
  ["Background", ImagePlus],
  ["Board", Square],
  ["Layout", SlidersHorizontal],
  ["Audio", Volume2],
  ["Moves", Move],
] as const;
function ColorField({ label, value, onChange }: {
  label: string; value: string; onChange: (color: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="color-field">
      <input type="color" aria-label={label} value={value} onChange={e => onChange(e.target.value)} />
      <label>{label}
        <input aria-label={label + " hex"} value={draft ?? value} spellCheck={false}
          maxLength={7} placeholder="#RRGGBB"
          onChange={e => {
            const next = e.target.value;
            setDraft(next);
            if (/^#?[a-f0-9]{6}$/i.test(next)) onChange("#" + next.replace("#", "").toLowerCase());
          }}
          onFocus={e => e.target.select()}
          onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }}
          onBlur={() => setDraft(null)} />
      </label>
    </div>
  );
}

export default function Appearance({
  onClose,
  embedded = false,
}: {
  onClose: () => void;
  embedded?: boolean;
}) {
  const { appearance: a, setAppearance: set, notify } = useApp();
  const [tab, setTab] = useState("Colors");
  function applyColor(theme: string, accent: string) {
    set(v => ({ ...v, theme, accent, buttonColor: accent }));
  }
  const change = <K extends keyof AppearanceType>(key: K, value: AppearanceType[K]) =>
    set((v) => ({ ...v, [key]: value, ...(key === "font" ? { fontCustomized: true } : {}) }));
  function color(
    label: string,
    key:
      | "accent"
      | "buttonColor"
      | "textColor"
      | "mutedColor"
      | "panelColor"
      | "backgroundColor"
      | "light"
      | "dark",
  ) {
    return <ColorField label={label} value={a[key]} onChange={value =>
      key === "accent" ? set(v => ({ ...v, accent: value, theme: "Custom" })) : change(key, value)
    } />;
  }
  function slider(
    label: string,
    key:
      | "backgroundBlur"
      | "backgroundDim"
      | "panelOpacity"
      | "radius"
      | "fontSize"
      | "volume"
      | "boardSize",
    min: number,
    max: number,
    step = 1,
  ) {
    return (
      <label className="range-field">
        <span>
          {label}
          <b>{key === "volume" ? Math.round(a[key] * 100) + "%" : a[key]}</b>
        </span>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={a[key]}
          onChange={(e) => {
            change(key, Number(e.target.value));
            if (key === "boardSize")
              set((v) => ({
                ...v,
                boardSizes: {},
                globalBoardSize: Number(e.target.value),
              }));
          }}
        />
      </label>
    );
  }
  const flagLabel = a.background === "Flag" && a.flag && a.flag !== "US" ? "Country flag" : "American flag";
  const solidPicker = (
    <ColorField label="Solid color" value={a.solidColor ?? defaults.solidColor!}
      onChange={value => change("solidColor", value)} />
  );
  const content = (
    <div className="appearance-studio">
      <div className="studio-tabs" role="tablist" aria-label="Appearance sections">
        {sections.map(([label, Icon]) => (
          <button role="tab" aria-selected={tab === label} key={label} onClick={() => setTab(label)}>
            <Icon size={17} />{label}
          </button>
        ))}
      </div>
      <div className="studio-body">
        <div className="appearance-preview">
          <Board fen={initialFen} disabled compact />
          <div>
            <h3>Live preview</h3>
            <p>{a.theme} · {a.pieceStyle} pieces</p>
            <Button
              className="text-button"
              onClick={() => {
                set((v) => ({
                  ...defaults,
                  controls: v.controls,
                  markColors: v.markColors,
                  flag: v.flag,
                  sound: v.sound,
                  music: v.music,
                  customMoveSound: v.customMoveSound,
                  volume: v.volume,
                  autoQueen: v.autoQueen,
                  confirmResign: v.confirmResign,
                  premoves: v.premoves,
                  multiPV: v.multiPV,
                  searchTime: v.searchTime,
                  showMemes: v.showMemes,
                  legalMoves: v.legalMoves,
                }));
                notify("Default dark appearance restored.");
              }}
            >
              <RotateCcw size={14} />
              Reset appearance
            </Button>
          </div>
        </div>
        <div className="appearance-controls" role="tabpanel" aria-label={tab + " settings"}>
          {tab === "Colors" && (
            <>
              <h3>Theme color <span>{a.theme}</span></h3>
              <div className="theme-grid">
                {Object.entries(themes).map(([name, color]) => (
                  <button key={name} title={name} aria-label={name} aria-pressed={a.theme === name}
                    style={{ background: color, color: contrast(color) }}
                    onClick={() => applyColor(name, color)}>
                    {a.theme === name && <Check size={18} strokeWidth={3} />}
                  </button>
                ))}
                <label title="Custom theme color" className="custom-swatch" data-active={a.theme === "Custom"}>
                  <Pipette size={18} />
                  <input type="color" aria-label="Custom theme color" value={a.accent}
                    onChange={e => applyColor("Custom", e.target.value)} />
                </label>
              </div>
              <h3>Individual colors</h3>
              <div className="color-grid">
                {color("Accent", "accent")}
                {color("Buttons", "buttonColor")}
                {color("Text", "textColor")}
                {color("Secondary text", "mutedColor")}
                {color("Panels", "panelColor")}
                {a.background === "Solid" ? solidPicker : color("Background", "backgroundColor")}
              </div>
            </>
          )}
          {tab === "Background" && (
            <>
              <h3>Page background</h3>
              <Field label="Background">
                <ChoiceSelect
                  value={a.background}
                  onChange={(e) =>
                    set((a) => ({
                      ...a,
                      background: e.target.value,
                      flag: e.target.value === "Flag" ? "US" : a.flag,
                    }))
                  }
                >
                  {backgrounds.map((b) => (
                    <option key={b} value={b}>
                      {b === "Flag" ? flagLabel : b === "Solid" ? "Solid color" : b}
                    </option>
                  ))}
                </ChoiceSelect>
              </Field>
              {a.background === "Flag" && (
                <Field label="Country flag">
                  <ChoiceSelect value={a.flag || "US"} onChange={(e) => change("flag", e.target.value)}>
                    {regions.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.code === "US" ? "American flag" : r.name}
                      </option>
                    ))}
                  </ChoiceSelect>
                </Field>
              )}
              {a.background === "Solid" ? solidPicker : color("Base color", "backgroundColor")}
              <label className="upload-tile">
                <ImagePlus />
                <span>Upload a background</span>
                <small>JPG, PNG, WebP · stays in this browser</small>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const image = await imageFile(file);
                      set((v) => ({
                        ...v,
                        background: "Custom",
                        customBackground: image,
                      }));
                      notify("Background saved.");
                    } catch (error) {
                      notify((error as Error).message);
                    }
                  }}
                />
              </label>
              {a.customBackground && (
                <>
                  <img className="background-thumbnail" src={a.customBackground} alt="Your background" />
                  <Button
                    className="secondary"
                    onClick={() =>
                      set((v) => ({
                        ...v,
                        background: "Default",
                        customBackground: "",
                      }))
                    }
                  >
                    Remove image
                  </Button>
                </>
              )}
              {a.background !== "Solid" && (
                <>
                  {slider("Image dimming", "backgroundDim", 0, 95)}
                  {slider("Background blur", "backgroundBlur", 0, 24)}
                </>
              )}
              {slider("Panel opacity", "panelOpacity", 20, 100)}
            </>
          )}
          {tab === "Board" && (
            <>
              <h3>Board and pieces</h3>
              <Field label="Board palette">
                <ChoiceSelect
                  value={a.board}
                  onChange={(e) => {
                    const b = e.target.value;
                    set((v) => ({
                      ...v,
                      board: b,
                      light: boards[b][0],
                      dark: boards[b][1],
                    }));
                  }}
                >
                  {Object.keys(boards).map((b) => (
                    <option key={b} value={b}>
                      {b === "Flag" ? flagLabel : b === "Solid" ? "Solid color" : b}
                    </option>
                  ))}
                </ChoiceSelect>
              </Field>
              {color("Light squares", "light")}
              {color("Dark squares", "dark")}
              <h3>Pieces</h3>
              <div className="piece-set-grid">
                {pieceSets.map((s) => (
                  <button
                    key={s}
                    className={a.pieceStyle === s ? "active" : ""}
                    onClick={() => change("pieceStyle", s)}
                  >
                    <Piece symbol="N" style={s} />
                    <span>{s}</span>
                  </button>
                ))}
              </div>
              {slider("Board width", "boardSize", 160, 1400, 10)}
              <Toggle
                label="Coordinates"
                checked={a.coordinates}
                onChange={(v) => change("coordinates", v)}
              />
              <Toggle
                label="Legal move dots"
                checked={a.legalMoves}
                onChange={(v) => change("legalMoves", v)}
              />
              <Toggle
                label="Highlight last move"
                checked={a.lastMove}
                onChange={(v) => change("lastMove", v)}
              />
            </>
          )}
          {tab === "Layout" && (
            <>
              <h3>Type and spacing</h3>
              <Field label="Font">
                <ChoiceSelect value={a.font} onChange={(e) => change("font", e.target.value)}>
                  {[
                    "Nunito",
                    "DM Sans",
                    "Charlesworth",
                    "Nunito Sans",
                    "Manrope",
                    "Georgia",
                    "system-ui",
                    "monospace",
                  ].map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </ChoiceSelect>
              </Field>
              {slider("Text size", "fontSize", 12, 18)}
              {slider("Corner radius", "radius", 0, 32)}
              <Field label="Spacing">
                <ChoiceSelect value={a.density} onChange={(e) => change("density", e.target.value)}>
                  <option>Compact</option>
                  <option>Comfortable</option>
                  <option>Spacious</option>
                </ChoiceSelect>
              </Field>
              <Toggle
                label="Animations"
                checked={a.animation}
                onChange={(v) => change("animation", v)}
              />
              {slider("Panel opacity", "panelOpacity", 20, 100)}
            </>
          )}
          {tab === "Audio" && (
            <>
              <h3>Sound and music</h3>
              <Toggle label="Move sounds" checked={a.sound} onChange={(v) => change("sound", v)} />
              <Toggle
                label="Piano music"
                description="The app’s Field and Burgmüller recordings."
                checked={a.music}
                onChange={(v) => change("music", v)}
              />
              {slider("Volume", "volume", 0, 1, 0.05)}
              <p className="caption">
                Audio starts only after you enable it. No audio is loaded until then.
              </p>
              <p className="caption">
                Field, Nocturne No. 5 · Burgmüller, Consolation and Douce plainte. Matein4 synthesized
                performance, CC BY-SA 4.0.{" "}
                <a
                  className="external"
                  href="./licenses/Piano-provenance.md"
                  target="_blank"
                  rel="noreferrer"
                >
                  Credits
                </a>
              </p>
            </>
          )}
          {tab === "Moves" && (
            <>
              <h3>Move preferences</h3>
              <Toggle label="Premoves" checked={a.premoves} onChange={(v) => change("premoves", v)} />
              <Toggle
                label="Auto-queen"
                checked={a.autoQueen}
                onChange={(v) => change("autoQueen", v)}
              />
              <Toggle
                label="Confirm resign"
                checked={a.confirmResign}
                onChange={(v) => change("confirmResign", v)}
              />
              <Field label="Analysis candidates">
                <ChoiceSelect
                  value={a.multiPV}
                  onChange={(e) => change("multiPV", Number(e.target.value))}
                >
                  <option value={1}>One line</option>
                  <option value={3}>Three lines</option>
                </ChoiceSelect>
              </Field>
            </>
          )}
        </div>
      </div>
    </div>
  );
  return embedded ? (
    <section className="appearance-inline" aria-label="Appearance">
      {content}
    </section>
  ) : (
    <Modal title="Appearance" onClose={onClose} wide>
      {content}
    </Modal>
  );
}
