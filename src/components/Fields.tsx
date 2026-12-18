import { useEffect, useRef, useState } from "react";

/** A Figma-style number field: a label you drag to scrub, and a value you type (Enter or blur commits). */
export function NumField({
  label,
  value,
  onCommit,
  suffix,
  step = 1,
  min,
  max,
  title,
  width,
}: {
  label: React.ReactNode;
  value: number | "mixed" | undefined;
  onCommit: (v: number) => void;
  suffix?: string;
  step?: number;
  min?: number;
  max?: number;
  title?: string;
  width?: number;
}) {
  const shown = value === "mixed" ? "Mixed" : value === undefined ? "" : String(round(value));
  const [text, setText] = useState(shown);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(shown);
  }, [shown]);

  const clamp = (v: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  const commit = (t: string) => {
    const v = evalNum(t, typeof value === "number" ? value : 0);
    if (v !== null && v !== value) onCommit(clamp(v));
    else setText(shown);
  };

  const scrub = (e: React.PointerEvent) => {
    if (typeof value !== "number") return;
    e.preventDefault();
    const start = e.clientX;
    const base = value;
    let last = base;
    const move = (ev: PointerEvent) => {
      const d = Math.round((ev.clientX - start) / 2) * step * (ev.shiftKey ? 10 : 1);
      const v = clamp(round(base + d));
      if (v !== last) {
        last = v;
        onCommit(v);
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("scrubbing");
    };
    document.body.classList.add("scrubbing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <label className="num-field" title={title} style={width ? { width } : undefined}>
      {label !== "" && (
        <span className="nf-label" onPointerDown={scrub}>
          {label}
        </span>
      )}
      <input
        value={text}
        onFocus={(e) => {
          focused.current = true;
          e.target.select();
        }}
        onBlur={(e) => {
          focused.current = false;
          commit(e.target.value);
        }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") {
            setText(shown);
            (e.target as HTMLInputElement).blur();
          }
          if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const cur = typeof value === "number" ? value : 0;
            const v = clamp(round(cur + (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1)));
            onCommit(v);
          }
        }}
      />
      {suffix && <span className="nf-suffix">{suffix}</span>}
    </label>
  );
}

/** Numbers typed into a field may be sums ("100+20", "50*2"). */
export function evalNum(t: string, current: number): number | null {
  const s = t.trim().replace(/%$/, "").replace(/,/g, ".");
  if (!s) return null;
  if (/^[-+*/]/.test(s) && !/^-?\d/.test(s)) return evalNum(`${current}${s}`, current);
  if (!/^[\d\s.+\-*/()]+$/.test(s)) return null;
  try {
    // Only digits and arithmetic got here.
    const v = Function(`"use strict";return (${s})`)();
    return typeof v === "number" && Number.isFinite(v) ? round(v) : null;
  } catch {
    return null;
  }
}

export function round(v: number) {
  return Math.round(v * 100) / 100;
}

/** A colour row: swatch (system picker), hex, opacity. */
export function ColorField({
  color,
  opacity = 1,
  onColor,
  onOpacity,
  swatchClick,
}: {
  color: string;
  opacity?: number;
  onColor: (hex: string) => void;
  onOpacity?: (o: number) => void;
  /** Clicking the swatch opens this instead of the system color picker (the paint editor). */
  swatchClick?: () => void;
}) {
  const hex = color.replace("#", "").slice(0, 6).toUpperCase();
  const [text, setText] = useState(hex);
  useEffect(() => setText(hex), [hex]);
  return (
    <div className="color-field">
      {swatchClick ? (
        <button className="swatch" style={{ background: `#${hex}`, opacity: Math.max(opacity, 0.15) }} onClick={swatchClick} title="Edit paint" />
      ) : (
        <label className="swatch" style={{ background: `#${hex}`, opacity: Math.max(opacity, 0.15) }}>
          <input type="color" value={`#${hex.length === 6 ? hex : "000000"}`} onChange={(e) => onColor(e.target.value.toUpperCase())} />
        </label>
      )}
      <input
        className="hex"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={() => {
          const v = normHex(text);
          if (v && v !== hex) onColor("#" + v);
          else setText(hex);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
      {onOpacity && (
        <NumField label="" value={Math.round(opacity * 100)} suffix="%" min={0} max={100} onCommit={(v) => onOpacity(v / 100)} width={62} />
      )}
    </div>
  );
}

export function normHex(t: string): string | null {
  let s = t.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.split("").map((c) => c + c).join("");
  if (/^[0-9a-f]{1,2}$/i.test(s)) s = s.padStart(2, s).repeat(3).slice(0, 6);
  return /^[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : null;
}

export function Section({ title, actions, children }: { title: string; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="dsection">
      <div className="dsection-head">
        <span>{title}</span>
        <span className="dsection-actions">{actions}</span>
      </div>
      {children}
    </section>
  );
}
