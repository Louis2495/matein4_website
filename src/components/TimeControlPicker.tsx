import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import TimeCategoryIcon from "./TimeCategoryIcon";
import { timeControls, timeGroups } from "../lib/timeControls";

const storageKey = "matein4.lastOnlineClock";
export function lastOnlineClock() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved && timeControls.some(clock => clock.id === saved)) return saved;
  } catch { /* Storage may be disabled. */ }
  return "180:0";
}

export default function TimeControlPicker({value, onChange}: {value: string; onChange: (id: string) => void}) {
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const current = timeControls.find(clock => clock.id === value)!;

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!picker.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    picker.current?.scrollIntoView({block:"nearest"});
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  function choose(id: string) {
    onChange(id);
    try { localStorage.setItem(storageKey, id); } catch { /* Keep in memory. */ }
    setOpen(false);
    trigger.current?.focus();
  }

  return <div ref={picker} className="clock-picker" role="group" aria-label="Time control"
    onKeyDown={event => {
      if (event.key === "Escape" && open) {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <button ref={trigger} className="clock-trigger" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <TimeCategoryIcon group={current.group} size={20}/><strong>{current.label}</strong><span>{current.group}</span><ChevronDown size={17}/>
    </button>
    {open && <div className="clock-options">
      {timeGroups.map(({name}) => <div key={name} role="group" aria-label={name}>
        <span><TimeCategoryIcon group={name} size={16}/>{name}</span>
        <div className="clock-presets">
          {timeControls.filter(clock => clock.group === name).map(clock =>
            <button key={clock.id} aria-pressed={value === clock.id} onClick={()=>choose(clock.id)}>
              {clock.label}
            </button>)}
        </div>
      </div>)}
    </div>}
  </div>;
}
