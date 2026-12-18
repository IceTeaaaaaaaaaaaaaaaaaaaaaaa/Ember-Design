import { useEffect, useRef } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { appStore } from "./ember/store";
import { applyAppearance } from "./ember/lib/theme";
import { resolveScene } from "./ember/lib/scenes";
import { PanelRain } from "./ember/components/raindrops";
import { Backdrop, ContextMenu, Dialog, Toasts } from "./ember/components/bits";
import { Sidebar, TopBar } from "./home/chrome";
import { RoutePage } from "./home/pages";
import { Settings } from "./home/settings";
import { Editor } from "./components/Editor";
import { Palette } from "./components/Palette";
import { Presenter } from "./components/Presenter";
import { VariablesWindow } from "./components/Variables";
import { useUi } from "./uiState";

// Light on the glass follows the pointer, as in the other Ember apps.
function useSheen() {
  useEffect(() => {
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        for (const el of document.querySelectorAll<HTMLElement>(".panel, .glass, .settings-win, .palette")) {
          const r = el.getBoundingClientRect();
          el.style.setProperty("--mx", `${e.clientX - r.left}px`);
          el.style.setProperty("--my", `${e.clientY - r.top}px`);
        }
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => (cancelAnimationFrame(raf), window.removeEventListener("pointermove", onMove));
  }, []);
}

function useAppearance() {
  const cfg = appStore.use((s) => s.config);
  useEffect(() => {
    if (!cfg) return;
    applyAppearance(cfg.appearance);
    if (cfg.appearance.theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const f = () => applyAppearance(cfg.appearance);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [cfg]);
}

function Main() {
  const r = appStore.use((s) => s.history[s.at]);
  const at = appStore.use((s) => s.at);
  const scroller = useRef<HTMLDivElement>(null);
  const scrolls = useRef(new Map<number, number>());
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = scrolls.current.get(at) ?? 0;
    const save = () => scrolls.current.set(at, el.scrollTop);
    el.addEventListener("scroll", save, { passive: true });
    return () => el.removeEventListener("scroll", save);
  }, [at]);
  return (
    <main className="content panel">
      <div className="content-scroll" ref={scroller}>
        <motion.div className="route" key={at + JSON.stringify(r)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}>
          <RoutePage r={r} />
        </motion.div>
      </div>
    </main>
  );
}

function Home() {
  const collapsed = appStore.use((s) => s.config?.sidebarCollapsed ?? false);
  const rain = appStore.use((s) => resolveScene(s.config?.appearance.scene ?? "auto") === "rain");
  return (
    <div className={`shell home-shell ${collapsed ? "collapsed" : ""}`}>
      <TopBar />
      <div className="workspace">
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div className="sidebar-shell" initial={{ width: 0, marginRight: -10, opacity: 0 }} animate={{ width: 248, marginRight: 0, opacity: 1 }} exit={{ width: 0, marginRight: -10, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 40 }}>
              <Sidebar />
            </motion.div>
          )}
        </AnimatePresence>
        <Main />
      </div>
      {rain && <PanelRain />}
    </div>
  );
}

export function App() {
  useSheen();
  useAppearance();
  const editing = appStore.use((s) => s.editing);
  const palette = useUi().palette;
  const platform = appStore.use((s) => s.platform);
  useEffect(() => {
    document.documentElement.classList.add(`platform-${platform}`, "design");
  }, [platform]);
  return (
    <MotionConfig reducedMotion="user">
      <Backdrop />
      {editing ? <Editor key={editing} /> : <Home />}
      <AnimatePresence>{palette && <Palette />}</AnimatePresence>
      <Settings />
      <VariablesWindow />
      <Presenter />
      <Dialog />
      <ContextMenu />
      <Toasts />
    </MotionConfig>
  );
}
