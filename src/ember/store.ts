// The app-wide UI store, shaped like Ember Music's so the shared bits (backdrop, toasts, menus,
// dialog) work unchanged. Settings live in localStorage (see ../config.ts).
import { useSyncExternalStore } from "react";
import type { Config } from "../config";

export function createStore<T extends object>(init: T) {
  let state = init;
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  return {
    get: () => state,
    set(patch: Partial<T> | ((s: T) => Partial<T>)) {
      state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
      listeners.forEach((l) => l());
    },
    subscribe,
    /** Select a primitive or an existing reference (never build new objects in `sel`). */
    use<U>(sel: (s: T) => U): U {
      return useSyncExternalStore(subscribe, () => sel(state));
    },
  };
}

/** Pages of the home screen. */
export type Route = { name: "home" } | { name: "recent" } | { name: "drafts" } | { name: "drive" } | { name: "starred" } | { name: "templates" } | { name: "trash" };

export interface MenuItem {
  label?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  checked?: boolean;
  hint?: string;
  submenu?: () => MenuItem[];
}

export interface Toast {
  id: number;
  text: string;
  kind: "ok" | "error" | "info";
  action?: { label: string; run: () => void };
}

export interface Account {
  signedIn: boolean;
  name?: string;
  email?: string;
  picture?: string;
}

export const appStore = createStore({
  history: [{ name: "home" } as Route],
  at: 0,
  /** The project open in the editor; null shows the home screen. */
  editing: null as string | null,
  palette: false,
  paletteQuery: "",
  settings: false as false | string,
  config: null as Config | null,
  account: { signedIn: false } as Account,
  /** Drive sync: idle, syncing, or the last error. */
  sync: { state: "idle" } as { state: "idle" | "syncing" | "error" | "offline"; error?: string; at?: number },
  toasts: [] as Toast[],
  menu: null as null | { x: number; y: number; items: MenuItem[] },
  dialog: null as null | { title: string; label: string; value: string; confirm: string; onSubmit: (v: string) => void },
  /** Kept for the shared Backdrop (album colors in Ember Music); always null here. */
  artColors: null as null | number[][],
  nowPlaying: false,
  update: { state: "idle" } as { state: string; version?: string; percent?: number; error?: string },
  version: "",
  platform: "win32",
  /** Bumped when the project list changes. */
  projectsKey: 0,
  /** Prototype presenter: the frame it starts at. */
  present: null as null | { start: string },
  /** Local variables window. */
  variables: false,
});

export function nav(r: Route) {
  appStore.set((s) => {
    const cur = s.history[s.at];
    if (JSON.stringify(cur) === JSON.stringify(r) && !s.editing) return {};
    const history = [...s.history.slice(0, s.at + 1), r].slice(-60);
    return { history, at: history.length - 1, editing: null };
  });
}

export const back = () => appStore.set((s) => ({ at: Math.max(0, s.at - 1) }));
export const forward = () => appStore.set((s) => ({ at: Math.min(s.history.length - 1, s.at + 1) }));

let toastId = 0;
export function toast(text: string, kind: Toast["kind"] = "ok", action?: Toast["action"]) {
  const id = ++toastId;
  appStore.set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, kind, action }] }));
  setTimeout(() => appStore.set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === "error" ? 5200 : 2800);
}

export function openMenu(e: { clientX: number; clientY: number; preventDefault?: () => void; stopPropagation?: () => void }, items: MenuItem[]) {
  e.preventDefault?.();
  e.stopPropagation?.();
  appStore.set({ menu: { x: e.clientX, y: e.clientY, items } });
}

export function ask(title: string, label: string, value: string, confirm: string, onSubmit: (v: string) => void) {
  appStore.set({ dialog: { title, label, value, confirm, onSubmit } });
}
