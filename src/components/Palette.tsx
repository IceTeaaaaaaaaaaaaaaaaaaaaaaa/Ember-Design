// Ctrl+K: projects, home actions, and every engine command and menu item, as in Ember Music.
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { Command, FileText, Search } from "lucide-react";
import { appStore } from "../ember/store";
import { spring } from "../ember/components/bits";
import { commands, menu } from "../engine/engine";
import { runUi } from "../uiCommands";
import { ui } from "../uiState";
import { rank } from "../search";
import { openProject, projects } from "../projects/projects";

interface Entry {
  id: string;
  label: string;
  group: string;
  key: string | null;
  run?: () => void;
}

const UI_ENTRIES: Entry[] = [
  { id: "file.new", label: "New design", group: "File", key: "Ctrl+N" },
  { id: "file.newBoard", label: "New board", group: "File", key: null },
  { id: "file.import", label: "Import file…", group: "File", key: "Ctrl+O" },
  { id: "file.save", label: "Save", group: "File", key: "Ctrl+S" },
  { id: "file.saveCopy", label: "Save a copy as .figcraft…", group: "File", key: "Ctrl+Shift+S" },
  { id: "file.export", label: "Export selection as PNG", group: "File", key: "Ctrl+Shift+E" },
  { id: "file.placeImage", label: "Place image…", group: "File", key: "Ctrl+Shift+K" },
  { id: "app.home", label: "Back to all projects", group: "File", key: null },
  { id: "variables.open", label: "Local variables", group: "Design", key: null },
  { id: "proto.present", label: "Present prototype", group: "Prototype", key: null },
  { id: "view.toggleUi", label: "Show/Hide UI", group: "View", key: "Ctrl+\\" },
  { id: "app.settings", label: "Settings", group: "Ember Design", key: "Ctrl+," },
  { id: "app.account", label: "Google account", group: "Ember Design", key: null },
  { id: "app.sync", label: "Sync with Google Drive", group: "Ember Design", key: null },
  { id: "app.checkUpdates", label: "Check for updates", group: "Ember Design", key: null },
];

export function Palette() {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const editing = appStore.use((s) => s.editing);

  const all = useMemo<Entry[]>(() => {
    const seen = new Set<string>();
    const out: Entry[] = [];
    const push = (e: Entry) => {
      if (!e.id || seen.has(e.id) || e.label === "-") return;
      seen.add(e.id);
      out.push(e);
    };
    for (const p of projects().filter((p) => !p.trashed).sort((a, b) => b.updated - a.updated))
      push({ id: "project:" + p.id, label: p.name, group: "Projects", key: null, run: () => void openProject(p.id) });
    UI_ENTRIES.forEach(push);
    if (editing) {
      for (const m of menu()) if (m.engine) push({ id: m.id, label: m.label.replace(/…$/, ""), group: m.menu.replace("/", " › "), key: m.key });
      for (const c of commands()) push({ id: c.id, label: c.label, group: c.id.split(".")[0], key: c.key });
    }
    return out;
  }, [editing]);

  const hits = useMemo(() => (q.trim() ? rank(all, q, (e) => `${e.label} ${e.group} ${e.id}`) : all.filter((e) => e.group === "Projects").slice(0, 6).concat(all.filter((e) => e.group !== "Projects").slice(0, 14))).slice(0, 60), [all, q]);

  useEffect(() => setI(0), [q]);
  useEffect(() => {
    list.current?.querySelector(`[data-row="${i}"]`)?.scrollIntoView({ block: "nearest" });
  }, [i]);

  const close = () => ui.set({ palette: false });
  const run = (e: Entry) => {
    close();
    if (e.run) e.run();
    else runUi(e.id);
  };

  let last = "";
  return (
    <motion.div className="scrim top" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
      <motion.div className="palette modal-glass" initial={{ opacity: 0, scale: 0.96, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={spring} onMouseDown={(e) => e.stopPropagation()}>
        <div className="pal-input">
          <Search size={18} />
          <input
            autoFocus
            placeholder={editing ? "Search commands, menus and projects" : "Search projects and commands"}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
              else if (e.key === "ArrowDown") (e.preventDefault(), setI((x) => Math.min(x + 1, hits.length - 1)));
              else if (e.key === "ArrowUp") (e.preventDefault(), setI((x) => Math.max(x - 1, 0)));
              else if (e.key === "Enter" && hits[i]) (e.preventDefault(), run(hits[i]));
            }}
          />
          <span className="pal-count">{all.length}</span>
        </div>
        <div className="pal-list" ref={list}>
          {hits.map((e, k) => {
            const g = e.group === "Projects" ? "Projects" : "Commands";
            const head = g !== last ? <div className="pal-group">{g}</div> : null;
            last = g;
            return (
              <div key={e.id}>
                {head}
                <button data-row={k} className={`pal-row ${k === i ? "sel" : ""}`} onMouseMove={() => setI(k)} onClick={() => run(e)}>
                  <span className="pal-ic">{e.group === "Projects" ? <FileText size={16} /> : <Command size={15} />}</span>
                  <span className="pal-label">{e.label}</span>
                  {e.group !== "Projects" && <span className="pal-where">{e.group}</span>}
                  {e.key && <kbd>{e.key}</kbd>}
                </button>
              </div>
            );
          })}
          {!hits.length && <div className="pal-empty">Nothing matches “{q}”</div>}
        </div>
      </motion.div>
    </motion.div>
  );
}
