import { useEffect, useRef, useState } from "react";
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ArrowDown,
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  LayoutGrid,
  Link2,
  Minus,
  Play,
  Plus,
  RotateCw,
  Scan,
  Square,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  WrapText,
} from "lucide-react";
import { exec, getNode, setProps, useEngine, useVersion } from "../engine/engine";
import { ColorField, NumField, Section } from "./Fields";
import { exportSelection } from "../uiCommands";
import { ui, useUi } from "../uiState";

const TYPE_LABEL: Record<string, string> = {
  FRAME: "Frame",
  GROUP: "Group",
  SECTION: "Section",
  RECTANGLE: "Rectangle",
  ELLIPSE: "Ellipse",
  POLYGON: "Polygon",
  STAR: "Star",
  LINE: "Line",
  VECTOR: "Vector",
  TEXT: "Text",
  BOOLEAN_OPERATION: "Boolean",
  COMPONENT: "Component",
  COMPONENT_SET: "Component set",
  INSTANCE: "Instance",
  SLICE: "Slice",
};

export function RightPanel() {
  const u = useUi();
  return (
    <aside className="panel right glass">
      <header className="panel-head right-head">
        <div className="avatar" title="You">
          <span>E</span>
        </div>
        <div className="grow" />
        <button className="icon-btn" title="Present  (prototype)" onClick={() => exec("proto.present")}>
          <Play size={14} />
        </button>
        <ZoomMenu />
      </header>
      <nav className="tabs">
        <button className={u.rightTab === "design" ? "on" : ""} onClick={() => ui.set({ rightTab: "design" })}>
          Design
        </button>
        <button className={u.rightTab === "prototype" ? "on" : ""} onClick={() => ui.set({ rightTab: "prototype" })}>
          Prototype
        </button>
      </nav>
      <div className="panel-scroll">{u.rightTab === "design" ? <Design /> : <Prototype />}</div>
    </aside>
  );
}

