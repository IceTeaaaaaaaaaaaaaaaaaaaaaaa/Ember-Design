# Ember Design

A calm, premium Figma-style design tool — the third Ember app, beside Ember Notes and Ember Music.

Ember Design recreates Figma's editor (UI3 layout: floating Layers and Design panels, the bottom
toolbar, Figma's full main menu and shortcuts) in Ember's dark, warm liquid-glass style. Under it
runs **[FigCraft](https://github.com/storytold/figcraft)**'s Rust engine — its document model,
800+ commands, pointer tools, text layout, auto layout, components, booleans and its tiny-skia
renderer — compiled to WebAssembly and driven from React.

## What's in it

- **Home** in Ember Music's look: sidebar with Home, Recents, Starred, All projects, Google Drive,
  Templates and Trash; animated backgrounds, themes and accents; a centered search pill (Ctrl+K).
- **Saved projects**: every design autosaves on this computer with a thumbnail; star, rename,
  duplicate, trash with undo, export, import `.fig`/`.sketch`/SVG/PDF, start from templates.
- **Google account and Drive sync** (desktop app): sign in with Google, and projects sync to an
  “Ember Design” folder in your Drive, open on any computer, and keep both copies on a conflict.
- **Canvas** rendered by FigCraft's engine: frames, sections, slices, rectangles, ellipses, lines,
  arrows, polygons, stars, pen and pencil, text with on-canvas editing, images, comments.
- **Selection** with Figma's handles, hover outlines, marquee, smart guides and the size badge.
- **Layers panel** with pages, nesting, rename, lock and hide; **Assets** with local components.
- **Design panel**: alignment, position, rotation, flip, size, auto layout, clip content, opacity,
  corner radius, typography, fills and strokes with **gradients** (linear, radial, angular,
  diamond, with a draggable stop bar) and blend modes, effects, export.
- **Prototype tab**: flows, interactions (click, hover, press, keys, after delay, mouse
  enter/leave) with navigate, back, overlays, scroll-to and links, and Figma's transitions,
  easing and duration. **Present** plays the prototype full screen.
- **Local styles** (color, text, effect, grid) and **local variables** with collections, modes
  and aliases, as in Figma.
- **Layers** you drag to reorder or move into frames and groups.
- **Main menu** — Figma's own tree (File, Edit, View, Object, Text, Arrange, Vector, …) with the
  same shortcuts, wired to FigCraft's command ids.
- **Actions (Ctrl+K)**: every engine command and menu item, searchable.
- **Files**: opens `.figcraft`, `.fig`, `.sketch`, `.xd`, Penpot, SVG, PDF and images; saves
  `.figcraft`; exports PNG.
- **Desktop app** (Tauri) with native dialogs and signed auto-updates.

## Develop

Needs Rust (with the `wasm32-unknown-unknown` target), `wasm-bindgen-cli` 0.2.129 and Node 22+.

```sh
npm install
npm run wasm      # build the engine to WebAssembly (src/engine/pkg)
npm run dev       # the editor in a browser at http://localhost:1420
npm run app       # the desktop app (Tauri)
npm test          # unit tests
npm run dist      # installers
```

In the browser, `window.ember.engine.exec(id, json)` runs any engine command.

Releases: push a `v*` tag; GitHub Actions builds Windows, macOS and Linux installers and the
`latest.json` the in-app updater reads. The repo needs these Actions secrets:

| Secret | What |
| --- | --- |
| `TAURI_SIGNING_PRIVATE_KEY` | the updater signing key (the build fails without it) |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | its password (empty if none) |
| `EMBER_GOOGLE_CLIENT_ID`, `EMBER_GOOGLE_CLIENT_SECRET` | optional: a Google OAuth client for Drive sync |

### Google sign-in

Google sign-in needs an OAuth client of your own (Google doesn't allow shipping someone else's):

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the
   **Google Drive API**.
2. Under *Google Auth Platform*, set up the consent screen (External; add yourself as a test user)
   with the scopes `openid`, `email`, `profile` and `…/auth/drive.file`.
3. Create an OAuth client of type **Desktop app**, and copy its ID and secret.
4. Either set `EMBER_GOOGLE_CLIENT_ID` / `EMBER_GOOGLE_CLIENT_SECRET` when building (and as repo
   secrets for releases), or paste them in the app under **Settings › Account › Use your own Google client**.

The app only asks for `drive.file`: it sees the files it made, nothing else in your Drive.

## Credits

The engine, renderer and file formats in `crates/` are FigCraft's (MIT OR Apache-2.0), vendored
at the revision in `third_party/FIGCRAFT-REVISION`; `crates/ember-wasm` is Ember Design's bridge.
Inter is © The Inter Project Authors (OFL 1.1). Ember Design is not affiliated with Figma.
