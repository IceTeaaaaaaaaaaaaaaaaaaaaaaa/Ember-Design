# Ember Design

A calm, premium Figma-style design tool — the third Ember app, beside Ember Notes and Ember Music.

Ember Design recreates Figma's editor (UI3 layout: floating Layers and Design panels, the bottom
toolbar, Figma's full main menu and shortcuts) in Ember's dark, warm liquid-glass style. Under it
runs **[FigCraft](https://github.com/storytold/figcraft)**'s Rust engine — its document model,
800+ commands, pointer tools, text layout, auto layout, components, booleans and its tiny-skia
renderer — compiled to WebAssembly and driven from React.

## What's in it

- **Canvas** rendered by FigCraft's engine: frames, sections, slices, rectangles, ellipses, lines,
  arrows, polygons, stars, pen and pencil, text with on-canvas editing, images, comments.
- **Selection** with Figma's handles, hover outlines, marquee, smart guides and the size badge.
- **Layers panel** with pages, nesting, rename, lock and hide; **Assets** with local components.
- **Design panel**: alignment, position, rotation, flip, size, auto layout, clip content, opacity,
  corner radius, typography, fills, strokes, effects, export.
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
`latest.json` the in-app updater reads.

## Credits

The engine, renderer and file formats in `crates/` are FigCraft's (MIT OR Apache-2.0), vendored
at the revision in `third_party/FIGCRAFT-REVISION`; `crates/ember-wasm` is Ember Design's bridge.
Inter is © The Inter Project Authors (OFL 1.1). Ember Design is not affiliated with Figma.
