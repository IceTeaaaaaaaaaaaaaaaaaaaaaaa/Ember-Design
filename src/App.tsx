import { PanelLeftOpen } from "lucide-react";
import { Canvas } from "./components/Canvas";
import { LeftPanel } from "./components/LeftPanel";
import { Palette } from "./components/Palette";
import { RightPanel } from "./components/RightPanel";
import { Toolbar } from "./components/Toolbar";
import { useToasts } from "./engine/engine";
import { ui, useUi } from "./uiState";

export function App() {
  const u = useUi();
  const toasts = useToasts();
  return (
    <div className={"app" + (u.hidden ? " ui-hidden" : "")}>
      <Canvas />
      {!u.hidden && (
        <>
          {u.leftHidden ? (
            <button className="reopen glass" title="Show left sidebar" onClick={() => ui.set({ leftHidden: false })}>
              <PanelLeftOpen size={16} />
            </button>
          ) : (
            <LeftPanel />
          )}
          <RightPanel />
          <Toolbar />
        </>
      )}
      {u.palette && <Palette />}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className="toast glass">
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}
