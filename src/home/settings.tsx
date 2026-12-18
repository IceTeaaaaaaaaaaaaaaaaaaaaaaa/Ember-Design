// Settings window, as in Ember Music: account, general, appearance, shortcuts, updates.
import { useEffect, useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleUserRound, Download, Keyboard, Monitor, Moon, Palette, Plus, SlidersHorizontal, Sun, X, Cloud, ExternalLink } from "lucide-react";
import { appStore, toast } from "../ember/store";
import { ACCENTS, accentColor, isLight } from "../ember/lib/theme";
import { Glide, Switch, spring, Logo, GLOW_LEVELS, SceneCanvas } from "../ember/components/bits";
import { SCENES, seasonFor } from "../ember/lib/scenes";
import { Config, setConfig } from "../config";
import { googleAvailable, hasBuiltInClient, openInDrive, signIn, signOut } from "../projects/google";
import { syncNow } from "../projects/projects";
import { checkForUpdates, installUpdate } from "../updater";
import { Avatar, modKey } from "./chrome";
import { ago } from "./pages";

const TABS = [
  { id: "account", label: "Account", icon: <CircleUserRound size={20} strokeWidth={1.6} /> },
  { id: "general", label: "General", icon: <SlidersHorizontal size={20} strokeWidth={1.6} /> },
  { id: "appearance", label: "Appearance", icon: <Palette size={20} strokeWidth={1.6} /> },
  { id: "shortcuts", label: "Shortcuts", icon: <Keyboard size={20} strokeWidth={1.6} /> },
  { id: "updates", label: "Updates", icon: <Download size={20} strokeWidth={1.6} /> },
];

