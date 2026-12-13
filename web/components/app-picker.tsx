import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import countries from "@/lib/countries.json";
import type { Listing } from "@/lib/apple";
import { Drawer, api, message } from "./common";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { NativeSelect } from "./ui/native-select";

const names = new Intl.DisplayNames("de", { type: "region" });
export const region = (country: string) => names.of(country) ?? country;
const markets = [...countries].sort((a, b) =>
  region(a).localeCompare(region(b), "de"),
);
export function AppPicker({
  close,
  initialCountry,
}: {
  close: () => void;
  initialCountry: string;
}) {
  const router = useRouter();
  const [country, setCountry] = useState(initialCountry),
    [term, setTerm] = useState("");
  const [results, setResults] = useState<Listing[]>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Drawer
      title="App hinzufügen"
      description="Wähle das Land des App Stores und suche nach Name oder numerischer App-ID."
      close={close}
    >
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () =>
            setResults(await api<Listing[]>("search", { country, term })),
          );
        }}
      >
        <label className="grid gap-1.5">
          Land
          <NativeSelect
            className="w-full"
            disabled={busy}
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setResults(undefined);
            }}
          >
            {markets.map((c) => (
              <option key={c} value={c}>
                {region(c)} ({c})
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-1.5">
          App-Name oder ID
          <Input
            placeholder="App im Store suchen"
            value={term}
            disabled={busy}
            onChange={(e) => {
              setTerm(e.target.value);
              setResults(undefined);
            }}
            required
          />
        </label>
        <Button type="submit" disabled={busy}>
          <Search />
          {busy ? "Bitte warten …" : "Suchen"}
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {results && !results.length && <p>Keine passende App gefunden.</p>}
      <div className="divide-y">
        {results?.map((item) => (
          <button
            key={item.appId}
            type="button"
            className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-muted"
            disabled={busy}
            onClick={() =>
              act(async () => {
                const result = await api<{ id: number }>("apps", {
                  country,
                  appId: item.appId,
                });
                router.push("/?id=" + result.id);
              })
            }
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{item.name}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {item.appId} · {item.seller}
              </span>
            </span>
            <ArrowRight size={16} />
          </button>
        ))}
      </div>
    </Drawer>
  );
}
