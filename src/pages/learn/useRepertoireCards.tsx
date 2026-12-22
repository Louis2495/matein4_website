import { useState, type HTMLAttributes } from "react";
import { ArrowDown, ArrowUp, GripVertical, ClipboardPaste, Copy, Folder, FolderPlus, MoreHorizontal, Scissors, Trash2 } from "lucide-react";
import { useApp } from "../../lib/context";
import { uid } from "../../lib/store";
import type { Repertoire } from "../../lib/types";
import { Button, IconButton, Modal } from "../../components/UI";

type Group = { family: string; lines: Repertoire[] };
type Item = { family: string; line?: Repertoire };
type Target = { folder: string; family?: string; before?: string };
type Menu = { x: number; y: number; item?: Item; target: Target };
const same = (a: Item | undefined, b: Item) => a?.family === b.family && a.line?.id === b.line?.id;

export function useRepertoireCards(groups: Group[], folder: string, openFolder: (id: string) => void) {
  const { library, setLibrary, notify } = useApp();
  const categories = library.repertoireCategories;
  const locations = categories?.locations ?? {};
  const folders = [{ id: "", name: "Home" }, ...categories?.folders ?? []];
  const name = (family: string) => categories?.names?.[family] || family;
  const label = (item: Item) => item.line?.name ?? name(item.family);
  const [selected, select] = useState<Item>();
  const [clipboard, setClipboard] = useState<{ item: Item; cut: boolean }>();
  const [drag, setDrag] = useState<Item>();
  const [over, setOver] = useState<string>();
  const [menu, setMenu] = useState<Menu>();
  const [draft, setDraft] = useState<string>();
  const [deleting, setDeleting] = useState<Item>();
  const groupFor = (item: Item) => groups.find(group => group.family === item.family);
  const contents = (item: Item) => item.line ? [item.line] : groupFor(item)?.lines ?? [];
  const destination = (item?: Item): Target => ({ folder, family: item?.family });

  function reorder(family: string, target: string) {
    if (family === target) return;
    const order = groups.map(group => group.family);
    const start = order.indexOf(family), end = order.indexOf(target);
    if (start < 0 || end < 0) return;
    order.splice(start, 1);
    order.splice(end, 0, family);
    setLibrary(current => ({
      ...current,
      repertoireCategories: { ...current.repertoireCategories, order },
    }));
    setMenu(undefined);
    notify(`Moved ${name(family)} ${start < end ? "below" : "above"} ${name(target)}.`);
  }

  function transfer(item: Item, target: Target, copy: boolean) {
    if (!item.line && !copy && target.family && (locations[item.family] ?? "") === target.folder) {
      reorder(item.family, target.family);
      return;
    }
    const source = contents(item);
    const ids = new Set(source.map(line => line.id));
    const family = item.family;
    const title = name(family);
    const newId = uid();
    const matching = groups.find(group => (locations[group.family] ?? "") === target.folder && name(group.family) === title);
    // A single line keeps its category in the destination unless dropped on a specific category.
    const dest = item.line ? target.family ?? matching?.family ?? newId : copy ? newId : family;
    const moved = source.map(line => ({
      ...line, category: dest,
      ...(copy && { id: uid(), name: item.line && dest === family ? line.name + " (copy)" : line.name }),
    }));
    setLibrary(current => {
      const meta = { ...current.repertoireCategories };
      let repertoire = current.repertoire;
      if (dest === newId) {
        meta.names = { ...meta.names, [dest]: title + (matching ? " (copy)" : "") };
        meta.added = [...meta.added ?? [], dest];
      }
      meta.locations = { ...meta.locations, [dest]: target.folder };
      if (!copy) repertoire = repertoire.filter(line => !ids.has(line.id));
      if (item.line && target.before && (copy || target.before !== item.line.id)) {
        const order = (groups.find(group => group.family === dest)?.lines ?? []).map(line => line.id);
        const index = order.indexOf(target.before);
        const next = order.filter(id => id !== moved[0].id);
        next.splice(index, 0, moved[0].id);
        meta.lineOrder = { ...meta.lineOrder, [dest]: next };
      }
      return { ...current, repertoire: [...repertoire, ...moved], repertoireCategories: meta };
    });
    select(undefined);
    setMenu(undefined);
    notify(copy ? "Copied to repertoire." : "Moved in repertoire.");
  }

  function paste(target: Target) {
    if (!clipboard) return;
    transfer(clipboard.item, target, !clipboard.cut);
    if (clipboard.cut) setClipboard(undefined);
  }
  function store(item: Item, cut: boolean) {
    document.querySelector<HTMLElement>(".repertoire-families [aria-current=true]")?.focus({ preventScroll: true });
    setClipboard({ item, cut });
    setMenu(undefined);
  }
  function remove(item: Item) {
    const ids = new Set(contents(item).map(line => line.id));
    setLibrary(current => {
      const meta = { ...current.repertoireCategories };
      if (!item.line) {
        meta.added = meta.added?.filter(key => key !== item.family);
        meta.order = meta.order?.filter(key => key !== item.family);
        const withoutFamily = <T,>(map: Record<string, T> = {}) => {
          const next = { ...map };
          delete next[item.family];
          return next;
        };
        meta.names = withoutFamily(meta.names);
        meta.locations = withoutFamily(meta.locations);
        meta.lineOrder = withoutFamily(meta.lineOrder);
      }
      return { ...current, repertoire: current.repertoire.filter(line => !ids.has(line.id)), repertoireCategories: meta };
    });
    if (clipboard?.item.family === item.family) setClipboard(undefined);
    select(undefined);
    setDeleting(undefined);
    notify(item.line ? "Line deleted." : "Category deleted.");
  }
  function requestDelete(item: Item) {
    setMenu(undefined);
    setDeleting(item);
  }
  function showMenu(x: number, y: number, target: Target, item?: Item) {
    select(item);
    setMenu({ x: Math.max(8, Math.min(x, innerWidth - 190)), y: Math.max(8, Math.min(y, innerHeight - 290)), target, item });
  }
  function dropProps(target: Target, key: string): HTMLAttributes<HTMLElement> {
    return {
      "aria-dropeffect": over === key ? "move" : undefined,
      onDragOver(event) {
        if (!drag) return;
        event.stopPropagation();
        event.preventDefault();
        setOver(key);
      },
      onDragLeave(event) {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(undefined);
      },
      onDrop(event) {
        if (!drag) return;
        event.stopPropagation();
        event.preventDefault();
        if (same(clipboard?.item, drag)) setClipboard(undefined);
        transfer(drag, target, false);
        setDrag(undefined);
        setOver(undefined);
      },
    };
  }
  function card(item: Item): HTMLAttributes<HTMLElement> {
    return {
      ...dropProps({ ...destination(item), before: item.line?.id }, item.line?.id ?? item.family),
      draggable: true, tabIndex: 0,
      "aria-current": same(selected, item) || undefined,
      style: clipboard?.cut && same(clipboard.item, item) ? { opacity: .55 } : undefined,
      onDragStart(event) {
        event.stopPropagation();
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", label(item));
        setDrag(item);
      },
      onDragEnd() { setDrag(undefined); setOver(undefined); },
      onFocus(event) {
        if (event.target === event.currentTarget || event.target.tagName === "SUMMARY") select(item);
      },
      onClick(event) {
        event.stopPropagation();
        if (!(event.target as Element).closest("button")) {
          select(item);
          event.currentTarget.focus({ preventScroll: true });
        }
      },
      onContextMenu(event) {
        event.stopPropagation();
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        showMenu(event.clientX, event.clientY, destination(item), item);
      },
    };
  }
  const container: HTMLAttributes<HTMLDivElement> = {
    onKeyDown(event) {
      if ((event.target as Element).closest("input,textarea,select,[contenteditable],dialog") || event.defaultPrevented) return;
      const key = event.key.toLowerCase();
      if (key === "escape") {
        setMenu(undefined);
        setClipboard(undefined);
        select(undefined);
      } else if (event.ctrlKey || event.metaKey) {
        if (key === "v" && clipboard) paste(menu?.target ?? destination(selected));
        else if (selected && (key === "c" || key === "x")) store(selected, key === "x");
        else return;
      } else if (selected && !event.repeat && (key === "delete" || key === "backspace")) requestDelete(selected);
      else return;
      event.preventDefault();
      event.stopPropagation();
    },
  };
  const more = (item: Item) => <IconButton label={`Actions for ${label(item)}`} onClick={event => {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    showMenu(rect.left, rect.bottom, destination(item), item);
  }}><MoreHorizontal size={18} /></IconButton>;
  const create = <Button className="secondary" onClick={() => setDraft("")}><FolderPlus size={16} /> Create folder</Button>;
  const navigation = (folders.length > 1 || clipboard) && <div className="rep-folders" role="group" aria-label="Repertoire folders">
    {folders.map(entry => <button key={entry.id} type="button" aria-pressed={folder === entry.id}
      {...dropProps({ folder: entry.id }, entry.id)}
      onClick={() => { select(undefined); openFolder(entry.id); }}
      onContextMenu={event => {
        if (!clipboard) return;
        event.preventDefault();
        showMenu(event.clientX, event.clientY, { folder: entry.id });
      }}>
      <Folder size={16} />{entry.name}
    </button>)}
    {clipboard && <Button className="secondary" onClick={() => paste({ folder })}><ClipboardPaste size={16} /> Paste {label(clipboard.item)}</Button>}
  </div>;
  const grip = (family: string) => (
    <span className="repertoire-category-grip" aria-hidden="true" title="Drag to reorder"
      onClick={event => event.preventDefault()}
      onPointerDown={event => {
        if (event.pointerType !== "touch") return;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        if (event.pointerType !== "touch" || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(".opening-family");
        setOver(target?.dataset.family);
      }}
      onPointerUp={event => {
        if (event.pointerType !== "touch") return;
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(".opening-family");
        if (target?.dataset.family) reorder(family, target.dataset.family);
        setOver(undefined);
      }}
      onPointerCancel={() => setOver(undefined)}>
      <GripVertical size={18} />
    </span>
  );
  const siblings = groups.filter(group => (locations[group.family] ?? "") === folder);
  const index = menu?.item && !menu.item.line ? siblings.findIndex(group => group.family === menu.item?.family) : -1;
  const dialogs = <>
    {menu && <div className="rep-menu-layer" onClick={() => setMenu(undefined)} onContextMenu={event => { event.preventDefault(); setMenu(undefined); }}>
      <div className="rep-menu" style={{ left: menu.x, top: menu.y }}>
        {menu.item && <>
          <button autoFocus onClick={() => store(menu.item!, false)}><Copy size={16} />Copy</button>
          <button onClick={() => store(menu.item!, true)}><Scissors size={16} />Cut</button>
          {index > 0 && <button onClick={() => reorder(siblings[index].family, siblings[index - 1].family)}>
            <ArrowUp size={16} />Move up
          </button>}
          {index >= 0 && index < siblings.length - 1 && <button onClick={() => reorder(siblings[index].family, siblings[index + 1].family)}>
            <ArrowDown size={16} />Move down
          </button>}
          <button onClick={() => requestDelete(menu.item!)}><Trash2 size={16} />Delete</button>
        </>}
        {clipboard && <button onClick={() => paste(menu.target)}><ClipboardPaste size={16} />Paste</button>}
      </div>
    </div>}
    {draft !== undefined && <Modal title="Create folder" onClose={() => setDraft(undefined)}>
      <form onSubmit={event => {
        event.preventDefault();
        const id = uid();
        const title = draft.trim();
        if (!title) return;
        setLibrary(current => ({ ...current, repertoireCategories: {
          ...current.repertoireCategories, folders: [...current.repertoireCategories?.folders ?? [], { id, name: title }],
        }}));
        setDraft(undefined);
      }}>
        <input autoFocus aria-label="Folder name" placeholder="Folder name" maxLength={60} value={draft} onChange={e => setDraft(e.target.value)} />
        <div className="button-row"><Button type="submit" disabled={!draft.trim() || folders.some(f => f.name.toLowerCase() === draft.trim().toLowerCase())}>Create</Button></div>
      </form>
    </Modal>}
    {deleting && <Modal title={deleting.line ? "Delete line?" : "Delete category?"} onClose={() => setDeleting(undefined)}>
      <p>Delete “{label(deleting)}”{!deleting.line && ` and all its lines (${contents(deleting).length})`}?</p>
      <div className="button-row">
        <Button className="secondary" onClick={() => setDeleting(undefined)}>Cancel</Button>
        <Button onClick={() => remove(deleting)}>Delete</Button>
      </div>
    </Modal>}
  </>;
  return { card, grip, more, container, create, navigation, dialogs };
}
