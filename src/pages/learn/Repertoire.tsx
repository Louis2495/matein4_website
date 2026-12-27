import { boardViewportHeight } from "../../lib/boardViewport";
import { PgnActions } from "../../components/PgnActions";
import { useBackup } from "../../lib/accountBackup";
import { useRepertoireCards } from "./useRepertoireCards";
import { resolvePlayColor } from "../../lib/playColor";
import { groupByOpening, openingFamily, repertoireFamilyLookup } from "../../lib/openingFamilies";
import { exportRepertoire, repertoirePaths, uci } from "../../lib/repertoire";
import { RepertoireInbox, ShareWithFriend } from "./RepertoireFriends";
import RepertoireEditor, { RepertoireImport } from "./RepertoireEditor";
import { usePremoves } from "../../lib/usePremoves";
import PremoveQueue from "../../components/PremoveQueue";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import {
  Plus,
  GraduationCap,
  RotateCcw,
  Lightbulb,
  Download,
  ArrowLeft,
  Pencil,
  Share2,
} from "lucide-react";
import { useApp } from "../../lib/context";
import { download, hintColor, initialFen, uid, useData } from "../../lib/store";
import type { Library, Opening, Repertoire as Line } from "../../lib/types";
import { Board } from "../../components/Board";
import {
  Card,
  ChoiceSelect,
  Button,
  Empty,
  Field,
  IconButton,
  Modal,
} from "../../components/UI";
function positionKey(fen: string) {
  return fen.split(" ", 4).join(" ");
}
export default function Repertoire() {
  const { library, detail, navigate } = useApp();
  const [folder, setFolder] = useState("");
  const [training, setTraining] = useState<Line | null>(null);
  const [trainingPlan, setTrainingPlan] = useState<Line[] | null>(null);
  const route = detail.slice("repertoire".length + 1);
  const back = () => navigate("learn", "repertoire");
  if (route === "new" || route.startsWith("new/")) {
    return <RepertoireEditor key={route} folder={folder} category={route.startsWith("new/") ? route.slice(4) : undefined} onBack={back} />;
  }
  if (route === "import") return <RepertoireImport key={route} folder={folder} onBack={back} />;
  if (route.startsWith("shared/")) return <RepertoireImport key={route} folder={folder} onBack={back} sharedPgn={route.slice(7)} />;
  if (route.startsWith("edit/")) {
    const line = library.repertoire.find(line => line.id === route.slice(5));
    return line ? <RepertoireEditor key={route} line={line} onBack={back} /> :
      <Card><p>That repertoire line is unavailable.</p><Button onClick={back}>Back to repertoire</Button></Card>;
  }
  const add = () => navigate("learn", "repertoire:new");
  if (trainingPlan) return <RepertoireTrainingSession lines={trainingPlan} onClose={() => setTrainingPlan(null)} />;
  if (training)
    return (
      <RepertoireTrainer line={training} onClose={() => setTraining(null)} />
    );
  return <RepertoireLines folder={folder} setFolder={setFolder} onTrain={setTraining} onTrainAll={setTrainingPlan} onAdd={add} />;
}

type CategoryEdit = { family?: string; draft: string };

