import { CompleteCountry } from "./components/AccountCountry";
import { savedImport } from "./lib/importProgress";
import { AccountBackup, BackupContext, useBackup } from "./lib/accountBackup";
import { pianoTracks } from "./lib/piano";
import type { PuzzleSession } from "./pages/Puzzles";
import { mainNav, useNavigation } from "./lib/navigation";
import { useSitePageTracking } from "./lib/siteAnalytics";
import { useGameLibrary } from "./lib/gameLibrary";
import {online} from "./lib/online";
import {screenName} from "./lib/screenName";
import {useOnlineSession,useRecoveryState,signupVerification} from "./lib/online";
import AccountPresence from "./components/AccountPresence";
import FriendGameInvites from "./components/FriendGameInvites";
import GlobalChat from "./components/GlobalChat";
import React, { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  ChevronRight,
  X,
  Menu,
} from "lucide-react";
import "@fontsource-variable/nunito";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/nunito-sans/latin-400.css";
import "@fontsource/nunito-sans/latin-500.css";
import "@fontsource/nunito-sans/latin-600.css";
import "@fontsource/nunito-sans/latin-700.css";
import "@fontsource/nunito-sans/latin-900.css";
import "@fontsource/manrope/latin-400.css";
import "@fontsource/manrope/latin-500.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import { AppContext, useApp } from "./lib/context";
import {
  defaults,
  boards,
  usePersistent,
  annotationColors,
  base,
  APP_SOURCE,
  contrast,
  contrastRatio,
  readableColor,
  sidebarBackground,
  pieceUrl,
  boardSizeKey,
} from "./lib/store";
import type { Appearance as AppearanceType, Tab } from "./lib/types";
import { IconButton, Modal, Loading, External } from "./components/UI";
import {phoneApp} from "./lib/phone";
import PhoneTools from "./components/PhoneTools";
import WorkspaceShortcuts from "./components/WorkspaceShortcuts";
import Appearance from "./components/Appearance";
import HomePage from "./pages/Home";
import seoPages from "./seo-pages.json";
import "./styles.css";
import "./redesign.css";
import "./workspace.css";
import "./compact.css";
const PlayersPage = lazyPage(() => import("./pages/Players"), "players");
const SignIn = lazyPage(() => import("./pages/SignIn"), "signin"),
  Analysis = lazyPage(() => import("./pages/Analysis"), "analysis"),
  Play = lazyPage(() => import("./pages/PlayHub"), "play", "variants"),
  Puzzles = lazyPage(() => import("./pages/Puzzles"), "puzzles"),
  PlayerFinder = lazyPage(() => import("./pages/PlayerFinder"), "detective"),
  Research = lazyPage(() => import("./pages/Research"), "research"),
  ProfilePage = lazyPage(() => import("./pages/Profile"), "profile"),
  Workshop = lazyPage(() => import("./pages/learn/Workshop"), "workshop"),
  Learn = lazyPage(() => import("./pages/Learn"), "learn"),
  LibraryPage = lazyPage(() => import("./pages/Library"), "library"),
  Stats = lazyPage(() => import("./pages/Stats"), "stats"),
  Community = lazyPage(() => import("./pages/Community"), "community");
const validTabs = new Set<string>([
  "profile",
  "signin",
  "controls",
  "rankings",
  "community",
  ...mainNav.map((v) => v.id),
]);
function route() {
  const pathname = location.pathname.startsWith(base)
    ? location.pathname.slice(base.length).replace(/(?:^|\/)index\.html$/, "").replace(/\/$/, "")
    : "";
  const publicRoute = Object.hasOwn(seoPages, pathname) ? pathname : "";
  const [routeName, ...rest] = (location.hash.slice(1) || publicRoute).split("/");
  if (routeName === "learn" && rest[0] === "workshop") return {tab: "workshop" as Tab, detail: ""};
  const tab = routeName === "player-finder" ? "detective" : routeName;
  let detail = "";
  try {
    detail = decodeURIComponent(rest.join("/"));
  } catch {}
  return {
    tab:
      tab === "rankings"
        ? ("stats" as Tab)
        : tab === "controls"
          ? ("profile" as Tab)
          : validTabs.has(tab)
            ? (tab as Tab)
            : ("home" as Tab),
    detail:
      tab === "rankings"
        ? "rankings"
        : tab === "controls"
          ? "controls"
          : detail,
  };
}
function PageFailure() {
  return (
    <section role="alert" className="empty-state">
      <h2>This page couldn’t load</h2>
      <button className="btn" onClick={() => location.reload()}>Reload page</button>
      <a href={base}>Go to Home</a>
    </section>
  );
}

