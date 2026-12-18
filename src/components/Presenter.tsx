// Present mode: plays the prototype full screen. Screens are rendered by the engine; hotspots
// carry the interactions you wired in the Prototype tab (click, hover, press, delay, keys) and
// run their actions (navigate, back, overlays, links) with Figma's transitions.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react";
import { appStore, toast } from "../ember/store";
import { eng, exec, getNode } from "../engine/engine";
import { openLink } from "../platform";
import { topFrameOf } from "./Prototype";

interface Action {
  type: string;
  dest?: number;
  url?: string;
  [k: string]: any;
}
interface Interaction {
  trigger: { type: string; ms?: number; key?: string };
  actions: Action[];
  transition?: { type: string; direction?: string };
  duration_ms?: number;
  easing?: string;
  delay_ms?: number;
}
interface Hotspot {
  id: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  interactions: Interaction[];
}
interface Screens {
  pages: { id: number; name: string; frames: { id: number; name: string; w: number; h: number }[]; flows: { name: string; start: number }[] }[];
}

interface Shown {
  id: number;
  url: string;
  w: number;
  h: number;
  spots: Hotspot[];
}

function render(id: number, scale: number): Shown | null {
  try {
    const png = eng().export_png(String(id), scale);
    const n = getNode(id);
    const w = n?.absoluteBounds?.width ?? n?.width ?? 0;
    const h = n?.absoluteBounds?.height ?? n?.height ?? 0;
    const spots = JSON.parse(eng().hotspots(String(id))) as Hotspot[];
    return { id, url: URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" })), w, h, spots };
  } catch {
    return null;
  }
}

const EASE: Record<string, number[]> = {
  linear: [0, 0, 1, 1],
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1],
  easeInBack: [0.3, -0.05, 0.7, -0.5],
  easeOutBack: [0.45, 1.45, 0.8, 1],
  easeInOutBack: [0.7, -0.4, 0.4, 1.4],
};

function enterFrom(t?: { type: string; direction?: string }) {
  const d = t?.direction ?? "left";
  const off = { left: { x: "100%" }, right: { x: "-100%" }, top: { y: "100%" }, bottom: { y: "-100%" } }[d] ?? { x: "100%" };
  switch (t?.type) {
    case "dissolve":
    case "smartAnimate":
      return { opacity: 0 };
    case "moveIn":
    case "push":
    case "slideIn":
      return { ...off, opacity: t.type === "slideIn" ? 0 : 1 };
    default:
      return { opacity: 1 };
  }
}

export function Presenter() {
  const start = appStore.use((s) => s.present?.start);
  return <AnimatePresence>{start && <PresenterBody start={Number(start)} />}</AnimatePresence>;
}