function RepertoireLines({ onTrain, onTrainAll, onAdd, folder, setFolder }: {
  folder: string; setFolder: (id: string) => void;
  onTrain: (line: Line) => void;
  onTrainAll: (lines: Line[]) => void;
  onAdd: () => void;
}) {
  const { library, setLibrary, navigate, notify } = useApp();
  const { data: openings } = useData<Opening[]>("openings");
  const backup = useBackup();
  const categories = library.repertoireCategories;
  const [edit, setEdit] = useState<CategoryEdit | null>(null);
  const [sharing, setSharing] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const defaultGroups = useMemo(() => {
    const groups = groupByOpening(library.repertoire, repertoireFamilyLookup(openings ?? []));
    const existing = new Set(groups.map(group => group.family));
    for (const family of categories?.added ?? []) {
      if (!existing.has(family)) groups.push({ family, lines: [] });
    }
    return groups.sort((a, b) => (a.family === "Other lines" ? 1 : 0) - (b.family === "Other lines" ? 1 : 0) || (categories?.names?.[a.family] ?? a.family).localeCompare(categories?.names?.[b.family] ?? b.family));
  }, [library.repertoire, openings, categories?.added, categories?.names]);
  const positions = new Map(categories?.order?.map((family, index) => [family, index]));
  const unranked = positions.size;
  const groups = defaultGroups.map(group => ({ ...group })).sort((a, b) =>
    (positions.get(a.family) ?? unranked) - (positions.get(b.family) ?? unranked));
  for (const group of groups) {
    const order = new Map(categories?.lineOrder?.[group.family]?.map((id, i) => [id, i]));
    group.lines = [...group.lines].sort((a, b) =>
      (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) || a.name.localeCompare(b.name));
  }
  const trainingLines = groups.flatMap(group => group.lines.filter(line => line.moves.length));
  const categoryName = (family: string) => categories?.names?.[family] || family;
  const updateCategories = (update: (current: NonNullable<Library["repertoireCategories"]>) => NonNullable<Library["repertoireCategories"]>) =>
    setLibrary(current => ({ ...current, repertoireCategories: update(current.repertoireCategories ?? {}) }));
  const { data: lessons, error: lessonsError } = useData<Opening[]>("lessons");
  const [query, setQuery] = useState("");
  const [color, setColor] = useState("all");
  const term = query.trim().toLowerCase();
  const reference = useMemo(() => new Map(groupByOpening(
    (lessons ?? []).filter(line => !line.continuation),
    line => openingFamily(line.name),
  ).map(({family, lines}) => [family, lines])), [lessons]);
  const matchesColor = (line: Line) => color === "all" || line.side === color;
  const matchesSearch = (family: string, name: string, line = "") =>
    !term || `${name} ${family} ${line}`.toLowerCase().includes(term);
  const cards = useRepertoireCards(groups, folder, id => {
    setFolder(id);
    setQuery("");
    setColor("all");
  });
  const here = groups.filter(group => (categories?.locations?.[group.family] ?? "") === folder);
  const visible = here.map(group => ({
    ...group,
    empty: !group.lines.length,
    trainable: group.lines.filter(line => line.moves.length > 0),
    lines: group.lines.filter(line =>
      matchesColor(line) && matchesSearch(group.family, categoryName(group.family), line.name)),
  })).filter(group => group.lines.length ||
    (group.empty && matchesSearch(group.family, categoryName(group.family))));

  const categoryDraft = edit?.draft.trim() ?? "";
  const duplicate = !!edit && here.some(group => group.family !== edit.family &&
    categoryName(group.family).toLowerCase() === categoryDraft.toLowerCase());

  function saveCategory() {
    if (!edit || !categoryDraft || duplicate) return;
    const family = edit.family ?? uid();
    updateCategories(current => ({
      ...current,
      names: { ...current.names, [family]: categoryDraft },
      ...(!edit.family && {
        added: [...(current.added ?? []), family],
        locations: { ...current.locations, [family]: folder },
      }),
    }));
    const lines = here.find(group => group.family === family)?.lines ?? [];
    if (!matchesSearch(family, categoryDraft) &&
        !lines.some(line => matchesColor(line) && matchesSearch(family, categoryDraft, line.name))) {
      setQuery("");
    }
    setEdit(null);
  }
  return (
    <div className="repertoire-page" {...cards.container}>
      {cards.dialogs}
      {edit && <Modal title={edit.family ? "Rename category" : "Add opening category"} onClose={() => setEdit(null)}>
        <form onSubmit={event => { event.preventDefault(); saveCategory(); }}>
          <Field label="Category name">
            <input autoFocus required maxLength={80} placeholder="e.g. Sicilian Defense"
              value={edit.draft} onChange={event => setEdit({ ...edit, draft: event.target.value })} />
          </Field>
          {duplicate && <p role="alert">This folder already has a category with that name.</p>}
          <div className="button-row">
            <Button type="button" className="secondary" onClick={() => setEdit(null)}>Cancel</Button>
            <Button type="submit" disabled={!categoryDraft || duplicate}>{edit.family ? "Save" : "Create"}</Button>
          </div>
        </form>
      </Modal>}
      <div className="repertoire-controls">
        <div className="section-toolbar repertoire-toolbar">
          <h2 className="repertoire-heading">Your repertoire</h2>
          <div className="button-row">
            {cards.create}
            <Button className="secondary" aria-haspopup="dialog" onClick={() => setEdit({ draft: "" })}>
              <Plus size={16} /> Add category
            </Button>
            <Button className="secondary" aria-haspopup="dialog" onClick={() => setShowSuggestions(true)}>Suggestions</Button>
            {library.repertoire.some(line => line.moves.length > 0) && <Button className="secondary" onClick={() => setSharing(true)}>
              <Share2 size={16} /> Share
            </Button>}
            <Button className="secondary" onClick={() => navigate("learn", "repertoire:import")}>
              <Download size={16} /> Import
            </Button>
            <Button className={trainingLines.length ? "secondary" : ""} onClick={onAdd}><Plus size={16} /> Add line</Button>
            {!!trainingLines.length && <Button onClick={() => onTrainAll(trainingLines)}>
              <GraduationCap size={16} /> Train everything
            </Button>}
          </div>
        </div>
        {!!groups.length && <div className="repertoire-browse">
          <div className="repertoire-color-toggle">
            <ChoiceSelect aria-label="Repertoire color" value={color} onChange={event => setColor(event.target.value)}>
              <option value="all">Both</option><option value="w">White</option><option value="b">Black</option>
            </ChoiceSelect>
          </div>
          <input aria-label="Search repertoire" type="search" placeholder="Search openings or lines" value={query}
            onChange={event => setQuery(event.target.value)} />
        </div>}
      </div>
      {backup && !library.repertoire.length && <p className="caption">
        Missing saved lines? On the device you used before, open <button className="text-link" onClick={()=>navigate("profile")}>Account → Recover browser data</button>.
      </p>}
      <RepertoireInbox />
      {sharing && <RepertoireShare groups={groups.map(({ family, lines }) => ({
        name: categoryName(family), family, lines: lines.filter(line => line.moves.length > 0),
      })).filter(group => group.lines.length)} onClose={() => setSharing(false)} />}
      {showSuggestions && <RepertoireSuggestions
        reference={reference}
        repertoire={library.repertoire}
        savedFamilies={new Set(groups.map(group => group.family))}
        categoryName={categoryName}
        loading={!lessons && !lessonsError}
        error={lessonsError}
        initialSide={color === "b" ? "b" : "w"}
        onClose={() => setShowSuggestions(false)}
        onAdd={(families, lines, side) => {
          const placeholders = lines.map(({ family, lesson }): Line => ({
            id: uid(), name: lesson.name, category: family, suggestionId: lesson.id,
            initial: initialFen, side, moves: [],
          }));
          setLibrary(current => ({
            ...current,
            repertoire: [...current.repertoire, ...placeholders.filter(line =>
              !current.repertoire.some(saved => saved.side === line.side && saved.suggestionId === line.suggestionId))],
            repertoireCategories: {
              ...current.repertoireCategories,
              added: [...new Set([...(current.repertoireCategories?.added ?? []), ...families])],
            },
          }));
          setShowSuggestions(false);
          notify("Added to your repertoire.");
        }}
      />}
      {cards.navigation}
      {!here.length && (folder || categories?.folders?.length) ? (
        <div>
          <p className="muted">This folder is empty. Drag a line or category onto its folder tab, or paste it here.</p>
          {folder && <Button className="secondary" onClick={() => {
            updateCategories(current => ({
              ...current, folders: current.folders?.filter(entry => entry.id !== folder),
              locations: Object.fromEntries(Object.entries(current.locations ?? {}).filter(([, id]) => id !== folder)),
            }));
            setFolder("");
          }}>Remove empty folder</Button>}
        </div>
      ) : !groups.length ? (
        <Card>
          <Empty
            icon={<GraduationCap size={35} />}
            title="No saved lines"
            description="Build a line and train either color."
          >
            <Button onClick={onAdd}>Build repertoire</Button>
          </Empty>
        </Card>
      ) : visible.length ? (
        <div className="repertoire-families">
          {visible.map(({ family, lines, trainable }) => (
            <section key={family} {...cards.card({family})} className="opening-family" data-family={family} aria-label={categoryName(family)}>
              <details open>
                <summary className="repertoire-family-heading">
                  {cards.grip(family)}
                  <span className="repertoire-family-title">
                    <span className="repertoire-family-name">{categoryName(family)}</span>
                    <small>{lines.length ? `${lines.length} ${lines.length === 1 ? "line" : "lines"}` : "Empty"}</small>
                  </span>
                  <IconButton label={`Rename ${categoryName(family)}`} onClick={event => {
                    event.preventDefault();
                    setEdit({ family, draft: categoryName(family) });
                  }}><Pencil size={16} /></IconButton>
                  <Button className="repertoire-category-train" aria-label={`Train ${categoryName(family)}`}
                    disabled={!trainable.length}
                    onClick={event => {
                      event.preventDefault();
                      onTrainAll(trainable);
                    }}>
                    <GraduationCap size={16} /> Train
                  </Button>
                  <span className="repertoire-section-action" aria-hidden="true"><span>Show lines</span><span>Hide lines</span></span>
                  {cards.more({family})}
                </summary>
                <div className="repertoire-grid">
                  {!lines.length && <div className="button-row repertoire-empty-category">
                    <Button className="secondary" onClick={() => navigate("learn", "repertoire:new/" + family)}>
                      <Plus size={16} /> Add line to {categoryName(family)}
                    </Button>
                  </div>}
                  {lines.map((line) => (
                    <Card key={line.id} {...cards.card({family, line})} className="repertoire-line">
                      <div className="repertoire-line-info">
                        <h3>{line.name}</h3>
                        <div className="repertoire-line-meta">
                          <span className="repertoire-line-color" data-color={line.side}>
                            {line.side === "w" ? "White" : "Black"}
                          </span>
                          <span>{line.moves.length ? `${Math.ceil(line.moves.length / 2)} moves` : "Empty"}</span>
                        </div>
                      </div>
                      <div className="button-row">
                        {line.moves.length > 0 && <Button onClick={() => onTrain(line)}>
                          <GraduationCap size={15} />
                          Train
                        </Button>}
                        <Button className="secondary" onClick={() => navigate("learn", "repertoire:edit/" + line.id)}>
                          Edit
                        </Button>
                        {line.moves.length > 0 && <IconButton
                          label={`Export ${line.name}`}
                          onClick={() => download("repertoire.pgn", exportRepertoire(line), "application/x-chess-pgn")}
                        >
                          <Download size={16} />
                        </IconButton>}
                        {cards.more({family, line})}
                      </div>
                    </Card>
                  ))}
                </div>
              </details>
            </section>
          ))}
        </div>
      ) : <p className="muted">No repertoire lines match these filters.</p>}
    </div>
  );
}

