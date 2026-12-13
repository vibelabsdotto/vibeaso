"use client";
import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Brand, Credit, api, message, Panel } from "./common";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
export default function Login({ configured }: { configured: boolean }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 p-5">
      <div className="grid w-full max-w-sm gap-5">
        <Brand />
        <Panel
          title="Arbeitsbereich öffnen"
          description="Der Zugang ist mit einem gemeinsamen Passwort geschützt."
        >
          {configured ? (
            <form
              className="grid gap-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await api("login", {
                    password: new FormData(e.currentTarget).get("password"),
                  });
                  location.replace("/");
                } catch (e) {
                  setError(message(e));
                  setBusy(false);
                }
              }}
            >
              <label className="grid gap-2">
                Passwort
                <Input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <Button type="submit" disabled={busy}>
                <LockKeyhole />
                Anmelden
              </Button>
            </form>
          ) : (
            <p role="alert">Der Zugang ist noch nicht konfiguriert.</p>
          )}
        </Panel>
        <Credit />
      </div>
    </main>
  );
}
