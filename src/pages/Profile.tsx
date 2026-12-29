import BlockedPlayers from "../components/BlockedPlayers";
import SyncConflict from "../components/SyncConflict";
import { useBackup } from "../lib/accountBackup";
import CommunityReports from "../components/CommunityReports";
import { screenName, isGeneratedUsername } from "../lib/screenName";
import SiteAnalytics from "../components/SiteAnalytics";
import AdminAccounts from "../components/AdminAccounts";
import AvatarCrop from "../components/AvatarCrop";
import Appearance from "../components/Appearance";
import { FederationProfiles, useFederationProfiles } from "../components/FederationProfiles";
import { useEffect, useRef, useState } from "react";
import "./profileSettings.css";
import {
  ArrowLeft,
  UserRound,
  Keyboard,
  Palette,
  Shield,
  ShieldCheck,
  ChartColumn,
  RotateCcw,
  Undo2,
  Save,
  Upload,
  Trash2,
  SlidersHorizontal,
  Play,
} from "lucide-react";
import Controls from "./Controls";
import OnlineAccount from "../components/OnlineAccount";
import { online, useOnlineSession, useSiteAdmin } from "../lib/online";
import { useApp } from "../lib/context";
import { defaults, pieceUrl } from "../lib/store";
import { regions } from "../lib/regions";
import { Modal, ChoiceSelect, PageTitle, Card, Button, Field, Toggle } from "../components/UI";
export default function Profile({ embedded = false, onPrivacy }: { embedded?: boolean; onPrivacy: () => void }) {
  const backup=useBackup();
  const { library, setLibrary, appearance, setAppearance, notify, detail, navigate } = useApp();
  const [chesscom, setChesscom] = useState(library.workshopAccounts?.chesscom ?? "");
  const [lichess, setLichess] = useState(library.workshopAccounts?.lichess ?? "");
  const accountsHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (detail !== "my-accounts") return;
    const frame = requestAnimationFrame(() => {
      accountsHeading.current?.focus({ preventScroll: true });
      accountsHeading.current?.closest("section")?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [detail]);
  const workshopAccounts = { chesscom: chesscom.trim(), lichess: lichess.trim() };
  function validAccounts() {
    if (Object.values(workshopAccounts).some(value => value && !/^[a-zA-Z0-9_-]+$/.test(value))) {
      notify("Enter a Workshop username without a link or spaces.");
      return false;
    }
    return true;
  }
  function backToWorkshop() {
    if (!validAccounts()) return;
    if (workshopAccounts.chesscom !== (library.workshopAccounts?.chesscom ?? "") ||
        workshopAccounts.lichess !== (library.workshopAccounts?.lichess ?? "")) {
      setLibrary(l => ({ ...l, workshopAccounts }));
    }
    navigate("workshop");
  }
  const [name, setName] = useState(screenName(library.profile, "")),
    [bio, setBio] = useState(library.profile.bio || ""),
    [country, setCountry] = useState(library.profile.country);
  const { session, ready: authReady } = useOnlineSession(),
    { isAdmin, ready, userId, failed, retry } = useSiteAdmin();
  useEffect(() => {
    if (!online || !session) return;
    online
      .from("profiles")
      .select("username,screen_name,bio,country,avatar")
      .eq("id", session.user.id)
      .single()
      .then(({ data }) => {
        if (data) {
          setName(screenName(data, ""));
          setBio(data.bio);
          setCountry(data.country);
          setLibrary((l) => ({
            ...l,
            profile: {
              ...l.profile,
              name: screenName(data),
              bio: data.bio,
              country: data.country,
              avatar: data.avatar,
            },
          }));
        }
      });
  }, [session?.user.id]);
  const [photo, setPhoto] = useState<File | null>(null);
  const avatar = library.profile.avatar;
  function setAvatar(avatar: string) {
    setLibrary((l) => ({ ...l, profile: { ...l.profile, avatar } }));
  }
  const federations = useFederationProfiles();
  const [saving, setSaving] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [history, setHistory] = useState<(typeof appearance)[]>([]);
  const previous = useRef(appearance);
  const editing = useRef<HTMLInputElement | null>(null);
  const grouped = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = appearance;
    if (before === appearance) return;
    // A slider drag or color picker can emit many updates for a single edit.
    const input = editing.current;
    editing.current = null;
    if (input && grouped.current === input) return;
    grouped.current = input;
    setHistory(stack => [...stack.slice(-29), before]);
  }, [appearance]);

  function undo() {
    const before = history.at(-1);
    if (!before) return;
    previous.current = before;
    grouped.current = editing.current = null;
    setHistory(stack => stack.slice(0, -1));
    setAppearance(before);
    notify("Settings change undone.");
  }

  const sections = [
    ["", "Account", UserRound],
    ["controls", "Controls", Keyboard],
    ["customize", "Customize", Palette],
    ["admin", "Admin", Shield],
    ["analytics", "Analytics", ChartColumn],
  ] as const;
  const restricted = detail === "admin" || detail === "analytics";
  const current = sections.some(([id]) => id === detail) ? detail : "";
  return (
    <div className={restricted ? "profile-settings admin-view" : "profile-settings"}
      onPointerDownCapture={() => { grouped.current = null; }}
      onBlurCapture={() => { grouped.current = null; }}
      onInputCapture={({ target }) => {
        editing.current = target instanceof HTMLInputElement && ["range", "color"].includes(target.type)
          ? target : null;
      }}>
      {!embedded && <PageTitle title="Profile" />}
      <header className="settings-heading">
        <h2>{restricted && isAdmin ? "Administration" : "Settings"}</h2>
        {!restricted && (
          <div className="settings-actions">
            <Button className="secondary" disabled={!history.length} onClick={undo}
              title="Undo the last personal settings change">
              <Undo2 size={16} /> Undo
            </Button>
            <Button className="secondary" onClick={() => setResetOpen(true)}>
              <RotateCcw size={15} /> Reset settings
            </Button>
            <Button className="settings-save" type={current ? "button" : "submit"}
              form={current ? undefined : "account-settings"}
              disabled={!current && (saving || !!federations.busy)}
              onClick={current ? async () => {
                try {
                  if (backup) await backup.flush();
                  else localStorage.setItem("novachess-appearance-v2", JSON.stringify(appearance));
                  notify(backup?.pending() ? backup.status() : "Settings saved.");
                } catch {
                  notify("Browser storage is full or unavailable.");
                }
              } : undefined}>
              <Save size={19} /> {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        )}
      </header>
      <div className="profile-segments" role="group" aria-label="Profile sections">
        {sections.map(
          ([id, label, Icon]) =>
            ((id !== "admin" && id !== "analytics") || isAdmin) && (
              <button key={label} aria-pressed={current === id} onClick={() => navigate("profile", id)}>
                <Icon size={17} aria-hidden="true" />
                {label}
              </button>
            ),
        )}
      </div>
      {photo && <AvatarCrop file={photo} onClose={() => setPhoto(null)}
        onApply={url => { setAvatar(url); setPhoto(null); }} />}
      {resetOpen && (
        <Modal title="Reset settings?" onClose={() => setResetOpen(false)}>
          <div className="settings-confirm">
            <p>
              Restore the default appearance, board sizes, play preferences, audio and shortcuts. This
              also removes your current custom background and move sound.
            </p>
            <p>Your profile, saved games and progress will stay intact.</p>
            <div className="button-row">
              <Button className="secondary" onClick={() => setResetOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setAppearance(defaults);
                  setResetOpen(false);
                  notify("Settings restored to defaults.");
                }}
              >
                Restore defaults
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {failed && <Card><p role="alert">Couldn’t check account permissions.</p>
        <Button onClick={retry}>Retry</Button></Card>}
      {restricted && failed ? null : restricted && !isAdmin ? (
        <Card><p role="status">{ready ? "Administrator access required." : "Checking access…"}</p></Card>
      ) : detail === "analytics" ? (
        <SiteAnalytics key={userId} />
      ) : detail === "admin" ? (
        <div key={userId} className="profile-admin-layout">
          <AdminAccounts />
          {isAdmin && <CommunityReports />}
        </div>
      ) : detail === "controls" ? (
        <div className="profile-controls-layout">
          <Controls embedded />
        </div>
      ) : detail === "customize" ? (
        <Appearance embedded onClose={() => navigate("profile")} />
      ) : (
        <div className="profile-page-layout">
          {online && authReady && (
            <div className="profile-online">
              {session ? (
                <>
                  <OnlineAccount />
                  {backup && <SyncConflict />}
                </>
              ) : (
                <Button onClick={() => navigate("signin")}>Sign in</Button>
              )}
            </div>
          )}
          <Card className="profile-editor">
            <div className="profile-cover">
              <h2>Your profile</h2>
            </div>
            <div className="profile-picture-row">
              <div className="profile-avatar">
                {avatar ? (
                  <img src={avatar} alt="Your profile picture" />
                ) : (
                  <img
                    src={pieceUrl("wP", "Chessnut")}
                    className="default-avatar"
                    alt="Default pawn avatar"
                  />
                )}
              </div>
              <div className="button-row">
                <label className="profile-photo-upload file-button" title="Upload profile picture">
                  <Upload size={16} />
                  <input
                    aria-label="Upload profile picture"
                    type="file"
                    accept="image/*"
                    onChange={e => {
                      setPhoto(e.currentTarget.files?.[0] ?? null);
                      e.currentTarget.value = "";
                    }}
                  />
                </label>
                {avatar && (
                  <Button
                    className="text-button"
                    aria-label="Remove profile picture"
                    onClick={() => setAvatar("")}
                  >
                    <Trash2 size={17} />
                  </Button>
                )}
              </div>
            </div>
            <form id="account-settings"
              onSubmit={async (e) => {
                e.preventDefault();
                if (name.trim().length < 2 || isGeneratedUsername(name)) {
                  notify("Choose a username with 2–32 characters.");
                  return;
                }
                if (name.includes("@")) {
                  notify("Choose a username without @.");
                  return;
                }
                if (!validAccounts()) return;
                setSaving(true);
                try {
                  const records = federations.recordsForSave();
                  if (online && session) {
                    const { error } = await online
                      .from("profiles")
                      .update({
                        screen_name: name.trim(),
                        bio: bio.trim(),
                        country,
                        avatar,
                      })
                      .eq("id", session.user.id);
                    if (error) {
                      notify(error.message);
                      return;
                    }
                  }
                  setLibrary((l) => ({
                    ...l,
                    workshopAccounts,
                    profile: {
                      ...l.profile,
                      name: name.trim(),
                      bio: bio.trim(),
                      country,
                      federations: records,
                    },
                  }));
                  notify("Profile saved.");
                } catch (error) {
                  notify((error as Error).message);
                } finally {
                  setSaving(false);
                }
              }}
            >
              <Field label="Username">
                <input
                  required
                  value={name}
                  maxLength={32}
                  minLength={2}
                  placeholder="Choose a username"
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="username"
                />
              </Field>
              <Field label="Bio">
                <textarea
                  value={bio}
                  maxLength={280}
                  rows={3}
                  onChange={(e) => setBio(e.target.value)}
                />
              </Field>
              <Field label="Country (optional)">
                <ChoiceSelect value={country} onChange={(e) => setCountry(e.target.value)}>
                  <option value="">Not set</option>
                  {regions.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.name}
                    </option>
                  ))}
                </ChoiceSelect>
              </Field>
            </form>
          </Card>
          <div className="profile-side">
            <Card>
              <div className="card-heading">
                <h2>Play preferences</h2>
                <SlidersHorizontal size={19} />
              </div>
              <Toggle
                label="Auto-queen"
                checked={appearance.autoQueen}
                onChange={(autoQueen) => setAppearance((a) => ({ ...a, autoQueen }))}
              />
              <Toggle
                label="Premoves"
                checked={appearance.premoves}
                onChange={(premoves) => setAppearance((a) => ({ ...a, premoves }))}
              />
              <Toggle
                label="Show legal moves"
                checked={appearance.legalMoves}
                onChange={(legalMoves) => setAppearance((a) => ({ ...a, legalMoves }))}
              />
              <Toggle
                label="Confirm resign"
                checked={appearance.confirmResign}
                onChange={(confirmResign) => setAppearance((a) => ({ ...a, confirmResign }))}
              />
              <Toggle
                label="Move sounds"
                checked={appearance.sound}
                onChange={(sound) => setAppearance((a) => ({ ...a, sound }))}
              />
              <div className="move-sound-upload">
                <label className="file-button">
                  <Upload size={15} />
                  <span>{appearance.customMoveSound ? "Replace sound" : "Upload sound"}</span>
                  <input
                    type="file"
                    accept="audio/*"
                    aria-label="Upload move sound"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      if (
                        file.size > 1024 * 1024 ||
                        !(
                          file.type.startsWith("audio/") ||
                          /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(file.name)
                        )
                      ) {
                        notify("Choose an audio file under 1 MB.");
                        return;
                      }
                      const reader = new FileReader();
                      reader.onerror = () => notify("Could not read this sound.");
                      reader.onload = () => {
                        setAppearance((a) => ({
                          ...a,
                          customMoveSound: String(reader.result),
                          sound: true,
                        }));
                        notify("Move sound updated.");
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {appearance.customMoveSound && (
                  <>
                    <button
                      className="icon-btn"
                      aria-label="Preview move sound"
                      onClick={() => {
                        const audio = new Audio(appearance.customMoveSound);
                        audio.volume = appearance.volume;
                        void audio.play().catch(() => notify("This audio file could not be played."));
                      }}
                    >
                      <Play size={15} />
                    </button>
                    <button
                      className="icon-btn"
                      aria-label="Use default move sound"
                      onClick={() => setAppearance((a) => ({ ...a, customMoveSound: undefined }))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            </Card>
          </div>
          <Card className="workshop-accounts" aria-label="My accounts">
            <header className="accounts-heading">
              <h2 ref={accountsHeading} tabIndex={-1}>My accounts</h2>
              <button type="button" className="accounts-privacy" aria-label="Account privacy"
                aria-describedby="accounts-privacy-note" onClick={e => e.currentTarget.focus()}
                onKeyDown={e => { if (e.key === "Escape") e.currentTarget.blur(); }}>
                <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none"
                  stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M2 11h20M5 11l2-7q.3-1 1.5-.7L12 4l3.5-.7Q16.7 3 17 4l2 7" />
                  <circle cx="6.5" cy="17.5" r="3.5" />
                  <circle cx="17.5" cy="17.5" r="3.5" />
                  <path d="M10 17q2-1.6 4 0" />
                </svg>
                <span role="tooltip" id="accounts-privacy-note">Visible only to you, Used for Workshop.</span>
              </button>
              <button type="button" className="text-button" onClick={backToWorkshop}>
                <ArrowLeft size={15} /> Back to Workshop
              </button>
            </header>
            <div>
              <Field label="Chess.com username">
                <input form="account-settings" autoComplete="off" autoCapitalize="none" spellCheck={false}
                  value={chesscom} maxLength={50} onChange={e => setChesscom(e.target.value)} />
              </Field>
              <Field label="Lichess username">
                <input form="account-settings" autoComplete="off" autoCapitalize="none" spellCheck={false}
                  value={lichess} maxLength={50} onChange={e => setLichess(e.target.value)} />
              </Field>
            </div>
          </Card>
          <FederationProfiles fields={federations} />
          {session && (
            <Card className="blocked-players" aria-label="Blocked players">
              <BlockedPlayers key={session.user.id} userId={session.user.id} />
            </Card>
          )}
          <button className="privacy-source" onClick={onPrivacy}>
            <ShieldCheck size={16} /> Privacy & source
          </button>
        </div>
      )}
    </div>
  );
}
