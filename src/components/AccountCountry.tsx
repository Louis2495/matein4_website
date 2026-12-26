import { useState } from "react";
import { regions } from "../lib/regions";
import { online } from "../lib/online";
import { Button, Card, Field } from "./UI";

export function AccountCountry({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (country: string) => void;
  disabled: boolean;
}) {
  return (
    <Field label="Country">
      <select
        autoComplete="country"
        required
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Choose a country</option>
        {regions.map((r) => (
          <option key={r.code} value={r.code}>
            {r.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

// OAuth creates the account before returning to the site.
export function CompleteCountry({
  userId,
  onSave,
}: {
  userId: string;
  onSave: (country: string) => void;
}) {
  const [country, setCountry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <main className="auth-screen">
      <div className="sign-in-page">
        <Card className="account-form signup-form">
          <h1>Choose your country</h1>
          <p className="caption">Your flag will appear next to your name.</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!country || busy || !online) return;
              setBusy(true);
              try {
                const result = await online
                  .from("profiles")
                  .update({ country })
                  .eq("id", userId)
                  .select("country")
                  .single();
                if (result.error || result.data?.country !== country)
                  throw Error();
                onSave(country);
              } catch {
                setError("Couldn’t save your country. Please try again.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <AccountCountry
              value={country}
              onChange={setCountry}
              disabled={busy}
            />
            {error && <p role="alert">{error}</p>}
            <Button type="submit" disabled={!country || busy}>
              Continue
            </Button>
            <Button
              type="button"
              className="text-link"
              disabled={busy}
              onClick={() => void online?.auth.signOut({ scope: "local" })}
            >
              Sign out
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
