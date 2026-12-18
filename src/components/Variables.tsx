// Local variables, as in Figma: collections on the left, a table of variables with a column per
// mode. Colors, numbers, strings and booleans; values can be edited in place.
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Hash, MoreHorizontal, Palette, Plus, ToggleLeft, Type, X, Link2 } from "lucide-react";
import { appStore, ask, openMenu } from "../ember/store";
import { spring } from "../ember/components/bits";
import { exec, query, useVersion } from "../engine/engine";
import { rgbaHex } from "./Paint";
import { normHex } from "./Fields";

interface Mode {
  id: string;
  name: string;
}
interface Collection {
  id: string;
  name: string;
  modes: Mode[];
}
interface VarValue {
  type: string;
  value?: any;
  id?: string;
  alias?: string;
}
interface Variable {
  id: string;
  name: string;
  collection: string;
  resolvedType: "color" | "number" | "string" | "boolean" | "easing";
  description?: string;
  values: Record<string, VarValue>;
}

const TYPE_ICON = { color: <Palette size={13} />, number: <Hash size={13} />, string: <Type size={13} />, boolean: <ToggleLeft size={13} />, easing: <Link2 size={13} /> };

export function VariablesWindow() {
  const open = appStore.use((s) => s.variables);
  return <AnimatePresence>{open && <VariablesBody />}</AnimatePresence>;
}

function VariablesBody() {
  useVersion();
  const data = query<{ collections: Collection[]; variables: Variable[] }>("variable.list", {}) ?? { collections: [], variables: [] };
  const [cur, setCur] = useState<string | null>(null);
  const close = () => appStore.set({ variables: false });
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !(e.target as HTMLElement).closest("input") && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const coll = data.collections.find((c) => c.id === cur) ?? data.collections[0];
  const vars = coll ? data.variables.filter((v) => v.collection === coll.id) : [];
  const newCollection = () => ask("New collection", "Name", `Collection ${data.collections.length + 1}`, "Create", (name) => {
    const r = exec<{ id: string }>("variable.createCollection", { name: name.trim() });
    if (r?.id) setCur(r.id);
  });
  const newVariable = (type: Variable["resolvedType"]) => {
    if (!coll) return;
    const base = { color: "#FFFFFF", number: 0, string: "", boolean: false, easing: "easeOut" }[type];
    const taken = new Set(vars.map((v) => v.name));
    let name: string = type;
    for (let i = 2; taken.has(name); i++) name = `${type} ${i}`;
    exec("variable.create", { collection: coll.id, name, type, value: base });
  };
  return (
    <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
      <motion.div className="vars-win settings-win" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={spring} onMouseDown={(e) => e.stopPropagation()}>
        <aside className="vars-side">
          <div className="vars-side-head">
            <b>Collections</b>
            <button className="icon-btn xs" onClick={newCollection} title="New collection">
              <Plus size={14} />
            </button>
          </div>
          {data.collections.map((c) => (
            <button
              key={c.id}
              className={"vars-coll" + (coll?.id === c.id ? " on" : "")}
              onClick={() => setCur(c.id)}
              onContextMenu={(e) =>
                openMenu(e, [
                  { label: "Rename…", onClick: () => ask("Rename collection", "Name", c.name, "Rename", (name) => exec("variable.renameCollection", { collection: c.id, name: name.trim() })) },
                  { label: "Delete collection", danger: true, onClick: () => exec("variable.deleteCollection", { collection: c.id }) },
                ])
              }
            >
              {c.name}
              <span className="faint">{data.variables.filter((v) => v.collection === c.id).length}</span>
            </button>
          ))}
          {!data.collections.length && <p className="vars-empty-side">No collections yet.</p>}
        </aside>
        <section className="vars-main">
          <header className="vars-head">
            <h3>{coll?.name ?? "Local variables"}</h3>
            <div className="grow" />
            {coll && (
              <button className="btn ghost sm" onClick={() => ask("New mode", "Name", `Mode ${coll.modes.length + 1}`, "Add", (name) => exec("variable.addMode", { collection: coll.id, name: name.trim() }))}>
                <Plus size={13} /> Mode
              </button>
            )}
            {coll && (
              <button
                className="btn primary sm"
                onClick={(e) =>
                  openMenu(
                    e,
                    (["color", "number", "string", "boolean"] as const).map((t) => ({ label: t[0].toUpperCase() + t.slice(1), icon: TYPE_ICON[t], onClick: () => newVariable(t) })),
                  )
                }
              >
                <Plus size={13} /> Variable
              </button>
            )}
            <button className="icon-btn" onClick={close} aria-label="Close" title="Close (Esc)">
              <X size={16} />
            </button>
          </header>
          {!coll ? (
            <div className="vars-empty">
              <p>Variables hold colors, numbers, text and switches you reuse across the file, with a value per mode (Light and Dark, for example).</p>
              <button className="btn primary" onClick={newCollection}>
                Create a collection
              </button>
            </div>
          ) : (
            <div className="vars-table" style={{ gridTemplateColumns: `minmax(180px, 1.2fr) repeat(${coll.modes.length}, minmax(150px, 1fr)) 34px` }}>
              <div className="vt-h">Name</div>
              {coll.modes.map((m) => (
                <div
                  key={m.id}
                  className="vt-h"
                  onDoubleClick={() => ask("Rename mode", "Name", m.name, "Rename", (name) => exec("variable.renameMode", { collection: coll.id, mode: m.id, name: name.trim() }))}
                  onContextMenu={(e) =>
                    openMenu(e, [
                      { label: "Rename…", onClick: () => ask("Rename mode", "Name", m.name, "Rename", (name) => exec("variable.renameMode", { collection: coll.id, mode: m.id, name: name.trim() })) },
                      { label: "Duplicate", onClick: () => exec("variable.addMode", { collection: coll.id, name: `${m.name} copy`, from: m.id }) },
                      { label: "Delete mode", danger: true, disabled: coll.modes.length < 2, onClick: () => exec("variable.removeMode", { collection: coll.id, mode: m.id }) },
                    ])
                  }
                  title="Double-click to rename"
                >
                  {m.name}
                </div>
              ))}
              <div className="vt-h" />
              {vars.map((v) => (
                <VarRow key={v.id} v={v} modes={coll.modes} all={data.variables} />
              ))}
              {!vars.length && <div className="vt-empty">No variables in {coll.name} yet. Add one with ＋ Variable.</div>}
            </div>
          )}
        </section>
      </motion.div>
    </motion.div>
  );
}

