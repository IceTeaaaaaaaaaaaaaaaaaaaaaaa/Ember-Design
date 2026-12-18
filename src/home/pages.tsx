// Home screen pages: the projects you have here and in Google Drive, templates, trash.
import { useEffect, useMemo, useState } from "react";
import { Cloud, CloudUpload, Copy, Download, ExternalLink, FilePlus2, FolderOpen, LayoutGrid, LayoutTemplate, List, MoreHorizontal, Palette, PenTool, Pencil, RotateCcw, Star, StickyNote, Trash2, Upload, X, HardDrive } from "lucide-react";
import { appStore, ask, openMenu, nav, Route, MenuItem } from "../ember/store";
import { Glide, Logo, Empty } from "../ember/components/bits";
import { setConfig } from "../config";
import { Engine } from "../engine/pkg/ember_wasm.js";
import { isMac } from "../engine/engine";
import * as P from "../projects/projects";
import type { ProjectMeta } from "../projects/projects";
import { googleAvailable, openInDrive, signIn } from "../projects/google";

export function RoutePage({ r }: { r: Route }) {
  switch (r.name) {
    case "home":
      return <HomePage />;
    case "recent":
      return <ListPage title="Recents" lede="Everything you opened, newest first." filter={(p) => !p.trashed && p.opened > 0} sort="opened" />;
    case "starred":
      return <ListPage title="Starred" lede="Projects you starred." filter={(p) => !p.trashed && !!p.starred} empty="Star a project from its ⋯ menu to keep it here." />;
    case "drafts":
      return <ListPage title="All projects" lede="Saved on this computer, and in Google Drive when you're signed in." filter={(p) => !p.trashed} />;
    case "drive":
      return <DrivePage />;
    case "templates":
      return <TemplatesPage />;
    case "trash":
      return <TrashPage />;
  }
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function ago(t: number) {
  if (!t) return "never";
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} ${d === 1 ? "day" : "days"} ago`;
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: d > 300 ? "numeric" : undefined });
}

function useProjects() {
  appStore.use((s) => s.projectsKey);
  return P.projects();
}

function HomePage() {
  const all = useProjects();
  const account = appStore.use((s) => s.account);
  const live = all.filter((p) => !p.trashed);
  const recent = [...live].sort((a, b) => Math.max(b.opened, b.updated) - Math.max(a.opened, a.updated)).slice(0, 8);
  const week = live.filter((p) => Date.now() - p.updated < 7 * 864e5).length;
  const actions: { label: string; icon: React.ReactNode; run: () => void }[] = [
    { label: "New design", icon: <PenTool size={22} />, run: () => void P.createProject() },
    { label: "New board", icon: <StickyNote size={22} />, run: () => void P.createProject({ board: true }) },
    { label: "Import file", icon: <Upload size={22} />, run: () => void P.importFile() },
    { label: "Templates", icon: <LayoutTemplate size={22} />, run: () => nav({ name: "templates" }) },
    { label: "Themes", icon: <Palette size={22} />, run: () => appStore.set({ settings: "appearance" }) },
  ];
  return (
    <div className="page">
      <section className="home-hero">
        <div className="hh-label">
          {greeting()}
          {account.signedIn && account.name ? `, ${account.name.split(" ")[0]}` : ""}
        </div>
        <div className="hh-big">
          {live.length}
          <small> {live.length === 1 ? "project" : "projects"}</small>
        </div>
        <div className="hh-sub">{week > 0 ? `${week} edited this week` : "Start something new"}</div>
        <button className="hh-pill liquid" onClick={() => void (recent[0] ? P.openProject(recent[0].id) : P.createProject())}>
          {recent[0] ? `Continue ${recent[0].name}` : "New design"}
        </button>
        <div className="hh-actions">
          {actions.map((a) => (
            <button key={a.label} className="hh-act" onClick={a.run}>
              <span className="hh-ico liquid">{a.icon}</span>
              <span>{a.label}</span>
            </button>
          ))}
        </div>
      </section>
      {!account.signedIn && googleAvailable && (
        <div className="connect-card">
          <Logo size={26} />
          <div>
            <strong>Connect Google Drive</strong>
            <p>Sign in once to save your projects to Google Drive and open them on your other computers.</p>
          </div>
          <button className="btn primary" onClick={() => void signIn()}>
            Sign in
          </button>
        </div>
      )}
      {recent.length > 0 ? (
        <>
          <div className="shelf-head">
            <h2>Recent</h2>
            <button className="btn ghost sm" onClick={() => nav({ name: "drafts" })}>
              Show all
            </button>
          </div>
          <ProjectGrid items={recent} />
        </>
      ) : (
        <Empty icon={<FilePlus2 size={26} />} title="No projects yet" text="Create a design, start from a template, or import a .fig, .sketch, .svg or .pdf file." action={<button className="btn primary" onClick={() => void P.createProject()}>New design</button>} />
      )}
      <TemplateShelf />
    </div>
  );
}

type SortKey = "recent" | "name" | "created";
function ListPage({ title, lede, filter, sort: fixed, empty }: { title: string; lede: string; filter: (p: ProjectMeta) => boolean; sort?: "opened"; empty?: string }) {
  const all = useProjects();
  const view = appStore.use((s) => s.config?.view ?? "grid");
  const sort = appStore.use((s) => s.config?.sort ?? "recent") as SortKey;
  const items = useMemo(() => {
    const l = all.filter(filter);
    if (fixed === "opened") return l.sort((a, b) => b.opened - a.opened);
    if (sort === "name") return l.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "created") return l.sort((a, b) => b.created - a.created);
    return l.sort((a, b) => b.updated - a.updated);
  }, [all, filter, sort, fixed]);
  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>{title}</h1>
          <p className="lede">{lede}</p>
        </div>
        <div className="head-tools">
          {!fixed && (
            <select className="select-pill" value={sort} onChange={(e) => setConfig({ sort: e.target.value as SortKey })} aria-label="Sort">
              <option value="recent">Last edited</option>
              <option value="created">Date created</option>
              <option value="name">Name</option>
            </select>
          )}
          <ViewToggle view={view} />
          <button className="btn primary sm" onClick={() => void P.createProject()}>
            <FilePlus2 size={14} /> New
          </button>
        </div>
      </header>
      {items.length ? view === "grid" ? <ProjectGrid items={items} /> : <ProjectList items={items} /> : <Empty icon={<FilePlus2 size={26} />} title="Nothing here yet" text={empty ?? "Create a design or import a file."} />}
    </div>
  );
}

function ViewToggle({ view }: { view: "grid" | "list" }) {
  return (
    <div className="seg">
      {(["grid", "list"] as const).map((v) => (
        <button key={v} className={view === v ? "on" : ""} onClick={() => setConfig({ view: v })} aria-label={v === "grid" ? "Grid" : "List"} title={v === "grid" ? "Grid" : "List"}>
          {view === v && <Glide id="viewseg" />}
          {v === "grid" ? <LayoutGrid size={14} /> : <List size={14} />}
        </button>
      ))}
    </div>
  );
}

function DrivePage() {
  const all = useProjects();
  const account = appStore.use((s) => s.account);
  const sync = appStore.use((s) => s.sync);
  const items = all.filter((p) => !p.trashed && p.drive).sort((a, b) => b.updated - a.updated);
  if (!googleAvailable)
    return (
      <div className="page">
        <header className="page-head">
          <h1>Google Drive</h1>
        </header>
        <Empty icon={<Cloud size={26} />} title="Drive works in the desktop app" text="Install Ember Design to save projects to Google Drive." />
      </div>
    );
  if (!account.signedIn)
    return (
      <div className="page">
        <header className="page-head">
          <h1>Google Drive</h1>
          <p className="lede">Keep projects in your Drive, in a folder called “Ember Design”.</p>
        </header>
        <Empty icon={<Cloud size={26} />} title="Connect your Google account" text="Ember Design only sees the files it creates in your Drive, nothing else." action={<button className="btn primary" onClick={() => void signIn()}>Sign in with Google</button>} />
      </div>
    );
  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Google Drive</h1>
          <p className="lede">
            {account.email} · {sync.state === "syncing" ? "syncing…" : sync.state === "error" ? `sync failed: ${sync.error}` : sync.at ? `synced ${ago(sync.at)}` : "not synced yet"}
          </p>
        </div>
        <div className="head-tools">
          <button className="btn ghost sm" onClick={() => void openInDrive()}>
            <ExternalLink size={14} /> Open Drive
          </button>
          <button className="btn primary sm" onClick={() => void P.syncNow()} disabled={sync.state === "syncing"}>
            <CloudUpload size={14} /> Sync now
          </button>
        </div>
      </header>
      {items.length ? <ProjectGrid items={items} /> : <Empty icon={<Cloud size={26} />} title="Nothing in Drive yet" text="Projects upload a few seconds after you save them." />}
    </div>
  );
}

function TrashPage() {
  const all = useProjects();
  const items = all.filter((p) => p.trashed).sort((a, b) => (b.trashed ?? 0) - (a.trashed ?? 0));
  return (
    <div className="page">
      <header className="page-head row">
        <div>
          <h1>Trash</h1>
          <p className="lede">Restore a project, or delete it for good. Drive copies go to Drive's own trash.</p>
        </div>
        {items.length > 0 && (
          <div className="head-tools">
            <button className="btn danger sm" onClick={() => ask("Empty the trash?", "", "", "Delete", () => void P.emptyTrash())}>
              <Trash2 size={14} /> Empty trash
            </button>
          </div>
        )}
      </header>
      {items.length ? <ProjectGrid items={items} trash /> : <Empty icon={<Trash2 size={26} />} title="The trash is empty" />}
    </div>
  );
}

// ------------------------------------------------------------------ project cards

function projectMenu(p: ProjectMeta, trash?: boolean): MenuItem[] {
  if (trash)
    return [
      { label: "Restore", icon: <RotateCcw size={15} />, onClick: () => void P.restoreProject(p.id) },
      { separator: true },
      { label: "Delete forever…", icon: <X size={15} />, danger: true, onClick: () => ask(`Delete ${p.name} for good?`, "", "", "Delete", () => void P.deleteForever(p.id)) },
    ];
  return [
    { label: "Open", icon: <FolderOpen size={15} />, onClick: () => void P.openProject(p.id) },
    { label: "Rename…", icon: <Pencil size={15} />, onClick: () => ask("Rename project", "Name", p.name, "Rename", (v) => void P.renameProject(p.id, v)) },
    { label: "Duplicate", icon: <Copy size={15} />, onClick: () => void P.duplicateProject(p.id) },
    { label: p.starred ? "Unstar" : "Star", icon: <Star size={15} />, onClick: () => void P.starProject(p.id) },
    { label: "Save a copy as .figcraft…", icon: <Download size={15} />, onClick: () => void P.exportProject(p.id) },
    ...(p.drive ? [{ label: "Show in Google Drive", icon: <ExternalLink size={15} />, onClick: () => void openInDrive(`https://drive.google.com/file/d/${p.drive!.id}/view`) }] : []),
    { separator: true },
    { label: "Move to trash", icon: <Trash2 size={15} />, danger: true, onClick: () => void P.trashProject(p.id) },
  ];
}

