// The Prototype tab: flow starting points, and the selected layer's interactions with their
// trigger, action, destination, transition and timing — Figma's interaction details panel.
import { Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { ask } from "../ember/store";
import { eng, exec, getNode, getState, useEngine, useVersion } from "../engine/engine";
import { NumField, Section } from "./Fields";

const TRIGGERS: [string, string][] = [
  ["onClick", "On click"],
  ["onDrag", "On drag"],
  ["onHover", "While hovering"],
  ["onPress", "While pressing"],
  ["keyPress", "Key / gamepad"],
  ["mouseEnter", "Mouse enter"],
  ["mouseLeave", "Mouse leave"],
  ["mouseDown", "Mouse down"],
  ["mouseUp", "Mouse up"],
  ["afterDelay", "After delay"],
];
const ACTIONS: [string, string][] = [
  ["navigate", "Navigate to"],
  ["changeTo", "Change to"],
  ["back", "Back"],
  ["scrollTo", "Scroll to"],
  ["openOverlay", "Open overlay"],
  ["swapOverlay", "Swap overlay"],
  ["closeOverlay", "Close overlay"],
  ["openUrl", "Open link"],
];
const NEEDS_DEST = new Set(["navigate", "changeTo", "scrollTo", "openOverlay", "swapOverlay"]);
const TRANSITIONS: [string, string][] = [
  ["instant", "Instant"],
  ["dissolve", "Dissolve"],
  ["smartAnimate", "Smart animate"],
  ["moveIn", "Move in"],
  ["moveOut", "Move out"],
  ["push", "Push"],
  ["slideIn", "Slide in"],
  ["slideOut", "Slide out"],
];
const DIRECTIONAL = new Set(["moveIn", "moveOut", "push", "slideIn", "slideOut"]);
const EASINGS = ["linear", "easeIn", "easeOut", "easeInOut", "easeInBack", "easeOutBack", "easeInOutBack", "gentle", "quick", "bouncy", "slow"];
const human = (s: string) => s.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());

interface Screens {
  pages: { id: number; name: string; frames: { id: number; name: string }[]; flows: { name: string; start: number; description?: string }[] }[];
}

/** The top-level frame a layer sits in (by bounds: the node JSON has no parent). */
export function topFrameOf(id: number, frames: { id: number }[]): number | undefined {
  if (frames.some((f) => f.id === id)) return id;
  const b = getNode(id)?.absoluteBounds;
  if (!b) return undefined;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  for (const f of frames) {
    const r = getNode(f.id)?.absoluteBounds;
    if (r && cx >= r.x && cx <= r.x + r.width && cy >= r.y && cy <= r.y + r.height) return f.id;
  }
  return undefined;
}

function screens(): Screens {
  try {
    return JSON.parse(eng().screens());
  } catch {
    return { pages: [] };
  }
}

export function Prototype() {
  const sel = useEngine((s) => s.selection);
  const pageId = useEngine((s) => s.page);
  useVersion();
  const sc = screens();
  const page = sc.pages.find((p) => p.id === pageId);
  const frames = page?.frames ?? [];
  const flows = page?.flows ?? [];
  const id = sel.length === 1 ? sel[0] : null;
  const node = id !== null ? getNode(id) : null;
  const interactions: any[] = node?.interactions ?? [];
  const isTop = id !== null && frames.some((f) => f.id === id);
  const startsFlow = id !== null && flows.some((f) => f.start === id);

  const add = () => {
    if (id === null) return;
    const own = topFrameOf(id, frames);
    const next = frames.find((f) => f.id !== id && f.id !== own);
    exec("proto.interaction.add", next ? { id, dest: next.id } : { id, action: { type: "back" } });
  };

  return (
    <div className="proto">
      {id === null ? (
        <>
          <Section
            title="Flows"
            actions={
              <button className="icon-btn" title="Present (Ctrl+Alt+Enter)" onClick={() => exec("proto.present")}>
                <Play size={13} />
              </button>
            }
          >
            {flows.length ? (
              flows.map((f) => (
                <div key={f.start} className="flow-row">
                  <Play size={12} className="flow-ic" />
                  <span className="grow" title={f.description}>
                    {f.name}
                    <small className="faint"> · {frames.find((x) => x.id === f.start)?.name}</small>
                  </span>
                  <button className="icon-btn" title="Present this flow" onClick={() => exec("proto.present", { start: f.start })}>
                    <Play size={12} />
                  </button>
                  <button className="icon-btn" title="Rename" onClick={() => ask("Rename flow", "Name", f.name, "Rename", (name) => exec("proto.flow.rename", { start: f.start, name: name.trim() }))}>
                    <Pencil size={12} />
                  </button>
                  <button className="icon-btn" title="Remove flow" onClick={() => exec("proto.flow.remove", { start: f.start })}>
                    <X size={12} />
                  </button>
                </div>
              ))
            ) : (
              <div className="empty-hint">Select a top-level frame and add a flow starting point, or wire one layer to another frame.</div>
            )}
          </Section>
          <Section title="Present">
            <button className="btn wide primary" onClick={() => exec("proto.present")} disabled={!frames.length}>
              <Play size={13} /> Present prototype
            </button>
          </Section>
        </>
      ) : (
        <>
          {isTop && (
            <Section title="Flow starting point">
              {startsFlow ? (
                <div className="flow-row">
                  <Play size={12} className="flow-ic" />
                  <span className="grow">{flows.find((f) => f.start === id)?.name}</span>
                  <button className="icon-btn" title="Remove flow" onClick={() => exec("proto.flow.remove", { start: id })}>
                    <X size={12} />
                  </button>
                </div>
              ) : (
                <button className="btn wide" onClick={() => exec("proto.flow.add", { start: id })}>
                  <Plus size={13} /> Add starting point
                </button>
              )}
            </Section>
          )}
          <Section
            title="Interactions"
            actions={
              <button className="icon-btn" title="Add interaction" onClick={add}>
                <Plus size={14} />
              </button>
            }
          >
            {interactions.length ? (
              interactions.map((ia, i) => <InteractionCard key={i} id={id!} index={i} ia={ia} frames={frames} />)
            ) : (
              <div className="empty-hint">Click ＋ to make “{node?.name}” react: navigate to another frame, open an overlay or a link.</div>
            )}
          </Section>
          <Section title="Present">
            <button className="btn wide" onClick={() => exec("proto.present", isTop ? { start: id } : {})} disabled={!frames.length}>
              <Play size={13} /> Present from here
            </button>
          </Section>
        </>
      )}
    </div>
  );
}

