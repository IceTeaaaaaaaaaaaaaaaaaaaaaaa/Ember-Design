// Updates in the desktop app: checked on start, installed only when asked (installing restarts the
// app, so it never happens under unsaved work by surprise).

import { inTauri } from "./platform";
import { toast } from "./engine/engine";

let pending: any = null;

export async function checkForUpdates(quiet = true) {
  if (!inTauri) {
    if (!quiet) toast("Updates come with the desktop app.");
    return;
  }
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (update) {
      pending = update;
      toast(`Ember Design ${update.version} is available — Actions (Ctrl+K) › Install update`);
    } else if (!quiet) toast("Ember Design is up to date.");
  } catch (e) {
    if (!quiet) toast(`Couldn't check for updates: ${e}`);
  }
}

export async function installUpdate() {
  if (!pending) return checkForUpdates(false);
  toast(`Downloading ${pending.version}…`);
  try {
    await pending.downloadAndInstall();
    const { relaunch } = await import("@tauri-apps/plugin-process");
    await relaunch();
  } catch (e) {
    toast(`Update failed: ${e}`);
  }
}
