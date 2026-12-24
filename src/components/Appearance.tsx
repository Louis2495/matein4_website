import "./appearance.css";
import { pianoTracks } from "../lib/piano";
import { useState } from "react";
import {
  Palette,
  ImagePlus,
  SlidersHorizontal,
  Square,
  Volume2,
  Settings2,
  Check,
  Pipette,
} from "lucide-react";
import { useApp } from "../lib/context";
import {
  themes,
  sidebarBackground,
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
  ["Preferences", Settings2],
  ["Colors", Palette],
  ["Background", ImagePlus],
  ["Board", Square],
  ["Layout", SlidersHorizontal],
  ["Audio", Volume2],
] as const;
const preferences = [
  ["Board", [
    ["Coordinates", "coordinates"],
    ["Legal move dots", "legalMoves"],
    ["Highlight last move", "lastMove"],
    ["Animations", "animation"],
  ]],
  ["Play", [
    ["Premoves", "premoves"],
    ["Auto-queen", "autoQueen"],
    ["Confirm resign", "confirmResign"],
  ]],
  ["Sound", [
    ["Move sounds", "sound"],
    ["Piano music", "music"],
  ]],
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
  const [tab, setTab] = useState("Preferences");
  function applyColor(theme: string, accent: string) {
    set(v => ({ ...v, theme, accent, buttonColor: accent }));
  }
  const change = <K extends keyof AppearanceType>(key: K, value: AppearanceType[K]) =>
    set((v) => ({ ...v, [key]: value, ...(key === "font" ? { fontCustomized: true } : {}) }));
  const trackPicker = (
    <Field label="Piano track">
      <ChoiceSelect value={a.pianoTrack ?? "all"} onChange={e => change("pianoTrack", e.target.value)}>
        {pianoTracks.map(track => <option key={track.id} value={track.id}>{track.title}</option>)}
      </ChoiceSelect>
    </Field>
  );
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
      | "volume",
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
          onChange={(e) => change(key, Number(e.target.value))}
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
          <p>{a.theme} · {a.pieceStyle} pieces</p>
        </div>
        <div className="appearance-controls" role="tabpanel" aria-label={tab + " settings"}>
          {tab === "Preferences" && (
            <div className="preference-groups">
              {preferences.map(([title, items]) => (
                <section key={title}>
                  <h3>{title}</h3>
                  {items.map(([label, key]) => (
                    <Toggle key={key} label={label} checked={a[key]} onChange={v => change(key, v)} />
                  ))}
                  {title === "Sound" && trackPicker}
                </section>
              ))}
              <section>
                <h3>Analysis</h3>
                <Field label="Analysis candidates">
                  <ChoiceSelect
                    value={a.multiPV}
                    onChange={(e) => change("multiPV", Number(e.target.value))}
                  >
                    <option value={1}>One line</option>
                    <option value={3}>Three lines</option>
                  </ChoiceSelect>
                </Field>
              </section>
            </div>
          )}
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
                <ColorField label="Sidebar" value={sidebarBackground(a)}
                  onChange={value => change("sidebarColor", value)} />
                <ColorField label="Sidebar text" value={a.sidebarText ?? a.mutedColor}
                  onChange={value => change("sidebarText", value)} />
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
                  {a.background === "Custom" && (
                    <option value="Custom" hidden disabled>Uploaded image</option>
                  )}
                  {backgrounds.map((b) => (
                    <option key={b} value={b}>
                      {b === "Flag" ? flagLabel : b === "Solid" ? "Solid color" : b === "Pink" ? "Raspberry" : b}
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
                  {a.background !== "Custom" && (
                    <Button className="secondary" onClick={() => change("background", "Custom")}>
                      Use uploaded image
                    </Button>
                  )}
                  <Button
                    className="secondary"
                    onClick={() =>
                      set((v) => ({
                        ...v,
                        background: v.background === "Custom" ? "Default" : v.background,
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
              {slider("Panel opacity", "panelOpacity", 20, 100)}
            </>
          )}
          {tab === "Audio" && (
            <>
              <h3>Sound and music</h3>
              {trackPicker}
              {slider("Volume", "volume", 0, 1, 0.05)}
              <p className="caption">
                Turn move sounds and piano music on or off in Preferences.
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
