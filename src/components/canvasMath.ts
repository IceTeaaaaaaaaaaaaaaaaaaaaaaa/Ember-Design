import type { Pt } from "../engine/types";

export const MOD = { shift: 1, alt: 2, cmd: 4, ctrl: 8, space: 16 } as const;
const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Modifier bits as the engine reads them (Cmd on macOS, Ctrl elsewhere, is `cmd`). */
export function modsOf(e: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }, space = false): number {
  let m = 0;
  if (e.shiftKey) m |= MOD.shift;
  if (e.altKey) m |= MOD.alt;
  if (mac ? e.metaKey : e.ctrlKey) m |= MOD.cmd;
  if (e.ctrlKey) m |= MOD.ctrl;
  if (space) m |= MOD.space;
  return m;
}

export interface ViewXf {
  cx: number;
  cy: number;
  zoom: number;
  vw: number;
  vh: number;
}

export function toScreen(p: Pt, v: ViewXf): [number, number] {
  return [(p[0] - v.cx) * v.zoom + v.vw / 2, (p[1] - v.cy) * v.zoom + v.vh / 2];
}

export function toPage(s: [number, number], v: ViewXf): Pt {
  return [v.cx + (s[0] - v.vw / 2) / v.zoom, v.cy + (s[1] - v.vh / 2) / v.zoom];
}

const resizeCursors = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"];

/** The CSS cursor for the engine's cursor hint. */
export function cssCursor(c: any, tool: string): string {
  if (!c || c === "Default") {
    if (tool === "hand") return "grab";
    if (tool === "text") return "text";
    if (["frame", "rectangle", "ellipse", "line", "arrow", "polygon", "star", "section", "slice"].includes(tool)) return "crosshair";
    return "default";
  }
  if (typeof c === "string") {
    switch (c) {
      case "Crosshair":
        return "crosshair";
      case "Move":
        return "move";
      case "Grab":
        return "grab";
      case "Grabbing":
        return "grabbing";
      case "Text":
        return "text";
      case "Copy":
        return "copy";
      case "Pointer":
        return "pointer";
      case "NotAllowed":
        return "not-allowed";
      case "Eyedropper":
      case "Comment":
      case "Ink":
        return "crosshair";
      default:
        return "default";
    }
  }
  if (typeof c.Resize === "number") {
    // 0° horizontal; fold into the four CSS resize cursors.
    const a = ((c.Resize % 180) + 180) % 180;
    return resizeCursors[Math.round(a / 45) % 4];
  }
  if (c.Rotate !== undefined) return "alias";
  if (c.Pen !== undefined || c.Handle !== undefined) return "crosshair";
  return "default";
}
