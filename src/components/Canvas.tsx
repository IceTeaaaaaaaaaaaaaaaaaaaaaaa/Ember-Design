import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { bump, eng, getNode, getState, getTree, useEngine, useVersion } from "../engine/engine";
import type { Pt } from "../engine/types";
import { cssCursor, modsOf, toScreen } from "./canvasMath";
import { handleShortcut } from "../shortcuts";

/** The design canvas: FigCraft renders the page; selection, hover and gesture hints draw on top. */
export function Canvas() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const version = useVersion();
  const st = useEngine((s) => s);
  const space = useRef(false);
  const panning = useRef<{ x: number; y: number } | null>(null);
  const frame = useRef(0);

  // Track the canvas size.
  useLayoutEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(1, Math.round(r.width)), h: Math.max(1, Math.round(r.height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    eng().viewport(size.w, size.h);
    bump();
  }, [size.w, size.h]);

  // Render the scene once per frame after any change.
  useEffect(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const c = canvas.current;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(size.w * dpr);
      const h = Math.round(size.h * dpr);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      const px = eng().render(w, h, dpr);
      const ctx = c.getContext("2d")!;
      ctx.putImageData(new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer, px.byteOffset, px.byteLength), w, h), 0, 0);
    });
  }, [version, size.w, size.h]);

  // Keep the hidden text field focused while a text layer is being edited.
  useEffect(() => {
    if (st.textEdit) input.current?.focus();
  }, [st.textEdit?.id]);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const [x, y] = local(e);
    if (e.button === 1 || (e.button === 0 && space.current)) {
      panning.current = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button !== 0) return;
    if (!getState().textEdit) (document.activeElement as HTMLElement | null)?.blur?.();
    eng().pointer(e.detail >= 2 ? 4 : 0, x, y, modsOf(e, space.current), e.pressure);
    if (e.detail >= 2) eng().pointer(0, x, y, modsOf(e, space.current), e.pressure);
    bump();
    if (getState().textEdit) requestAnimationFrame(() => input.current?.focus());
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (panning.current) {
      eng().pan(panning.current.x - e.clientX, panning.current.y - e.clientY);
      panning.current = { x: e.clientX, y: e.clientY };
      bump();
      return;
    }
    const [x, y] = local(e);
    eng().pointer(e.buttons & 1 ? 1 : 3, x, y, modsOf(e, space.current), e.pressure);
    bump();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (panning.current) {
      panning.current = null;
      return;
    }
    if (e.button !== 0) return;
    const [x, y] = local(e);
    eng().pointer(2, x, y, modsOf(e, space.current), e.pressure);
    bump();
    if (getState().textEdit) requestAnimationFrame(() => input.current?.focus());
  };

  // Wheel: Ctrl/Cmd or pinch zooms about the pointer, otherwise pans (Shift: sideways).
  useEffect(() => {
    const el = wrap.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025));
        eng().zoom_at(e.clientX - r.left, e.clientY - r.top, f);
      } else {
        const k = e.deltaMode === 1 ? 20 : 1;
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        eng().pan(dx * k, dy * k);
      }
      bump();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Space held: the hand.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !getState().textEdit && !isTyping(e)) {
        if (!space.current) {
          space.current = true;
          wrap.current?.classList.add("grab");
        }
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        space.current = false;
        wrap.current?.classList.remove("grab");
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Text editing: keys and typed text go to the engine.
  const onTextKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (handleShortcut(e.nativeEvent, true)) {
      e.preventDefault();
      return;
    }
  };
  const onTextInput = (e: React.FormEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if ((e.nativeEvent as InputEvent).isComposing) return;
    if (ta.value) {
      eng().text(ta.value);
      ta.value = "";
      bump();
    }
  };
  const onCompositionEnd = (e: React.CompositionEvent<HTMLTextAreaElement>) => {
    if (e.data) eng().text(e.data);
    e.currentTarget.value = "";
    bump();
  };

  const v = { ...st.view, vw: size.w, vh: size.h };
  const S = (p: Pt) => toScreen(p, v);
  const poly = (c: Pt[]) => c.map((p) => S(p).join(",")).join(" ");
  const ov = st.overlay;
  const caret = st.textEdit ? JSON.parse(eng().text_caret()) : null;
  const single = st.boxes.length === 1 && !st.textEdit && !st.busy ? st.boxes[0] : null;
  const all = st.boxes.flatMap((b) => b.c);
  const bounds = all.length
    ? (() => {
        const s = all.map(S);
        const xs = s.map((p) => p[0]);
        const ys = s.map((p) => p[1]);
        return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
      })()
    : null;
  const sizeLabel = single
    ? (() => {
        const [a, b, , d] = single.c;
        const w = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const h = Math.hypot(d[0] - a[0], d[1] - a[1]);
        return `${fmt(w)} × ${fmt(h)}`;
      })()
    : null;

  return (
    <div
      ref={wrap}
      className="canvas"
      style={{ cursor: cssCursor(ov?.cursor, st.tool) }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={() => {
        eng().pointer_left();
        bump();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <canvas ref={canvas} style={{ width: size.w, height: size.h }} />
      <svg className="overlay" width={size.w} height={size.h}>
        {getTree()
          .filter((l) => l.visible && (l.type === "FRAME" || l.type === "SECTION" || l.type === "COMPONENT" || l.type === "COMPONENT_SET"))
          .map((l) => {
            const b = getNode(l.id)?.absoluteBounds;
            if (!b || l.type === "SECTION") return null;
            const [x, y] = S([b.x, b.y]);
            const w = b.width * v.zoom;
            if (w < 12) return null;
            return (
              <text
                key={l.id}
                x={x}
                y={y - 6}
                className={"ov-frame-name" + (st.selection.includes(l.id) ? " sel" : "") + (l.type.startsWith("COMPONENT") ? " comp" : "")}
              >
                {clip(l.name, w)}
              </text>
            );
          })}
        {st.hover && !st.selection.includes(-1) && !st.busy && (
          <polygon points={poly(st.hover)} className="ov-hover" />
        )}
        {st.boxes.map((b) => (
          <polygon key={b.id} points={poly(b.c)} className="ov-sel" />
        ))}
        {bounds && st.boxes.length > 1 && (
          <rect x={bounds.x0} y={bounds.y0} width={bounds.x1 - bounds.x0} height={bounds.y1 - bounds.y0} className="ov-sel" />
        )}
        {bounds &&
          !st.textEdit &&
          !st.busy &&
          handlesOf(st.boxes.length === 1 ? st.boxes[0].c.map(S) : rectPts(bounds)).map((p, i) => (
            <rect key={i} x={p[0] - 4} y={p[1] - 4} width={8} height={8} className="ov-handle" />
          ))}
        {sizeLabel && bounds && (
          <g transform={`translate(${(bounds.x0 + bounds.x1) / 2}, ${bounds.y1 + 8})`}>
            <rect x={-sizeLabel.length * 3.4 - 6} y={0} width={sizeLabel.length * 6.8 + 12} height={18} rx={4} className="ov-label-bg" />
            <text x={0} y={13} className="ov-label">
              {sizeLabel}
            </text>
          </g>
        )}
        {ov?.marquee && (
          <rect
            x={Math.min(S([ov.marquee[0], ov.marquee[1]])[0], S([ov.marquee[2], ov.marquee[3]])[0])}
            y={Math.min(S([ov.marquee[0], ov.marquee[1]])[1], S([ov.marquee[2], ov.marquee[3]])[1])}
            width={Math.abs((ov.marquee[2] - ov.marquee[0]) * v.zoom)}
            height={Math.abs((ov.marquee[3] - ov.marquee[1]) * v.zoom)}
            className="ov-marquee"
          />
        )}
        {ov?.guides?.map((g: any, i: number) => {
          const line = guideLine(g);
          if (!line) return null;
          const [a, b] = [S(line[0]), S(line[1])];
          return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="ov-guide" />;
        })}
        {ov?.insert_line && (() => {
          const [a, b] = [S([ov.insert_line[0], ov.insert_line[1]]), S([ov.insert_line[2], ov.insert_line[3]])];
          return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="ov-insert" />;
        })()}
        {ov?.pen?.length > 0 && (
          <>
            <polyline points={ov.pen.map((p: Pt) => S(p).join(",")).join(" ")} className="ov-pen" />
            {ov.pen.map((p: Pt, i: number) => {
              const s = S(p);
              return <rect key={i} x={s[0] - 3} y={s[1] - 3} width={6} height={6} className="ov-handle" />;
            })}
          </>
        )}
        {ov?.rubber && (() => {
          const [a, b] = [S([ov.rubber[0], ov.rubber[1]]), S([ov.rubber[2], ov.rubber[3]])];
          return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="ov-pen" />;
        })()}
        {ov?.lasso?.length > 1 && <polygon points={ov.lasso.map((p: Pt) => S(p).join(",")).join(" ")} className="ov-marquee" />}
        {caret && (
          <>
            {caret.box && <polygon points={poly(caret.box)} className="ov-sel" />}
            {caret.sel.map((q: Pt[], i: number) => (
              <polygon key={i} points={poly(q)} className="ov-textsel" />
            ))}
            {caret.caret && caret.sel.length === 0 && (
              <line
                x1={S(caret.caret[0])[0]}
                y1={S(caret.caret[0])[1]}
                x2={S(caret.caret[1])[0]}
                y2={S(caret.caret[1])[1]}
                className="ov-caret"
              />
            )}
          </>
        )}
      </svg>
      <textarea
        ref={input}
        className="text-sink"
        aria-label="Text input"
        onKeyDown={onTextKey}
        onInput={onTextInput}
        onCompositionEnd={onCompositionEnd}
        onBlur={() => {
          if (getState().textEdit) requestAnimationFrame(() => getState().textEdit && input.current?.focus());
        }}
      />
    </div>
  );
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === "INPUT" || (t.tagName === "TEXTAREA" && !t.classList.contains("text-sink")) || t.isContentEditable);
}

function fmt(n: number) {
  return Number.isInteger(Math.round(n * 100) / 100) ? String(Math.round(n)) : (Math.round(n * 100) / 100).toString();
}

function rectPts(b: { x0: number; y0: number; x1: number; y1: number }): [number, number][] {
  return [
    [b.x0, b.y0],
    [b.x1, b.y0],
    [b.x1, b.y1],
    [b.x0, b.y1],
  ];
}

/** Corner handles of a (screen-space) quad. */
function handlesOf(q: [number, number][]): [number, number][] {
  return q;
}

/** A snapping guide as two page points, whatever shape the engine sends. */
function guideLine(g: any): [Pt, Pt] | null {
  if (!g) return null;
  if (typeof g.x0 === "number" && typeof g.x1 === "number" && typeof g.y0 === "number" && typeof g.y1 === "number")
    return [
      [g.x0, g.y0],
      [g.x1, g.y1],
    ];
  if (Array.isArray(g) && g.length === 4) return [
    [g[0], g[1]],
    [g[2], g[3]],
  ];
  if (g.from && g.to) return [g.from, g.to];
  if (typeof g.x === "number" && typeof g.y0 === "number") return [
    [g.x, g.y0],
    [g.x, g.y1],
  ];
  if (typeof g.y === "number" && typeof g.x0 === "number") return [
    [g.x0, g.y],
    [g.x1, g.y],
  ];
  if (g.a && g.b) return [g.a, g.b];
  return null;
}

/** A frame's name cut to the frame's width (about 6.5px per char at 11px). */
function clip(name: string, w: number) {
  const n = Math.max(1, Math.floor(w / 6.5));
  return name.length > n ? name.slice(0, Math.max(1, n - 1)) + "…" : name;
}
