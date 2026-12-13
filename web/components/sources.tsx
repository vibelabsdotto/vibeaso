import { useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import type { Data } from "@/lib/store";
import { api, Drawer, Empty, message, number, Panel } from "./common";
import { Button } from "./ui/button";
import { FilePicker } from "./common";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "./ui/table";

const sources = {
  "ga4-app": "GA4 · App",
  "ga4-web": "GA4 · Web",
  gsc: "Search Console",
};
export function Sources({ data }: { data: Data }) {
  const [open, setOpen] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [file, setFile] = useState<File>(),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground">
          Tageswerte für diese App-ID, über alle Länder hinweg.
        </p>
        <Button
          onClick={() => {
            setFile(undefined);
            setError("");
            setOpen(true);
          }}
        >
          <Upload />
          JSON importieren
        </Button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {Object.entries(sources).map(([source, label]) => {
        const rows = data.metrics.filter((m) => m.source === source);
        return (
          <Panel
            key={source}
            title={label}
            description={
              rows.length === 1
                ? rows[0].date + " · 1 Tag mit Daten"
                : rows.length
                  ? rows.at(-1)!.date +
                    " bis " +
                    rows[0].date +
                    " · " +
                    rows.length +
                    " Tage mit Daten"
                  : undefined
            }
          >
            {!rows.length ? (
              <Empty>Noch keine Tageswerte importiert.</Empty>
            ) : (
              <div className="max-h-80 overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {(source === "gsc"
                        ? ["Datum", "Klicks", "Impressionen", "Ø Position"]
                        : ["Datum", "Aktive Nutzer", "Sitzungen"]
                      ).map((h) => (
                        <TableHead key={h}>{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.date}>
                        <TableCell>{row.date}</TableCell>
                        {("clicks" in row
                          ? [row.clicks, row.impressions, row.position]
                          : [row.activeUsers, row.sessions]
                        ).map((v, i) => (
                          <TableCell key={i}>{number(v)}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Panel>
        );
      })}
      {open && (
        <Drawer
          title="JSON importieren"
          description="Nur aggregierte Tageswerte, maximal 1 MiB. Bestehende Tage derselben Quelle werden aktualisiert."
          close={() => setOpen(false)}
        >
          <p>Version 1 · App-ID {data.app.appId}</p>
          <p className="text-muted-foreground">
            Für ga4-app und ga4-web enthält jede Zeile date, activeUsers und
            sessions. Für gsc enthält sie date, clicks, impressions und position
            (Durchschnitt).
          </p>
          <FilePicker
            key={file?.name}
            label="JSON-Datei"
            file={file}
            onFile={setFile}
            accept=".json,application/json"
          />
          {error && <p role="alert">{error}</p>}
          <Button
            disabled={!file || busy}
            onClick={async () => {
              if (!file) return;
              setBusy(true);
              try {
                if (file.size > 1048576) throw new Error("Datei ist zu groß.");
                const text = await file.text();
                const value = JSON.parse(text);
                if (value?.appId !== data.app.appId)
                  throw new Error(
                    "Die App-ID passt nicht zur aktuellen Auswahl.",
                  );
                const result = await api<{ days: number; changed: number }>(
                  "metrics/import",
                  value,
                );
                setNotice(
                  (result.days === 1
                    ? "1 Tageswert geprüft, "
                    : result.days + " Tageswerte geprüft, ") +
                    result.changed +
                    " geändert.",
                );
                setOpen(false);
                router.refresh();
              } catch (e) {
                setError(
                  e instanceof SyntaxError ? "Ungültiges JSON." : message(e),
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Import starten
          </Button>
        </Drawer>
      )}
    </>
  );
}