function ZoomMenu() {
  const zoom = useEngine((s) => s.view.zoom);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  const items: [string, string, string][] = [
    ["Zoom in", "view.zoomIn", "Ctrl++"],
    ["Zoom out", "view.zoomOut", "Ctrl+-"],
    ["Zoom to fit", "view.zoomFit", "Shift+1"],
    ["Zoom to selection", "view.zoomSelection", "Shift+2"],
    ["Zoom to 50%", "view.zoom50", ""],
    ["Zoom to 100%", "view.zoom100", "Ctrl+0"],
    ["Zoom to 200%", "view.zoom200", ""],
    ["-", "", ""],
    ["Pixel grid", "view.pixelGrid", "Shift+'"],
    ["Layout grids", "view.layoutGrids", "Ctrl+Shift+4"],
    ["Rulers", "view.rulers", "Shift+R"],
    ["Outlines", "view.outlines", "Ctrl+Y"],
    ["Pixel preview", "view.pixelPreview", ""],
  ];
  return (
    <div className="zoom" ref={ref}>
      <button className="zoom-btn" onClick={() => setOpen(!open)}>
        {Math.round(zoom * 100)}% <ChevronDown size={11} />
      </button>
      {open && (
        <div className="menu zoom-menu glass">
          {items.map(([label, id, key], i) =>
            label === "-" ? (
              <div key={i} className="menu-sep" />
            ) : (
              <button
                key={i}
                className="menu-item"
                onClick={() => {
                  setOpen(false);
                  exec(id);
                }}
              >
                <span className="mi-label">{label}</span>
                <span className="mi-key">{key}</span>
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

/** The selection's shared value of `key`, "mixed" when they differ. */
function shared(nodes: any[], key: string): any {
  if (!nodes.length) return undefined;
  const first = nodes[0]?.[key];
  for (const n of nodes) if (JSON.stringify(n?.[key]) !== JSON.stringify(first)) return "mixed";
  return first;
}

function Design() {
  const sel = useEngine((s) => s.selection);
  const pageBg = useEngine((s) => s.pageBg);
  useVersion();
  if (!sel.length) return <PageDesign bg={pageBg} />;
  const nodes = sel.map((id) => getNode(id)).filter(Boolean);
  const type = shared(nodes, "type");
  const isText = type === "TEXT";
  const isFrame = type === "FRAME" || type === "COMPONENT" || type === "INSTANCE";
  const n0 = nodes[0] ?? {};
  return (
    <>
      <AlignBar />
      <div className="dtype">
        <span>{type === "mixed" ? "Mixed" : TYPE_LABEL[type] ?? type}</span>
        {sel.length > 1 && <span className="faint">{sel.length} layers</span>}
      </div>
      <Section title="Position">
        <div className="row2">
          <NumField label="X" value={shared(nodes, "x")} onCommit={(v) => setProps({ x: v })} />
          <NumField label="Y" value={shared(nodes, "y")} onCommit={(v) => setProps({ y: v })} />
        </div>
        <div className="row2">
          <NumField label={<RotateCw size={11} />} value={shared(nodes, "rotation") ?? 0} suffix="°" onCommit={(v) => setProps({ rotation: v })} title="Rotation" />
          <div className="btn-row">
            <button className="icon-btn" title="Flip horizontal  Shift+H" onClick={() => exec("object.flipH")}>
              <FlipHorizontal2 size={14} />
            </button>
            <button className="icon-btn" title="Flip vertical  Shift+V" onClick={() => exec("object.flipV")}>
              <FlipVertical2 size={14} />
            </button>
          </div>
        </div>
      </Section>
      <Section
        title={n0.layout ? "Auto layout" : "Layout"}
        actions={
          isFrame || sel.length > 1 || type === "GROUP" ? (
            n0.layout ? (
              <button className="icon-btn" title="Remove auto layout" onClick={() => exec("layout.remove")}>
                <Minus size={14} />
              </button>
            ) : (
              <button className="icon-btn" title="Add auto layout  Shift+A" onClick={() => exec("layout.add")}>
                <Plus size={14} />
              </button>
            )
          ) : null
        }
      >
        {n0.layout && <AutoLayout node={n0} />}
        <div className="row2">
          <NumField label="W" value={shared(nodes, "width")} min={0} onCommit={(v) => setProps({ width: v })} />
          <NumField label="H" value={shared(nodes, "height")} min={0} onCommit={(v) => setProps({ height: v })} />
        </div>
        {isFrame && (
          <label className="check">
            <input type="checkbox" checked={!!n0.clip} onChange={(e) => setProps({ clip: e.target.checked })} /> Clip content
          </label>
        )}
      </Section>
      <Section title="Appearance">
        <div className="row2">
          <NumField
            label={<Scan size={11} />}
            title="Opacity"
            value={(() => {
              const o = shared(nodes, "opacity");
              return o === "mixed" ? o : Math.round((o ?? 1) * 100);
            })()}
            suffix="%"
            min={0}
            max={100}
            onCommit={(v) => setProps({ opacity: v / 100 })}
          />
          {!isText && type !== "LINE" && (
            <NumField
              label={<Square size={11} />}
              title="Corner radius"
              value={(() => {
                const r = shared(nodes, "cornerRadius");
                return Array.isArray(r) ? "mixed" : r ?? 0;
              })()}
              min={0}
              onCommit={(v) => setProps({ cornerRadius: v })}
            />
          )}
        </div>
      </Section>
      {isText && <TextSection node={n0} />}
      <Paints title="Fill" kind="fill" paints={n0.fills ?? []} />
      <Paints title="Stroke" kind="stroke" paints={n0.strokes ?? []} node={n0} />
      <Effects effects={n0.effects ?? []} />
      <ExportSection />
    </>
  );
}

function AlignBar() {
  const b = (id: string, title: string, icon: React.ReactNode) => (
    <button className="icon-btn" title={title} onClick={() => exec(id)}>
      {icon}
    </button>
  );
  return (
    <div className="align-bar">
      {b("align.left", "Align left  Alt+A", <AlignStartVertical size={15} />)}
      {b("align.hcenter", "Align horizontal centers  Alt+H", <AlignCenterVertical size={15} />)}
      {b("align.right", "Align right  Alt+D", <AlignEndVertical size={15} />)}
      {b("align.top", "Align top  Alt+W", <AlignStartHorizontal size={15} />)}
      {b("align.vcenter", "Align vertical centers  Alt+V", <AlignCenterHorizontal size={15} />)}
      {b("align.bottom", "Align bottom  Alt+S", <AlignEndHorizontal size={15} />)}
      {b("distribute.horizontal", "Distribute horizontal spacing", <AlignHorizontalSpaceAround size={15} />)}
      {b("distribute.vertical", "Distribute vertical spacing", <AlignVerticalSpaceAround size={15} />)}
    </div>
  );
}

function AutoLayout({ node }: { node: any }) {
  const l = node.layout ?? {};
  const dir = typeof l === "string" ? l : l.direction ?? l.mode;
  return (
    <div className="autolayout">
      <div className="seg">
        <button className={dir === "vertical" ? "on" : ""} title="Vertical" onClick={() => setProps({ layout: "vertical" })}>
          <ArrowDown size={13} />
        </button>
        <button className={dir === "horizontal" ? "on" : ""} title="Horizontal" onClick={() => setProps({ layout: "horizontal" })}>
          <ArrowRight size={13} />
        </button>
        <button className={dir === "grid" ? "on" : ""} title="Grid" onClick={() => setProps({ layout: "grid" })}>
          <LayoutGrid size={13} />
        </button>
        <button className={l.wrap ? "on" : ""} title="Wrap" onClick={() => setProps({ wrap: !l.wrap })}>
          <WrapText size={13} />
        </button>
      </div>
      <div className="row2">
        <NumField label="Gap" value={l.gap ?? l.itemSpacing ?? 0} min={0} onCommit={(v) => setProps({ gap: v })} />
        <NumField
          label="Pad"
          value={Array.isArray(l.padding) ? (new Set(l.padding).size === 1 ? l.padding[0] : "mixed") : l.padding ?? 0}
          min={0}
          onCommit={(v) => setProps({ padding: v })}
        />
      </div>
    </div>
  );
}

function TextSection({ node }: { node: any }) {
  const [fonts, setFonts] = useState<string[]>([]);
  useEffect(() => {
    const r = exec<any>("text.fonts", {});
    const list: string[] = Array.isArray(r) ? r : r?.families ?? r?.fonts ?? [];
    setFonts(list.map((f: any) => (typeof f === "string" ? f : f.family ?? f.name)).filter(Boolean));
  }, []);
  const lh = node.lineHeight;
  return (
    <Section title="Typography">
      <select className="select" value={node.fontFamily ?? ""} onChange={(e) => setProps({ fontFamily: e.target.value })}>
        {[node.fontFamily, ...fonts.filter((f) => f !== node.fontFamily)].filter(Boolean).map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
      <div className="row2">
        <select className="select" value={node.fontWeight ?? 400} onChange={(e) => setProps({ fontWeight: Number(e.target.value) })}>
          {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
            <option key={w} value={w}>
              {WEIGHTS[w]}
            </option>
          ))}
        </select>
        <NumField label="" value={node.fontSize} min={1} onCommit={(v) => setProps({ fontSize: v })} title="Font size" />
      </div>
      <div className="row2">
        <NumField
          label="LH"
          title="Line height"
          value={typeof lh === "number" ? lh : typeof lh === "object" && lh ? lh.value ?? "mixed" : undefined}
          onCommit={(v) => setProps({ lineHeight: v })}
        />
        <NumField
          label="LS"
          title="Letter spacing"
          value={typeof node.letterSpacing === "number" ? node.letterSpacing : node.letterSpacing?.value ?? 0}
          onCommit={(v) => setProps({ letterSpacing: v })}
        />
      </div>
      <div className="seg">
        {(
          [
            ["left", <AlignLeft size={13} />],
            ["center", <AlignCenter size={13} />],
            ["right", <AlignRight size={13} />],
            ["justified", <AlignJustify size={13} />],
          ] as const
        ).map(([a, icon]) => (
          <button key={a} className={(node.textAlign ?? "left") === a ? "on" : ""} onClick={() => setProps({ textAlign: a })} title={`Align ${a}`}>
            {icon}
          </button>
        ))}
      </div>
    </Section>
  );
}

const WEIGHTS: Record<number, string> = {
  100: "Thin",
  200: "Extra Light",
  300: "Light",
  400: "Regular",
  500: "Medium",
  600: "Semi Bold",
  700: "Bold",
  800: "Extra Bold",
  900: "Black",
};

function paintHex(p: any): string | null {
  if (typeof p?.color === "string") return p.color;
  const c = p?.kind?.Solid?.color ?? p?.color;
  if (c && typeof c.r === "number") {
    const h = (x: number) => Math.round(x * 255).toString(16).padStart(2, "0");
    return `#${h(c.r)}${h(c.g)}${h(c.b)}`.toUpperCase();
  }
  return null;
}

function paintLabel(p: any): string {
  if (p?.type === "solid") return "Solid";
  const k = p?.kind ? Object.keys(p.kind)[0] : p?.type;
  return String(k ?? "Paint").replace(/([a-z])([A-Z])/g, "$1 $2");
}

function Paints({ title, kind, paints, node }: { title: string; kind: "fill" | "stroke"; paints: any[]; node?: any }) {
  const set = (index: number, patch: object) => exec(`${kind}.set`, { index, ...patch });
  return (
    <Section
      title={title}
      actions={
        <button className="icon-btn" title={`Add ${kind}`} onClick={() => exec(`${kind}.add`, {})}>
          <Plus size={14} />
        </button>
      }
    >
      {paints.map((p, i) => {
        const hex = paintHex(p);
        const visible = p.visible !== false;
        return (
          <div key={i} className={"paint-row" + (visible ? "" : " off")}>
            {hex ? (
              <ColorField
                color={hex}
                opacity={p.opacity ?? 1}
                onColor={(c) => set(i, { color: c })}
                onOpacity={(o) => set(i, { opacity: o })}
              />
            ) : (
              <div className="paint-other">{paintLabel(p)}</div>
            )}
            <button className="icon-btn" title={visible ? "Hide" : "Show"} onClick={() => set(i, { visible: !visible })}>
              {visible ? <Eye size={13} /> : <EyeOff size={13} />}
            </button>
            <button className="icon-btn" title="Remove" onClick={() => exec(`${kind}.remove`, { index: i })}>
              <Minus size={13} />
            </button>
          </div>
        );
      })}
      {kind === "stroke" && paints.length > 0 && node && (
        <div className="row2">
          <NumField label="W" title="Stroke weight" value={node.strokeWeight ?? 1} min={0} onCommit={(v) => setProps({ strokeWeight: v })} />
          <select className="select" value={node.strokeAlign ?? "inside"} onChange={(e) => setProps({ strokeAlign: e.target.value })}>
            <option value="inside">Inside</option>
            <option value="center">Center</option>
            <option value="outside">Outside</option>
          </select>
        </div>
      )}
    </Section>
  );
}

function effectLabel(e: any): string {
  const t = e?.type ?? (e && typeof e === "object" ? Object.keys(e).find((k) => /shadow|blur|noise|texture|glass/i.test(k)) : undefined) ?? "Effect";
  return String(t)
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
}

function Effects({ effects }: { effects: any[] }) {
  const [menu, setMenu] = useState(false);
  const add = (type: string) => {
    setMenu(false);
    exec("effect.add", { type });
  };
  return (
    <Section
      title="Effects"
      actions={
        <span className="rel">
          <button className="icon-btn" title="Add effect" onClick={() => setMenu(!menu)}>
            <Plus size={14} />
          </button>
          {menu && (
            <div className="menu small-menu glass">
              {[
                ["Drop shadow", "dropShadow"],
                ["Inner shadow", "innerShadow"],
                ["Layer blur", "layerBlur"],
                ["Background blur", "backgroundBlur"],
              ].map(([l, t]) => (
                <button key={t} className="menu-item" onClick={() => add(t)}>
                  <span className="mi-label">{l}</span>
                </button>
              ))}
            </div>
          )}
        </span>
      }
    >
      {effects.map((e, i) => (
        <div key={i} className={"paint-row" + (e.visible === false ? " off" : "")}>
          <div className="paint-other">{effectLabel(e)}</div>
          <button className="icon-btn" title="Remove" onClick={() => exec("effect.remove", { index: i })}>
            <Minus size={13} />
          </button>
        </div>
      ))}
    </Section>
  );
}

function ExportSection() {
  const [scale, setScale] = useState(2);
  return (
    <Section title="Export">
      <div className="row2">
        <select className="select" value={scale} onChange={(e) => setScale(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2, 3, 4].map((s) => (
            <option key={s} value={s}>
              {s}x
            </option>
          ))}
        </select>
        <select className="select" value="PNG" disabled>
          <option>PNG</option>
        </select>
      </div>
      <button className="btn wide" onClick={() => exportSelection(scale)}>
        Export selection
      </button>
    </Section>
  );
}

function PageDesign({ bg }: { bg: string }) {
  return (
    <>
      <Section title="Page">
        <ColorField color={bg || "#1E1E1E"} onColor={(c) => exec("page.setBackground", { color: c })} />
      </Section>
      <Section
        title="Local variables"
        actions={
          <button className="icon-btn" title="Open variables" onClick={() => exec("variables.open")}>
            <Link2 size={13} />
          </button>
        }
      />
      <Section title="Styles" />
      <Section title="Export">
        <div className="empty-hint">Select a layer to export it.</div>
      </Section>
    </>
  );
}

function Prototype() {
  const sel = useEngine((s) => s.selection);
  return (
    <div className="proto">
      <Section title="Flow starting points" />
      <Section title="Interactions">
        <div className="empty-hint">
          {sel.length ? "Drag the node on the canvas, or use Actions (Ctrl+K) › Add interaction." : "Select a frame or layer to add interactions."}
        </div>
      </Section>
      <Section title="Prototype settings">
        <button className="btn wide" onClick={() => exec("proto.present")}>
          <Play size={13} /> Present
        </button>
      </Section>
    </div>
  );
}