function RepertoireShare({ groups, onClose }: {
  groups: { family: string; name: string; lines: Line[] }[];
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [message, setMessage] = useState("");
  const lines = groups.flatMap(group => group.lines).filter(line => selected.includes(line.id));

  const pgn = lines.map(exportRepertoire).join("\n");

  function toggle(ids: string[], checked: boolean) {
    setSelected(current => checked ? [...new Set([...current, ...ids])] : current.filter(id => !ids.includes(id)));
    setLink("");
    setMessage("");
  }

  async function share() {
    const url = new URL(window.location.href);
    url.hash = "learn/repertoire:shared/" + encodeURIComponent(pgn);
    if (url.href.length > 8000) {
      setMessage("This selection is too large for a link. Download the PGN to send it, or select fewer lines.");
      return;
    }
    setLink(url.href);
    try {
      await navigator.clipboard.writeText(url.href);
      setMessage("Link copied.");
    } catch {
      setMessage("Select and copy the link below.");
    }
  }

  return <Modal title="Share repertoire" onClose={onClose}>
    <p className="caption">Choose the lines or opening categories you want to share.</p>
    <div className="repertoire-share-selection">
      {groups.map(group => <fieldset key={group.family}>
        <legend>{group.name}</legend>
        <label className="repertoire-share-all">
          <input type="checkbox" aria-label={`Select all lines in ${group.name}`}
            checked={group.lines.every(line => selected.includes(line.id))}
            onChange={event => toggle(group.lines.map(line => line.id), event.target.checked)} />
          Select all lines
        </label>
        {group.lines.map(line => <label key={line.id}>
          <input type="checkbox" checked={selected.includes(line.id)}
            onChange={event => toggle([line.id], event.target.checked)} />
          {line.name}
        </label>)}
      </fieldset>)}
    </div>
    <ShareWithFriend pgn={pgn} onSent={onClose} />
    <div className="button-row repertoire-share-export">
      <Button className="secondary" disabled={!lines.length} onClick={() => void share()}>Copy link</Button>
      <PgnActions key={JSON.stringify(selected)} filename="repertoire.pgn" getPgn={() => pgn} disabled={!lines.length} />
    </div>
    {message && <p role="status" className="caption">{message}</p>}
    {link && <Field label="Share link"><input readOnly value={link} onFocus={event => event.target.select()} /></Field>}
  </Modal>;
}

function RepertoireSuggestions({ reference, repertoire, savedFamilies, categoryName,
  loading, error, initialSide, onClose, onAdd }: {
  reference: Map<string, Opening[]>;
  repertoire: Line[];
  savedFamilies: Set<string>;
  categoryName: (family: string) => string;
  loading: boolean;
  error: string;
  initialSide: Line["side"];
  onClose: () => void;
  onAdd: (families: string[], lines: { family: string; lesson: Opening }[], side: Line["side"]) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [side, setSide] = useState(initialSide);
  const sideLines = repertoire.filter(line => line.side === side);
  const savedSuggestions = new Set(sideLines.map(line => line.suggestionId));
  const start = initialFen.split(" ").slice(0, 4).join(" ");
  const paths = sideLines.filter(line => line.initial.split(" ").slice(0, 4).join(" ") === start)
    .flatMap(repertoirePaths);
  const families = [...reference].sort(([a], [b]) => a.localeCompare(b));
  const missingCategories = families.filter(([family]) => !savedFamilies.has(family));
  const missingLines = families.map(([family, lessons]) => [family, lessons.filter(lesson =>
    !savedSuggestions.has(lesson.id) &&
    !paths.some(path => lesson.moves.every((move, index) => path[index] === move)))] as const)
    .filter(([, lessons]) => lessons.length);
  const check = (id: string, label: string) => <label key={id}>
    <input type="checkbox" checked={selected.includes(id)} onChange={event => {
      const checked = event.target.checked;
      setSelected(current => checked ? [...current, id] : current.filter(item => item !== id));
    }} />
    {label}
  </label>;
  const categoriesToAdd = missingCategories.filter(([family]) => selected.includes("category:" + family)).map(([family]) => family);
  const linesToAdd = missingLines.flatMap(([family, lessons]) =>
    lessons.filter(lesson => selected.includes("line:" + lesson.id)).map(lesson => ({ family, lesson })));
  const count = categoriesToAdd.length + linesToAdd.length;

  return <Modal title="Repertoire suggestions" onClose={onClose} wide>
    {error ? <p>Opening suggestions could not be loaded.</p> : loading ? <p>Loading suggestions…</p> : <>
      <p className="caption">Select categories and lines to add as empty placeholders.</p>
      <ChoiceSelect aria-label="Color for new lines" value={side}
        onChange={event => setSide(resolvePlayColor(event.target.value))}>
        <option value="w">White</option><option value="b">Black</option><option value="random">Random</option>
      </ChoiceSelect>
      <div className="repertoire-suggestions">
        <section>
          <h3>Missing opening categories</h3>
          {missingCategories.length ? missingCategories.map(([family]) => check("category:" + family, categoryName(family)))
            : <p className="caption">No missing opening categories.</p>}
        </section>
        <section>
          <h3>Suggested missing lines</h3>
          {missingLines.length ? missingLines.map(([family, lessons]) => <details key={family}>
            <summary><span>{categoryName(family)} ({lessons.length})</span>
              <span className="repertoire-section-action" aria-hidden="true"><span>Show</span><span>Hide</span></span>
            </summary>
            {lessons.map(lesson => check("line:" + lesson.id, lesson.name))}
          </details>) : <p className="caption">No missing lesson lines.</p>}
        </section>
      </div>
      <div className="button-row">
        <Button disabled={!count} onClick={() => onAdd(categoriesToAdd, linesToAdd, side)}>
          Add selected{count ? ` (${count})` : ""}
        </Button>
      </div>
    </>}
  </Modal>;
}

type ContinuationIndex = Map<string, { line: Line; index: number; move: string }[]>;

function indexContinuations(lines: Line[], side?: Line["side"]): ContinuationIndex {
  const positions: ContinuationIndex = new Map();
  for (const saved of lines) {
    if ((side && saved.side !== side) || !saved.moves.length) continue;
    for (const moves of repertoirePaths(saved)) {
      const branch = { ...saved, moves };
      const board = new Chess(saved.initial);
      for (const [index, move] of moves.entries()) {
        const position = saved.side + positionKey(board.fen());
        const choices = positions.get(position) ?? [];
        if (!choices.length) positions.set(position, choices);
        choices.push({ line: branch, index, move });
        board.move(move);
      }
    }
  }
  return positions;
}

function RepertoireTrainingSession({ lines, onClose }: { lines: Line[]; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const continuations = useMemo(() => indexContinuations(lines), [lines]);
  const final = index === lines.length - 1;
  return <RepertoireTrainer key={lines[index].id} line={lines[index]} onClose={onClose}
    session={{
      continuations,
      progress: `Line ${index + 1} of ${lines.length}`,
      nextLabel: final ? "Finish training" : "Next line",
      advance: final ? onClose : () => setIndex(current => current + 1),
    }} />;
}

export function RepertoireTrainer({
  line,
  onClose,
  lines,
  session,
}: {
  line: Line;
  onClose: () => void;
  lines?: Line[];
  session?: { continuations: ContinuationIndex; progress: string; nextLabel: string; advance: () => void };
}) {
  const { library, appearance } = useApp();
  const [fen, setFen] = useState(line.initial),
    [active, setActive] = useState(line),
    [cursor, setCursor] = useState(0),
    [assisted, setAssisted] = useState(false),
    [done, setDone] = useState(false),
    [message, setMessage] = useState(""),
    [hint, setHint] = useState(""),
    [restartCount, setRestartCount] = useState(0);
  const layoutRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const yourTurn = fen.split(" ")[1] === line.side;
  const legalMoves = useMemo(
    () => yourTurn && !done ? new Chess(fen).moves({ verbose: true }).map(uci) : [],
    [fen, yourTurn, done],
  );
  const continuations = useMemo(
    () => session?.continuations ?? indexContinuations(lines ?? library.repertoire, line.side),
    [session?.continuations, lines, library.repertoire, line.side],
  );
  const positionChoices = continuations.get(line.side + positionKey(fen)) ?? [];
  const choices = session ? positionChoices.filter(choice => choice.line.id === line.id) : positionChoices;

  useLayoutEffect(() => {
    const layout = layoutRef.current;
    const panel = panelRef.current;
    const workspace = layout?.closest(".workspace");
    const frame = layout?.querySelector(".board-frame");
    if (!layout || !panel || !workspace || !frame) return;
    const readHeight = boardViewportHeight();
    const measure = () => {
      const viewportHeight = readHeight();
      const top = layout.getBoundingClientRect().top + window.scrollY;
      const bottom = parseFloat(getComputedStyle(workspace).paddingBottom);
      const stacked = window.matchMedia("(max-width: 760px)").matches;
      const panelSpace = stacked ? panel.offsetHeight + 10 : 0;
      const frameStyle = getComputedStyle(frame);
      const materialSpace = parseFloat(frameStyle.paddingTop) + parseFloat(frameStyle.paddingBottom);
      const budget = Math.max(80, Math.floor(viewportHeight - top - bottom - panelSpace - materialSpace));
      const limit = `${budget}px`;
      if (layout.style.getPropertyValue("--training-board-limit") !== limit) {
        layout.style.setProperty("--training-board-limit", limit);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    observer.observe(workspace);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  function finish(helped: boolean) {
    if (done) return;
    setDone(true);
    setMessage(helped ? "Line completed with help." : "Line completed.");
  }
  function apply(move: string, l = active, index = cursor) {
    const b = new Chess(fen);
    b.move(move);
    setFen(b.fen());
    setCursor(index + 1);
    setHint("");
    if (index + 1 >= l.moves.length) finish(assisted);
  }
  useEffect(() => {
    if (done || yourTurn) return;
    const move = active.moves[cursor];
    if (!move) {
      finish(assisted);
      return;
    }
    const t = setTimeout(() => apply(move), 120);
    return () => clearTimeout(t);
  }, [fen, done]);
  function attempt(move: string) {
    const match =
      choices.find((choice) => choice.move === move && choice.line.moves === active.moves) ||
      choices.find((choice) => choice.move === move);
    if (!match) {
      setAssisted(true);
      setMessage("Not a saved continuation. Try again.");
      return;
    }
    setActive(match.line);
    setMessage("Correct.");
    apply(move, match.line, match.index);
  }
  const premove = usePremoves({
    fen,
    side: line.side,
    legal: legalMoves,
    active: !done,
    identity: `${line.id}-${restartCount}`,
    execute: attempt,
  });
  function restart() {
    setRestartCount(count => count + 1);
    setFen(line.initial);
    setActive(line);
    setCursor(0);
    setAssisted(false);
    setDone(false);
    setMessage("");
    setHint("");
  }
  return (
    <div className="chess-layout repertoire-training" ref={layoutRef}>
      <div className="board-column">
        <Board
          fen={premove.preview}
          materialFen={fen}
          onCancelPremoves={premove.cancelOnRightClick}
          premoveHighlights={premove.highlights}
          disabled={done || (!yourTurn && !appearance.premoves)}
          legalMoves={yourTurn ? legalMoves : premove.options}
          flipped={line.side === "b"}
          hint={hint.slice(0, 2)}
          guides={hint.length === 4 ? [{ from: hint.slice(0, 2), to: hint.slice(2), color: hintColor }] : []}
          onMove={(from, to, promotion) =>
            yourTurn
              ? attempt(from + to + (promotion || ""))
              : premove.enqueue(from + to + (promotion || ""))
          }
        />
      </div>
      <div className="repertoire-training-panel" ref={panelRef}>
        <Card>
          <div className="repertoire-training-heading">
            <h2>{active.name}</h2>
            <p className="caption">
              {line.side === "w" ? "White" : "Black"} · {Math.ceil(cursor / 2)} /{" "}
              {Math.ceil(active.moves.length / 2)} moves{session && ` · ${session.progress}`}
            </p>
          </div>
          <p className="feedback" role="status">
            {message || (hint.length !== 4 && (yourTurn ? "Play your next move." : "Playing reply…"))}
          </p>
          <div className="button-row">
            {session && done ? <Button onClick={session.advance}>{session.nextLabel}</Button> : <Button
              disabled={done || !yourTurn}
              onClick={() => {
                const expected =
                  choices.find((choice) => choice.line.moves === active.moves) || choices[0];
                if (!expected) return;
                const move = new Chess(fen).move(expected.move);
                const reveal = hint.startsWith(move.from);
                setHint(reveal ? move.from + move.to : move.from);
                setMessage(reveal ? "" : "Try moving the highlighted piece.");
                setAssisted(true);
              }}
            >
              <Lightbulb size={16} />
              Hint
            </Button>}
            <Button className="secondary" onClick={restart}>
              <RotateCcw size={16} />
              Restart
            </Button>
            <Button className="secondary" onClick={onClose}>
              <ArrowLeft size={15} />
              Lines
            </Button>
          </div>
          {appearance.premoves && <div className="repertoire-training-queue">
            <PremoveQueue
              moves={premove.queue}
              undo={() => premove.setQueue((queue) => queue.slice(0, -1))}
              clear={premove.clear}
            />
          </div>}
        </Card>
      </div>
    </div>
  );
}
