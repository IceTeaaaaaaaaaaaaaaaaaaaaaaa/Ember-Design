import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./ember/styles/app.css";
import "./styles/editor.css";
import "./styles/design.css";
import "./ember/styles/ember-ui.css";
import { App } from "./App";
import { boot, onUiRequest } from "./engine/engine";
import { installShortcuts } from "./shortcuts";
import { Logo } from "./components/Logo";
import { checkForUpdates } from "./updater";
import { appStore } from "./ember/store";
import { loadConfig } from "./config";
import { applyAppearance } from "./ember/lib/theme";
import { restoreAccount } from "./projects/google";
import { closeProject, loadProjects, startAutosave, syncNow } from "./projects/projects";
import { nav } from "./ember/store";
import { openLink } from "./platform";
import pkg from "../package.json";
import { startLiquidGlass } from "./ember/lib/liquid";

startLiquidGlass();

const config = loadConfig();
appStore.set({
  config,
  version: pkg.version,
  platform: /Mac/.test(navigator.platform) ? "darwin" : /Linux/.test(navigator.platform) ? "linux" : "win32",
});
applyAppearance(config.appearance);

const root = createRoot(document.getElementById("root")!);
root.render(
  <div className="splash">
    <Logo size={44} />
  </div>,
);

boot()
  .then(async () => {
    restoreAccount();
    await loadProjects();
    startAutosave();
    installShortcuts();
    onUiRequest((r) => {
      if (r.kind === "present" || r.kind === "preview") appStore.set({ present: { start: String(r.data?.start) } });
      if (r.kind === "variable.open") appStore.set({ variables: true });
      if (r.kind === "home") void closeProject();
      if (r.kind === "home.templates") void closeProject().then(() => nav({ name: "templates" }));
      if (r.kind === "open.url" && r.data?.url) void openLink(String(r.data.url));
    });
    root.render(<App />);
    if (config.autoUpdate) setTimeout(() => void checkForUpdates(true), 4000);
    setTimeout(() => void syncNow(), 1500);
  })
  .catch((e) => {
    console.error(e);
    root.render(<div className="splash error">Ember Design couldn't start its engine: {String(e)}</div>);
  });
