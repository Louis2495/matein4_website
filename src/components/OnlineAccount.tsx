import { AccountCountry } from "./AccountCountry";
import { useBackup } from "../lib/accountBackup";
import DeleteAccount from "./DeleteAccount";
import { isGeneratedUsername } from "../lib/screenName";
import { useEffect, useState } from "react";
import {
  online,
  signInWithIdentifier,
  instantSignup,
  useOnlineSession,
  onlineAuthOptions,
  useRecoveryState,
  finishPasswordRecovery,
  requestPasswordReset,
} from "../lib/online";
import { useApp } from "../lib/context";
import { Button, Card, Field } from "./UI";
import PasswordField from "./PasswordField";
import { MailCheck } from "lucide-react";
const passwordRule = "Use at least 10 characters, including a letter and a number.";

function mailError(error: { code?: string; status?: number; message?: string }) {
  if (error.code === "over_email_send_rate_limit" || error.status === 429)
    return "Too many email requests. Please try again later.";
  if (error.code === "email_address_not_authorized" ||
      /not authorized to send email|error sending (confirmation|recovery) email/i.test(error.message ?? ""))
    return "Email delivery is unavailable for this address. Please try again later.";
}

export default function OnlineAccount() {
  const { session, ready } = useOnlineSession(),
    recovery = useRecoveryState(),
    { notify, navigate, detail, tab } = useApp();
  const backup = useBackup();
  const Heading = tab === "signin" ? "h1" : "h2";
  const [providers, setProviders] = useState<("google" | "github")[]>([]),
    [emailEnabled, setEmailEnabled] = useState(true);
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">(
      detail === "forgot"
        ? "forgot"
        : detail === "signup"
          ? "signup"
          : "signin",
    ),
    [email, setEmail] = useState(""),
    [name, setName] = useState(""),
    [country, setCountry] = useState(""),
    [password, setPassword] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(detail === "continue" ? "Sign in to continue on this device." : ""),
    [error, setError] = useState("");
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [verification, setVerification] = useState<
    "waiting" | "expired" | null
  >(detail === "verify" ? "expired" : null);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(
      () => setCooldown((value) => value - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [cooldown]);
  function checkInbox() {
    setPassword("");
    setVerification("waiting");
    setCooldown(60);
  }
  useEffect(() => {
    let active = true;
    void onlineAuthOptions()
      .then((p) => {
        if (active) {
          setProviders(p.providers as ("google" | "github")[]);
          setEmailEnabled(p.emailEnabled);
          setConfirmationRequired(p.confirmationRequired === true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  function changeMode(next: typeof mode) {
    setVerification(null);
    setCooldown(0);
    if (next !== "signin" && !email.includes("@")) setEmail("");
    setMode(next);
    setPassword("");
    setConfirm("");
    setMessage("");
    setError("");
  }
  if (!online)
    return (
      <Card className="online-unavailable">
        <Heading>Online play</Heading>
        <p className="caption">Not connected yet.</p>
      </Card>
    );
  const reset =
    recovery.active ||
    recovery.checking ||
    !!recovery.error ||
    detail === "reset";
  if (reset && (!ready || recovery.checking))
    return (
      <Card>
        <p role="status">Checking reset link…</p>
      </Card>
    );
  if (reset && (!session || !recovery.active || !!recovery.error))
    return (
      <Card>
        <Heading>Reset password</Heading>
        <p>{recovery.error || "This link is invalid or expired."}</p>
        <Button
          onClick={() => {
            finishPasswordRecovery();
            changeMode("forgot");
            navigate("signin", "forgot");
          }}
        >
          Request a new link
        </Button>
      </Card>
    );
  if (session && !reset && mode !== "forgot") {
    async function signOut() {
      setBusy(true);
      setError("");
      try {
        if (backup?.pending()) {
          await Promise.race([
            backup.flush(),
            new Promise((resolve) => setTimeout(resolve, 3000)),
          ]);
          if (
            backup.pending() &&
            !window.confirm(
              "Changes have not reached the cloud. Sign out anyway?",
            )
          )
            return;
        }
        // Local scope clears the browser before attempting server revocation.
        const result = await online!.auth.signOut({ scope: "local" });
        if (result.error) throw result.error;
      } catch {
        setError("Could not sign out on this device. Please try again.");
      } finally {
        setBusy(false);
      }
    }
    return (
      <Card className="connected-account">
        <div className="card-heading">
          <h2>Account</h2>
          <span className="pill">Connected</span>
        </div>
        <p className="caption">{session.user.email}</p>
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <div className="button-row">
          <Button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={signOut}
          >
            {busy ? "Signing out…" : "Sign out"}
          </Button>
          <DeleteAccount key={session.user.id} />
        </div>
      </Card>
    );
  }
  const providerButtons = providers.length > 0 && (
    <div className="oauth-buttons">
      {providers.map((provider) => (
        <Button
          key={provider}
          className="secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const { error } = await online!.auth.signInWithOAuth({
                provider,
                options: {
                  redirectTo: location.origin + import.meta.env.BASE_URL,
                },
              });
              if (error) throw error;
            } catch (e) {
              setError(
                (e as Error).message ||
                  "Sign-in could not start. Try again.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          Continue with {provider === "google" ? "Google" : "GitHub"}
        </Button>
      ))}
    </div>
  );
  if (verification && !reset) {
    const waiting = verification === "waiting";
    return (
      <Card className="account-form verify-email">
        <MailCheck size={32} aria-hidden="true" />
        <Heading>{waiting ? "Check your email" : "Get a new link"}</Heading>
        {waiting ? (
          <p role="status">
            Look for a verification link at <strong>{email.trim()}</strong>, including in spam.
            If you already have an account, sign in instead.
          </p>
        ) : (
          <p>
            If you’ve already verified your email, sign in. Otherwise, request a
            fresh link.
          </p>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || cooldown) return;
            setBusy(true);
            setError("");
            try {
              const { error } = await online!.auth.resend({
                type: "signup",
                email: email.trim(),
                options: {
                  emailRedirectTo: location.origin + import.meta.env.BASE_URL,
                },
              });
              if (error) throw error;
              checkInbox();
            } catch (e) {
              setError(mailError(e as Error) ?? "Couldn’t request a new link. Please try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {!waiting && (
            <Field label="Email">
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
          )}
          <Button
            className={waiting ? "secondary" : ""}
            disabled={busy || !!cooldown}
          >
            {busy
              ? "Sending…"
              : cooldown
                ? "Resend in " + cooldown + "s"
                : waiting
                  ? "Resend email"
                  : "Send new link"}
          </Button>
        </form>
        {providerButtons}
        <div className="account-form-links">
          {waiting && (
            <button
              className="text-link"
              disabled={busy}
              onClick={() => changeMode("signup")}
            >
              Change email
            </button>
          )}
          <button
            className="text-link"
            disabled={busy}
            onClick={() => changeMode("signin")}
          >
            Sign in
          </button>
        </div>
      </Card>
    );
  }
  return (
    <Card
      className={
        "account-form" + (!reset && mode === "signup" ? " signup-form" : "")
      }
    >
      <Heading>
        {reset
          ? "Reset password"
          : mode === "signup"
            ? "Create account"
            : mode === "forgot"
              ? "Forgot password"
              : "Sign in"}
      </Heading>
      {message && <p role="status">{message}</p>}
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      {!reset && mode !== "forgot" && providerButtons}
      {!reset && mode !== "forgot" && providers.length > 0 && emailEnabled && (
        <div className="auth-divider">or</div>
      )}
      {(emailEnabled || reset || mode === "forgot") && (
        <>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              setError("");
              setMessage("");
              try {
                if ((reset || mode === "signup") &&
                    (Array.from(password).length < 10 || !/[a-z]/i.test(password) || !/[0-9]/.test(password)))
                  throw Error(passwordRule);
                if (!reset && mode === "signup" && name.trim().length < 2)
                  throw Error("Choose a username with 2–32 characters.");
                if (!reset && mode === "signup") {
                  if (!country) throw Error("Choose a country.");
                  if (isGeneratedUsername(name))
                    throw Error(
                      "Choose a username that doesn’t start with player_.",
                    );
                  if (name.includes("@"))
                    throw Error("Choose a username without @.");
                  const { data } = await online!.rpc("username_is_reserved", {
                    p_name: name.trim(),
                  });
                  if (data === true)
                    throw Error("That username is taken. Try another.");
                }
                if (reset) {
                  if (password !== confirm)
                    throw Error("Passwords do not match.");
                  const { error } = await online!.auth.updateUser({ password });
                  if (error) throw error;
                  setPassword("");
                  setConfirm("");
                  finishPasswordRecovery();
                  notify("Password updated.");
                  navigate("profile");
                } else if (mode === "forgot") {
                  await requestPasswordReset(email);
                  setMessage(
                    "If this email has an account, a reset link is on its way.",
                  );
                } else if (mode === "signin") {
                  await signInWithIdentifier(email, password);
                  if (tab !== "signin") navigate("home");
                } else if (!confirmationRequired) {
                  await instantSignup(email.trim(), password, name.trim(), country);
                  navigate("home");
                } else {
                  const { data, error } = await online!.auth.signUp({
                    email: email.trim(),
                    password,
                    options: {
                      emailRedirectTo:
                        location.origin + import.meta.env.BASE_URL,
                      data: { screen_name: name.trim(), country },
                    },
                  });
                  if (error) throw error;
                  if (!data.session) checkInbox();
                  else navigate("home");
                }
              } catch (e) {
                const failure = e as Error & { code?: string; status?: number };
                if (
                  mode === "signin" &&
                  failure.code === "email_not_confirmed"
                ) {
                  setPassword("");
                  setVerification("expired");
                } else
                  setError(
                    ((mode === "signup" || mode === "forgot") && mailError(failure)) ||
                      (failure.status === 429 ? "Please wait a minute and try again." :
                        failure.message || "Please try again."),
                  );
              } finally {
                setBusy(false);
              }
            }}
          >
            {!reset && mode === "signup" && (
              <Field label="Username">
                <input
                  required
                  minLength={2}
                  maxLength={32}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={busy}
                  autoComplete="username"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
            )}
            {!reset && mode === "signup" && (
              <AccountCountry value={country} onChange={setCountry} disabled={busy} />
            )}
            {!reset && (
              <div>
                <Field label={mode === "signin" ? "Email or username" : "Email"}>
                  <input
                    type={mode === "signin" ? "text" : "email"}
                    aria-describedby={mode === "signup" && !confirmationRequired ? "recovery-hint" : undefined}
                    required
                    disabled={busy}
                    autoComplete={mode === "signin" ? "username" : "email"}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </Field>
                {mode === "signup" && !confirmationRequired && (
                  <small id="recovery-hint" className="caption">For sign-in and password recovery.</small>
                )}
              </div>
            )}
            {mode !== "forgot" || reset ? (
              <PasswordField
                label={reset ? "New password" : "Password"}
                required
                aria-describedby={reset || mode === "signup" ? "password-rule" : undefined}
                autoComplete={
                  reset || mode === "signup"
                    ? "new-password"
                    : "current-password"
                }
                disabled={busy}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            ) : null}
            {(reset || mode === "signup") && (
              <small id="password-rule" className="caption">{passwordRule}</small>
            )}
            {reset && (
              <PasswordField
                id="confirm-password"
                label="Confirm password"
                required
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            )}
            <Button disabled={busy}>
              {busy
                ? mode === "signup"
                  ? "Creating account…"
                  : "Connecting…"
                : reset
                  ? "Save password"
                  : mode === "forgot"
                    ? "Send reset link"
                    : mode === "signup"
                      ? "Create account"
                      : "Sign in"}
            </Button>
          </form>
          {!reset && (
            <div className="account-form-links">
              {mode === "signin" && (
                <button
                  className="text-link"
                  disabled={busy}
                  onClick={() => changeMode("forgot")}
                >
                  Forgot password?
                </button>
              )}
              <button
                className="text-link"
                disabled={busy}
                onClick={() =>
                  changeMode(mode === "signin" ? "signup" : "signin")
                }
              >
                {mode === "signin"
                  ? "Create an account"
                  : mode === "signup"
                    ? "Already have an account? Sign in"
                    : "Back to sign in"}
              </button>
            </div>
          )}
        </>
      )}
      {!emailEnabled && !providers.length && mode !== "forgot" && !reset && (
        <p className="caption">Sign-in is temporarily unavailable.</p>
      )}
    </Card>
  );
}
