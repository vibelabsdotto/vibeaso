"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Database,
  LayoutDashboard,
  Languages,
  LogOut,
  Moon,
  PanelLeft,
  Plus,
  RefreshCw,
  Search,
  Star,
  Sun,
} from "lucide-react";
import type { Dashboard } from "@/lib/store";
import { cn, storeNames, storeOf } from "@/lib/utils";
import { Brand, Credit, api, message, stamp, Empty } from "./common";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { NativeSelect } from "./ui/native-select";
import { Switch } from "./ui/switch";
import { Sheet, SheetTitle, SheetContent } from "./ui/sheet";
import { AppPicker, region } from "./app-picker";
import { Keywords } from "./keywords";
import { Ratings } from "./ratings";
import { Sources } from "./sources";

const links = [
  { key: "", label: "Übersicht", Icon: LayoutDashboard },
  { key: "keywords", label: "Keywords", Icon: Search },
  { key: "bewertungen", label: "Bewertungen", Icon: Star },
  { key: "quellen", label: "Quellen", Icon: Database },
];
export default function Workspace({
  section,
  data,
}: {
  section: string;
  data: Dashboard;
}) {
  const { apps, app } = data;
  const [picker, setPicker] = useState(false),
    [compact, setCompact] = useState(false),
    [nav, setNav] = useState(false);
  const [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const router = useRouter();
  const running = !!(app?.queued || app?.lease);
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => router.refresh(), 2500);
    return () => clearInterval(interval);
  }, [running, router]);
  useEffect(() => {
    const reload = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", reload);
    return () => window.removeEventListener("pageshow", reload);
  }, []);
  async function action(path: string, extra = {}) {
    setPending(true);
    setError("");
    try {
      await api(path, { id: app?.id, ...extra });
      if (path === "logout") location.replace("/login");
      else router.refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setPending(false);
    }
  }
  const title = links.find((item) => item.key === section)!.label;
  function menu(small: boolean) {
    return (
      <div className="flex h-full flex-col gap-5 p-2">
        <div
          className={cn(
            "flex items-center px-2 py-1 text-base",
            small && "w-10 overflow-clip px-1",
          )}
        >
          <Brand />
        </div>
        <nav className="grid gap-1">
          {links.map(({ key, label, Icon }) => (
            <a
              key={key}
              href={"/" + key + (app ? "?id=" + app.id : "")}
              aria-current={key === section ? "page" : undefined}
              title={label}
              className={cn(
                "flex h-10 items-center gap-2 rounded-lg px-2 hover:bg-muted aria-[current]:bg-muted aria-[current]:font-medium md:h-8",
                small && "justify-center",
              )}
            >
              <Icon size={16} />
              {!small && label}
            </a>
          ))}
        </nav>
        <div className="mt-auto grid gap-2">
          <Button
            variant="ghost"
            title="Abmelden"
            className={small ? "px-0" : "justify-start"}
            onClick={() => action("logout")}
          >
            <LogOut />
            {!small && "Abmelden"}
          </Button>
          {!small && (
            <div className="border-t px-2 py-2">
              <Credit />
            </div>
          )}
        </div>
      </div>
    );
  }
  const add = (
    <Button variant="outline" onClick={() => setPicker(true)}>
      <Plus />
      App hinzufügen
    </Button>
  );
  return (
    <div className="flex min-h-dvh">
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 border-r bg-sidebar md:block",
          compact ? "w-14" : "w-60",
        )}
      >
        {menu(compact)}
      </aside>
      <Sheet open={nav} onOpenChange={setNav}>
        <SheetContent side="left" className="w-64 bg-sidebar">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {menu(false)}
        </SheetContent>
      </Sheet>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 flex h-12 items-center gap-3 border-b bg-background/95 px-3 backdrop-blur">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Navigation"
            onClick={() =>
              matchMedia("(min-width: 48rem)").matches
                ? setCompact(!compact)
                : setNav(true)
            }
          >
            <PanelLeft />
          </Button>
          <span className="border-l pl-3 font-medium">{title}</span>
          <Button
            className="ml-auto"
            variant="ghost"
            aria-label="Farbschema wechseln"
            size="icon"
            onClick={() => {
              localStorage.theme = document.documentElement.classList.toggle(
                "dark",
              )
                ? "dark"
                : "light";
            }}
          >
            <Moon className="dark:hidden" />
            <Sun className="hidden dark:block" />
          </Button>
        </header>
        <main className="mx-auto grid max-w-[1480px] grid-cols-1 gap-5 p-4 md:p-6">
          {error && <p role="alert">{error}</p>}
          {!data.app ? (
            <div className="mx-auto mt-[15vh] w-full max-w-lg">
              <Empty>
                <Languages size={28} />
                <h1 className="text-lg font-semibold text-foreground">
                  Deine erste App im Blick
                </h1>
                <p>
                  Wähle eine App und ein Land, um Suchpositionen und Bewertungen
                  zu verfolgen.
                </p>
                {add}
              </Empty>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <NativeSelect
                  className="w-full min-w-0 md:max-w-80"
                  aria-label="App und Land"
                  value={data.app.id}
                  onChange={(e) =>
                    router.push("/" + section + "?id=" + e.target.value)
                  }
                >
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.country} · {storeNames[storeOf(a.appId)]} · {a.name}
                    </option>
                  ))}
                </NativeSelect>
                {add}
                <Button
                  className="md:ml-auto"
                  onClick={() => action("refresh")}
                  disabled={pending || running}
                >
                  <RefreshCw className={running ? "animate-spin" : ""} />
                  {running ? "Läuft …" : "Aktualisieren"}
                </Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-semibold tracking-tight">
                      {data.app.name}
                    </h1>
                    <Badge variant="secondary">
                      {storeNames[storeOf(data.app.appId)]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {region(data.app.country)} · ID {data.app.appId} ·{" "}
                    {data.app.checked
                      ? "Letzter Abruf " + stamp(data.app.checked)
                      : "Noch kein vollständiger Abruf"}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    checked={!!data.app.daily}
                    disabled={pending}
                    onCheckedChange={(enabled) =>
                      action("schedule", { enabled })
                    }
                  />
                  Täglich aktualisieren
                </label>
              </div>
              {data.app.issue && <p role="alert">{data.app.issue}</p>}
              {section === "quellen" ? (
                <Sources data={data} />
              ) : section === "bewertungen" ? (
                <Ratings data={data} />
              ) : (
                <Keywords data={data} overview={!section} />
              )}
            </>
          )}
        </main>
      </div>
      {picker && (
        <AppPicker
          initialCountry={app?.country ?? "DE"}
          initialStore={app ? storeOf(app.appId) : "apple"}
          close={() => setPicker(false)}
        />
      )}
    </div>
  );
}
