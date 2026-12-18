// Fill and stroke paints: solid colors and gradients (linear, radial, angular, diamond) with a
// stop bar you drag, as in Figma's color picker.
import { useRef, useState } from "react";
import { Eye, EyeOff, Minus, Plus, X } from "lucide-react";
import { exec } from "../engine/engine";
import { ColorField, NumField } from "./Fields";

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}
export interface Stop {
  position: number;
  color: Rgba;
}

const hex2 = (x: number) =>
  Math.round(Math.max(0, Math.min(1, x)) * 255)
    .toString(16)
    .padStart(2, "0");
export const rgbaHex = (c: Rgba) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`.toUpperCase();
export function hexRgba(hex: string, a = 1): Rgba {
  const h = hex.replace("#", "");
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255;
  return { r: n(0), g: n(2), b: n(4), a };
}
const css = (c: Rgba) => `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, ${c.a})`;

/** A paint as CSS, for swatches. */
export function paintCss(p: any): string {
  if (!p) return "transparent";
  if (p.type === "solid") return typeof p.color === "string" ? p.color : css(p.color);
  if (p.type === "gradient" && Array.isArray(p.stops)) {
    const stops = [...p.stops].sort((a: Stop, b: Stop) => a.position - b.position).map((s: Stop) => `${css(s.color)} ${Math.round(s.position * 100)}%`);
    const [fx, fy] = p.from ?? [0, 0.5];
    const [tx, ty] = p.to ?? [1, 0.5];
    const deg = (Math.atan2(ty - fy, tx - fx) * 180) / Math.PI + 90;
    if (p.kind === "radial" || p.kind === "diamond") return `radial-gradient(circle at ${fx * 100}% ${fy * 100}%, ${stops.join(", ")})`;
    if (p.kind === "angular") return `conic-gradient(from ${deg}deg at ${fx * 100}% ${fy * 100}%, ${stops.join(", ")})`;
    return `linear-gradient(${deg}deg, ${stops.join(", ")})`;
  }
  return "repeating-conic-gradient(rgba(128,128,128,.5) 0 25%, transparent 0 50%) 0 0 / 8px 8px";
}

export function paintHex(p: any): string | null {
  if (p?.type === "solid" && typeof p.color === "string") return p.color;
  if (p?.type === "solid" && p.color && typeof p.color.r === "number") return rgbaHex(p.color);
  return null;
}

const KINDS = [
  ["solid", "Solid"],
  ["linear", "Linear"],
  ["radial", "Radial"],
  ["angular", "Angular"],
  ["diamond", "Diamond"],
] as const;

function kindOf(p: any): string {
  if (p?.type === "solid") return "solid";
  if (p?.type === "gradient") return p.kind ?? "linear";
  return p?.type ?? "other";
}

/** A gradient that starts from a solid color (or the other way round). */
function convert(p: any, kind: string): any {
  const opacity = p.opacity ?? 1;
  if (kind === "solid") {
    const c = p.type === "gradient" ? p.stops?.[0]?.color : hexRgba(paintHex(p) ?? "#D9D9D9");
    return { type: "solid", color: rgbaHex(c ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 }), opacity };
  }
  if (p.type === "gradient") return { ...p, kind };
  const base = hexRgba(paintHex(p) ?? "#D9D9D9");
  const centred = kind !== "linear";
  return {
    type: "gradient",
    kind,
    opacity,
    stops: [
      { position: 0, color: base },
      { position: 1, color: { ...base, a: 0 } },
    ],
    from: centred ? [0.5, 0.5] : [0.5, 0],
    to: centred ? [1, 0.5] : [0.5, 1],
    width: centred ? [0.5, 1] : [0, 1.5],
  };
}

/** The angle of a gradient's main axis, in degrees (0 = left to right). */
function angleOf(p: any) {
  const [fx, fy] = p.from ?? [0, 0.5];
  const [tx, ty] = p.to ?? [1, 0.5];
  return Math.round((Math.atan2(ty - fy, tx - fx) * 180) / Math.PI);
}
function withAngle(p: any, deg: number) {
  const r = (deg * Math.PI) / 180;
  const cx = p.kind === "linear" ? 0.5 : (p.from?.[0] ?? 0.5);
  const cy = p.kind === "linear" ? 0.5 : (p.from?.[1] ?? 0.5);
  const len = p.kind === "linear" ? 0.5 : Math.hypot((p.to?.[0] ?? 1) - cx, (p.to?.[1] ?? 0.5) - cy) || 0.5;
  const dx = Math.cos(r) * len;
  const dy = Math.sin(r) * len;
  if (p.kind === "linear") return { ...p, from: [cx - dx, cy - dy], to: [cx + dx, cy + dy] };
  return { ...p, to: [cx + dx, cy + dy], width: [cx - dy, cy + dx] };
}

function GradientEditor({ p, onChange }: { p: any; onChange: (p: any) => void }) {
  const [sel, setSel] = useState(0);
  const bar = useRef<HTMLDivElement>(null);
  const stops: Stop[] = p.stops ?? [];
  const cur = stops[Math.min(sel, stops.length - 1)];
  const setStops = (s: Stop[]) => onChange({ ...p, stops: s });
  const at = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / r.width));
  };
  const drag = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSel(i);
    const move = (ev: PointerEvent) => setStops(stops.map((s, k) => (k === i ? { ...s, position: Math.round(at(ev.clientX) * 100) / 100 } : s)));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const addStop = (e: React.PointerEvent) => {
    const pos = Math.round(at(e.clientX) * 100) / 100;
    const sorted = [...stops].sort((a, b) => a.position - b.position);
    const right = sorted.find((s) => s.position >= pos) ?? sorted[sorted.length - 1];
    const left = [...sorted].reverse().find((s) => s.position <= pos) ?? sorted[0];
    const t = right.position === left.position ? 0 : (pos - left.position) / (right.position - left.position);
    const mix = (a: number, b: number) => a + (b - a) * t;
    const color = { r: mix(left.color.r, right.color.r), g: mix(left.color.g, right.color.g), b: mix(left.color.b, right.color.b), a: mix(left.color.a, right.color.a) };
    setStops([...stops, { position: pos, color }]);
    setSel(stops.length);
  };
  const flat = { ...p, kind: "linear", from: [0, 0.5], to: [1, 0.5] };
  return (
    <div className="grad-editor">
      <div className="grad-bar" ref={bar} onPointerDown={addStop} title="Click to add a stop">
        <div className="grad-fill" style={{ background: paintCss(flat) }} />
        {stops.map((s, i) => (
          <button key={i} className={"grad-stop" + (i === sel ? " on" : "")} style={{ left: `${s.position * 100}%`, ["--c" as string]: css({ ...s.color, a: 1 }) }} onPointerDown={drag(i)} title={`${Math.round(s.position * 100)}%`} />
        ))}
      </div>
      {cur && (
        <div className="grad-row">
          <ColorField color={rgbaHex(cur.color)} opacity={cur.color.a} onColor={(c) => setStops(stops.map((s, k) => (k === sel ? { ...s, color: hexRgba(c, s.color.a) } : s)))} onOpacity={(o) => setStops(stops.map((s, k) => (k === sel ? { ...s, color: { ...s.color, a: o } } : s)))} />
        </div>
      )}
      <div className="grad-row">
        {cur && <NumField label="" value={Math.round(cur.position * 100)} suffix="%" min={0} max={100} width={56} onCommit={(v) => setStops(stops.map((s, k) => (k === sel ? { ...s, position: v / 100 } : s)))} title="Stop position" />}
        <NumField label="∠" title="Angle" value={angleOf(p)} suffix="°" width={64} onCommit={(v) => onChange(withAngle(p, v))} />
        <button className="btn" title="Flip the stops" onClick={() => setStops(stops.map((s) => ({ ...s, position: 1 - s.position })))}>
          Flip
        </button>
        <button className="icon-btn" title="Remove stop" disabled={stops.length <= 2} onClick={() => (setStops(stops.filter((_, k) => k !== sel)), setSel(0))}>
          <X size={12} />
        </button>
      </div>
    </div>
  );
}

export function PaintRow({ kind, index, p }: { kind: "fill" | "stroke"; index: number; p: any }) {
  const [open, setOpen] = useState(false);
  const set = (patch: object) => exec(`${kind}.set`, { index, ...patch });
  const setPaint = (paint: any) => exec(`${kind}.set`, { index, paint });
  const visible = p.visible !== false;
  const hex = paintHex(p);
  const k = kindOf(p);
  const known = KINDS.some(([id]) => id === k);
  return (
    <div className={"paint-block" + (visible ? "" : " off")}>
      <div className="paint-row">
        {hex ? (
          <ColorField color={hex} opacity={p.opacity ?? 1} onColor={(c) => set({ color: c })} onOpacity={(o) => set({ opacity: o })} swatchClick={() => setOpen(!open)} />
        ) : (
          <button className="paint-other" onClick={() => setOpen(!open)} title="Edit">
            <span className="swatch" style={{ background: paintCss(p) }} />
            <span>{known ? `${KINDS.find(([id]) => id === k)![1]}` : String(k).replace(/^./, (c) => c.toUpperCase())}</span>
            <span className="faint">{Math.round((p.opacity ?? 1) * 100)}%</span>
          </button>
        )}
        <button className="icon-btn" title={visible ? "Hide" : "Show"} onClick={() => set({ visible: !visible })}>
          {visible ? <Eye size={13} /> : <EyeOff size={13} />}
        </button>
        <button className="icon-btn" title="Remove" onClick={() => exec(`${kind}.remove`, { index })}>
          <Minus size={13} />
        </button>
      </div>
      {open && known && (
        <div className="paint-pop">
          <div className="seg kinds">
            {KINDS.map(([id, label]) => (
              <button key={id} className={k === id ? "on" : ""} onClick={() => setPaint(convert(p, id))}>
                {label}
              </button>
            ))}
          </div>
          {p.type === "solid" && hex && (
            <label className="solid-picker" style={{ background: hex }}>
              <input type="color" value={hex.slice(0, 7)} onChange={(e) => set({ color: e.target.value.toUpperCase() })} />
              <span>Pick a color</span>
            </label>
          )}
          {p.type === "gradient" && <GradientEditor p={p} onChange={setPaint} />}
          {p.type === "gradient" && (
            <div className="grad-row">
              <NumField label="" value={Math.round((p.opacity ?? 1) * 100)} suffix="%" min={0} max={100} width={70} title="Paint opacity" onCommit={(v) => setPaint({ ...p, opacity: v / 100 })} />
              <select className="select" value={p.blend ?? "normal"} onChange={(e) => setPaint({ ...p, blend: e.target.value })} title="Blend mode">
                {["normal", "darken", "multiply", "colorBurn", "lighten", "screen", "colorDodge", "overlay", "softLight", "hardLight", "difference", "exclusion", "hue", "saturation", "color", "luminosity"].map((b) => (
                  <option key={b} value={b}>
                    {b.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AddPaint({ kind }: { kind: "fill" | "stroke" }) {
  return (
    <button className="icon-btn" title={`Add ${kind}`} onClick={() => exec(`${kind}.add`, {})}>
      <Plus size={14} />
    </button>
  );
}
