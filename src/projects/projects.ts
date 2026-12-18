// Projects: create, open, autosave, rename, trash, and keep them in step with Google Drive.
import { appStore, toast } from "../ember/store";
import { cfg } from "../config";
import { bump, eng, exec, getState, subscribe } from "../engine/engine";
import { pickFile, saveFile } from "../platform";
import * as db from "./db";
import type { ProjectMeta } from "./db";
import * as g from "./google";

export type { ProjectMeta };

let list: ProjectMeta[] = [];
const changed = () => appStore.set((s) => ({ projectsKey: s.projectsKey + 1 }));

export const projects = () => list;

export async function loadProjects() {
  list = await db.listMeta();
  changed();
}

async function put(m: ProjectMeta) {
  await db.putMeta(m);
  const i = list.findIndex((x) => x.id === m.id);
  if (i >= 0) list[i] = m;
  else list.push(m);
  changed();
}

const thumbUrls = new Map<string, string>();
/** A blob URL for a project's thumbnail (cached until it changes). */
export async function thumbUrl(id: string): Promise<string | undefined> {
  if (thumbUrls.has(id)) return thumbUrls.get(id);
  const b = await db.getThumb(id);
  if (!b) return undefined;
  const u = URL.createObjectURL(b);
  thumbUrls.set(id, u);
  return u;
}

function setThumb(id: string, png: Uint8Array) {
  if (!png.length) return;
  const old = thumbUrls.get(id);
  if (old) URL.revokeObjectURL(old);
  thumbUrls.delete(id);
  void db.putThumb(id, new Blob([png as BlobPart], { type: "image/png" }));
}

const current = () => appStore.get().editing;

/** Writes the open document to its project now. */
export async function saveCurrent(): Promise<void> {
  const id = current();
  if (!id) return;
  const m = list.find((x) => x.id === id);
  if (!m) return;
  const bytes = eng().save();
  const name = getState().file || m.name;
  const png = eng().thumbnail(480, 320);
  await db.putFile(id, bytes);
  setThumb(id, png);
  eng().mark_saved(null);
  bump();
  await put({ ...m, name, updated: Date.now(), size: bytes.length, cloudOnly: false });
  scheduleSync();
}

// Autosave: a moment after the last edit.
let saveTimer = 0;
let lastRevision = -1;
export function startAutosave() {
  subscribe(() => {
    const st = getState();
    if (!current() || !st.dirty || st.revision === lastRevision) return;
    lastRevision = st.revision;
    if (!cfg().autosave) return;
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => void saveCurrent().catch((e) => toast(`Couldn't save: ${e}`, "error")), 1200);
  });
  window.addEventListener("beforeunload", () => {
    if (current() && getState().dirty) void saveCurrent();
  });
}

function fresh(name: string): ProjectMeta {
  const now = Date.now();
  return { id: db.newId(), name, created: now, updated: now, opened: now, size: 0 };
}

function uniqueName(base: string) {
  const names = new Set(list.filter((p) => !p.trashed).map((p) => p.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`;
}

/** Leaves the editor for the home screen, saving first. */
export async function closeProject() {
  if (current() && getState().dirty) await saveCurrent().catch(() => {});
  appStore.set({ editing: null });
  void syncNow();
}

async function startEditing(m: ProjectMeta) {
  await put({ ...m, opened: Date.now() });
  lastRevision = getState().revision;
  appStore.set({ editing: m.id, palette: false, settings: false });
  bump();
}

export async function createProject(opts: { name?: string; board?: boolean; template?: string } = {}) {
  if (current() && getState().dirty) await saveCurrent().catch(() => {});
  const name = uniqueName(opts.name ?? (opts.board ? "Untitled board" : "Untitled"));
  if (opts.template) exec("file.newFromTemplate", { template: opts.template, name });
  else exec(opts.board ? "file.newBoard" : "file.new", { name });
  exec("file.rename", { name });
  const m = fresh(name);
  await put(m);
  await startEditing(m);
  await saveCurrent();
  exec("view.zoomFit");
}

export async function openProject(id: string) {
  if (current() === id) return;
  if (current() && getState().dirty) await saveCurrent().catch(() => {});
  let m = list.find((x) => x.id === id);
  if (!m) return;
  let bytes = await db.getFile(id);
  const remoteNewer = m.drive && m.drive.remote && m.drive.remote > m.drive.modified;
  if ((!bytes || m.cloudOnly || remoteNewer) && m.drive && appStore.get().account.signedIn) {
    try {
      toast(`Downloading ${m.name}…`, "info");
      bytes = await g.downloadProject(m.drive.id);
      await db.putFile(id, bytes);
      m = { ...m, cloudOnly: false, size: bytes.length, drive: { ...m.drive, modified: m.drive.remote ?? m.drive.modified, synced: m.updated } };
    } catch (e) {
      if (!bytes) return toast(`Couldn't download ${m.name}: ${e}`, "error");
      toast("Opened the copy on this computer; Drive was out of reach", "info");
    }
  }
  if (!bytes) return toast(`${m.name} has no saved file`, "error");
  try {
    eng().open(`${m.name}.figcraft`, bytes);
    exec("file.rename", { name: m.name });
    eng().mark_saved(null);
  } catch (e) {
    return toast(`Couldn't open ${m.name}: ${e}`, "error");
  }
  await startEditing(m);
  exec("view.zoomFit");
}