function useThumb(p: ProjectMeta) {
  const [src, setSrc] = useState<string | undefined>();
  useEffect(() => {
    let alive = true;
    void P.thumbUrl(p.id).then((u) => alive && setSrc(u ?? p.remoteThumb));
    return () => {
      alive = false;
    };
  }, [p.id, p.updated, p.remoteThumb]);
  return src;
}

function SyncBadge({ p }: { p: ProjectMeta }) {
  const s = P.syncState(p);
  const signedIn = appStore.use((st) => st.account.signedIn);
  if (!signedIn && s === "local") return null;
  const map = {
    cloud: [<Cloud key="c" size={12} />, "In Google Drive; downloads when you open it"],
    synced: [<Cloud key="c" size={12} />, "Saved to Google Drive"],
    pending: [<CloudUpload key="c" size={12} />, "Waiting to upload"],
    local: [<HardDrive key="c" size={12} />, "Only on this computer"],
  } as const;
  const [icon, title] = map[s];
  return (
    <span className={`sync-badge ${s}`} title={title}>
      {icon}
    </span>
  );
}

function ProjectCard({ p, trash }: { p: ProjectMeta; trash?: boolean }) {
  const src = useThumb(p);
  const open = () => (trash ? undefined : void P.openProject(p.id));
  return (
    <div className="proj-card" onDoubleClick={open} onContextMenu={(e) => openMenu(e, projectMenu(p, trash))}>
      <button className="proj-thumb" onClick={open} aria-label={`Open ${p.name}`}>
        {src ? <img src={src} alt="" draggable={false} onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} /> : <span className="proj-blank"><Logo size={26} /></span>}
        <SyncBadge p={p} />
        {p.starred && !trash && <Star className="proj-star" size={14} fill="currentColor" />}
      </button>
      <div className="proj-meta">
        <div className="proj-text">
          <b title={p.name}>{p.name}</b>
          <small>{trash ? `Deleted ${ago(p.trashed ?? 0)}` : `Edited ${ago(p.updated)}`}</small>
        </div>
        <button className="icon-btn xs" onClick={(e) => openMenu(e, projectMenu(p, trash))} aria-label="More">
          <MoreHorizontal size={15} />
        </button>
      </div>
    </div>
  );
}