function InteractionCard({ id, index, ia, frames }: { id: number; index: number; ia: any; frames: { id: number; name: string }[] }) {
  const set = (patch: object) => exec("proto.interaction.set", { id, index, ...patch });
  const action = ia.actions?.[0] ?? { type: "navigate" };
  const trig = ia.trigger ?? { type: "onClick" };
  const tr = ia.transition ?? { type: "instant" };
  const setAction = (patch: object) => set({ action: { ...action, ...patch } });
  const own = topFrameOf(id, frames);
  const otherFrames = frames.filter((f) => f.id !== id && f.id !== own);
  return (
    <div className="ia-card">
      <div className="ia-head">
        <span className="ia-title">
          {TRIGGERS.find(([t]) => t === trig.type)?.[1] ?? human(trig.type)} → {ACTIONS.find(([t]) => t === action.type)?.[1] ?? human(action.type)}
          {action.dest ? ` ${frames.find((f) => f.id === action.dest)?.name ?? getNode(action.dest)?.name ?? ""}` : ""}
        </span>
        <button className="icon-btn" title="Remove interaction" onClick={() => exec("proto.interaction.remove", { id, index })}>
          <Trash2 size={12} />
        </button>
      </div>
      <label className="ia-field">
        <span>Trigger</span>
        <select
          className="select"
          value={trig.type}
          onChange={(e) => {
            const t = e.target.value;
            set({ trigger: t === "afterDelay" ? { type: t, ms: 800 } : t === "keyPress" ? { type: t, key: "Space" } : { type: t } });
          }}
        >
          {TRIGGERS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {trig.type === "afterDelay" && (
        <div className="ia-field">
          <span>Delay</span>
          <NumField label="" value={trig.ms ?? 800} suffix="ms" min={0} onCommit={(v) => set({ trigger: { type: "afterDelay", ms: v } })} />
        </div>
      )}
      {trig.type === "keyPress" && (
        <label className="ia-field">
          <span>Key</span>
          <input className="select" defaultValue={trig.key ?? ""} onBlur={(e) => e.target.value && set({ trigger: { type: "keyPress", key: e.target.value } })} placeholder="Space, Enter, Shift+K…" />
        </label>
      )}
      <label className="ia-field">
        <span>Action</span>
        <select
          className="select"
          value={action.type}
          onChange={(e) => {
            const t = e.target.value;
            if (NEEDS_DEST.has(t)) set({ action: { type: t, dest: action.dest ?? otherFrames[0]?.id } });
            else if (t === "openUrl") set({ action: { type: t, url: "https://" } });
            else set({ action: { type: t } });
          }}
        >
          {ACTIONS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      {NEEDS_DEST.has(action.type) && (
        <label className="ia-field">
          <span>To</span>
          <select className="select" value={action.dest ?? ""} onChange={(e) => setAction({ dest: Number(e.target.value) })}>
            {!otherFrames.some((f) => f.id === action.dest) && action.dest && <option value={action.dest}>{getNode(action.dest)?.name ?? "Layer"}</option>}
            {otherFrames.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {action.type === "openUrl" && (
        <label className="ia-field">
          <span>URL</span>
          <input className="select" defaultValue={action.url ?? ""} onBlur={(e) => setAction({ url: e.target.value })} placeholder="https://" />
        </label>
      )}
      {(action.type === "navigate" || action.type === "changeTo" || action.type === "back" || action.type.includes("Overlay")) && (
        <>
          <label className="ia-field">
            <span>Animation</span>
            <select className="select" value={tr.type} onChange={(e) => set({ transition: DIRECTIONAL.has(e.target.value) ? { type: e.target.value, direction: tr.direction ?? "left" } : { type: e.target.value } })}>
              {TRANSITIONS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {DIRECTIONAL.has(tr.type) && (
            <div className="ia-field">
              <span>Direction</span>
              <div className="seg dirs">
                {(["left", "right", "top", "bottom"] as const).map((d) => (
                  <button key={d} className={tr.direction === d ? "on" : ""} onClick={() => set({ transition: { ...tr, direction: d } })} title={human(d)}>
                    {{ left: "←", right: "→", top: "↑", bottom: "↓" }[d]}
                  </button>
                ))}
              </div>
            </div>
          )}
          {tr.type !== "instant" && (
            <>
              <label className="ia-field">
                <span>Easing</span>
                <select className="select" value={typeof ia.easing === "string" ? ia.easing : "easeOut"} onChange={(e) => set({ easing: e.target.value })}>
                  {EASINGS.map((e) => (
                    <option key={e} value={e}>
                      {human(e)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="ia-field">
                <span>Duration</span>
                <NumField label="" value={ia.duration_ms ?? 300} suffix="ms" min={0} max={10000} onCommit={(v) => set({ durationMs: v })} />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

export const selectionIsFrame = () => {
  const id = getState().selection[0];
  return id !== undefined && getNode(id)?.type === "FRAME";
};
