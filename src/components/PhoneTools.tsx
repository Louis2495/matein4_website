import "./phone-tools.css";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ArrowUpDown, Ellipsis } from "lucide-react";
import { availableControls, runControl, subscribeControls, type ControlAction } from "../lib/controls";
import { useApp } from "../lib/context";
import { selectMark, pendingMark } from "../lib/phone";
import { Modal } from "./UI";

const actions = [
  ["first", "First move"], ["previous", "Previous move"], ["next", "Next move"],
  ["last", "Last move"], ["autoplay", "Play / pause"], ["clearArrows", "Clear arrows"],
  ["clearMarks", "Clear selection"], ["focusMode", "Focus mode"], ["search", "Search"],
  ["home", "Home"], ["newGame", "New game"], ["analysis", "Analysis"],
] as const;

export default function PhoneTools() {
  const { tab } = useApp();
  // Landscape phones use the website's persistent sidebar instead of its top bar.
  const [side, setSide] = useState<Element | null>(null);
  useEffect(() => {
    const landscape = matchMedia("(min-width:761px)");
    const update = () => setSide(landscape.matches ? document.getElementById("phone-sidebar-tools") : null);
    update();
    landscape.addEventListener("change", update);
    return () => landscape.removeEventListener("change", update);
  }, []);
  const [open,setOpen] = useState(false);
  const controls = useSyncExternalStore(subscribeControls, availableControls).split(",");
  const [drawing, setDrawing] = useState(false);
  const board = tab !== "home" && controls.includes("flip");
  useEffect(() => {
    const flip = () => runControl("flip");
    const refresh = () => setDrawing(!!pendingMark);
    window.addEventListener("matein4-mark", refresh);
    window.addEventListener("matein4-flip", flip);
    return () => {
      window.removeEventListener("matein4-mark", refresh);
      window.removeEventListener("matein4-flip", flip);
      selectMark();
    };
  }, []);
  function choose(action: ControlAction) {
    setOpen(false);
    runControl(action);
  }
  const tools = <>
    {drawing && <button className="phone-cancel-mark" onClick={() => selectMark()}>Tap or drag to mark · Cancel</button>}
    {board && <button className="phone-flip" aria-label="Flip board" onClick={() => choose("flip")}><ArrowUpDown size={19}/></button>}
    <button className="phone-tools" aria-label="Shortcuts" onClick={() => setOpen(true)}><Ellipsis size={21}/></button>
    {open && <Modal title="Shortcuts" onClose={() => setOpen(false)}>
      <div className="phone-actions">
        {board && (["mark","markBlue","markRed","markGold"] as const).map((color,i) => (
          <button key={color} className="btn secondary" onClick={() => { selectMark(color); setOpen(false); }}>
            {["Green","Blue","Red","Gold"][i]} mark
          </button>
        ))}
        {actions.filter(([id]) => controls.includes(id) && (board || (!id.startsWith("clear") && id !== "focusMode")))
          .map(([id,label]) => <button className="btn secondary" key={id} onClick={() => choose(id)}>{label}</button>)}
      </div>
    </Modal>}
  </>;
  return side ? createPortal(tools, side) : tools;
}
