// Files in and out: Tauri's dialogs and file system in the app, the browser's pickers otherwise.

export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface PickedFile {
  name: string;
  path?: string;
  bytes: Uint8Array;
}

const OPEN_EXT = ["figcraft", "fig", "sketch", "xd", "penpot", "svg", "pdf", "png", "jpg", "jpeg", "webp", "gif", "json"];
const IMAGE_EXT = ["png", "jpg", "jpeg", "webp", "gif", "svg"];

export async function pickFile(kind: "open" | "image" = "open"): Promise<PickedFile | null> {
  const ext = kind === "image" ? IMAGE_EXT : OPEN_EXT;
  if (inTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { readFile } = await import("@tauri-apps/plugin-fs");
    const path = await open({ multiple: false, filters: [{ name: kind === "image" ? "Images" : "Design files", extensions: ext }] });
    if (!path || Array.isArray(path)) return null;
    const bytes = await readFile(path);
    return { name: path.split(/[\\/]/).pop() ?? path, path, bytes };
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ext.map((e) => "." + e).join(",");
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      resolve({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    };
    input.click();
  });
}

/** Save bytes: to `path` when known (the app), else ask where. Returns the path written, if any. */
export async function saveFile(bytes: Uint8Array, suggested: string, path?: string, ext = "figcraft"): Promise<string | null> {
  if (inTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeFile } = await import("@tauri-apps/plugin-fs");
    const target = path ?? (await save({ defaultPath: suggested, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] }));
    if (!target) return null;
    await writeFile(target, bytes);
    return target;
  }
  const blob = new Blob([bytes as BlobPart]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = suggested;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return suggested;
}

/** Opens a web link in the system browser (the app) or a new tab. */
export async function openLink(url: string) {
  if (!/^https?:\/\//i.test(url)) return;
  if (inTauri) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } else window.open(url, "_blank", "noopener");
}
