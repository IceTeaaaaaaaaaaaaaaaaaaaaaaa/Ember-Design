// The design editor: FigCraft's canvas with Figma's floating panels and bottom toolbar.
import { PanelLeftOpen } from "lucide-react";
import { Canvas } from "./Canvas";
import { LeftPanel } from "./LeftPanel";
import { RightPanel } from "./RightPanel";
import { Toolbar } from "./Toolbar";
import { ui, useUi } from "../uiState";

export function Editor() {
  const u = useUi();
  return (
    <div className={"editor" + (u.hidden ? " ui-hidden" : "")}>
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
    </div>
  );
}
