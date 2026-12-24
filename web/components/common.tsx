import { ChartNoAxesColumnIncreasing, Download } from "lucide-react";
import {
  Card,
  CardHeader,
  CardDescription,
  CardTitle,
  CardContent,
} from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
export function Brand() {
  return (
    <span className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
        <ChartNoAxesColumnIncreasing size={21} strokeWidth={2.75} />
      </span>
      VibeASO
    </span>
  );
}
export function Credit() {
  return (
    <a
      className="text-xs text-muted-foreground hover:underline"
      href="https://github.com/hubab1/OpenASO"
      rel="noreferrer"
      target="_blank"
    >
      Basiert auf OpenASO · MIT
    </a>
  );
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(
    "/api/" + path,
    body === undefined
      ? { cache: "no-store" }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-VibeASO": "1" },
          body: JSON.stringify(body),
        },
  );
  if (res.status === 401 && path !== "login") location.replace("/login");
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || "Anfrage fehlgeschlagen.");
  return result;
}
export function message(e: unknown) {
  return e instanceof Error &&
    !(e instanceof TypeError || e instanceof SyntaxError)
    ? e.message
    : "Verbindung fehlgeschlagen. Bitte erneut versuchen.";
}
export function stamp(value: string) {
  return new Date(value).toLocaleString("de-DE", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "Europe/Berlin",
  });
}
export function number(value: number | null | undefined) {
  return value == null
    ? "–"
    : value.toLocaleString("de-DE", { maximumFractionDigits: 2 });
}
export function Drawer({
  title,
  description,
  close,
  children,
}: {
  title: string;
  description: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader className="border-b p-5 pr-12">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="grid min-w-0 grid-cols-1 gap-5 p-5">{children}</div>
      </SheetContent>
    </Sheet>
  );
}
export function Export({
  id,
  kind,
  children,
}: {
  id: number;
  kind: string;
  children: string;
}) {
  return (
    <a
      className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
      href={"/api/export?id=" + id + "&kind=" + kind}
      download
    >
      <Download />
      {children}
    </a>
  );
}
export function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint: string;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {value}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">
        {hint}
      </CardContent>
    </Card>
  );
}
export function Panel({
  title,
  description,
  children,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent className="min-w-0">{children}</CardContent>
    </Card>
  );
}
export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-lg border border-dashed px-3 py-8 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}

export function FilePicker({
  label,
  accept,
  file,
  onFile,
}: {
  label: string;
  accept: string;
  file?: File;
  onFile: (file?: File) => void;
}) {
  return (
    <div className="grid gap-2">
      <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border p-2 focus-within:ring-2 focus-within:ring-ring">
        <input
          type="file"
          className="sr-only"
          aria-label={label}
          accept={accept}
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <span className="shrink-0 rounded-md bg-muted px-2 py-1 font-medium">
          Datei wählen
        </span>
        <span className="truncate text-muted-foreground">
          {file?.name ?? "Keine Datei ausgewählt"}
        </span>
      </label>
      {file && (
        <button
          type="button"
          className="justify-self-start text-xs underline"
          onClick={() => onFile()}
        >
          Auswahl entfernen
        </button>
      )}
    </div>
  );
}
