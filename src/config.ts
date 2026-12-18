// Settings, kept in localStorage (the desktop app's webview keeps it in the app's data folder).
import { appStore } from "./ember/store";
import { applyAppearance, type Appearance } from "./ember/lib/theme";

export interface Config {
  appearance: Required<Pick<Appearance, "theme" | "accent" | "artGlow">> & { scene: string; glow: string; themeColors: boolean };
  autoUpdate: boolean;
  sidebarCollapsed: boolean;
  /** Projects: save while you work. */
  autosave: boolean;
  /** Upload projects to Google Drive when signed in. */
  driveSync: boolean;
  /** Home: grid or list. */
  view: "grid" | "list";
  sort: "recent" | "name" | "created";
  /** Editor: nudge step with Shift. */
  bigNudge: number;
  /** Your own Google OAuth client (desktop app type); empty uses the one the app was built with. */
  google: { clientId: string; clientSecret: string };
  firstRun: boolean;
}

const KEY = "ember-design.config";

export const DEFAULTS: Config = {
  appearance: { theme: "dark", accent: "orange", artGlow: false, scene: "contours", glow: "normal", themeColors: true },
  autoUpdate: true,
  sidebarCollapsed: false,
  autosave: true,
  driveSync: true,
  view: "grid",
  sort: "recent",
  bigNudge: 10,
  google: { clientId: "", clientSecret: "" },
  firstRun: true,
};

export function loadConfig(): Config {
  let saved: Partial<Config> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    /* a broken file falls back to the defaults */
  }
  return {
    ...DEFAULTS,
    ...saved,
    appearance: { ...DEFAULTS.appearance, ...(saved.appearance ?? {}) },
    google: { ...DEFAULTS.google, ...(saved.google ?? {}) },
  };
}

export function setConfig(patch: Partial<Config>) {
  const cur = appStore.get().config ?? loadConfig();
  const next = { ...cur, ...patch };
  localStorage.setItem(KEY, JSON.stringify(next));
  appStore.set({ config: next });
  if (patch.appearance) applyAppearance(next.appearance);
}

export const cfg = () => appStore.get().config ?? loadConfig();
