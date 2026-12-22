import CommunityReports from "../components/CommunityReports";
import { screenName, isGeneratedUsername } from "../lib/screenName";
import SiteAnalytics from "../components/SiteAnalytics";
import AdminAccounts from "../components/AdminAccounts";
import Appearance from "../components/Appearance";
import { FederationProfiles } from "../components/FederationProfiles";
import { useEffect, useState } from "react";
import "./profileSettings.css";
import {
  UserRound,
  Keyboard,
  Palette,
  Shield,
  ChartColumn,
  RotateCcw,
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
import { defaults, imageFile, pieceUrl } from "../lib/store";
import { regions } from "../lib/regions";
import { Modal, ChoiceSelect, PageTitle, Card, Button, Field, Toggle } from "../components/UI";
export default function Profile({ embedded = false }: { embedded?: boolean }) {
  const { library, setLibrary, appearance, setAppearance, notify, detail, navigate } = useApp();
  const [name, setName] = useState(screenName(library.profile, "")),
    [bio, setBio] = useState(library.profile.bio || ""),
    [country, setCountry] = useState(library.profile.country);
  const { session } = useOnlineSession(),
    { isAdmin, ready, userId } = useSiteAdmin();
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
  const avatar = library.profile.avatar;
  function setAvatar(avatar: string) {
    setLibrary((l) => ({ ...l, profile: { ...l.profile, avatar } }));
  }
  const [resetOpen, setResetOpen] = useState(false);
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
    <div className={restricted ? "profile-settings admin-view" : "profile-settings"}>
      {!embedded && <PageTitle title="Profile" />}
      <header className="settings-heading">
        <h2>{restricted && isAdmin ? "Administration" : "Settings"}</h2>
        {!restricted && (
          <Button className="secondary" onClick={() => setResetOpen(true)}>
            <RotateCcw size={15} /> Reset settings
          </Button>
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
      {resetOpen && (
        <Modal title="Reset settings?" onClose={() => setResetOpen(false)}>
          <div className="settings-confirm">
            <p>
              Restore the default appearance, board sizes, play preferences, audio and shortcuts. This
              also removes your current custom background and move sound.
            </p>
            <p>Your profile, saved games, progress and personal presets will stay intact.</p>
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
      {restricted && !isAdmin ? (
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
          {session && (
            <div className="profile-online">
              <OnlineAccount />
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
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file)
                        try {
                          setAvatar(await imageFile(file, 256));
                        } catch (error) {
                          notify((error as Error).message);
                        }
                      e.target.value = "";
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
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (name.trim().length < 2 || isGeneratedUsername(name)) {
                  notify("Choose a screen name with 2–32 characters.");
                  return;
                }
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
                  profile: {
                    ...l.profile,
                    name: name.trim(),
                    bio: bio.trim(),
                    country,
                  },
                }));
                notify("Profile saved.");
              }}
            >
              <Field label="Screen name">
                <input
                  required
                  value={name}
                  maxLength={32}
                  minLength={2}
                  placeholder="Choose a screen name"
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="nickname"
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
              <Button type="submit" disabled={!name.trim()}>
                <Save size={16} />
                Save profile
              </Button>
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
              {!("Matein4Native" in window) && (
                <Toggle
                  label="Show memes"
                  checked={appearance.showMemes}
                  onChange={(showMemes) => setAppearance((a) => ({ ...a, showMemes }))}
                />
              )}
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
          {!session && (
            <div className="profile-online">
              <OnlineAccount />
            </div>
          )}
          <FederationProfiles />
        </div>
      )}
    </div>
  );
}