function Row({ title, text, children }: { title: string; text?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-text">
        <div className="set-title">{title}</div>
        {text && <div className="set-sub">{text}</div>}
      </div>
      <div className="set-ctl">{children}</div>
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  const gid = useId();
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.id} className={value === o.id ? "on" : ""} onClick={() => onChange(o.id)}>
          {value === o.id && <Glide id={"seg" + gid} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Settings() {
  const tab = appStore.use((s) => s.settings);
  return <AnimatePresence>{tab && <SettingsBody tab={tab} />}</AnimatePresence>;
}

function SettingsBody({ tab }: { tab: string }) {
  const cfg = appStore.use((s) => s.config);
  const close = () => appStore.set({ settings: false });
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  if (!cfg) return null;
  return (
    <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={close}>
      <motion.div className="settings-win" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={spring} onMouseDown={(e) => e.stopPropagation()}>
        <div className="settings-head">
          <button className="icon-btn settings-close" onClick={close} aria-label="Close settings" title="Close (Esc)">
            <X size={16} />
          </button>
          <h3>{TABS.find((t) => t.id === tab)?.label ?? "Settings"}</h3>
          <div className="settings-tabs">
            {TABS.map((t) => (
              <button key={t.id} className={`settings-tab ${tab === t.id ? "on" : ""}`} onClick={() => appStore.set({ settings: t.id })}>
                {tab === t.id && <Glide id="set-tab" />}
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>
        <section className="sheet-body">
          {tab === "account" && <AccountTab cfg={cfg} />}
          {tab === "general" && <GeneralTab cfg={cfg} />}
          {tab === "appearance" && <AppearanceTab cfg={cfg} />}
          {tab === "shortcuts" && <ShortcutsTab />}
          {tab === "updates" && <UpdatesTab cfg={cfg} />}
        </section>
      </motion.div>
    </motion.div>
  );
}

function AccountTab({ cfg }: { cfg: Config }) {
  const a = appStore.use((s) => s.account);
  const sync = appStore.use((s) => s.sync);
  const [builtIn, setBuiltIn] = useState<boolean | null>(null);
  const [id, setId] = useState(cfg.google.clientId);
  const [secret, setSecret] = useState(cfg.google.clientSecret);
  const [own, setOwn] = useState(!!cfg.google.clientId);
  useEffect(() => void hasBuiltInClient().then(setBuiltIn), []);
  const needsClient = builtIn === false && !cfg.google.clientId;
  if (!googleAvailable)
    return (
      <div className="set-card">
        <h5>Google Drive</h5>
        <p>Signing in with Google and saving projects to Drive work in the desktop app. In the browser, projects stay in this browser.</p>
      </div>
    );
  return (
    <>
      <div className="set-card">
        {a.signedIn ? (
          <div className="account-row">
            <Avatar size={44} />
            <div className="grow">
              <strong>{a.name ?? "Google account"}</strong>
              <span className="muted small">{a.email}</span>
            </div>
            <button className="btn ghost sm" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        ) : (
          <div className="account-row">
            <span className="account-cloud">
              <Cloud size={22} />
            </span>
            <div className="grow">
              <strong>Connect Google Drive</strong>
              <span className="muted small">Save projects to a “Ember Design” folder in your Drive and open them anywhere. Ember Design only sees the files it creates.</span>
            </div>
            <button className="btn primary sm" disabled={needsClient} onClick={() => void signIn()}>
              Sign in with Google
            </button>
          </div>
        )}
      </div>
      {a.signedIn && (
        <div className="set-card">
          <Row title="Sync projects to Drive" text="Upload a project a few seconds after it saves, and show the projects you made on other computers.">
            <Switch on={cfg.driveSync} onChange={(v) => (setConfig({ driveSync: v }), v && void syncNow())} />
          </Row>
          <Row title="Last sync" text={sync.state === "error" ? sync.error : sync.state === "syncing" ? "Syncing now…" : sync.at ? ago(sync.at) : "Not yet"}>
            <div className="inline-form">
              <button className="btn ghost sm" onClick={() => void openInDrive()}>
                <ExternalLink size={13} /> Drive
              </button>
              <button className="btn ghost sm" onClick={() => void syncNow()} disabled={sync.state === "syncing"}>
                Sync now
              </button>
            </div>
          </Row>
        </div>
      )}
      <div className="set-card">
        <Row
          title="Use your own Google client"
          text={
            needsClient ? (
              <>This build has no Google client. Create an OAuth client of type “Desktop app” in Google Cloud Console (APIs &amp; Services › Credentials), enable the Google Drive API, and paste its ID and secret here.</>
            ) : (
              "For developers: sign in through an OAuth client from your own Google Cloud project."
            )
          }
        >
          <Switch on={own || needsClient} onChange={(v) => (setOwn(v), !v && setConfig({ google: { clientId: "", clientSecret: "" } }))} />
        </Row>
        {(own || needsClient) && (
          <div className="set-indent client-form">
            <input className="input mono" placeholder="Client ID (….apps.googleusercontent.com)" value={id} onChange={(e) => setId(e.target.value)} spellCheck={false} />
            <input className="input mono" placeholder="Client secret" value={secret} onChange={(e) => setSecret(e.target.value)} spellCheck={false} />
            <button
              className="btn primary sm"
              disabled={!id.trim()}
              onClick={() => {
                setConfig({ google: { clientId: id.trim(), clientSecret: secret.trim() } });
                toast("Saved. Now sign in with Google.");
              }}
            >
              Save client
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function GeneralTab({ cfg }: { cfg: Config }) {
  return (
    <div className="set-card">
      <Row title="Save automatically" text="Save the open project a moment after each change. Off: save with Ctrl S.">
        <Switch on={cfg.autosave} onChange={(v) => setConfig({ autosave: v })} />
      </Row>
      <Row title="Big nudge" text="How far Shift + arrow keys move a layer.">
        <Seg value={String(cfg.bigNudge)} options={["5", "8", "10", "16"].map((n) => ({ id: n, label: `${n} px` }))} onChange={(v) => setConfig({ bigNudge: Number(v) })} />
      </Row>
      <Row title="Projects view" text="How All projects, Starred and Google Drive list your files.">
        <Seg value={cfg.view} options={[{ id: "grid", label: "Grid" }, { id: "list", label: "List" }]} onChange={(v) => setConfig({ view: v })} />
      </Row>
    </div>
  );
}

function AppearanceTab({ cfg }: { cfg: Config }) {
  const a = cfg.appearance;
  const light = isLight(a.theme);
  const custom = a.accent.startsWith("#");
  const themes: ["dark" | "light" | "system", string, React.ReactNode][] = [
    ["dark", "Dark", <Moon key="m" size={14} />],
    ["light", "Light", <Sun key="s" size={14} />],
    ["system", "Auto", <Monitor key="a" size={14} />],
  ];
  const set = (patch: Partial<Config["appearance"]>) => setConfig({ appearance: { ...a, ...patch } });
  return (
    <>
      <div className="set-card">
        <h5>Theme</h5>
        <div className="theme-cards">
          {themes.map(([id, label, icon]) => (
            <button key={id} className={`theme-card ${a.theme === id ? "on" : ""}`} onClick={() => set({ theme: id })}>
              <span className={`theme-preview ${id}`}>
                <i />
                <i />
                <b style={{ background: accentColor(a.accent, id === "light") }} />
              </span>
              <span className="theme-label">
                {icon}
                {label}
              </span>
            </button>
          ))}
        </div>
        <p style={{ margin: "10px 0 0" }}>Auto follows your system's light or dark setting. The canvas keeps the file's own page color.</p>
      </div>
      <div className="set-card">
        <h5>Accent color</h5>
        <div className="swatches">
          {ACCENTS.map((c) => (
            <button key={c.id} className={`swatch ${a.accent === c.id ? "on" : ""}`} style={{ background: light ? c.light : c.dark }} title={c.name} aria-label={c.name} onClick={() => set({ accent: c.id })} />
          ))}
          <label className={`swatch custom ${custom ? "on" : ""}`} title="Custom color" style={custom ? { background: a.accent } : undefined}>
            {!custom && <Plus size={14} />}
            <input type="color" value={custom ? a.accent : accentColor(a.accent, light)} onChange={(e) => set({ accent: e.target.value })} />
          </label>
        </div>
        <p style={{ margin: "10px 0 0" }}>Used for buttons, the active tool, highlights and the background glow.</p>
      </div>
      <ScenePicker cfg={cfg} />
      <div className="set-card">
        <Row title="Colors follow the theme" text="Themes like Winter or Synthwave recolor buttons, highlights and the glass. Turn off to keep your accent color.">
          <Switch on={a.themeColors !== false} onChange={(v) => set({ themeColors: v })} />
        </Row>
        <Row title="Glow strength" text="How bright the colored light behind the glass is.">
          <Seg value={a.glow ?? "normal"} options={GLOW_LEVELS.map((g) => ({ id: g.id, label: g.label }))} onChange={(v) => set({ glow: v })} />
        </Row>
      </div>
    </>
  );
}

function ScenePicker({ cfg }: { cfg: Config }) {
  const a = cfg.appearance;
  const cur = a.scene ?? "auto";
  const now = seasonFor();
  const [hover, setHover] = useState<string | null>(null);
  const info = SCENES.find((s) => s.id === (hover ?? cur)) ?? SCENES[0];
  return (
    <div className="set-card">
      <h5>Background</h5>
      <div className="scene-grid">
        {SCENES.map((s) => {
          const shown = s.id === "auto" ? now : s.id;
          const g = SCENES.find((x) => x.id === shown)?.glow;
          return (
            <button key={s.id} className={`scene-tile ${cur === s.id ? "on" : ""}`} onClick={() => setConfig({ appearance: { ...a, scene: s.id } })} aria-pressed={cur === s.id} onPointerEnter={() => setHover(s.id)} onPointerLeave={() => setHover(null)}>
              <span className="scene-prev" style={(g ? { "--g1": g[0], "--g2": g[1] } : {}) as React.CSSProperties}>
                {shown !== "glow" && <SceneCanvas id={shown} className="scene-mini" page={s.id} zoom={0.3} maxFps={30} live={hover === s.id || cur === s.id} />}
              </span>
              <span className="scene-name">
                {s.name}
                {s.id === "auto" && <em>{SCENES.find((x) => x.id === now)?.name}</em>}
              </span>
            </button>
          );
        })}
      </div>
      <p style={{ margin: "10px 0 0" }}>{info.text} It shows behind the home screen and the editor's glass.</p>
    </div>
  );
}

function ShortcutsTab() {
  const m = modKey();
  const rows: [string, string][] = [
    [`${m} K`, "Search commands, menus and projects"],
    [`${m} N`, "New design"],
    [`${m} O`, "Import a file"],
    [`${m} S`, "Save now"],
    [`${m} Shift E`, "Export"],
    [`${m} \\`, "Show or hide the UI"],
    [`${m} ,`, "Settings"],
    ["V  K  F  R  O  L  P  T  C", "Move, scale, frame, rectangle, ellipse, line, pen, text, comment"],
    ["Shift A", "Auto layout"],
    [`${m} G  /  ${m} Shift G`, "Group / ungroup"],
    [`${m} Alt K`, "Create component"],
    ["Shift 1  /  Shift 2", "Zoom to fit / to selection"],
    ["Space + drag", "Pan the canvas"],
    ["Alt ←  /  Alt →", "Back / forward on the home screen"],
    ["Esc", "Leave the current tool, or close"],
  ];
  return (
    <div className="set-card keys">
      {rows.map(([k, what]) => (
        <div className="key-row" key={k}>
          <span>{what}</span>
          <kbd>{k}</kbd>
        </div>
      ))}
      <p style={{ margin: "10px 0 0" }}>Every one of Figma's shortcuts works on the canvas. {m} K finds the rest.</p>
    </div>
  );
}

function UpdatesTab({ cfg }: { cfg: Config }) {
  const u = appStore.use((s) => s.update);
  const version = appStore.use((s) => s.version);
  const label: Record<string, string> = {
    idle: "",
    checking: "Checking for updates…",
    none: "You're on the latest version.",
    unsupported: "Updates come with the desktop app.",
    available: `Version ${u.version} is available.`,
    downloading: `Downloading ${u.version}… ${u.percent ?? 0}%`,
    ready: `Version ${u.version} is ready. Restart to update.`,
    error: `Couldn't check: ${u.error}`,
  };
  return (
    <>
      <div className="about">
        <Logo size={40} />
        <div>
          <strong>Ember Design</strong>
          <span className="mono faint">v{version}</span>
        </div>
      </div>
      <Row title="Check for updates on start" text="Ember Design looks for new versions on GitHub when it opens, and installs one only when you say so.">
        <Switch on={cfg.autoUpdate} onChange={(v) => setConfig({ autoUpdate: v })} />
      </Row>
      <div className="update-line">
        <span>{label[u.state] ?? ""}</span>
        {u.state === "available" || u.state === "ready" ? (
          <button className="btn primary sm" onClick={() => void installUpdate()}>
            Update and restart
          </button>
        ) : (
          <button className="btn ghost sm" onClick={() => void checkForUpdates(false)} disabled={u.state === "checking" || u.state === "downloading"}>
            Check now
          </button>
        )}
      </div>
      <p className="set-note">Built on FigCraft's open engine (MIT / Apache 2.0).</p>
    </>
  );
}