function PresenterBody({ start }: { start: number }) {
  const screens = useMemo(() => JSON.parse(eng().screens()) as Screens, []);
  const frames = screens.pages.flatMap((p) => p.frames);
  const flows = screens.pages.flatMap((p) => p.flows ?? []);
  const [vw, setVw] = useState(window.innerWidth);
  const [vh, setVh] = useState(window.innerHeight);
  const [stack, setStack] = useState<number[]>([start]);
  const [overlays, setOverlays] = useState<number[]>([]);
  const [trans, setTrans] = useState<Interaction | null>(null);
  const [hints, setHints] = useState(false);
  const cache = useRef(new Map<string, Shown>());
  const cur = stack[stack.length - 1];
  const close = () => appStore.set({ present: null });

  useEffect(() => {
    const r = () => (setVw(window.innerWidth), setVh(window.innerHeight));
    window.addEventListener("resize", r);
    return () => window.removeEventListener("resize", r);
  }, []);
  useEffect(
    () => () => {
      for (const s of cache.current.values()) URL.revokeObjectURL(s.url);
    },
    [],
  );

  const get = useCallback(
    (id: number) => {
      const n = getNode(id);
      const w = n?.absoluteBounds?.width ?? n?.width ?? 1;
      const h = n?.absoluteBounds?.height ?? n?.height ?? 1;
      const fit = Math.min((vw - 80) / w, (vh - 120) / h, 4);
      const scale = Math.max(0.1, fit) * (window.devicePixelRatio || 1);
      const key = `${id}@${scale.toFixed(2)}`;
      let s = cache.current.get(key);
      if (!s) {
        const r = render(id, scale);
        if (r) cache.current.set(key, (s = r));
      }
      return s ? { ...s, fit: Math.max(0.1, fit) } : null;
    },
    [vw, vh],
  );

  const shown = get(cur);
  const run = useCallback(
    (ia: Interaction) => {
      for (const a of ia.actions ?? []) {
        switch (a.type) {
          case "navigate":
          case "changeTo":
            if (a.dest) {
              const top = topFrameOf(a.dest, frames) ?? a.dest;
              setTrans(ia);
              setOverlays([]);
              setStack((s) => [...s, top]);
            }
            break;
          case "back":
            setTrans(ia);
            if (overlays.length) setOverlays((o) => o.slice(0, -1));
            else setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
            break;
          case "openOverlay":
            if (a.dest) setOverlays((o) => [...o, a.dest!]);
            break;
          case "swapOverlay":
            if (a.dest) setOverlays((o) => [...o.slice(0, -1), a.dest!]);
            break;
          case "closeOverlay":
            setOverlays((o) => o.slice(0, -1));
            break;
          case "openUrl":
            if (a.url) void openLink(a.url);
            break;
          case "setVariable":
          case "setVariableMode":
          case "conditional":
            toast("Variables in prototypes play in FigCraft's presenter; this one skips that step", "info");
            break;
        }
      }
    },
    [frames, overlays.length],
  );

  // Timers (After delay) and keys for the screen on top.
  const top = overlays.length ? get(overlays[overlays.length - 1]) : shown;
  useEffect(() => {
    if (!top) return;
    const timers: number[] = [];
    for (const s of top.spots)
      for (const ia of s.interactions) if (ia.trigger.type === "afterDelay") timers.push(window.setTimeout(() => run(ia), ia.trigger.ms ?? 800));
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      for (const s of top.spots)
        for (const ia of s.interactions)
          if (ia.trigger.type === "keyPress" && ia.trigger.key && ia.trigger.key.toLowerCase() === (e.key === " " ? "space" : e.key.toLowerCase())) return run(ia);
      const i = frames.findIndex((f) => f.id === cur);
      if (e.key === "ArrowRight" && i >= 0 && i < frames.length - 1) setStack((s) => [...s, frames[i + 1].id]);
      if (e.key === "ArrowLeft") setStack((s) => (s.length > 1 ? s.slice(0, -1) : i > 0 ? [frames[i - 1].id] : s));
      if (e.key.toLowerCase() === "r") (setStack([start]), setOverlays([]));
    };
    window.addEventListener("keydown", key);
    return () => (timers.forEach(clearTimeout), window.removeEventListener("keydown", key));
  }, [top?.id, run]);

  const spotLayer = (s: NonNullable<ReturnType<typeof get>>, overlay: boolean) => (
    <div className="pres-spots">
      {s.spots.map((h, k) => {
        const by = (t: string) => h.interactions.filter((ia) => ia.trigger.type === t);
        const click = [...by("onClick"), ...by("onPress"), ...by("mouseDown"), ...by("mouseUp")];
        const enter = [...by("onHover"), ...by("mouseEnter")];
        const leave = by("mouseLeave");
        return (
          <div
            key={k}
            className={"pres-spot" + (hints ? " hint" : "")}
            style={{ left: h.x * s.fit, top: h.y * s.fit, width: h.w * s.fit, height: h.h * s.fit, cursor: click.length ? "pointer" : undefined }}
            onClick={(e) => {
              if (!click.length) return;
              e.stopPropagation();
              click.forEach(run);
            }}
            onPointerEnter={() => enter.forEach(run)}
            onPointerLeave={() => leave.forEach(run)}
            title={overlay ? undefined : h.name}
          />
        );
      })}
    </div>
  );

  const dur = (trans?.duration_ms ?? 300) / 1000;
  const ease = EASE[trans?.easing ?? "easeOut"] ?? EASE.easeOut;
  const idx = frames.findIndex((f) => f.id === cur);
  const flow = flows.find((f) => f.start === stack[0]);

  return (
    <motion.div className="presenter" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <header className="pres-bar">
        <button className="icon-btn" onClick={close} title="Close (Esc)">
          <X size={17} />
        </button>
        <span className="pres-title">
          <b>{flow?.name ?? "Prototype"}</b>
          <span className="faint">{frames[idx]?.name ?? getNode(cur)?.name}</span>
        </span>
        <div className="grow" />
        {flows.length > 1 && (
          <select className="select-pill" value={stack[0]} onChange={(e) => (setStack([Number(e.target.value)]), setOverlays([]))}>
            {flows.map((f) => (
              <option key={f.start} value={f.start}>
                {f.name}
              </option>
            ))}
          </select>
        )}
        <button className="icon-btn" onClick={() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s))} disabled={stack.length < 2} title="Back">
          <ChevronLeft size={18} />
        </button>
        <button className="icon-btn" onClick={() => idx >= 0 && idx < frames.length - 1 && setStack((s) => [...s, frames[idx + 1].id])} title="Next frame (→)">
          <ChevronRight size={18} />
        </button>
        <button className="icon-btn" onClick={() => (setStack([start]), setOverlays([]))} title="Restart (R)">
          <RotateCcw size={16} />
        </button>
      </header>
      <div
        className="pres-stage"
        onClick={() => {
          setHints(true);
          setTimeout(() => setHints(false), 500);
        }}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {shown && (
            <motion.div
              key={stack.length + ":" + cur}
              className="pres-screen"
              style={{ width: shown.w * shown.fit, height: shown.h * shown.fit }}
              initial={enterFrom(trans?.transition)}
              animate={{ x: 0, y: 0, opacity: 1 }}
              exit={trans?.transition?.type === "dissolve" ? { opacity: 0 } : { opacity: 1 }}
              transition={{ duration: trans?.transition?.type === "instant" ? 0 : dur, ease: ease as [number, number, number, number] }}
            >
              <img src={shown.url} alt="" draggable={false} />
              {spotLayer(shown, false)}
            </motion.div>
          )}
        </AnimatePresence>
        {overlays.map((id, i) => {
          const o = get(id);
          if (!o) return null;
          return (
            <div key={i} className="pres-overlay" onClick={(e) => (e.stopPropagation(), setOverlays((l) => l.slice(0, i)))}>
              <motion.div className="pres-screen" style={{ width: o.w * o.fit, height: o.h * o.fit }} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} onClick={(e) => e.stopPropagation()}>
                <img src={o.url} alt="" draggable={false} />
                {spotLayer(o, true)}
              </motion.div>
            </div>
          );
        })}
        {!shown && <p className="pres-empty">Nothing to present. Add a frame first.</p>}
      </div>
      <footer className="pres-foot faint">Click to use the prototype · → next frame · R restart · Esc close</footer>
    </motion.div>
  );
}

/** Starts presenting from the selection's frame, the first flow, or the first frame. */
export function present() {
  exec("proto.present");
}