function VarRow({ v, modes, all }: { v: Variable; modes: Mode[]; all: Variable[] }) {
  const [name, setName] = useState(v.name);
  useEffect(() => setName(v.name), [v.name]);
  return (
    <>
      <div className="vt-name">
        <span className="vt-type">{TYPE_ICON[v.resolvedType]}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== v.name && exec("variable.update", { variable: v.id, name: name.trim() })} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
      </div>
      {modes.map((m) => (
        <ValueCell key={m.id} v={v} mode={m} value={v.values[m.id]} all={all} />
      ))}
      <button
        className="icon-btn xs vt-more"
        onClick={(e) =>
          openMenu(e, [
            { label: "Duplicate", onClick: () => exec("variable.duplicate", { variable: v.id }) },
            { label: "Edit description…", onClick: () => ask("Description", "Description", v.description ?? "", "Save", (d) => exec("variable.update", { variable: v.id, description: d })) },
            { separator: true },
            { label: "Delete variable", danger: true, onClick: () => exec("variable.delete", { variable: v.id }) },
          ])
        }
        aria-label="Variable options"
      >
        <MoreHorizontal size={14} />
      </button>
    </>
  );
}

function ValueCell({ v, mode, value, all }: { v: Variable; mode: Mode; value?: VarValue; all: Variable[] }) {
  const set = (val: unknown) => exec("variable.set", { variable: v.id, mode: mode.id, value: val });
  const aliasId = value?.type === "alias" ? (value.id ?? value.alias ?? value.value?.id) : undefined;
  const [text, setText] = useState("");
  const shown = (() => {
    if (aliasId) return "";
    const x = value?.value;
    if (v.resolvedType === "color" && x && typeof x.r === "number") return rgbaHex(x).slice(1);
    if (v.resolvedType === "easing") return typeof x === "string" ? x : JSON.stringify(x ?? "");
    return x === undefined ? "" : String(x);
  })();
  useEffect(() => setText(shown), [shown]);
  if (aliasId) {
    const target = all.find((x) => x.id === aliasId);
    return (
      <div className="vt-cell alias" title="Alias: right-click to detach" onContextMenu={(e) => openMenu(e, [{ label: "Detach alias", onClick: () => set(v.resolvedType === "color" ? "#FFFFFF" : v.resolvedType === "boolean" ? false : v.resolvedType === "number" ? 0 : "") }])}>
        <Link2 size={12} /> {target?.name ?? "alias"}
      </div>
    );
  }
  const aliasMenu = (e: React.MouseEvent) =>
    openMenu(
      e,
      all.filter((x) => x.id !== v.id && x.resolvedType === v.resolvedType).length
        ? all.filter((x) => x.id !== v.id && x.resolvedType === v.resolvedType).map((x) => ({ label: `Alias to ${x.name}`, onClick: () => set({ alias: x.id }) }))
        : [{ label: "No variable of the same type to alias", disabled: true }],
    );
  if (v.resolvedType === "boolean")
    return (
      <label className="vt-cell" onContextMenu={aliasMenu}>
        <input type="checkbox" checked={!!value?.value} onChange={(e) => set(e.target.checked)} /> {value?.value ? "True" : "False"}
      </label>
    );
  if (v.resolvedType === "color") {
    const hex = "#" + (normHex(shown) ?? "FFFFFF");
    return (
      <div className="vt-cell" onContextMenu={aliasMenu}>
        <label className="swatch" style={{ background: hex }}>
          <input type="color" value={hex} onChange={(e) => set(e.target.value.toUpperCase())} />
        </label>
        <input className="vt-input mono" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { const h = normHex(text); if (h && h !== shown) set("#" + h); else setText(shown); }} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
      </div>
    );
  }
  return (
    <div className="vt-cell" onContextMenu={aliasMenu}>
      <input
        className="vt-input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text === shown) return;
          if (v.resolvedType === "number") {
            const n = Number(text);
            if (Number.isFinite(n)) set(n);
            else setText(shown);
          } else set(text);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
    </div>
  );
}
