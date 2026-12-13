export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { settings } = await import("./lib/auth");
    const { claim, refresh } = await import("./lib/refresh");
    let busy = false;
    setInterval(async () => {
      if (busy || !settings()) return;
      busy = true;
      try {
        const app = claim();
        if (app) await refresh(app);
      } catch {
        console.error("Aktualisierungsdienst vorübergehend nicht verfügbar.");
      } finally {
        busy = false;
      }
    }, 2000).unref();
  }
}
