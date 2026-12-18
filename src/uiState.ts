import { useSyncExternalStore } from "react";

export interface UiState {
  palette: boolean;
  hidden: boolean;
  leftHidden: boolean;
  leftTab: "layers" | "assets";
  rightTab: "design" | "prototype";
  menuOpen: boolean;
}

let state: UiState = {
  palette: false,
  hidden: false,
  leftHidden: false,
  leftTab: "layers",
  rightTab: "design",
  menuOpen: false,
};
const subs = new Set<() => void>();

export const ui = {
  get: () => state,
  set(patch: Partial<UiState>) {
    state = { ...state, ...patch };
    subs.forEach((s) => s());
  },
  subscribe(fn: () => void) {
    subs.add(fn);
    return () => subs.delete(fn);
  },
};

export function useUi(): UiState {
  return useSyncExternalStore(ui.subscribe, ui.get);
}
