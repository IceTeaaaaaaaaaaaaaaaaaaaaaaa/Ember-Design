import { bump, drainRequests, eng, getState } from "./engine/engine";
import { modsOf } from "./components/canvasMath";
import { runUi } from "./uiCommands";
import { appStore, back, forward } from "./ember/store";
import { ui } from "./uiState";

/** Keys the UI keeps for itself, before the engine's keymap. */
const UI_KEYS: Array<{ test: (e: KeyboardEvent, cmd: boolean) => boolean; id: string }> = [
  { test: (e, c) => c && !e.shiftKey && e.key.toLowerCase() === "k", id: "ui.actions" },
  { test: (e, c) => c && e.key === "/", id: "ui.actions" },
  { test: (e, c) => c && !e.shiftKey && e.key.toLowerCase() === "s", id: "file.save" },
  { test: (e, c) => c && e.shiftKey && e.key.toLowerCase() === "s", id: "file.saveCopy" },
  { test: (e, c) => c && !e.shiftKey && e.key.toLowerCase() === "o", id: "file.import" },
  { test: (e, c) => c && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "n", id: "file.new" },
  { test: (e, c) => c && e.shiftKey && e.key.toLowerCase() === "e", id: "file.export" },
  { test: (e, c) => c && e.key === ",", id: "app.settings" },
  { test: (e, c) => c && e.key === "\\", id: "view.toggleUi" },
  { test: (e, c) => c && e.key === ".", id: "view.toggleUi" },
];

const mac = /Mac|iPhone|iPad/.test(navigator.platform);

/** A key on the canvas (or in a text being edited). True when something handled it. */
export function handleShortcut(e: KeyboardEvent, inText = false): boolean {
  const cmd = mac ? e.metaKey : e.ctrlKey;
  for (const k of UI_KEYS) {
    if (k.test(e, cmd)) {
      runUi(k.id);
      return true;
    }
  }
  // Space pans (handled by the canvas) unless typing.
  if (!inText && e.code === "Space") return false;
  const key = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  const out = JSON.parse(eng().key(key, modsOf(e)));
  drainRequests();
  if (out.command) {
    runUi(out.command);
    return true;
  }
  if (out.handled) {
    bump();
    return true;
  }
  // Typed characters while editing are the text field's to insert.
  return false;
}

const overlayOpen = () => {
  const s = appStore.get();
  return ui.get().palette || !!s.settings || !!s.dialog || !!s.menu || s.variables || !!s.present;
};

/** The window's keydown: everything not typed into a field goes to the canvas. */
export function installShortcuts() {
  window.addEventListener("keydown", (e) => {
    const t = e.target as HTMLElement | null;
    const typing = !!t && (t.tagName === "INPUT" || t.tagName === "SELECT" || (t.tagName === "TEXTAREA" && !t.classList.contains("text-sink")) || t.isContentEditable);
    if (t?.classList.contains("text-sink")) return; // the canvas's text field handles its own
    const cmd = mac ? e.metaKey : e.ctrlKey;
    if (cmd && e.key.toLowerCase() === "k") {
      e.preventDefault();
      ui.set({ palette: !ui.get().palette });
      return;
    }
    if (typing) {
      if (cmd && e.key.toLowerCase() === "s" && appStore.get().editing) (e.preventDefault(), runUi("file.save"));
      return;
    }
    if (overlayOpen()) return;
    if (!appStore.get().editing) {
      // Home screen.
      if (cmd && e.key.toLowerCase() === "n") (e.preventDefault(), runUi(e.shiftKey ? "file.newBoard" : "file.new"));
      else if (cmd && e.key.toLowerCase() === "o") (e.preventDefault(), runUi("file.import"));
      else if (cmd && e.key === ",") (e.preventDefault(), runUi("app.settings"));
      else if (e.altKey && e.key === "ArrowLeft") back();
      else if (e.altKey && e.key === "ArrowRight") forward();
      return;
    }
    if (getState().empty) return;
    if (handleShortcut(e)) e.preventDefault();
  });
  window.addEventListener("mouseup", (e) => {
    if (appStore.get().editing) return;
    if (e.button === 3) back();
    if (e.button === 4) forward();
  });
}