function lazyPage<P extends object>(load: () => Promise<{default: React.ComponentType<P>}>, ...tabs: Tab[]) {
  const fallback = () => <PageUnavailable tabs={tabs} />;
  return lazy<React.ComponentType<P>>(() => load().catch(() => ({default: fallback})));
}

// A tab opened before deployment can reference an expired page chunk.
// React.lazy remembers the failed import. Load a fresh entry document once,
// sharing the startup retry budget and never refreshing a background import.
function PageUnavailable({tabs}: {tabs: Tab[]}) {
  const { tab } = useApp();
  useEffect(() => {
    if (!tabs.includes(tab) || route().tab !== tab || !navigator.onLine) return;
    try {
      const key = "matein4:asset-retry";
      if (Date.now() - Number(sessionStorage.getItem(key)) < 60000) return;
      sessionStorage.setItem(key, String(Date.now()));
      location.reload();
    } catch { /* The manual reload still works without session storage. */ }
  }, [tab, tabs]);
  return <PageFailure />;
}

// A failed page import or render must leave a working way out.
class PageBoundary extends React.Component<React.PropsWithChildren<{route?: string}>, {failed: boolean}> {
  state = { failed: false };
  componentDidUpdate(previous: Readonly<{route?: string}>) {
    if (this.state.failed && previous.route !== this.props.route) this.setState({failed:false});
  }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <PageFailure />;
  }
}

function Workspace() {
  const {session,ready} = useOnlineSession();
  const [verifying, setVerifying] = useState(!!signupVerification);
  useEffect(() => {
    if (!signupVerification) return;
    let active = true;
    void signupVerification.then(destination => {
      if (!active) return;
      history.replaceState(null, "", location.pathname + destination);
      setVerifying(false);
    });
    return () => { active = false; };
  }, []);
  if (verifying) return <p role="status" className="verification-progress">Checking your link…</p>;
  if (online && !ready) return <Loading/>;
  return session ? <AccountWorkspace key={session.user.id} owner={session.user.id}/> : <App/>;
}

function AccountWorkspace({owner}:{owner:string}) {
  const [backup,setBackup] = useState<AccountBackup>();
  useEffect(() => {
    let active = true;
    const store = new AccountBackup(owner);
    void store.load().then(() => { if (active) setBackup(store); });
    return () => { active = false; };
  },[owner]);
  useEffect(() => {
    if (!backup) return;
    const flush = () => { void backup.flush(); };
    flush();
    const retry = window.setInterval(flush,30000);
    window.addEventListener("online",flush);
    window.addEventListener("pagehide",flush);
    document.addEventListener("visibilitychange",flush);
    return () => {
      window.clearInterval(retry);
      window.removeEventListener("online",flush);
      window.removeEventListener("pagehide",flush);
      document.removeEventListener("visibilitychange",flush);
    };
  },[backup]);
  if (!backup) return <Loading/>;
  return <BackupContext.Provider value={backup}><App/></BackupContext.Provider>;
}