/** Opens a file from disk (any format the engine reads) as a new project. */
export async function importFile() {
  const f = await pickFile("open");
  if (!f) return;
  if (current() && getState().dirty) await saveCurrent().catch(() => {});
  try {
    eng().open(f.name, f.bytes);
  } catch (e) {
    return toast(`Couldn't open ${f.name}: ${e}`, "error");
  }
  const name = uniqueName(f.name.replace(/\.[^.]+$/, "") || "Imported");
  exec("file.rename", { name });
  const m = fresh(name);
  await put(m);
  await startEditing(m);
  await saveCurrent();
  exec("view.zoomFit");
  toast(`Imported ${f.name}`);
}

export async function renameProject(id: string, name: string) {
  const m = list.find((x) => x.id === id);
  name = name.trim();
  if (!m || !name || name === m.name) return;
  if (current() === id) exec("file.rename", { name });
  await put({ ...m, name, updated: Date.now() });
  if (m.drive && appStore.get().account.signedIn) void g.renameDrive(m.drive.id, name).catch(() => {});
}

export async function duplicateProject(id: string) {
  const m = list.find((x) => x.id === id);
  const bytes = await db.getFile(id);
  if (!m || !bytes) return toast("Open it once before duplicating", "info");
  const copy = { ...fresh(uniqueName(`${m.name} copy`)), size: bytes.length };
  await db.putFile(copy.id, bytes);
  const t = await db.getThumb(id);
  if (t) await db.putThumb(copy.id, t);
  await put(copy);
  scheduleSync();
  toast(`Duplicated ${m.name}`);
}

export async function starProject(id: string) {
  const m = list.find((x) => x.id === id);
  if (m) await put({ ...m, starred: !m.starred });
}

export async function trashProject(id: string) {
  const m = list.find((x) => x.id === id);
  if (!m) return;
  if (current() === id) appStore.set({ editing: null });
  await put({ ...m, trashed: Date.now() });
  toast(`Moved ${m.name} to the trash`, "ok", { label: "Undo", run: () => void restoreProject(id) });
}

export async function restoreProject(id: string) {
  const m = list.find((x) => x.id === id);
  if (m) await put({ ...m, trashed: undefined });
}

/** Deletes for good on this computer; the Drive copy goes to Drive's trash. */
export async function deleteForever(id: string) {
  const m = list.find((x) => x.id === id);
  if (!m) return;
  if (m.drive && appStore.get().account.signedIn) await g.trashDrive(m.drive.id).catch(() => {});
  await db.removeProject(id);
  list = list.filter((x) => x.id !== id);
  changed();
}

export async function emptyTrash() {
  for (const m of list.filter((x) => x.trashed)) await deleteForever(m.id);
  toast("Trash emptied");
}

