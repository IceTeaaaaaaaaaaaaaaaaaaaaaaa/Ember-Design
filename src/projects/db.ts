// Saved projects: metadata, file bytes and thumbnails in IndexedDB. The desktop app's webview
// keeps the database in the app's data folder, so projects survive restarts and updates.

export interface DriveLink {
  /** Google Drive file id. */
  id: string;
  /** Drive's modifiedTime when we last uploaded or downloaded it. */
  modified: string;
  /** Our `updated` at that moment: a later local edit means there is something to upload. */
  synced: number;
  /** Drive's modifiedTime at the last listing: newer than `modified` means it changed there. */
  remote?: string;
}

export interface ProjectMeta {
  id: string;
  name: string;
  created: number;
  updated: number;
  opened: number;
  size: number;
  starred?: boolean;
  /** When it went to the trash. */
  trashed?: number;
  drive?: DriveLink;
  /** Only in Drive so far: the bytes download when it opens. */
  cloudOnly?: boolean;
  /** Drive's thumbnail for a cloud-only file. */
  remoteThumb?: string;
}

const DB = "ember-design";
let opening: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!opening)
    opening = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore("meta", { keyPath: "id" });
        d.createObjectStore("files");
        d.createObjectStore("thumbs");
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  return opening;
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function store(name: string, mode: IDBTransactionMode = "readonly") {
  return (await db()).transaction(name, mode).objectStore(name);
}

export async function listMeta(): Promise<ProjectMeta[]> {
  return req((await store("meta")).getAll() as IDBRequest<ProjectMeta[]>);
}

export async function getMeta(id: string): Promise<ProjectMeta | undefined> {
  return req((await store("meta")).get(id) as IDBRequest<ProjectMeta | undefined>);
}

export async function putMeta(m: ProjectMeta): Promise<void> {
  await req((await store("meta", "readwrite")).put(m));
}

export async function patchMeta(id: string, patch: Partial<ProjectMeta>): Promise<ProjectMeta | undefined> {
  const m = await getMeta(id);
  if (!m) return undefined;
  const next = { ...m, ...patch };
  await putMeta(next);
  return next;
}

export async function getFile(id: string): Promise<Uint8Array | undefined> {
  return req((await store("files")).get(id) as IDBRequest<Uint8Array | undefined>);
}

export async function putFile(id: string, bytes: Uint8Array): Promise<void> {
  await req((await store("files", "readwrite")).put(bytes, id));
}

export async function getThumb(id: string): Promise<Blob | undefined> {
  return req((await store("thumbs")).get(id) as IDBRequest<Blob | undefined>);
}

export async function putThumb(id: string, png: Blob): Promise<void> {
  await req((await store("thumbs", "readwrite")).put(png, id));
}

export async function removeProject(id: string): Promise<void> {
  const d = await db();
  const t = d.transaction(["meta", "files", "thumbs"], "readwrite");
  t.objectStore("meta").delete(id);
  t.objectStore("files").delete(id);
  t.objectStore("thumbs").delete(id);
  await new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

export const newId = () => (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, "").slice(0, 20);