function ProjectGrid({ items, trash }: { items: ProjectMeta[]; trash?: boolean }) {
  return (
    <div className="proj-grid">
      {items.map((p) => (
        <ProjectCard key={p.id} p={p} trash={trash} />
      ))}
    </div>
  );
}

function ProjectRow({ p }: { p: ProjectMeta }) {
  const src = useThumb(p);
  return (
    <button className="proj-row" onClick={() => void P.openProject(p.id)} onContextMenu={(e) => openMenu(e, projectMenu(p))}>
      <span className="pr-thumb">{src ? <img src={src} alt="" /> : <Logo size={16} />}</span>
      <span className="pr-name">
        {p.name}
        {p.starred && <Star size={12} fill="currentColor" className="pr-star" />}
      </span>
      <span className="pr-when">{ago(p.updated)}</span>
      <span className="pr-size">{p.size ? `${Math.max(1, Math.round(p.size / 1024))} KB` : ""}</span>
      <SyncBadge p={p} />
      <span className="icon-btn xs" onClick={(e) => (e.stopPropagation(), openMenu(e, projectMenu(p)))}>
        <MoreHorizontal size={15} />
      </span>
    </button>
  );
}

function ProjectList({ items }: { items: ProjectMeta[] }) {
  return (
    <div className="proj-list">
      <div className="proj-row head">
        <span />
        <span>Name</span>
        <span>Edited</span>
        <span>Size</span>
        <span />
        <span />
      </div>
      {items.map((p) => (
        <ProjectRow key={p.id} p={p} />
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ templates

interface Template {
  id: string;
  name: string;
  description: string;
  kind: string;
}

let templateCache: Template[] | null = null;
const templateThumbs = new Map<string, string>();
let thumbEngine: Engine | null = null;
let thumbQueue = Promise.resolve();

function listTemplates(): Template[] {
  if (templateCache) return templateCache;
  try {
    thumbEngine ??= new Engine(isMac);
    const out = JSON.parse(thumbEngine.exec("template.list", "{}"));
    templateCache = Array.isArray(out) ? out : (out.templates ?? []);
  } catch {
    templateCache = [];
  }
  return templateCache!;
}

/** Renders a template in a second engine, so the open document is untouched. */
function templateThumb(id: string): Promise<string | undefined> {
  if (templateThumbs.has(id)) return Promise.resolve(templateThumbs.get(id));
  const job = thumbQueue.then(async () => {
    await new Promise((r) => setTimeout(r, 30));
    try {
      thumbEngine ??= new Engine(isMac);
      thumbEngine.exec("file.newFromTemplate", JSON.stringify({ template: id }));
      const png = thumbEngine.thumbnail(480, 320);
      if (!png.length) return undefined;
      const url = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
      templateThumbs.set(id, url);
      return url;
    } catch {
      return undefined;
    }
  });
  thumbQueue = job.then(() => undefined);
  return job;
}

function TemplateCard({ t }: { t: Template }) {
  const [src, setSrc] = useState(templateThumbs.get(t.id));
  useEffect(() => {
    let alive = true;
    void templateThumb(t.id).then((u) => alive && setSrc(u));
    return () => {
      alive = false;
    };
  }, [t.id]);
  return (
    <div className="proj-card tpl">
      <button className="proj-thumb" onClick={() => void P.createProject({ template: t.id, name: t.name })} aria-label={`Use ${t.name}`} title={t.description}>
        {src ? <img src={src} alt="" draggable={false} /> : <span className="proj-blank"><LayoutTemplate size={24} /></span>}
        <span className="tpl-kind">{t.kind}</span>
      </button>
      <div className="proj-meta">
        <div className="proj-text">
          <b>{t.name}</b>
          <small title={t.description}>{t.description}</small>
        </div>
      </div>
    </div>
  );
}

function TemplateShelf() {
  const list = listTemplates().slice(0, 4);
  if (!list.length) return null;
  return (
    <>
      <div className="shelf-head">
        <h2>Start from a template</h2>
        <button className="btn ghost sm" onClick={() => nav({ name: "templates" })}>
          Show all
        </button>
      </div>
      <div className="proj-grid">
        {list.map((t) => (
          <TemplateCard key={t.id} t={t} />
        ))}
      </div>
    </>
  );
}

function TemplatesPage() {
  const list = listTemplates();
  const kinds = [...new Set(list.map((t) => t.kind))];
  const [kind, setKind] = useState<string | null>(null);
  return (
    <div className="page">
      <header className="page-head">
        <h1>Templates</h1>
        <p className="lede">Starter files for apps, websites, UI kits and social posts. Each opens as a new project.</p>
      </header>
      <div className="chips">
        <button className={`chip ${kind === null ? "on" : ""}`} onClick={() => setKind(null)}>
          {kind === null && <Glide id="tplchip" />}
          All
        </button>
        {kinds.map((k) => (
          <button key={k} className={`chip ${kind === k ? "on" : ""}`} onClick={() => setKind(k)}>
            {kind === k && <Glide id="tplchip" />}
            {k[0].toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>
      <div className="proj-grid">
        {list
          .filter((t) => !kind || t.kind === kind)
          .map((t) => (
            <TemplateCard key={t.id} t={t} />
          ))}
      </div>
    </div>
  );
}
