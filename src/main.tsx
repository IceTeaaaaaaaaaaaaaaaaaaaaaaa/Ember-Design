import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./styles/app.css";
import { App } from "./App";
import { boot } from "./engine/engine";
import { installShortcuts } from "./shortcuts";
import { Logo } from "./components/Logo";
import { checkForUpdates } from "./updater";

const root = createRoot(document.getElementById("root")!);
root.render(
  <div className="splash">
    <Logo size={44} />
  </div>,
);

boot()
  .then(() => {
    installShortcuts();
    root.render(<App />);
    setTimeout(() => void checkForUpdates(true), 4000);
  })
  .catch((e) => {
    console.error(e);
    root.render(<div className="splash error">Ember Design couldn't start its engine: {String(e)}</div>);
  });
