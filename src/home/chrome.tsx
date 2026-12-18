// Top strip and sidebar of the home screen, as in Ember Music.
import { ChevronLeft, ChevronRight, Clock3, Cloud, CloudOff, FileStack, House, LayoutTemplate, Moon, PanelLeft, Plus, RefreshCw, Search, Settings as Gear, Star, Sun, Trash2, UserRound } from "lucide-react";
import { appStore, back, forward, nav, Route } from "../ember/store";
import { Glide, Logo } from "../ember/components/bits";
import { isLight } from "../ember/lib/theme";
import { setConfig } from "../config";
import { ui } from "../uiState";
import { createProject, projects, syncNow } from "../projects/projects";
import { signIn } from "../projects/google";

export const modKey = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl");

export function Avatar({ size = 24 }: { size?: number }) {
  const a = appStore.use((s) => s.account);
  if (a.picture) return <img className="avatar-img" src={a.picture} width={size} height={size} alt="" referrerPolicy="no-referrer" />;
  if (a.signedIn) return <span className="avatar-letter" style={{ width: size, height: size }}>{(a.name ?? a.email ?? "?").slice(0, 1).toUpperCase()}</span>;
  return <UserRound size={Math.round(size * 0.72)} strokeWidth={1.75} />;
}

export function TopBar() {
  const canBack = appStore.use((s) => s.at > 0);
  const canFwd = appStore.use((s) => s.at < s.history.length - 1);
  const theme = appStore.use((s) => s.config?.appearance.theme ?? "dark");
  const collapsed = appStore.use((s) => s.config?.sidebarCollapsed ?? false);
  const platform = appStore.use((s) => s.platform);
  const light = isLight(theme);
  const toggleTheme = () => {
    const c = appStore.get().config;
    if (c) setConfig({ appearance: { ...c.appearance, theme: light ? "dark" : "light" } });
  };
  return (
    <div className={`topbar ${platform === "darwin" ? "mac" : ""}`}>
      <div className="tb-left">
        <div className="brand-mark">
          <Logo size={18} />
          <b>Ember Design</b>
        </div>
        <button className="icon-btn" onClick={() => setConfig({ sidebarCollapsed: !collapsed })} aria-label="Toggle sidebar" title="Toggle sidebar">
          <PanelLeft size={17} strokeWidth={1.75} />
        </button>
        <button className="icon-btn" disabled={!canBack} onClick={back} aria-label="Back" title="Back">
          <ChevronLeft size={19} strokeWidth={1.75} />
        </button>
        <button className="icon-btn" disabled={!canFwd} onClick={forward} aria-label="Forward" title="Forward">
          <ChevronRight size={19} strokeWidth={1.75} />
        </button>
      </div>
      <button className="search-pill" onClick={() => ui.set({ palette: true })}>
        <Search size={14} />
        <span>Search projects and commands</span>
        <span className="kbd">{modKey()} K</span>
      </button>
      <div className="tb-right">
        <button className="icon-btn" onClick={() => void createProject()} aria-label="New design" title={`New design (${modKey()} N)`}>
          <Plus size={18} strokeWidth={1.75} />
        </button>
        <button className="icon-btn" onClick={toggleTheme} aria-label="Switch theme" title={light ? "Dark mode" : "Light mode"}>
          {light ? <Moon size={17} strokeWidth={1.75} /> : <Sun size={17} strokeWidth={1.75} />}
        </button>
        <button className="icon-btn" onClick={() => appStore.set({ settings: "appearance" })} aria-label="Settings" title={`Settings (${modKey()} ,)`}>
          <Gear size={17} strokeWidth={1.75} />
        </button>
        <button className="icon-btn avatar-btn" onClick={() => appStore.set({ settings: "account" })} aria-label="Account" title="Google account">
          <Avatar />
        </button>
      </div>
    </div>
  );
}

function NavRow({ icon, label, route, active, count }: { icon: React.ReactNode; label: string; route: Route; active: boolean; count?: number }) {
  return (
    <button className={`nav-row ${active ? "active" : ""}`} onClick={() => nav(route)}>
      {active && <Glide id="nav" />}
      <span className="nav-ic">{icon}</span>
      <span className="nav-label">{label}</span>
      {count !== undefined && count > 0 && <span className="nav-count">{count}</span>}
    </button>
  );
}

export function Sidebar() {
  const r = appStore.use((s) => s.history[s.at]);
  appStore.use((s) => s.projectsKey);
  const signedIn = appStore.use((s) => s.account.signedIn);
  const all = projects();
  const live = all.filter((p) => !p.trashed);
  const is = (n: Route["name"]) => r.name === n;
  return (
    <nav className="sidebar panel">
      <div className="side-scroll">
        <NavRow icon={<House size={16} strokeWidth={1.75} />} label="Home" route={{ name: "home" }} active={is("home")} />
        <NavRow icon={<Clock3 size={16} strokeWidth={1.75} />} label="Recents" route={{ name: "recent" }} active={is("recent")} />
        <NavRow icon={<Star size={16} strokeWidth={1.75} />} label="Starred" route={{ name: "starred" }} active={is("starred")} count={live.filter((p) => p.starred).length} />
        <div className="side-label">Projects</div>
        <NavRow icon={<FileStack size={16} strokeWidth={1.75} />} label="All projects" route={{ name: "drafts" }} active={is("drafts")} count={live.length} />
        <NavRow icon={<Cloud size={16} strokeWidth={1.75} />} label="Google Drive" route={{ name: "drive" }} active={is("drive")} count={signedIn ? live.filter((p) => p.drive).length : undefined} />
        <NavRow icon={<LayoutTemplate size={16} strokeWidth={1.75} />} label="Templates" route={{ name: "templates" }} active={is("templates")} />
        <NavRow icon={<Trash2 size={16} strokeWidth={1.75} />} label="Trash" route={{ name: "trash" }} active={is("trash")} count={all.length - live.length} />
      </div>
      <SidebarFoot />
    </nav>
  );
}

function SidebarFoot() {
  const a = appStore.use((s) => s.account);
  const sync = appStore.use((s) => s.sync);
  if (!a.signedIn)
    return (
      <div className="sidebar-foot">
        <button className="btn connect-google" onClick={() => void signIn()}>
          <Cloud size={15} /> Connect Google Drive
        </button>
      </div>
    );
  const label = sync.state === "syncing" ? "Syncing…" : sync.state === "error" ? "Sync failed" : sync.state === "offline" ? "Offline" : "Synced with Drive";
  return (
    <div className="sidebar-foot">
      <button className="account-chip" onClick={() => appStore.set({ settings: "account" })} title={a.email}>
        <Avatar size={22} />
        <span className="ac-text">
          <b>{a.name ?? a.email}</b>
          <small className={sync.state === "error" ? "bad" : ""}>{label}</small>
        </span>
      </button>
      <button className="icon-btn" onClick={() => void syncNow()} aria-label="Sync now" title={sync.error ?? "Sync now"}>
        {sync.state === "offline" ? <CloudOff size={15} /> : <RefreshCw size={15} className={sync.state === "syncing" ? "spin" : ""} />}
      </button>
    </div>
  );
}
