import { FilePicker } from "./common";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, ChevronRight, Plus, Trash2 } from "lucide-react";
import type { Data, Snapshot } from "@/lib/store";
import type { Listing } from "@/lib/apple";
import { storeOf } from "@/lib/utils";
import {
  api,
  Drawer,
  Empty,
  Export,
  message,
  number,
  Panel,
  stamp,
  Stat,
} from "./common";
import { Button } from "./ui/button";
import { Textarea } from "./ui/textarea";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "./ui/table";

type Keyword = Data["keywords"][number];
const position = (s?: Snapshot) =>
  !s
    ? "Offen"
    : s.rank
      ? "#" + s.rank
      : s.total > 1
        ? "Nicht unter den ersten " + s.total
        : s.total
          ? "Nicht unter den Treffern"
          : "Keine Treffer";
function change(k: Keyword) {
  const [a, b] = k.history;
  if (!a?.rank || !b?.rank) return "–";
  const diff = b.rank - a.rank;
  return diff > 0 ? "↑ " + diff : diff < 0 ? "↓ " + -diff : "±0";
}
function Add({ data, close }: { data: Data; close: () => void }) {
  const router = useRouter();
  const [body, setBody] = useState(""),
    [file, setFile] = useState<File>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Drawer
      title="Keywords hinzufügen"
      description={"Für " + data.app.name + " · " + data.app.country}
      close={close}
    >
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            if (file && file.size > 1048576)
              throw new Error("Die Datei ist größer als 1 MiB.");
            const { added } = await api<{ added: number }>("keywords", {
              id: data.app.id,
              body: file ? await file.text() : body,
              csv: !!file,
            });
            if (!added)
              throw new Error("Alle Keywords sind bereits vorhanden.");
            close();
            router.refresh();
          } catch (e) {
            setError(message(e));
            setBusy(false);
          }
        }}
      >
        <label className="grid gap-2">
          Ein Keyword pro Zeile oder durch Kommas getrennt
          <Textarea
            rows={6}
            disabled={!!file}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        {!!data.suggestions.length && !file && (
          <div className="grid gap-2">
            <p className="text-xs text-muted-foreground">
              Aus App-Namen der letzten Suche und dem eigenen Titel
            </p>
            <div className="flex flex-wrap gap-1">
              {data.suggestions.map((word) => (
                <Button
                  key={word}
                  variant="secondary"
                  size="sm"
                  onClick={() => setBody(body ? body + "\n" + word : word)}
                >
                  <Plus />
                  {word}
                </Button>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-2">
          Alternativ CSV mit Spalte „Keyword“
          <FilePicker
            key={file?.name}
            label="CSV-Datei"
            file={file}
            onFile={setFile}
            accept=".csv,text/csv"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Bis zu 100 Begriffe pro Import. Klicke anschließend auf
          „Aktualisieren“, um die Ränge abzurufen.
        </p>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy || (!file && !body.trim())}>
          Speichern
        </Button>
      </form>
    </Drawer>
  );
}
function Detail({
  app,
  keyword,
  close,
}: {
  app: Data["app"];
  keyword: Keyword;
  close: () => void;
}) {
  const router = useRouter();
  const [results, setResults] = useState<Listing[]>(),
    [selected, setSelected] = useState<number>(),
    [error, setError] = useState(""),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false);
  return (
    <Drawer
      title={keyword.term}
      description={
        "Bis zu 90 Messungen · Reihenfolge der " +
        (storeOf(app.appId) === "google" ? "Google-Play-Suche" : "iTunes-Suche")
      }
      close={close}
    >
      {keyword.issue && <p role="alert">{keyword.issue}</p>}
      <h3 className="font-medium">Verlauf und Wettbewerber</h3>
      {!keyword.history.length ? (
        <Empty>Noch keine Messung. Starte die Aktualisierung.</Empty>
      ) : (
        <div className="max-h-60 divide-y overflow-y-auto">
          {keyword.history.map((s) => (
            <button
              key={s.id}
              disabled={busy}
              aria-pressed={selected === s.id}
              className="flex w-full items-center gap-2 rounded-md p-2 text-left hover:bg-muted aria-pressed:bg-muted"
              onClick={async () => {
                setSelected(s.id);
                setResults(undefined);
                setError("");
                setBusy(true);
                try {
                  setResults(await api<Listing[]>("competitors?id=" + s.id));
                } catch (e) {
                  setError(message(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <span className="flex-1">
                {stamp(s.at)}
                <span className="block text-xs text-muted-foreground">
                  {s.total} Ergebnisse
                </span>
              </span>
              <strong className="text-right">{position(s)}</strong>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
      )}
      {busy ? (
        <p>Lädt …</p>
      ) : results ? (
        <div>
          <h3 className="mb-2 font-medium">Suchergebnisse</h3>
          {!results.length && (
            <Empty>Keine Ergebnisse für dieses Keyword.</Empty>
          )}
          {results.map((r, i) => (
            <div key={i} className="flex items-center gap-3 border-t py-2">
              <span className="w-7 shrink-0 text-muted-foreground">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.name}</p>
                <p className="text-xs text-muted-foreground">
                  {r.seller} · ID {r.appId}
                </p>
              </div>
              {r.appId === app.appId ? (
                <Badge>Eigene App</Badge>
              ) : (
                <span>{number(r.average)} ★</span>
              )}
            </div>
          ))}
        </div>
      ) : (
        !!keyword.history.length && (
          <p className="text-muted-foreground">
            Wähle eine Messung, um die damaligen Suchergebnisse zu sehen.
          </p>
        )
      )}
      {error && <p role="alert">{error}</p>}
      {confirm ? (
        <div className="grid gap-2">
          <p>Keyword und gesamten Verlauf unwiderruflich löschen?</p>
          <Button
            variant="destructive"
            onClick={async () => {
              try {
                await api("keywords/remove", {
                  id: app.id,
                  keyword: keyword.id,
                });
                close();
                router.refresh();
              } catch (e) {
                setError(message(e));
              }
            }}
          >
            Endgültig löschen
          </Button>
          <Button variant="outline" onClick={() => setConfirm(false)}>
            Abbrechen
          </Button>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setConfirm(true)}>
          <Trash2 />
          Keyword entfernen
        </Button>
      )}
    </Drawer>
  );
}
export function Keywords({
  data,
  overview,
}: {
  data: Data;
  overview: boolean;
}) {
  const { keywords, app, ratings } = data;
  const google = storeOf(app.appId) === "google";
  const [adding, setAdding] = useState(false),
    [selected, setSelected] = useState<number>(),
    [filter, setFilter] = useState("");
  const keyword = keywords.find((k) => k.id === selected);
  const ordered = keywords.toSorted(
    (a, b) => (a.history[0]?.rank ?? 101) - (b.history[0]?.rank ?? 101),
  );
  const ranked = ordered.filter((k) => k.history[0]?.rank);
  const measured = keywords.filter((k) => k.history.length);
  const visible = overview
    ? ordered.slice(0, 8)
    : ordered.filter((k) => k.term.includes(filter.toLowerCase()));
  const add = (
    <Button onClick={() => setAdding(true)}>
      <Plus />
      Keywords hinzufügen
    </Button>
  );
  return (
    <>
      {overview && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Keywords"
              value={keywords.length}
              hint={measured.length + " gemessen"}
            />
            <Stat
              label="In den Top 10"
              value={ranked.filter((k) => k.history[0].rank! <= 10).length}
              hint={ranked.length + " mit Rang"}
            />
            <Stat
              label="Ø Bewertung"
              value={number(ratings[0]?.average)}
              hint="Von 5 Sternen"
            />
            <Stat
              label="Bewertungen"
              value={number(ratings[0]?.count)}
              hint={"Laut " + (google ? "Google Play" : "Apple Lookup")}
            />
          </div>
          {!!measured.length && (
            <div className="grid gap-4 lg:grid-cols-3">
              <Panel
                title="Rangverteilung"
                description="Letzte erfolgreiche Messung je Keyword"
                className="lg:col-span-2"
              >
                <div className="grid gap-3">
                  {[
                    ["Top 3", 1, 3],
                    ["4 – 10", 4, 10],
                    ["11 – 30", 11, 30],
                    ["31 – 100", 31, 100],
                    ["Ohne Rang", 101, 101],
                  ].map(([label, min, max]) => {
                    const count = measured.filter((k) => {
                      const r = k.history[0].rank ?? 101;
                      return r >= Number(min) && r <= Number(max);
                    }).length;
                    return (
                      <div
                        key={label}
                        className="flex items-center gap-3 text-xs"
                      >
                        <span className="w-20 text-muted-foreground">
                          {label}
                        </span>
                        <div className="h-3 flex-1 rounded bg-muted">
                          <div
                            className="h-full rounded bg-primary"
                            style={{
                              width: (100 * count) / measured.length + "%",
                            }}
                          />
                        </div>
                        <span className="w-7 text-right tabular-nums">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </Panel>
              <Panel
                title="Letzte Rezension"
                description={
                  data.reviews[0] ? stamp(data.reviews[0].at) : undefined
                }
              >
                {data.reviews[0] ? (
                  <div className="space-y-2">
                    <Badge variant="secondary">
                      {"★".repeat(data.reviews[0].stars)}
                    </Badge>
                    {data.reviews[0].title && (
                      <p className="line-clamp-1 font-medium">
                        {data.reviews[0].title}
                      </p>
                    )}
                    <p className="line-clamp-3 text-muted-foreground">
                      {data.reviews[0].content}
                    </p>
                  </div>
                ) : (
                  <Empty>Keine Rezension verfügbar.</Empty>
                )}
              </Panel>
            </div>
          )}
        </>
      )}
      <Panel
        title={overview ? "Keyword-Ränge" : "Keywords"}
        description={
          google
            ? "Google-Play-Suche · meist rund 30 Treffer je Abfrage"
            : "iTunes Search · bis zu 100 Treffer je Abfrage"
        }
        action={add}
      >
        {!keywords.length ? (
          <Empty>Füge Keywords hinzu und starte die erste Messung.</Empty>
        ) : (
          <>
            {!overview && (
              <div className="mb-4 flex flex-wrap gap-2">
                <Input
                  className="max-w-xs"
                  placeholder="Keywords filtern"
                  aria-label="Keywords filtern"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
                <Export id={app.id} kind="keywords">
                  Keywords CSV
                </Export>
                <Export id={app.id} kind="history">
                  Verlauf CSV
                </Export>
              </div>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Keyword</TableHead>
                  <TableHead>Rang</TableHead>
                  <TableHead>Trend</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Messung
                  </TableHead>
                  <TableHead aria-label="Details" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((k) => (
                  <TableRow
                    key={k.id}
                    className="cursor-pointer"
                    onClick={() => setSelected(k.id)}
                  >
                    <TableCell className="max-w-0 w-[38%] whitespace-normal">
                      <button className="w-full truncate text-left font-medium">
                        {k.term}
                      </button>
                      {k.issue && (
                        <p role="alert" className="text-xs">
                          Abruffehler
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      {position(k.history[0])}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {change(k)}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">
                      {k.history[0] ? stamp(k.history[0].at) : "–"}
                    </TableCell>
                    <TableCell>
                      <ChevronRight size={15} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!visible.length && <Empty>Kein passendes Keyword.</Empty>}
            {overview && (
              <a
                href={"/keywords?id=" + app.id}
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium hover:underline"
              >
                Alle Keywords und Exporte
                <ArrowUpRight size={15} />
              </a>
            )}
          </>
        )}
      </Panel>
      {adding && <Add data={data} close={() => setAdding(false)} />}
      {keyword && (
        <Detail
          keyword={keyword}
          app={app}
          close={() => setSelected(undefined)}
        />
      )}
    </>
  );
}
