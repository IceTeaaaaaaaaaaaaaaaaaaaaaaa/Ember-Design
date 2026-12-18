import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { menu } from "../engine/engine";
import type { MenuEntry } from "../engine/types";
import { runUi } from "../uiCommands";
import { ui } from "../uiState";

// Commands the UI runs itself (so their menu items are live even though the engine lacks them).
const UI_IDS = new Set([
  "file.open",
  "file.import",
  "file.save",
  "file.saveAs",
  "file.export",
  "file.placeImage",
  "view.toggleUi",
  "view.layers",
  "view.assets",
  "view.design",
  "view.prototype",
  "view.leftSidebar",
]);

interface MenuNode {
  label: string;
  items: (MenuEntry | MenuNode)[];
}

function build(entries: MenuEntry[]): MenuNode[] {
  const roots: MenuNode[] = [];
  const find = (list: (MenuEntry | MenuNode)[], label: string): MenuNode => {
    let n = list.find((x) => "items" in x && x.label === label) as MenuNode | undefined;
    if (!n) {
      n = { label, items: [] };
      list.push(n);
    }
    return n;
  };
  for (const e of entries) {
    const path = e.menu.split("/");
    let node = find(roots as any, path[0]);
    for (const p of path.slice(1)) node = find(node.items, p);
    node.items.push(e);
  }
  return roots;
}

export function MainMenu({ onClose }: { onClose: () => void }) {
  const tree = useMemo(() => build(menu()), []);
  const ref = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as any) && onClose();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    setTimeout(() => window.addEventListener("pointerdown", close));
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, []);

  const hits = q.trim()
    ? menu().filter((m) => m.label !== "-" && m.label.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 14)
    : null;

  const run = (id: string) => {
    onClose();
    runUi(id);
  };

  return (
    <div className="menu main-menu glass" ref={ref} onPointerDown={(e) => e.stopPropagation()}>
      <div className="menu-search">
        <Search size={13} />
        <input autoFocus placeholder="Search menus" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="menu-sep" />
      {hits ? (
        hits.length ? (
          hits.map((m, i) => <Item key={i} e={m} run={run} />)
        ) : (
          <div className="menu-empty">No matches</div>
        )
      ) : (
        <>
          <button className="menu-item" onClick={() => run("ui.actions")}>
            <span className="mi-label">Actions…</span>
            <span className="mi-key">Ctrl+K</span>
          </button>
          <div className="menu-sep" />
          {tree.map((n) => (
            <Sub key={n.label} node={n} run={run} />
          ))}
          <div className="menu-sep" />
          <button className="menu-item" onClick={() => ui.set({ palette: true })}>
            <span className="mi-label">Keyboard shortcuts</span>
          </button>
        </>
      )}
    </div>
  );
}

function available(e: MenuEntry) {
  return e.engine || UI_IDS.has(e.id);
}

function Item({ e, run }: { e: MenuEntry; run: (id: string) => void }) {
  if (e.label === "-") return <div className="menu-sep" />;
  const ok = available(e);
  return (
    <button className={"menu-item" + (ok ? "" : " disabled")} disabled={!ok} onClick={() => run(e.id)} title={ok ? undefined : "Not available yet"}>
      <span className="mi-label">{e.label}</span>
      {e.key && <span className="mi-key">{e.key}</span>}
    </button>
  );
}

function Sub({ node, run }: { node: MenuNode; run: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number>(0);
  return (
    <div
      className="menu-sub"
      onPointerEnter={() => {
        clearTimeout(timer.current);
        setOpen(true);
      }}
      onPointerLeave={() => {
        timer.current = window.setTimeout(() => setOpen(false), 120);
      }}
    >
      <button className={"menu-item" + (open ? " hot" : "")}>
        <span className="mi-label">{node.label}</span>
        <ChevronRight size={13} className="mi-chev" />
      </button>
      {open && (
        <div className="menu submenu glass">
          {node.items.map((x, i) => ("items" in x ? <Sub key={i} node={x} run={run} /> : <Item key={i} e={x} run={run} />))}
        </div>
      )}
    </div>
  );
}
