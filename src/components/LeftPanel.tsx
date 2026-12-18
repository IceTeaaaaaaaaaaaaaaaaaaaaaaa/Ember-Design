import { useState } from "react";
import { ArrowLeft, Cloud, CloudOff, CloudUpload, HardDrive, Variable } from "lucide-react";
import { appStore } from "../ember/store";
import { closeProject, projects, renameProject, syncState } from "../projects/projects";
import { StylesList } from "./Styles";
import {
  ChevronDown,
  ChevronRight,
  Circle,
  Component,
  Diamond,
  Eye,
  EyeOff,
  Frame,
  Group,
  Hash,
  Image as ImageIcon,
  Lock,
  Minus,
  PanelLeftClose,
  Plus,
  Slice,
  Spline,
  Square,
  SquareDashed,
  Star,
  Triangle,
  Type,
  Unlock,
} from "lucide-react";
import { exec, getState, useEngine, useTree } from "../engine/engine";
import type { Layer } from "../engine/types";
import { ui, useUi } from "../uiState";
import { MainMenu } from "./MainMenu";
import { Logo } from "./Logo";

const ICON = 13;
export function layerIcon(type: string) {
  switch (type) {
    case "FRAME":
      return <Hash size={ICON} />;
    case "GROUP":
      return <Group size={ICON} />;
    case "SECTION":
      return <SquareDashed size={ICON} />;
    case "RECTANGLE":
      return <Square size={ICON} />;
    case "ELLIPSE":
      return <Circle size={ICON} />;
    case "POLYGON":
      return <Triangle size={ICON} />;
    case "STAR":
      return <Star size={ICON} />;
    case "LINE":
      return <Minus size={ICON} />;
    case "VECTOR":
    case "BOOLEAN_OPERATION":
      return <Spline size={ICON} />;
    case "TEXT":
      return <Type size={ICON} />;
    case "COMPONENT":
    case "COMPONENT_SET":
      return <Component size={ICON} />;
    case "INSTANCE":
      return <Diamond size={ICON} />;
    case "SLICE":
      return <Slice size={ICON} />;
    default:
      return <ImageIcon size={ICON} />;
  }
}

/** Where the open project is saved, under its name. */
function SaveStatus({ dirty }: { dirty: boolean }) {
  const id = appStore.use((s) => s.editing);
  appStore.use((s) => s.projectsKey);
  const signedIn = appStore.use((s) => s.account.signedIn);
  const sync = appStore.use((s) => s.sync);
  const m = projects().find((p) => p.id === id);
  if (dirty) return <span className="file-sub">Saving…</span>;
  if (!m) return <span className="file-sub">Drafts</span>;
  const st = syncState(m);
  if (!signedIn || st === "local")
    return (
      <span className="file-sub" title="Saved in Ember Design on this computer">
        <HardDrive size={11} /> Saved on this computer
      </span>
    );
  if (sync.state === "offline" || sync.state === "error")
    return (
      <span className="file-sub warn" title={sync.error}>
        <CloudOff size={11} /> Saved here · Drive {sync.state === "offline" ? "offline" : "failed"}
      </span>
    );
  return st === "synced" ? (
    <span className="file-sub" title="Saved to Google Drive">
      <Cloud size={11} /> Saved to Drive
    </span>
  ) : (
    <span className="file-sub" title="Uploading to Google Drive">
      <CloudUpload size={11} /> Uploading…
    </span>
  );
}

export function LeftPanel() {
  const st = useEngine((s) => ({ file: s.file, pages: s.pages, page: s.page, dirty: s.dirty }));
  const u = useUi();
  const [pagesOpen, setPagesOpen] = useState(true);

  return (
    <aside className="panel left glass">
      <header className="panel-head">
        <button className={"logo-btn" + (u.menuOpen ? " on" : "")} onClick={() => ui.set({ menuOpen: !u.menuOpen })} title="Main menu">
          <Logo size={20} />
          <ChevronDown size={12} />
        </button>
        {u.menuOpen && <MainMenu onClose={() => ui.set({ menuOpen: false })} />}
        <div className="file-name">
          <FileName name={st.file} />
          <SaveStatus dirty={st.dirty} />
        </div>
        <button className="icon-btn" title="All projects" onClick={() => void closeProject()}>
          <ArrowLeft size={15} />
        </button>
        <button className="icon-btn" title="Hide left sidebar" onClick={() => ui.set({ leftHidden: true })}>
          <PanelLeftClose size={15} />
        </button>
      </header>
      <nav className="tabs">
        <button className={u.leftTab === "layers" ? "on" : ""} onClick={() => ui.set({ leftTab: "layers" })}>
          File
        </button>
        <button className={u.leftTab === "assets" ? "on" : ""} onClick={() => ui.set({ leftTab: "assets" })}>
          Assets
        </button>
      </nav>
      {u.leftTab === "layers" ? (
        <>
          <section className="pages">
            <div className="section-head" onClick={() => setPagesOpen(!pagesOpen)}>
              <span>Pages</span>
              <button
                className="icon-btn"
                title="Add page"
                onClick={(e) => {
                  e.stopPropagation();
                  exec("page.add", {});
                }}
              >
                <Plus size={14} />
              </button>
            </div>
            {pagesOpen &&
              st.pages.map((p) => (
                <PageRow key={p.id} id={p.id} name={p.name} on={p.id === st.page} />
              ))}
          </section>
          <div className="divider" />
          <section className="layers">
            <div className="section-head">
              <span>Layers</span>
            </div>
            <LayerTree />
          </section>
        </>
      ) : (
        <Assets />
      )}
    </aside>
  );
}

