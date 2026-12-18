// The one engine instance (FigCraft compiled to WebAssembly) and a tiny store around it.
// Components read `useEngine(select)`; anything that changes the document calls `bump()`
// (the helpers here do it for you) so panels and the canvas redraw.

import { useSyncExternalStore } from "react";
import init, { Engine } from "./pkg/ember_wasm.js";
import type { CommandInfo, EngineState, Layer, MenuEntry } from "./types";
import { toast } from "../ember/store";

let engine: Engine | null = null;
let version = 0;
let cachedState: EngineState | null = null;
let cachedTree: Layer[] | null = null;
const listeners = new Set<() => void>();

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export async function boot(): Promise<Engine> {
  if (engine) return engine;
  await init();
  engine = new Engine(isMac);
  await Promise.all(
    ["/fonts/InterVariable.ttf", "/fonts/InterVariable-Italic.ttf"].map(async (url) => {
      try {
        const buf = await (await fetch(url)).arrayBuffer();
        engine!.load_font(new Uint8Array(buf));
      } catch (e) {
        console.warn("font", url, e);
      }
    }),
  );
  (window as any).ember = { engine, exec, state: getState, tree: getTree, node: getNode };
  bump();
  return engine;
}

export function eng(): Engine {
  if (!engine) throw new Error("engine not ready");
  return engine;
}

/** The document or view changed: drop caches and tell subscribers. */
export function bump() {
  version++;
  cachedState = null;
  cachedTree = null;
  for (const l of listeners) l();
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getVersion() {
  return version;
}

export function getState(): EngineState {
  if (!cachedState) cachedState = JSON.parse(eng().state()) as EngineState;
  return cachedState;
}

export function getTree(): Layer[] {
  if (!cachedTree) cachedTree = JSON.parse(eng().tree()) as Layer[];
  return cachedTree;
}

const nodeCache = new Map<string, { v: number; node: any }>();
export function getNode(id: number | string): any {
  const key = String(id);
  const hit = nodeCache.get(key);
  if (hit && hit.v === version) return hit.node;
  const node = JSON.parse(eng().node(key));
  nodeCache.set(key, { v: version, node });
  return node;
}

/** Run an engine command; returns its parsed result. Errors are reported, not thrown, unless `strict`. */
export function exec<T = any>(id: string, params: object = {}, strict = false): T | undefined {
  try {
    const out = eng().exec(id, JSON.stringify(params));
    bump();
    drainRequests();
    return out ? (JSON.parse(out) as T) : undefined;
  } catch (e) {
    bump();
    const msg = String((e as any)?.message ?? e);
    if (strict) throw new Error(msg);
    toast(msg, "error");
    return undefined;
  }
}

/** Run a read-only engine command (a list or lookup) without redrawing anything. Cached per version. */
const queryCache = new Map<string, { v: number; out: any }>();
export function query<T = any>(id: string, params: object = {}): T | undefined {
  const key = id + JSON.stringify(params);
  const hit = queryCache.get(key);
  if (hit && hit.v === version) return hit.out as T;
  try {
    const raw = eng().exec(id, JSON.stringify(params));
    const out = raw ? JSON.parse(raw) : undefined;
    queryCache.set(key, { v: version, out });
    return out as T;
  } catch {
    return undefined;
  }
}

/** Set properties on the selection (or `ids`). */
export function setProps(props: Record<string, unknown>, ids?: number[]) {
  const target = ids ?? getState().selection;
  if (!target.length) return;
  exec("node.set", { ids: target, props });
}

let commandsCache: CommandInfo[] | null = null;
export function commands(): CommandInfo[] {
  if (!commandsCache) commandsCache = JSON.parse(eng().commands()) as CommandInfo[];
  return commandsCache;
}

let menuCache: MenuEntry[] | null = null;
export function menu(): MenuEntry[] {
  if (!menuCache) menuCache = JSON.parse(eng().menu()) as MenuEntry[];
  return menuCache;
}

/** Subscribe a component to a slice of engine state. */
export function useEngine<T>(select: (s: EngineState) => T): T {
  useSyncExternalStore(subscribe, getVersion);
  return select(getState());
}

export function useTree(): Layer[] {
  useSyncExternalStore(subscribe, getVersion);
  return getTree();
}

export function useVersion(): number {
  return useSyncExternalStore(subscribe, getVersion);
}

// ---- toasts and UI requests ----------------------------------------------------------------
export { toast };

type UiRequest = { kind: string; data: any };
const requestHandlers = new Set<(r: UiRequest) => void>();
/** Requests commands leave for the UI (present, preview…). */
export function onUiRequest(fn: (r: UiRequest) => void) {
  requestHandlers.add(fn);
  return () => requestHandlers.delete(fn);
}
export function drainRequests() {
  if (!engine) return;
  const reqs = JSON.parse(engine.take_ui_requests()) as UiRequest[];
  for (const r of reqs) requestHandlers.forEach((h) => h(r));
}
