// Commands the UI runs itself: files, dialogs, panels. Everything else is the engine's.

import { bump, eng, exec, getState, toast } from "./engine/engine";
import { pickFile, saveFile } from "./platform";
import { ui } from "./uiState";
import { checkForUpdates, installUpdate } from "./updater";

let filePath: string | undefined;

function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function openFile() {
  const f = await pickFile("open");
  if (!f) return;
  try {
    eng().open(f.name, f.bytes);
    filePath = f.path && f.name.endsWith(".figcraft") ? f.path : undefined;
    bump();
    exec("view.zoomFit");
    toast(`Opened ${f.name}`);
  } catch (e) {
    toast(`Couldn't open ${f.name}: ${e}`);
  }
}

export async function save(as = false) {
  try {
    const bytes = eng().save();
    const name = (getState().file || "Untitled") + ".figcraft";
    const path = await saveFile(bytes, name, as ? undefined : filePath);
    if (path) {
      if (/[\\/]/.test(path)) filePath = path;
      eng().mark_saved(filePath ?? null);
      bump();
      toast("Saved");
    }
  } catch (e) {
    toast(`Couldn't save: ${e}`);
  }
}

export async function exportSelection(scale = 2) {
  const st = getState();
  const ids = st.selection.length ? st.selection : [];
  if (!ids.length) return toast("Select a layer to export");
  for (const id of ids) {
    try {
      const png = eng().export_png(String(id), scale);
      const node = JSON.parse(eng().node(String(id)));
      await saveFile(png, `${node?.name ?? "export"}@${scale}x.png`, undefined, "png");
    } catch (e) {
      toast(`Export failed: ${e}`);
    }
  }
}

export async function placeImage() {
  const f = await pickFile("image");
  if (!f) return;
  const v = getState().view;
  exec("image.place", { data: b64(f.bytes), name: f.name.replace(/\.[^.]+$/, ""), x: Math.round(v.cx - 100), y: Math.round(v.cy - 100) });
}

/** Run a command id from a menu, the palette or a shortcut. */
export function runUi(id: string) {
  switch (id) {
    case "ui.actions":
      return ui.set({ palette: true });
    case "file.open":
    case "file.import":
      return void openFile();
    case "file.save":
      return void save(false);
    case "file.saveAs":
      return void save(true);
    case "file.export":
      return void exportSelection(2);
    case "file.placeImage":
      return void placeImage();
    case "view.toggleUi":
      return ui.set({ hidden: !ui.get().hidden });
    case "view.layers":
    case "panel.layers":
      return ui.set({ leftTab: "layers", hidden: false });
    case "view.assets":
    case "panel.assets":
      return ui.set({ leftTab: "assets", hidden: false });
    case "view.design":
    case "panel.design":
      return ui.set({ rightTab: "design", hidden: false });
    case "view.prototype":
    case "panel.prototype":
      return ui.set({ rightTab: "prototype", hidden: false });
    case "view.leftSidebar":
    case "panel.leftSidebar":
      return ui.set({ leftHidden: !ui.get().leftHidden });
    case "app.checkUpdates":
      return void checkForUpdates(false);
    case "app.installUpdate":
      return void installUpdate();
    case "help.shortcuts":
    case "ui.shortcuts":
      return ui.set({ palette: true });
  }
  // An engine command run from a menu.
  if (exec(id) === undefined) {
    // exec already reported errors
  }
  // UI requests the engine raised (panels it wants opened).
  bump();
}