function FileName({ name }: { name: string }) {
  const [edit, setEdit] = useState(false);
  if (edit)
    return (
      <input
        className="inline-edit"
        autoFocus
        defaultValue={name}
        onBlur={(e) => {
          setEdit(false);
          const v = e.target.value.trim();
          const id = appStore.get().editing;
          if (v && v !== name) {
            if (id) void renameProject(id, v);
            else exec("file.rename", { name: v });
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setEdit(false);
        }}
      />
    );
  return (
    <span className="file-title" onDoubleClick={() => setEdit(true)} title="Double-click to rename">
      {name || "Untitled"}
    </span>
  );
}

function PageRow({ id, name, on }: { id: number; name: string; on: boolean }) {
  const [edit, setEdit] = useState(false);
  if (name.startsWith("-")) return <div className="page-divider" />;
  return (
    <div className={"page-row" + (on ? " on" : "")} onClick={() => exec("page.select", { id })} onDoubleClick={() => setEdit(true)}>
      {edit ? (
        <input
          className="inline-edit"
          autoFocus
          defaultValue={name}
          onClick={(e) => e.stopPropagation()}
          onBlur={(e) => {
            setEdit(false);
            if (e.target.value !== name) exec("page.rename", { id, name: e.target.value });
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
      ) : (
        <span>{name}</span>
      )}
    </div>
  );
}

function LayerTree() {
  const tree = useTree();
  const sel = useEngine((s) => s.selection);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const selected = new Set(sel);
  if (!tree.length) return <div className="empty-hint">Layers you add show up here.</div>;
  const page = getState().page;
  const rows: Row[] = [];
  const walk = (ls: Layer[], d: number, parent: number) => {
    ls.forEach((l, k) => {
      rows.push({ l, depth: d, parent, index: ls.length - 1 - k });
      if (l.children && !collapsed.has(l.id)) walk(l.children, d + 1, l.id);
    });
  };
  walk(tree, 0, page);
  const info = new Map(rows.map((r) => [r.l.id, r]));
  const drop = (target: Row, where: Drop) => {
    const sel = getState().selection;
    const ids = (dragging.current && sel.includes(dragging.current) ? sel : dragging.current ? [dragging.current] : []).filter((id) => id !== target.l.id);
    dragging.current = null;
    if (!ids.length) return;
    // Never into itself or its own layers.
    for (let p: Row | undefined = target; p; p = info.get(p.parent)) if (ids.includes(p.l.id)) return;
    if (where === "into") return void exec("layers.reparent", { ids: orderIds(ids, info), parent: target.l.id });
    const parent = target.parent;
    let index = where === "above" ? target.index + 1 : target.index;
    // Layers leaving from below in the same parent shift it down by one each.
    index -= ids.filter((id) => info.get(id)?.parent === parent && (info.get(id)?.index ?? 0) < index).length;
    exec("layers.reparent", { ids: orderIds(ids, info), parent, index: Math.max(0, index) });
  };
  return (
    <div className="layer-list">
      {rows.map((r) => (
        <LayerRow
          key={r.l.id}
          row={r}
          onDrop={drop}
          selected={selected.has(r.l.id)}
          open={!collapsed.has(r.l.id)}
          toggle={() =>
            setCollapsed((c) => {
              const n = new Set(c);
              n.has(r.l.id) ? n.delete(r.l.id) : n.add(r.l.id);
              return n;
            })
          }
        />
      ))}
    </div>
  );
}

type Drop = "above" | "below" | "into";
interface Row {
  l: Layer;
  depth: number;
  parent: number;
  /** Position among its parent's children, bottom first (the stored order). */
  index: number;
}
const dragging = { current: null as number | null };
const CONTAINERS = new Set(["FRAME", "GROUP", "SECTION", "COMPONENT", "COMPONENT_SET", "INSTANCE", "BOOLEAN_OPERATION"]);

/** ids in their parent's stored (bottom-first) order, as layers.reparent wants them. */
function orderIds(ids: number[], info: Map<number, Row>) {
  return [...ids].sort((a, b) => (info.get(a)?.index ?? 0) - (info.get(b)?.index ?? 0));
}

function LayerRow({ row, onDrop, selected, open, toggle }: { row: Row; onDrop: (r: Row, w: Drop) => void; selected: boolean; open: boolean; toggle: () => void }) {
  const { l, depth } = row;
  const [edit, setEdit] = useState(false);
  const [over, setOver] = useState<Drop | null>(null);
  const zone = (e: React.DragEvent): Drop => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    if (CONTAINERS.has(l.type) && y > 0.28 && y < 0.72) return "into";
    return y < 0.5 ? "above" : "below";
  };
  const top = depth === 0 && (l.type === "FRAME" || l.type === "SECTION" || l.type === "COMPONENT");
  const click = (e: React.MouseEvent) => {
    const sel = getState().selection;
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      exec("select.set", { ids: sel.includes(l.id) ? sel.filter((x) => x !== l.id) : [...sel, l.id] });
    } else exec("select.set", { ids: [l.id] });
  };
  return (
    <div
      className={"layer-row" + (selected ? " sel" : "") + (l.visible ? "" : " hidden") + (top ? " top" : "") + (over ? " drop-" + over : "")}
      style={{ paddingLeft: 8 + depth * 14 }}
      draggable={!edit}
      onDragStart={(e) => {
        dragging.current = l.id;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", l.name);
      }}
      onDragEnd={() => ((dragging.current = null), setOver(null))}
      onDragOver={(e) => {
        if (dragging.current === null) return;
        e.preventDefault();
        setOver(zone(e));
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        e.preventDefault();
        const w = zone(e);
        setOver(null);
        onDrop(row, w);
      }}
      onClick={click}
      onDoubleClick={() => setEdit(true)}
    >
      <span
        className="caret"
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
      >
        {l.children ? open ? <ChevronDown size={11} /> : <ChevronRight size={11} /> : null}
      </span>
      <span className={"layer-icon t-" + l.type.toLowerCase()}>{top && l.type === "FRAME" ? <Frame size={ICON} /> : layerIcon(l.type)}</span>
      {edit ? (
        <input
          className="inline-edit"
          autoFocus
          defaultValue={l.name}
          onClick={(e) => e.stopPropagation()}
          onBlur={(e) => {
            setEdit(false);
            if (e.target.value !== l.name) exec("node.set", { ids: [l.id], props: { name: e.target.value } });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") setEdit(false);
          }}
        />
      ) : (
        <span className="layer-name">{l.name}</span>
      )}
      <span className="layer-actions">
        <button
          className={"icon-btn" + (l.locked ? " pinned" : "")}
          title={l.locked ? "Unlock" : "Lock"}
          onClick={(e) => {
            e.stopPropagation();
            exec("node.set", { ids: [l.id], props: { locked: !l.locked } });
          }}
        >
          {l.locked ? <Lock size={12} /> : <Unlock size={12} />}
        </button>
        <button
          className={"icon-btn" + (!l.visible ? " pinned" : "")}
          title={l.visible ? "Hide" : "Show"}
          onClick={(e) => {
            e.stopPropagation();
            exec("node.set", { ids: [l.id], props: { visible: !l.visible } });
          }}
        >
          {l.visible ? <Eye size={12} /> : <EyeOff size={12} />}
        </button>
      </span>
    </div>
  );
}

function Assets() {
  const [q, setQ] = useState("");
  const comps: Layer[] = [];
  const walk = (ls: Layer[]) => ls.forEach((l) => (l.type === "COMPONENT" || l.type === "COMPONENT_SET" ? comps.push(l) : l.children && walk(l.children)));
  walk(useTree());
  const list = comps.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <section className="assets">
      <input className="search" placeholder="Search assets" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="section-head">
        <span>Local components</span>
      </div>
      {list.length ? (
        list.map((c) => (
          <div key={c.id} className="layer-row" onClick={() => exec("select.set", { ids: [c.id] })} onDoubleClick={() => { const v = getState().view; exec("instance.place", { component: c.id, x: v.cx, y: v.cy }); }} title="Double-click to place an instance">
            <span className="layer-icon t-component">
              <Component size={ICON} />
            </span>
            <span className="layer-name">{c.name}</span>
          </div>
        ))
      ) : (
        <div className="empty-hint">Create a component (Ctrl+Alt+K) to reuse it here.</div>
      )}
      <div className="section-head">
        <span>Styles</span>
      </div>
      <StylesList compact />
      <button className="asset-link" onClick={() => appStore.set({ variables: true })}>
        <Variable size={13} /> Local variables
      </button>
    </section>
  );
}
