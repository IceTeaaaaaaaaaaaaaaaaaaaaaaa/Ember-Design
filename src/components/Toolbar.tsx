import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Circle,
  Code2,
  Frame,
  Hand,
  Image,
  MessageCircle,
  Minus,
  MousePointer2,
  MoveUpRight,
  PenTool,
  Pencil,
  Scaling,
  Slice,
  Sparkles,
  Square,
  SquareDashed,
  Star,
  Triangle,
  Type,
} from "lucide-react";
import { exec, useEngine } from "../engine/engine";
import { runUi } from "../uiCommands";
import { ui } from "../uiState";

type Tool = { id: string; label: string; key: string; icon: React.ReactNode; run?: () => void };

const I = 17;
const GROUPS: Tool[][] = [
  [
    { id: "move", label: "Move", key: "V", icon: <MousePointer2 size={I} /> },
    { id: "hand", label: "Hand tool", key: "H", icon: <Hand size={I} /> },
    { id: "scale", label: "Scale", key: "K", icon: <Scaling size={I} /> },
  ],
  [
    { id: "frame", label: "Frame", key: "F", icon: <Frame size={I} /> },
    { id: "section", label: "Section", key: "Shift+S", icon: <SquareDashed size={I} /> },
    { id: "slice", label: "Slice", key: "S", icon: <Slice size={I} /> },
  ],
  [
    { id: "rectangle", label: "Rectangle", key: "R", icon: <Square size={I} /> },
    { id: "line", label: "Line", key: "L", icon: <Minus size={I} /> },
    { id: "arrow", label: "Arrow", key: "Shift+L", icon: <MoveUpRight size={I} /> },
    { id: "ellipse", label: "Ellipse", key: "O", icon: <Circle size={I} /> },
    { id: "polygon", label: "Polygon", key: "", icon: <Triangle size={I} /> },
    { id: "star", label: "Star", key: "", icon: <Star size={I} /> },
    { id: "image", label: "Image/video…", key: "Ctrl+Shift+K", icon: <Image size={I} />, run: () => runUi("file.placeImage") },
  ],
  [
    { id: "pen", label: "Pen", key: "P", icon: <PenTool size={I} /> },
    { id: "pencil", label: "Pencil", key: "Shift+P", icon: <Pencil size={I} /> },
  ],
  [{ id: "text", label: "Text", key: "T", icon: <Type size={I} /> }],
  [{ id: "comment", label: "Comment", key: "C", icon: <MessageCircle size={I} /> }],
];

function choose(t: Tool) {
  if (t.run) t.run();
  else exec(`tool.${t.id}`);
}

export function Toolbar() {
  const tool = useEngine((s) => s.tool);
  // Each group shows the tool last picked from it.
  const [shown, setShown] = useState<string[]>(GROUPS.map((g) => g[0].id));
  const [open, setOpen] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const gi = GROUPS.findIndex((g) => g.some((t) => t.id === tool));
    if (gi >= 0 && shown[gi] !== tool) setShown((s) => s.map((v, i) => (i === gi ? tool : v)));
  }, [tool]);

  useEffect(() => {
    if (open === null) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div className="toolbar glass" ref={ref} onPointerDown={(e) => e.stopPropagation()}>
      {GROUPS.map((g, gi) => {
        const cur = g.find((t) => t.id === shown[gi]) ?? g[0];
        const active = g.some((t) => t.id === tool);
        return (
          <div key={gi} className="tool-group">
            <button className={"tool" + (active ? " on" : "")} title={`${cur.label}${cur.key ? `  ${cur.key}` : ""}`} onClick={() => choose(cur)}>
              {cur.icon}
            </button>
            {g.length > 1 && (
              <button className={"tool-more" + (open === gi ? " open" : "")} aria-label="More tools" onClick={() => setOpen(open === gi ? null : gi)}>
                <ChevronDown size={11} />
              </button>
            )}
            {open === gi && (
              <div className="menu tool-menu glass">
                {g.map((t) => (
                  <button
                    key={t.id}
                    className={"menu-item" + (t.id === tool ? " checked" : "")}
                    onClick={() => {
                      setOpen(null);
                      choose(t);
                    }}
                  >
                    <span className="mi-icon">{t.icon}</span>
                    <span className="mi-label">{t.label}</span>
                    <span className="mi-key">{t.key}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div className="tool-sep" />
      <button className="tool" title="Actions  Ctrl+K" onClick={() => ui.set({ palette: true })}>
        <Sparkles size={I} />
      </button>
      <button className="tool" title="Dev Mode  Shift+D" onClick={() => exec("view.devMode")}>
        <Code2 size={I} />
      </button>
    </div>
  );
}
