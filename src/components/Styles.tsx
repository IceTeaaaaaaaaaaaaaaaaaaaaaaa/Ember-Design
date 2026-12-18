// Local styles: paint, text, effect and grid styles. Click to apply to the selection; create one
// from the selected layer; rename, redefine or delete from the ⋯ menu.
import { Grid3x3, MoreHorizontal, Plus, Sparkles, Type } from "lucide-react";
import { ask, openMenu, MenuItem } from "../ember/store";
import { exec, getState, query, useVersion } from "../engine/engine";
import { paintCss } from "./Paint";

export interface Style {
  id: string;
  name: string;
  type: "paint" | "text" | "effect" | "grid" | "animation";
  description?: string;
  paints?: any[];
  text?: any;
  style?: any;
}

const LABEL: Record<string, string> = { paint: "Color styles", text: "Text styles", effect: "Effect styles", grid: "Grid styles", animation: "Animation styles" };

export function listStyles(): Style[] {
  const out = query<Style[] | { styles: Style[] }>("style.list", {});
  return Array.isArray(out) ? out : (out?.styles ?? []);
}

function StyleSwatch({ s }: { s: Style }) {
  if (s.type === "paint") return <span className="style-swatch" style={{ background: s.paints?.length ? s.paints.map(paintCss).reverse().join(", ") : "transparent" }} />;
  if (s.type === "text") return <Type size={13} className="style-ic" />;
  if (s.type === "grid") return <Grid3x3 size={13} className="style-ic" />;
  return <Sparkles size={13} className="style-ic" />;
}

export function createStyleMenu(): MenuItem[] {
  const sel = getState().selection;
  const make = (type: string, label: string) => ({
    label,
    disabled: !sel.length,
    onClick: () => ask(`New ${label.toLowerCase()}`, "Name (use / for folders)", "", "Create", (name) => exec("style.create", { type, name: name.trim(), from: sel[0] })),
  });
  return [make("paint", "Color style"), make("text", "Text style"), make("effect", "Effect style"), make("grid", "Grid style")];
}

function styleMenu(s: Style): MenuItem[] {
  const sel = getState().selection;
  return [
    { label: "Apply to selection", disabled: !sel.length, onClick: () => exec("style.apply", { style: s.id }) },
    ...(s.type === "paint" ? [{ label: "Apply as stroke", disabled: !sel.length, onClick: () => exec("style.apply", { style: s.id, target: "stroke" }) }] : []),
    { label: "Update from selection", disabled: !sel.length, onClick: () => exec("style.update", { style: s.id, from: sel[0] }) },
    { label: "Rename…", onClick: () => ask("Rename style", "Name", s.name, "Rename", (name) => exec("style.update", { style: s.id, name: name.trim() })) },
    { label: "Duplicate", onClick: () => exec("style.duplicate", { style: s.id }) },
    { separator: true },
    { label: "Delete style", danger: true, onClick: () => exec("style.delete", { style: s.id }) },
  ];
}

/** Every local style, grouped by type. */
export function StylesList({ compact, only }: { compact?: boolean; only?: Style["type"] }) {
  useVersion();
  const styles = listStyles().filter((s) => !only || s.type === only);
  const groups = (["paint", "text", "effect", "grid", "animation"] as const).map((t) => [t, styles.filter((s) => s.type === t)] as const).filter(([, l]) => l.length);
  return (
    <div className={"styles-list" + (compact ? " compact" : "")}>
      {groups.map(([t, list]) => (
        <div key={t}>
          {!only && <div className="styles-group">{LABEL[t]}</div>}
          {list.map((s) => (
            <div key={s.id} className="style-row" onClick={() => getState().selection.length && exec("style.apply", { style: s.id })} onContextMenu={(e) => openMenu(e, styleMenu(s))} title={s.description || (getState().selection.length ? "Click to apply" : s.name)}>
              <StyleSwatch s={s} />
              <span className="style-name">
                {s.name.includes("/") && <span className="faint">{s.name.slice(0, s.name.lastIndexOf("/") + 1)}</span>}
                {s.name.slice(s.name.lastIndexOf("/") + 1)}
              </span>
              <button className="icon-btn" onClick={(e) => (e.stopPropagation(), openMenu(e, styleMenu(s)))} aria-label="Style options">
                <MoreHorizontal size={13} />
              </button>
            </div>
          ))}
        </div>
      ))}
      {!groups.length && <div className="empty-hint">{only ? "No styles of this kind yet." : "Select a layer, then ＋ to save its color, text or effects as a style."}</div>}
    </div>
  );
}

/** The ＋ that makes a style from the selection. */
export function NewStyleButton() {
  return (
    <button className="icon-btn" title="Create style from selection" onClick={(e) => openMenu(e, createStyleMenu())}>
      <Plus size={14} />
    </button>
  );
}

/** A button next to Fill / Stroke / Effects / Text that lists styles of that kind to apply. */
export function StylePicker({ type, target }: { type: Style["type"]; target?: "fill" | "stroke" }) {
  const open = (e: React.MouseEvent) => {
    const list = listStyles().filter((s) => s.type === type);
    const items: MenuItem[] = list.length
      ? list.map((s) => ({ label: s.name, onClick: () => exec("style.apply", { style: s.id, ...(target ? { target } : {}) }) }))
      : [{ label: "No styles yet", disabled: true }];
    items.push({ separator: true }, { label: `Create ${type === "paint" ? "color" : type} style…`, onClick: () => ask("New style", "Name (use / for folders)", "", "Create", (name) => exec("style.create", { type, name: name.trim(), from: getState().selection[0] })) });
    items.push({ label: "Detach style", onClick: () => exec("style.detach", target ? { target } : {}) });
    openMenu(e, items);
  };
  return (
    <button className="icon-btn" title="Styles" onClick={open}>
      <Grid3x3 size={13} />
    </button>
  );
}
