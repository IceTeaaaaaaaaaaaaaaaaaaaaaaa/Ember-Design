// Google account and Google Drive for saved projects. Sign-in and every HTTP call go through the
// desktop shell (src-tauri/src/google.rs); the browser build has no Google features.
import { appStore, toast } from "../ember/store";
import { cfg } from "../config";
import { inTauri } from "../platform";

const KEY = "ember-design.google";
const FOLDER = "Ember Design";
const MIME = "application/x-figcraft";

interface Saved {
  refresh: string;
  name?: string;
  email?: string;
  picture?: string;
}

let access: { token: string; until: number } | null = null;
let folderId: string | null = null;

function saved(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

const client = () => ({ clientId: cfg().google.clientId, clientSecret: cfg().google.clientSecret });

export const googleAvailable = inTauri;

/** Whether this build signs in without the user setting up their own Google client. */
export async function hasBuiltInClient(): Promise<boolean> {
  if (!inTauri) return false;
  return invoke<boolean>("google_has_client").catch(() => false);
}

/** Restores the account from the last session (no network). */
export function restoreAccount() {
  const s = saved();
  if (s?.refresh) appStore.set({ account: { signedIn: true, name: s.name, email: s.email, picture: s.picture } });
}

export async function signIn(): Promise<boolean> {
  if (!inTauri) {
    toast("Google sign-in works in the desktop app", "info");
    return false;
  }
  try {
    toast("Finish signing in in your browser", "info");
    const t = await invoke<{ access_token: string; refresh_token?: string; expires_in: number }>("google_sign_in", client());
    if (!t.refresh_token) throw new Error("Google sent no refresh token");
    access = { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
    const me = await api<{ name?: string; email?: string; picture?: string }>("GET", "https://openidconnect.googleapis.com/v1/userinfo").catch(() => ({}) as { name?: string; email?: string; picture?: string });
    const s: Saved = { refresh: t.refresh_token, name: me.name, email: me.email, picture: me.picture };
    localStorage.setItem(KEY, JSON.stringify(s));
    folderId = null;
    appStore.set({ account: { signedIn: true, name: me.name, email: me.email, picture: me.picture } });
    toast(`Signed in${me.email ? ` as ${me.email}` : ""}`);
    return true;
  } catch (e) {
    const msg = String(e instanceof Error ? e.message : e);
    if (msg === "no-client") {
      appStore.set({ settings: "account" });
      toast("Add a Google client ID to sign in", "info");
    } else toast(msg, "error");
    return false;
  }
}

export async function signOut() {
  const s = saved();
  localStorage.removeItem(KEY);
  access = null;
  folderId = null;
  appStore.set({ account: { signedIn: false }, sync: { state: "idle" } });
  if (s?.refresh && inTauri) void invoke("google_revoke", { token: s.refresh });
  toast("Signed out of Google");
}

async function token(): Promise<string> {
  if (access && Date.now() < access.until) return access.token;
  const s = saved();
  if (!s?.refresh) throw new Error("signed-out");
  try {
    const t = await invoke<{ access_token: string; expires_in: number }>("google_refresh", { ...client(), refreshToken: s.refresh });
    access = { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
    return t.access_token;
  } catch (e) {
    if (String(e) === "expired") {
      localStorage.removeItem(KEY);
      appStore.set({ account: { signedIn: false } });
      toast("Your Google sign-in expired. Sign in again to keep syncing.", "error", { label: "Sign in", run: () => void signIn() });
    }
    throw e;
  }
}

/** One Google API call through the shell. */
async function raw(method: string, url: string, body?: Uint8Array | string, contentType?: string): Promise<ArrayBuffer> {
  const t = await token();
  const { invoke } = await import("@tauri-apps/api/core");
  const payload = typeof body === "string" ? new TextEncoder().encode(body) : (body ?? new Uint8Array());
  const r = await invoke<ArrayBuffer>("google_fetch", payload, {
    headers: { "x-method": method, "x-url": url, "x-token": t, "x-content-type": contentType ?? "" },
  });
  return r;
}

async function api<T>(method: string, url: string, json?: unknown): Promise<T> {
  const buf = await raw(method, url, json === undefined ? undefined : JSON.stringify(json), json === undefined ? undefined : "application/json");
  const text = new TextDecoder().decode(buf);
  return (text ? JSON.parse(text) : {}) as T;
}

export interface DriveFile {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
  thumbnailLink?: string;
  appProperties?: Record<string, string>;
  webViewLink?: string;
}

const FIELDS = "id,name,modifiedTime,size,thumbnailLink,appProperties,webViewLink";

async function folder(): Promise<string> {
  if (folderId) return folderId;
  const q = encodeURIComponent(`mimeType='application/vnd.google-apps.folder' and name='${FOLDER}' and trashed=false`);
  const found = await api<{ files: { id: string }[] }>("GET", `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`);
  if (found.files[0]) return (folderId = found.files[0].id);
  const made = await api<{ id: string }>("POST", "https://www.googleapis.com/drive/v3/files?fields=id", { name: FOLDER, mimeType: "application/vnd.google-apps.folder" });
  return (folderId = made.id);
}

/** Every Ember Design project in the user's Drive. */
export async function listDrive(): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let page = "";
  const q = encodeURIComponent("appProperties has { key='ember' and value='design' } and trashed=false");
  do {
    const r = await api<{ files: DriveFile[]; nextPageToken?: string }>("GET", `https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(${FIELDS})&pageSize=200${page ? `&pageToken=${page}` : ""}`);
    out.push(...r.files);
    page = r.nextPageToken ?? "";
  } while (page);
  return out;
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Creates or updates a project's file in Drive. Returns the Drive file. */
export async function uploadProject(p: { id: string; name: string; driveId?: string }, bytes: Uint8Array, thumb?: Uint8Array): Promise<DriveFile> {
  const meta: Record<string, unknown> = {
    name: `${p.name}.figcraft`,
    mimeType: MIME,
    appProperties: { ember: "design", project: p.id },
  };
  if (thumb && thumb.length < 1_500_000) meta.contentHints = { thumbnail: { image: b64url(thumb), mimeType: "image/png" } };
  if (!p.driveId) meta.parents = [await folder()];
  const boundary = "ember" + Math.random().toString(36).slice(2);
  const head = new TextEncoder().encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${MIME}\r\n\r\n`);
  const tail = new TextEncoder().encode(`\r\n--${boundary}--`);
  const body = new Uint8Array(head.length + bytes.length + tail.length);
  body.set(head, 0);
  body.set(bytes, head.length);
  body.set(tail, head.length + bytes.length);
  const url = p.driveId
    ? `https://www.googleapis.com/upload/drive/v3/files/${p.driveId}?uploadType=multipart&fields=${FIELDS}`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${FIELDS}`;
  const r = await raw(p.driveId ? "PATCH" : "POST", url, body, `multipart/related; boundary=${boundary}`);
  return JSON.parse(new TextDecoder().decode(r));
}

export async function downloadProject(driveId: string): Promise<Uint8Array> {
  return new Uint8Array(await raw("GET", `https://www.googleapis.com/drive/v3/files/${driveId}?alt=media`));
}

export async function renameDrive(driveId: string, name: string) {
  await api("PATCH", `https://www.googleapis.com/drive/v3/files/${driveId}`, { name: `${name}.figcraft` });
}

/** Moves the file to Drive's trash (recoverable there for 30 days). */
export async function trashDrive(driveId: string) {
  await api("PATCH", `https://www.googleapis.com/drive/v3/files/${driveId}`, { trashed: true });
}

export async function driveThumb(link: string): Promise<string | undefined> {
  // Drive's thumbnail links need the token too; fetch through the shell and keep a blob URL.
  try {
    const t = await token();
    const r = await fetch(link, { headers: { Authorization: `Bearer ${t}` } });
    if (!r.ok) return undefined;
    return URL.createObjectURL(await r.blob());
  } catch {
    return undefined;
  }
}

export async function openInDrive(link?: string) {
  if (!inTauri) return;
  const { openUrl } = await import("@tauri-apps/plugin-opener");
  await openUrl(link ?? "https://drive.google.com/drive/search?q=type:" + encodeURIComponent("Ember Design"));
}
