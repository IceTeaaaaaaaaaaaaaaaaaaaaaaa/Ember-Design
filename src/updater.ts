// Updates in the desktop app: checked on start, installed only when asked (installing restarts the
// app, so it never happens under unsaved work by surprise).

import { inTauri } from "./platform";
import { appStore, toast } from "./ember/store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let pending: any = null;
const set = (u: { state: string; version?: string; percent?: number; error?: string }) => appStore.set({ update: u });

export async function checkForUpdates(quiet = true) {
  if (!inTauri) {
    set({ state: "unsupported" });
    return;
  }
  set({ state: "checking" });
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (update) {
      pending = update;
      set({ state: "available", version: update.version });
      toast(`Ember Design ${update.version} is available`, "info", { label: "Update", run: () => void installUpdate() });
    } else {
      set({ state: "none" });
      if (!quiet) toast("Ember Design is up to date.");
    }
  } catch (e) {
    set({ state: "error", error: String(e) });
    if (!quiet) toast(`Couldn't check for updates: ${e}`, "error");
  }
}

export async function installUpdate() {
  if (!pending) return checkForUpdates(false);
  const version = pending.version;
  let total = 0;
  let got = 0;
  set({ state: "downloading", version, percent: 0 });
  try {
    const { saveCurrent } = await import("./projects/projects");
    await saveCurrent().catch(() => {});
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await pending.downloadAndInstall((e: any) => {
      if (e.event === "Started") total = e.data.contentLength ?? 0;
      else if (e.event === "Progress") {
        got += e.data.chunkLength;
        set({ state: "downloading", version, percent: total ? Math.round((got / total) * 100) : 0 });
      }
    });
    set({ state: "ready", version });
    const { relaunch } = await import("@tauri-apps/plugin-process");
    await relaunch();
  } catch (e) {
    set({ state: "error", error: String(e) });
    toast(`Update failed: ${e}`, "error");
  }
}
