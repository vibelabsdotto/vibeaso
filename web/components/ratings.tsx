import { useState } from "react";
import type { Data } from "@/lib/store";
import { storeOf } from "@/lib/utils";
import { Panel, Export, Empty, stamp, number } from "./common";
import { NativeSelect } from "./ui/native-select";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "./ui/table";
export function Ratings({ data }: { data: Data }) {
  const google = storeOf(data.app.appId) === "google";
  const [stars, setStars] = useState(0);
  const reviews = data.reviews.filter((r) => !stars || r.stars === stars);
  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel
        title="Bewertungsverlauf"
        description={
          "Letzte 90 Messungen aus " + (google ? "Google Play" : "Apple Lookup")
        }
        action={
          <Export id={data.app.id} kind="ratings">
            Bewertungen CSV
          </Export>
        }
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Zeitpunkt</TableHead>
              <TableHead>Ø Sterne</TableHead>
              <TableHead>Anzahl</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.ratings.map((r) => (
              <TableRow key={r.at}>
                <TableCell>{stamp(r.at)}</TableCell>
                <TableCell>{number(r.average)}</TableCell>
                <TableCell>{number(r.count)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
      <Panel
        title="Rezensionen"
        description={
          (google ? "Google Play" : "Apple RSS") +
          " · bis zu 150 zuletzt erfasste Einträge" +
          (data.app.limited ? " · Weitere Einträge möglich" : "")
        }
        action={
          <NativeSelect
            value={stars}
            aria-label="Sterne filtern"
            onChange={(e) => setStars(Number(e.target.value))}
          >
            <option value={0}>Alle Sterne</option>
            {[5, 4, 3, 2, 1].map((s) => (
              <option key={s} value={s}>
                {s} ★
              </option>
            ))}
          </NativeSelect>
        }
      >
        {!reviews.length ? (
          <Empty>
            {data.app.checked
              ? "Keine passenden Rezensionen verfügbar."
              : "Starte den ersten Abruf über „Aktualisieren“."}
          </Empty>
        ) : (
          <div className="divide-y">
            {reviews.map((r) => (
              <article key={r.reviewId} className="grid gap-2 py-4 first:pt-0">
                <div className="flex justify-between">
                  <span
                    className="text-base tracking-wider"
                    aria-label={r.stars === 1 ? "1 Stern" : r.stars + " Sterne"}
                  >
                    {"★".repeat(r.stars)}
                    {"☆".repeat(5 - r.stars)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {stamp(r.at)}
                  </span>
                </div>
                {r.title && <h3 className="font-medium">{r.title}</h3>}
                <p className="whitespace-pre-line text-muted-foreground">
                  {r.content}
                </p>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
