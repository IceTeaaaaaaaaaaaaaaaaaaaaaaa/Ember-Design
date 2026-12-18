import { useState } from "react";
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
          <span className="file-sub">Drafts{st.dirty ? " · Edited" : ""}</span>
        </div>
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
          if (e.target.value.trim() && e.target.value !== name) exec("file.rename", { name: e.target.value.trim() });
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
  const rows: { l: Layer; depth: number }[] = [];
  const walk = (ls: Layer[], d: number) => {
    for (const l of ls) {
      rows.push({ l, depth: d });
      if (l.children && !collapsed.has(l.id)) walk(l.children, d + 1);
    }
  };
  walk(tree, 0);
  return (
    <div className="layer-list">
      {rows.map(({ l, depth }) => (
        <LayerRow
          key={l.id}
          l={l}
          depth={depth}
          selected={selected.has(l.id)}
          open={!collapsed.has(l.id)}
          toggle={() =>
            setCollapsed((c) => {
              const n = new Set(c);
              n.has(l.id) ? n.delete(l.id) : n.add(l.id);
              return n;
            })
          }
        />
      ))}
    </div>
  );
}

function LayerRow({ l, depth, selected, open, toggle }: { l: Layer; depth: number; selected: boolean; open: boolean; toggle: () => void }) {
  const [edit, setEdit] = useState(false);
  const top = depth === 0 && (l.type === "FRAME" || l.type === "SECTION" || l.type === "COMPONENT");
  const click = (e: React.MouseEvent) => {
    const sel = getState().selection;
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      exec("select.set", { ids: sel.includes(l.id) ? sel.filter((x) => x !== l.id) : [...sel, l.id] });
    } else exec("select.set", { ids: [l.id] });
  };
  return (
    <div
      className={"layer-row" + (selected ? " sel" : "") + (l.visible ? "" : " hidden") + (top ? " top" : "")}
      style={{ paddingLeft: 8 + depth * 14 }}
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
          <div key={c.id} className="layer-row" onClick={() => exec("select.set", { ids: [c.id] })}>
            <span className="layer-icon t-component">
              <Component size={ICON} />
            </span>
            <span className="layer-name">{c.name}</span>
          </div>
        ))
      ) : (
        <div className="empty-hint">Create a component (Ctrl+Alt+K) to reuse it here.</div>
      )}
    </section>
  );
}
