import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import type { VariationAction } from "../lib/variations";

export function useVariationMenu(
  edit: (target: string[], action: VariationAction, line: string[]) => void,
) {
  const [menu, setMenu] = useState<{
    target: string[];
    line: string[];
    anchor: HTMLElement;
  }>();
  const popup = useRef<HTMLDivElement>(null);
  function open(
    event: MouseEvent<HTMLElement>,
    target: string[],
    line = target,
  ) {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ anchor: event.currentTarget, target, line });
  }
  useLayoutEffect(() => {
    const el = popup.current;
    if (!menu || !el) return;
    const anchor = menu.anchor;
    function reposition() {
      if (!el) return;
      const rect = anchor.getBoundingClientRect();
      el.style.left =
        Math.max(
          8,
          Math.min(
            rect.left,
            document.documentElement.clientWidth - el.offsetWidth - 8,
          ),
        ) + "px";
      el.style.top =
        Math.max(8, Math.min(rect.bottom, innerHeight - 8 - el.offsetHeight)) +
        "px";
    }
    reposition();
    el.querySelector("button")?.focus({ preventScroll: true });
    function close() {
      setMenu(undefined);
    }
    function outside(e: Event) {
      if (e.type === "focusin" && anchor.contains(e.target as Node)) return;
      if (!el?.contains(e.target as Node)) close();
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close();
        menu?.anchor.focus({ preventScroll: true });
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key);
    document.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key);
      document.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [menu]);
  function choose(action: VariationAction) {
    if (menu) edit(menu.target, action, menu.line);
    setMenu(undefined);
  }
  const element =
    menu &&
    createPortal(
      <div
        ref={popup}
        className="review-menu"
        role="group"
        aria-label="Alternate move options"
        onContextMenu={(e) => e.preventDefault()}
      >
        <button type="button" onClick={() => choose("promote")}>
          Promote
        </button>
        <button type="button" onClick={() => choose("main")}>
          Make main line
        </button>
        <button type="button" onClick={() => choose("delete")}>
          Delete move
        </button>
        <button type="button" onClick={() => choose("clear")}>
          Clear all alternates
        </button>
      </div>,
      menu.anchor.closest(".app") ?? document.body,
    );
  return { open, element };
}