function App() {
  const importOwner = useBackup()?.owner ?? "guest";
  const navigation = useNavigation();
  const puzzleSession = useRef<PuzzleSession>({});
  const visibleNav = mainNav.filter(({ id }) => navigation.visible(id));
  const {session,ready:authReady}=useOnlineSession(),recovery=useRecoveryState();
  const appRoot = useRef<HTMLDivElement>(null);
  const [appearance, setAppearance] = usePersistent<AppearanceType>(
      "novachess-appearance-v2",
      defaults,
    ),
    [library, setLibrary] = useGameLibrary(),
    [locationState, setLocation] = useState(route),
    [showAppearance, setShowAppearance] = useState(false),
    [finderVisited, setFinderVisited] = useState(false),
    [researchVisited, setResearchVisited] = useState(
      () => route().tab === "research" || !!savedImport("research",importOwner)?.active,
    ),
    [workshopVisited, setWorkshopVisited] = useState(
      () => route().tab === "workshop" || !!savedImport("workshop",importOwner)?.active,
    ),
    [focusMode, setFocusMode] = useState(false),
    [message, setMessage] = useState(""),
    [showMenu, setShowMenu] = useState(false),
    [command, setCommand] = useState(false),
    [query, setQuery] = useState(""),
    [info, setInfo] = useState(false);
  useEffect(() => {
    setAppearance(a => {
      if (a.background !== "Default") return a;
      if (a.backgroundColor === defaults.backgroundColor && a.panelColor === defaults.panelColor) {
        const latte = a.theme === "Latte" && a.accent === "#e3cebc" && a.buttonColor === "#d6bfae";
        const espresso = a.theme === "Espresso" && (
          (a.accent === "#be9681" && a.buttonColor === "#865c49") ||
          (a.accent === "#b59c92" && a.buttonColor === "#583e36")
        );
        if (latte || espresso)
          return { ...a, theme: defaults.theme, accent: defaults.accent, buttonColor: defaults.buttonColor };
        const maple = a.board === "Maple" && a.light === boards.Maple[0] && a.dark === boards.Maple[1];
        if (a.theme !== "Chestnut" || a.accent !== "#e6b783") return a;
        return {
          ...a,
          theme: defaults.theme,
          accent: defaults.accent,
          ...(a.buttonColor === "#dda870" ? { buttonColor: defaults.buttonColor } : {}),
          ...(maple ? { board: defaults.board, light: defaults.light, dark: defaults.dark } : {}),
        };
      }
      const sage = a.backgroundColor === "#181c1b" && a.panelColor === "#232927";
      const blue = a.backgroundColor === "#24394b" && a.panelColor === "#36536a";
      if (!sage && !blue) return a;
      const classic = a.board === "Classic" && a.light === "#e8e3d1" && a.dark === "#7b997f";
      return {
        ...a,
        backgroundColor: defaults.backgroundColor,
        panelColor: defaults.panelColor,
        showMemes: false,
        ...(classic ? { board: defaults.board, light: defaults.light, dark: defaults.dark } : {}),
        ...(a.theme === (sage ? "Sage" : "Sea Glass") && a.accent === (sage ? "#b1d6aa" : "#b5eddc")
          ? { theme: defaults.theme, accent: defaults.accent } : {}),
        ...(a.buttonColor === (sage ? "#b1d6aa" : "#add9ed") ? { buttonColor: defaults.buttonColor } : {}),
        ...(a.textColor === (sage ? "#f5f4ed" : "#f3f6fa") ? { textColor: defaults.textColor } : {}),
        ...(a.mutedColor === (sage ? "#b3bdb7" : "#bdc9d5") ? { mutedColor: defaults.mutedColor } : {}),
        ...(blue && a.radius === 18 ? { radius: defaults.radius } : {}),
      };
    });
    setAppearance(a => a.background === "Default" && a.backgroundColor === "#252e3a" && a.panelColor === "#354354" ? {
      ...a, backgroundColor:defaults.backgroundColor, panelColor:defaults.panelColor,
      ...(a.theme === "Steel" && a.accent === "#b2d3e7" ? {theme:defaults.theme,accent:defaults.accent} : {}),
      ...(a.buttonColor === "#a7bfd6" ? {buttonColor:defaults.buttonColor} : {}),
      ...(a.radius === 16 ? {radius:defaults.radius} : {}),
    } : a);
  }, []);
  useEffect(() => {
    // Refresh only the previous default board/colors, preserving custom choices.
    setAppearance((a) => {
      const oldMarks = {
        green: ["#63d6a1", "#187b46", "#1fba62"], blue: ["#67b8ff", "#205eab"],
        red: ["#ff7b92", "#b3334a"], gold: ["#ffd071", "#b76808"],
      };
      const newMarks = annotationColors;
      const marks = a.markColors ? { ...a.markColors } : undefined;
      let changed = false;
      for (const key of Object.keys(oldMarks) as (keyof typeof oldMarks)[]) {
        if (marks?.[key] && oldMarks[key].includes(marks[key])) {
          marks[key] = newMarks[key];
          changed = true;
        }
      }
      const board = a.board === "Classic" && a.dark.toLowerCase() === "#5c7866";
      const font = a.font !== defaults.font && !a.fontCustomized;
      return board || changed || font
        ? {
            ...a,
            ...(board ? { dark: boards.Classic[1] } : {}),
            ...(font ? { font: defaults.font } : {}),
            ...(changed ? { markColors: marks } : {}),
          }
        : a;
    });
  }, []);
  useEffect(() => {
    if (locationState.tab === "detective") setFinderVisited(true);
    if (locationState.tab === "workshop") setWorkshopVisited(true);
    if (locationState.tab === "research") setResearchVisited(true);
  }, [locationState.tab]);
  function toggleFocus() {
    if (focusMode) {
      setFocusMode(false);
      return;
    }
    const active = document.activeElement?.closest<HTMLElement>(
      ".board-frame:not(.compact-frame)",
    );
    const frame =
      active ||
      Array.from(
        document.querySelectorAll<HTMLElement>(
          "#workspace .board-frame:not(.compact-frame)",
        ),
      ).find((e) => !e.closest("[hidden]"));
    if (!frame) {
      setMessage("Open a board to use focus mode.");
      return;
    }
    frame.dataset.focusBoard = "true";
    setFocusMode(true);
  }
  useEffect(() => {
    if (!focusMode)
      document
        .querySelectorAll("[data-focus-board]")
        .forEach((e) => e.removeAttribute("data-focus-board"));
    const previous = document.body.style.overflow;
    if (focusMode) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [focusMode]);
  useEffect(
    () => setFocusMode(false),
    [locationState.tab, locationState.detail],
  );
  const audio = useRef<HTMLAudioElement | null>(null);
  const [countryRequiredFor,setCountryRequiredFor]=useState("");
  const piano = pianoTracks.find(track => track.id === appearance.pianoTrack) ?? pianoTracks[0];
  useEffect(()=>{
    if(!online || !session)return;let active=true;
    void online.from("profiles").select("username,screen_name,bio,country,avatar").eq("id",session.user.id).single().then(({data})=>{
      if(active && data) {
        const provider = session.user.app_metadata?.provider;
        setCountryRequiredFor(!data.country && (provider==="google" || provider==="github") ? session.user.id : "");
      }
      if(active && data)setLibrary(l=>({...l,profile:{...l.profile,name:screenName(data),bio:data.bio||"",country:data.country||"",avatar:data.avatar||""}}));
    });return()=>{active=false;};
  },[session?.user.id]);
  const { tab, detail } = locationState;
  useSitePageTracking(tab, tab === "puzzles" && detail.startsWith("eval/") ? "eval" : detail, authReady);
  const notify = (text: string) => {
    if (
      !/illegal move|move is not legal|drop is not legal|premove is unavailable/i.test(
        text,
      )
    )
      setMessage(text);
  };
  function navigate(tab: Tab, detail = "") {
    const hash = tab + (detail ? "/" + encodeURIComponent(detail) : "");
    // Keep in-app state links and auth redirects anchored at the workspace root.
    if (location.pathname === base) location.hash = hash;
    else history.pushState(null, "", base + location.search + "#" + hash);
    setLocation({ tab, detail });
    setShowMenu(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function closeNavigation() {
    setShowMenu(false);
    document.getElementById("mobile-navigation-trigger")?.focus();
  }
  useEffect(() => {
    if (!showMenu) return;
    document.querySelector<HTMLElement>('#site-sidebar [aria-current="page"]')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeNavigation();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showMenu]);
  useEffect(()=>{if(recovery.active || recovery.checking || recovery.error)navigate("signin","reset");},[recovery.active,recovery.checking,recovery.error]);
  useEffect(() => {
    const handler = () => setLocation(route());
    window.addEventListener("hashchange", handler);
    window.addEventListener("popstate", handler);
    return () => {
      window.removeEventListener("hashchange", handler);
      window.removeEventListener("popstate", handler);
    };
  }, []);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(""), 6500);
    return () => clearTimeout(id);
  }, [message]);
  useEffect(() => {
    const storage = (e: Event) => notify((e as CustomEvent).detail);
    const key = (e: KeyboardEvent) => {
      if (tab !== "signin" && (e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCommand((v) => !v);
      }
    };
    window.addEventListener("storage-warning", storage);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("storage-warning", storage);
      window.removeEventListener("keydown", key);
    };
  }, [tab]);
  useEffect(() => {
    if (!appearance.music) return;
    const player = new Audio();
    audio.current = player;
    player.loop = true;
    const request = new AbortController();
    let url: string | undefined;
    async function play() {
      const response = await fetch(base + piano.file, { signal: request.signal });
      if (!response.ok) throw new Error("Piano recording is unavailable. Connect once to download it.");
      const blob = await response.blob();
      if (request.signal.aborted) return;
      url = URL.createObjectURL(blob);
      player.src = url;
      await player.play();
    }
    void play().catch(error => {
      if (request.signal.aborted) return;
      notify(error.message || "Tap the piano toggle again to allow audio.");
      setAppearance(a => ({ ...a, music: false }));
    });
    return () => {
      request.abort();
      player.pause();
      audio.current = null;
      if (url) URL.revokeObjectURL(url);
    };
  }, [appearance.music, piano]);
  useEffect(() => {
    if (audio.current) audio.current.volume = appearance.volume;
  }, [appearance.volume, appearance.music, piano]);
  useEffect(() => {
    let ctx: AudioContext | null = null;
    const custom = appearance.customMoveSound ? new Audio(appearance.customMoveSound) : null;
    const sound = () => {
      if (!appearance.sound || !appearance.volume) return;
      try {
        if (custom) { custom.volume = appearance.volume; custom.currentTime = 0; void custom.play().catch(() => {}); return; }
        ctx = ctx || new AudioContext();
        void ctx.resume();
        const oscillator = ctx.createOscillator(),
          gain = ctx.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(600, ctx.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(
          300,
          ctx.currentTime + 0.07,
        );
        gain.gain.setValueAtTime(appearance.volume * 0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        oscillator.start();
        oscillator.stop(ctx.currentTime + 0.09);
      } catch {}
    };
    window.addEventListener("chess-move", sound);
    return () => {
      window.removeEventListener("chess-move", sound);
      custom?.pause();
      void ctx?.close();
    };
  }, [appearance.sound, appearance.volume, appearance.customMoveSound]);
  useEffect(() => {
    setAppearance((a) =>
      a.background === "Default" &&
      a.backgroundColor === "#292d43" &&
      a.panelColor === "#3b425d"
        ? {
            ...a,
            backgroundColor: defaults.backgroundColor,
            panelColor: defaults.panelColor,
            textColor:
              a.textColor === "#fbf8ff" ? defaults.textColor : a.textColor,
            mutedColor:
              a.mutedColor === "#c6c7dc" ? defaults.mutedColor : a.mutedColor,
            theme: a.theme === "Periwinkle" ? defaults.theme : a.theme,
            accent: a.accent === "#c7c1ff" ? defaults.accent : a.accent,
            buttonColor: ["#b7c7ed", "#f1bb98"].includes(a.buttonColor)
              ? defaults.buttonColor
              : a.buttonColor,
          }
        : a.buttonColor === "#f1bb98"
          ? { ...a, buttonColor: defaults.buttonColor }
          : a.background === "Default" &&
              a.backgroundColor === "#20313b" &&
              a.panelColor === "#304651" &&
              a.textColor === "#f4f8f5" &&
              a.mutedColor === "#b5c8c5"
            ? {
                ...a,
                backgroundColor: defaults.backgroundColor,
                panelColor: defaults.panelColor,
                textColor: defaults.textColor,
                mutedColor: defaults.mutedColor,
                theme:
                  a.theme === "Forest" && a.accent === "#96d9b8"
                    ? defaults.theme
                    : a.theme,
                accent:
                  a.theme === "Forest" && a.accent === "#96d9b8"
                    ? defaults.accent
                    : a.accent,
                buttonColor:
                  a.theme === "Forest" &&
                  a.accent === "#96d9b8" &&
                  a.buttonColor === "#96d9b8"
                    ? defaults.buttonColor
                    : a.buttonColor,
              }
            : a.backgroundColor === "#80350d"
              ? { ...a, backgroundColor: defaults.backgroundColor }
              : ["#101418", "#101612", "#19262e"].includes(a.backgroundColor) &&
                  ["#1b2126", "#1c271f", "#263840"].includes(a.panelColor) &&
                  ["#f0f3f1", "#eef4ed", "#f4f8f5"].includes(a.textColor) &&
                  ["#a6b0aa", "#abb8aa", "#b5c8c5"].includes(a.mutedColor)
                ? {
                    ...a,
                    backgroundColor: defaults.backgroundColor,
                    panelColor: defaults.panelColor,
                    textColor: defaults.textColor,
                    mutedColor: defaults.mutedColor,
                    accent: a.accent === "#78b58a" ? defaults.accent : a.accent,
                    buttonColor:
                      a.buttonColor === "#78b58a"
                        ? defaults.buttonColor
                        : a.buttonColor,
                    font: a.fontCustomized ? a.font : defaults.font,
                  }
                : a,
    );
  }, []);
  useEffect(() => {
    document.documentElement.style.fontSize = `${appearance.fontSize}px`;
  }, [appearance.fontSize]);
  useEffect(() => {
    document
      .querySelector("meta[name=theme-color]")
      ?.setAttribute("content", appearance.backgroundColor);
  }, [appearance.backgroundColor]);
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      // Keep the offline install from competing with initial page resources.
      const register = () => {
        void navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch(() => {});
      };
      if (document.readyState === "complete") register();
      else window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);
  useEffect(() => {
    const key = detail ? `${tab}/${detail}` : tab;
    const page = seoPages[key as keyof typeof seoPages] ?? seoPages[tab as keyof typeof seoPages];
    const label = page?.title ?? mainNav.find((v) => v.id === tab)?.label
      ?? (tab === "signin" ? (detail === "signup" ? "Create account" : "Sign in") : tab === "profile" ? "Profile" : "Chess workspace");
    document.title = tab === "home" ? label : `${label} | Matein4`;
  }, [tab, detail]);

  const panelHex = appearance.panelColor.replace("#", "");
  const panelRgb = [0, 2, 4]
    .map((i) => parseInt(panelHex.slice(i, i + 2), 16))
    .join(",");
  const manualBoardSize =
    appearance.boardSizes?.[boardSizeKey(tab, detail)] ??
    appearance.globalBoardSize;
  const sidebar = sidebarBackground(appearance);
  const pageColor = appearance.background === "Solid"
    ? appearance.solidColor ?? defaults.solidColor! : appearance.backgroundColor;
  const needsEdge = (surface: string) => contrastRatio(appearance.buttonColor, surface) < 2;
  const buttonInk = contrast(appearance.buttonColor);
  const inputSurface = contrastRatio(appearance.backgroundColor, appearance.mutedColor) < 4.5
    ? appearance.panelColor : appearance.backgroundColor;
  const style = {
    "--accent": appearance.accent,
    "--accent-soft": `${appearance.accent}20`,
    "--button": appearance.buttonColor,
    "--button-text": buttonInk,
    "--button-edge": [pageColor, appearance.panelColor, inputSurface].some(needsEdge) ? buttonInk : "transparent",
    "--input": inputSurface === appearance.backgroundColor && appearance.background === "Default"
      ? "color-mix(in srgb, var(--base) 70%, transparent)" : inputSurface,
    "--page-muted": readableColor(appearance.mutedColor, pageColor),
    "--input-label": readableColor(appearance.textColor, inputSurface),
    "--input-muted": readableColor(appearance.mutedColor, inputSurface),
    "--page-label": readableColor(appearance.textColor, pageColor),
    "--secondary-label": readableColor(appearance.textColor, appearance.panelColor),
    "--sidebar-bg": sidebar,
    "--sidebar-label": readableColor(appearance.sidebarText ?? appearance.mutedColor, sidebar),
    "--sidebar-heading": readableColor(appearance.sidebarText ?? appearance.textColor, sidebar),
    "--sidebar-active": readableColor(appearance.accent, sidebar),
    "--sidebar-button-edge": needsEdge(sidebar) ? buttonInk : "transparent",
    "--text": appearance.textColor,
    "--muted": appearance.mutedColor,
    "--panel": `rgba(${panelRgb},${appearance.panelOpacity / 100})`,
    "--panel-solid": appearance.panelColor,
    "--base": appearance.backgroundColor,
    "--solid-background": appearance.solidColor ?? defaults.solidColor,
    "--radius": `${appearance.radius}px`,
    "--font": appearance.font === "Nunito" ? "Nunito Variable" : appearance.font,
    "--font-size": `${appearance.fontSize}px`,
    "--space":
      appearance.density === "Compact"
        ? "14px"
        : appearance.density === "Spacious"
          ? "28px"
          : "21px",
    "--board-max": manualBoardSize ? `${manualBoardSize}px` : "max(220px, calc(100svh - 96px))",
    "--analysis-board-size": manualBoardSize
      ? `${manualBoardSize}px`
      : "max(220px, calc(100svh - 96px))",
    "--play-board-size": manualBoardSize
      ? `${manualBoardSize}px`
      : "max(220px, calc(100svh - 96px))",
    "--background-dim": `${appearance.backgroundDim / 100}`,
    "--background-blur": `${appearance.backgroundBlur}px`,
    "--background-image":
      appearance.background === "Flag" &&
      /^[A-Z]{2}$/.test(appearance.flag || "")
        ? `url("${base}flags/${appearance.flag!.toLowerCase()}.svg")`
        : appearance.customBackground
          ? `url("${appearance.customBackground}")`
          : "none",
  } as React.CSSProperties;
  useLayoutEffect(() => {
    const root = appRoot.current;
    if (!root) return;
    // A route change can interrupt a drag before its release event.
    root.classList.toggle("manual-boards", !!manualBoardSize);
    for (const key of ["--board-max", "--analysis-board-size", "--play-board-size"])
      root.style.setProperty(key, (style as React.CSSProperties & Record<string, string>)[key]);
  }, [tab, detail]);
  const page =
    tab === "home" ? (
      <HomePage />
    ) : tab === "analysis" ? (
      <Analysis />
    ) : tab === "play" ? (
      <Play key="standard" />
    ) : tab === "variants" ? (
      <Play key="variants" variants />
    ) : tab === "puzzles" ? (
      <Puzzles session={puzzleSession.current} />
    ) : tab === "learn" ? (
      <Learn />
    ) : tab === "workshop" || tab === "research" || tab === "detective" || tab === "signin" ? null : tab === "profile" ? (
      <ProfilePage onPrivacy={() => setInfo(true)} />
    ) : tab === "library" ? (
      <LibraryPage />
    ) : tab === "players" ? (<PlayersPage/>) : tab === "stats" ? (
      <Stats />
    ) : tab === "community" ? (
      <Community />
    ) : (
      <Community />
    );
  return (
    <AppContext.Provider
      value={{
        navigation,
        appearance,
        setAppearance,
        library,
        setLibrary,
        navigate,
        tab,
        detail,
        notify,
        openAppearance: () => setShowAppearance(true),
      }}
    >
      <div
        ref={appRoot}
        className={`app ${manualBoardSize ? "manual-boards" : ""} ${focusMode ? "focus-mode" : ""} ${appearance.animation ? "" : "no-motion"} bg-${appearance.background.toLowerCase()}`}
        style={style}
      >
        {session && countryRequiredFor===session.user.id && !recovery.active ? (
          <CompleteCountry key={session.user.id} userId={session.user.id} onSave={country=>{
            setLibrary(l=>({...l, profile:{...l.profile,country}}));
            setCountryRequiredFor("");
            navigate("home");
          }}/>
        ) : tab === "signin" ? (
          <main className="auth-screen">
            <Suspense fallback={<Loading />}>
              <SignIn key={detail} />
            </Suspense>
          </main>
        ) : <>
        <WorkspaceShortcuts
          toggleFocus={toggleFocus}
          exitFocus={() => setFocusMode(false)}
          openSearch={() => setCommand(true)}
        />
        {focusMode && (
          <button
            className="exit-focus icon-btn"
            aria-label="Exit focus mode"
            onClick={() => setFocusMode(false)}
          >
            <X size={20} />
          </button>
        )}
        <div className="site-background" aria-hidden="true" />
        <AccountPresence userId={session?.user.id} />
        <GlobalChat />
        <FriendGameInvites userId={session?.user.id}/>
        <a className="skip-link" href="#workspace">
          Skip to workspace
        </a>
        <aside id="site-sidebar" className={`sidebar ${showMenu ? "open" : ""}`}>
          <button
            className="brand"
            onClick={() => navigate("home")}
            aria-label="Matein4 home"
          >
            <img src={`${base}matein4-logo.png`} alt="" />
            <span>Matein4</span>
          </button>

          <nav aria-label="Main navigation">
            {visibleNav.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                data-nav={id}
                className={tab === id ? "active" : ""}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => navigate(id)}
              >
                <Icon size={19} />
                <span>{label}</span>
              </button>
            ))}
            <div id="sidebar-chat" />
          </nav>
          {phoneApp && <div id="phone-sidebar-tools" />}
          <div className="sidebar-bottom">
            {online && authReady && !session && (
              <div className="guest-actions">
                <button className="btn" onClick={() => navigate("signin", "signup")}>Create account</button>
                <button className="sidebar-sign-in text-link" onClick={() => navigate("signin")}>Sign in</button>
              </div>
            )}
            <button
              className="account-stamp"
              onClick={() => navigate("profile")}
              aria-label="Open profile"
            >
              <span className="avatar">
                {library.profile.avatar ? (
                  <img src={library.profile.avatar} alt="" />
                ) : (
                  <img
                    src={pieceUrl("wP", "Chessnut")}
                    className="default-avatar"
                    alt=""
                  />
                )}
              </span>
              <span>{online && !session ? "Guest profile" : screenName(library.profile)}</span>
            </button>
          </div>
        </aside>
        {showMenu && (
          <button
            className="sidebar-scrim"
            onClick={closeNavigation}
            aria-label="Close navigation"
          />
        )}
        <div className="workspace-shell">
          <header className="topbar">
            <IconButton
              id="mobile-navigation-trigger"
              label="Open navigation"
              aria-controls="site-sidebar"
              aria-expanded={showMenu}
              className="mobile-menu"
              onClick={() => setShowMenu(!showMenu)}
            >
              <Menu size={21} />
            </IconButton>
            <span className="mobile-wordmark"><img src={`${base}matein4-logo.png`} alt="" />Matein4</span>
            <div className="topbar-right">
              {phoneApp && <PhoneTools key={tab} />}
              {online && authReady && !session && <button className="text-link" onClick={() => navigate("signin")}>Log In</button>}
            </div>
          </header>
          <main id="workspace" tabIndex={-1} className="workspace">
            <div key="page-view">
              <PageBoundary route={tab}>
              <Suspense fallback={<Loading />}>
                {/* Keep the selected repertoire folder while opening a line or importing a study. */}
                <div key={tab === "profile" ? tab : tab === "learn" && detail.split(":")[0] === "repertoire"
                  ? "learn:repertoire" : `${tab}:${detail}`}>{page}</div>
              </Suspense>
              </PageBoundary>
            </div>
            {(finderVisited || tab === "detective") && (
              <div key="finder-view" hidden={tab !== "detective"}>
                <Suspense fallback={<Loading />}>
                  <PageBoundary><PlayerFinder /></PageBoundary>
                </Suspense>
              </div>
            )}
            {(workshopVisited || tab === "workshop") && (
              <div key="workshop-view" hidden={tab !== "workshop"}>
                <Suspense fallback={<Loading />}>
                  <PageBoundary><Workshop /></PageBoundary>
                </Suspense>
              </div>
            )}
            {(researchVisited || tab === "research") && (
              <div key="research-view" data-research-view hidden={tab !== "research"}>
                <Suspense fallback={<Loading />}>
                  <PageBoundary><Research /></PageBoundary>
                </Suspense>
              </div>
            )}
          </main>
        </div>
        {showAppearance && (
          <Appearance onClose={() => setShowAppearance(false)} />
        )}{" "}
        {message && (
          <div className="toast" role="status">
            <span>{message}</span>
            <IconButton label="Dismiss message" onClick={() => setMessage("")}>
              <X size={16} />
            </IconButton>
          </div>
        )}
        {command && (
          <Modal title="Search" onClose={() => setCommand(false)}>
            <input
              autoFocus
              className="command-input"
              aria-label="Search tools and openings"
              placeholder="Analysis, puzzles, openings…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="command-results">
              {visibleNav
                .filter((n) =>
                  n.label.toLowerCase().includes(query.toLowerCase()),
                )
                .map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    onClick={() => {
                      navigate(id);
                      setCommand(false);
                    }}
                  >
                    <Icon size={18} />
                    {label}
                    <ChevronRight size={15} />
                  </button>
                ))}
              <button
                onClick={() => {
                  navigate("learn", "search:" + query);
                  setCommand(false);
                }}
              >
                <BookOpen size={18} />
                Search opening library
                <ChevronRight size={15} />
              </button>
            </div>
          </Modal>
        )}
        {info && (
          <Modal title="Privacy & source" onClose={() => setInfo(false)}>
            <div className="prose">
              <p>
                Guest games, repertoire and preferences stay in this browser.
                Signed-in accounts also save private copies of games, repertoire,
                progress, settings and profile details in Supabase with recent restore points.
                This browser keeps an offline copy for each account. Optional online accounts, multiplayer games, chat
                and rankings use the connected Supabase project. Site analytics
                record page categories, a broad traffic source and a random browser-session identifier
                to measure visits. Supabase estimates your country or US state from your IP
                using a local copy of <a href="https://db-ip.com/">DB-IP</a> data.
                Analytics stores regional counts without saving IP addresses.
                Signed-in visits are linked to your account so they
                can be excluded from totals. Traffic records are kept for up to 90 days.
              </p>
              <p>
                Game explorer requests games from the selected provider.
                Detective sends searches to Lichess, Chess.com and Wikimedia
                to check public chess records. Supabase checks candidate Chess.com bios for name matches. Search links open external sites.
                A shared position link contains its
                position; game files contain the moves and player information
                you export.
              </p>
              <p>
                Stockfish 19 Lite runs locally for standard analysis and play.
                Variant rules use Fairy-Stockfish WebAssembly; variant opponents
                use a separate lightweight local search. They are not calibrated
                human ratings.
              </p>
              <p>
                To delete your Matein4 account and its online data, sign in and
                open Profile → Account → Delete account. The same setting is
                available in the iPhone app.
              </p>
              <p>
                Artwork, chess pieces, puzzles, lessons and piano recordings are
                attributed in the repository. Pieces: CBurnett, Merida, Spatial,
                Fantasy, Chessnut and Celtic. Website source: AGPL-3.0-or-later.
              </p>
              <External href="https://github.com/Louis2495/matein4_website">
                Website source & notices
              </External>
              <External href={APP_SOURCE}>iPhone app source</External>
              <p>
                Harassment, threats, hateful content and spam are prohibited.
                Use Report on a player, chat message or shared repertoire to
                send it for review. Block a player to hide their messages and
                stop direct invitations and requests.
              </p>
              <External href="https://github.com/Louis2495/matein4_website/issues/new">
                Contact Matein4 support
              </External>
            </div>
          </Modal>
        )}
        </>}
      </div>
    </AppContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PageBoundary><Workspace /></PageBoundary>
  </React.StrictMode>,
);