/** Saves a project as a .figcraft file wherever the user picks. */
export async function exportProject(id: string) {
  if (current() === id) await saveCurrent();
  const m = list.find((x) => x.id === id);
  const bytes = await db.getFile(id);
  if (!m || !bytes) return toast("Nothing saved yet", "info");
  const path = await saveFile(bytes, `${m.name}.figcraft`);
  if (path) toast(`Saved ${m.name}.figcraft`);
}

// ------------------------------------------------------------------ Google Drive sync

let syncTimer = 0;
let syncing: Promise<void> | null = null;

export function scheduleSync(delay = 4000) {
  clearTimeout(syncTimer);
  syncTimer = window.setTimeout(() => void syncNow(), delay);
}

const syncOn = () => appStore.get().account.signedIn && cfg().driveSync && g.googleAvailable;

/** Uploads what changed here and lists what is new in Drive. */
export function syncNow(): Promise<void> {
  if (!syncOn()) return Promise.resolve();
  if (syncing) return syncing;
  syncing = (async () => {
    appStore.set({ sync: { state: "syncing" } });
    try {
      const remote = await g.listDrive();
      const byDrive = new Map(remote.map((f) => [f.id, f]));
      // Drive files we don't have yet, or newer than ours.
      for (const f of remote) {
        const pid = f.appProperties?.project;
        const m = list.find((x) => x.drive?.id === f.id) ?? (pid ? list.find((x) => x.id === pid) : undefined);
        if (!m) {
          const now = Date.parse(f.modifiedTime) || Date.now();
          await put({
            id: pid && !list.some((x) => x.id === pid) ? pid : db.newId(),
            name: f.name.replace(/\.figcraft$/i, ""),
            created: now,
            updated: now,
            opened: 0,
            size: Number(f.size ?? 0),
            cloudOnly: true,
            remoteThumb: f.thumbnailLink,
            drive: { id: f.id, modified: f.modifiedTime, synced: now, remote: f.modifiedTime },
          });
        } else if (!m.drive || m.drive.remote !== f.modifiedTime || m.remoteThumb !== f.thumbnailLink) {
          await put({ ...m, remoteThumb: f.thumbnailLink, drive: { id: f.id, modified: m.drive?.modified ?? f.modifiedTime, synced: m.drive?.synced ?? 0, remote: f.modifiedTime } });
        }
      }
      // Ours that Drive lost (deleted there): keep them local only.
      for (const m of list) if (m.drive && !byDrive.has(m.drive.id) && !m.cloudOnly) await put({ ...m, drive: undefined });
      for (const m of list) if (m.cloudOnly && m.drive && !byDrive.has(m.drive.id)) await db.removeProject(m.id).then(() => (list = list.filter((x) => x.id !== m.id)));
      // Upload what changed here.
      for (const m of list) {
        if (m.trashed || m.cloudOnly) continue;
        if (m.drive && m.drive.synced >= m.updated) continue;
        if (m.drive?.remote && m.drive.remote > m.drive.modified && m.updated > m.drive.synced) {
          // Changed in both places: keep both, as Drive's version stays where it is.
          toast(`${m.name} changed on another computer too; uploading this one as a copy`, "info");
          await put({ ...m, drive: undefined, name: uniqueName(`${m.name} (this computer)`) });
          continue;
        }
        const bytes = await db.getFile(m.id);
        if (!bytes) continue;
        const thumb = await db.getThumb(m.id);
        const f = await g.uploadProject({ id: m.id, name: m.name, driveId: m.drive?.id }, bytes, thumb ? new Uint8Array(await thumb.arrayBuffer()) : undefined);
        const latest = list.find((x) => x.id === m.id) ?? m;
        await put({ ...latest, drive: { id: f.id, modified: f.modifiedTime, remote: f.modifiedTime, synced: m.updated } });
      }
      appStore.set({ sync: { state: "idle", at: Date.now() } });
    } catch (e) {
      const msg = String(e instanceof Error ? e.message : e);
      appStore.set({ sync: { state: msg.startsWith("offline") ? "offline" : "error", error: msg } });
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/** Sync state of one project, for its badge. */
export function syncState(m: ProjectMeta): "cloud" | "synced" | "pending" | "local" {
  if (m.cloudOnly) return "cloud";
  if (!m.drive) return "local";
  return m.drive.synced >= m.updated ? "synced" : "pending";
}
