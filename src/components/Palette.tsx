import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { commands, menu } from "../engine/engine";
import { runUi } from "../uiCommands";
import { ui } from "../uiState";
import { rank } from "../search";

interface Entry {
  id: string;
  label: string;
  group: string;
  key: string | null;
}

const UI_ENTRIES: Entry[] = [
  { id: "file.open", label: "Open file…", group: "File", key: "Ctrl+O" },
  { id: "file.save", label: "Save", group: "File", key: "Ctrl+S" },
  { id: "file.saveAs", label: "Save as…", group: "File", key: "Ctrl+Shift+S" },
  { id: "file.export", label: "Export selection as PNG", group: "File", key: "Ctrl+Shift+E" },
  { id: "file.placeImage", label: "Place image…", group: "File", key: "Ctrl+Shift+K" },
  { id: "view.toggleUi", label: "Show/Hide UI", group: "View", key: "Ctrl+\\" },
  { id: "app.checkUpdates", label: "Check for updates", group: "Ember Design", key: null },
  { id: "app.installUpdate", label: "Install update", group: "Ember Design", key: null },
];

/** Actions (Ctrl+K): every engine command and menu item, searchable. */
export function Palette() {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const all = useMemo<Entry[]>(() => {
    const seen = new Set<string>();
    const out: Entry[] = [];
    const push = (e: Entry) => {
      if (!e.id || seen.has(e.id) || e.label === "-") return;
      seen.add(e.id);
      out.push(e);
    };
    UI_ENTRIES.forEach(push);
    for (const m of menu()) if (m.engine) push({ id: m.id, label: m.label.replace(/…$/, ""), group: m.menu.replace("/", " › "), key: m.key });
    for (const c of commands()) push({ id: c.id, label: c.label, group: c.id.split(".")[0], key: c.key });
    return out;
  }, []);

  const hits = useMemo(() => rank(all, q, (e) => `${e.label} ${e.group} ${e.id}`).slice(0, 60), [all, q]);

  useEffect(() => setI(0), [q]);
  useEffect(() => {
    list.current?.querySelector(".hot")?.scrollIntoView({ block: "nearest" });
  }, [i]);

  const close = () => ui.set({ palette: false });
  const run = (e: Entry) => {
    close();
    runUi(e.id);
  };

  return (
    <div className="scrim" onPointerDown={close}>
      <div className="palette glass" onPointerDown={(e) => e.stopPropagation()}>
        <div className="palette-search">
          <Search size={16} />
          <input
            autoFocus
            placeholder="Search actions, menus and commands"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
              else if (e.key === "ArrowDown") {
                e.preventDefault();
                setI((x) => Math.min(x + 1, hits.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setI((x) => Math.max(x - 1, 0));
              } else if (e.key === "Enter" && hits[i]) run(hits[i]);
            }}
          />
          <span className="palette-count">{all.length} actions</span>
        </div>
        <div className="palette-list" ref={list}>
          {hits.map((e, k) => (
            <button key={e.id} className={"palette-item" + (k === i ? " hot" : "")} onPointerEnter={() => setI(k)} onClick={() => run(e)}>
              <span className="pi-label">{e.label}</span>
              <span className="pi-group">{e.group}</span>
              {e.key && <kbd>{e.key}</kbd>}
            </button>
          ))}
          {!hits.length && <div className="menu-empty">Nothing matches “{q}”</div>}
        </div>
      </div>
    </div>
  );
}
