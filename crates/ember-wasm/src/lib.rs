//! Ember Design's bridge to FigCraft's engine.
//!
//! The React UI owns the window: panels, menus, the command palette. Everything about the
//! document — commands, pointer tools, text editing, undo, rendering — runs in FigCraft's engine
//! here, compiled to WebAssembly. JS talks to it through [`Engine`]:
//!
//! ```js
//! const e = new Engine();
//! e.exec("tool.rectangle", "{}");            // any engine command, params as JSON text
//! e.pointer(0, x, y, mods);                   // canvas pointer events (CSS px in the canvas)
//! const rgba = e.render(w, h, dpr);           // the scene, as RGBA pixels
//! JSON.parse(e.state());                      // tool, selection, overlay, view, undo…
//! ```

use base64::Engine as _;
use figcraft_doc::{Document, NodeId, NodeKind};
use figcraft_engine::keymap::{self, Context, Mods, Platform};
use figcraft_engine::tools::{PointerEvent, PointerKind};
use figcraft_engine::{Session, textedit};
use figcraft_geom::{Point, Shape as _};
use serde_json::{Value, json};
use wasm_bindgen::prelude::*;

/// Modifier bits in `mods`: the same layout JS builds in `canvas.ts`.
const SHIFT: u32 = 1;
const ALT: u32 = 2;
const CMD: u32 = 4;
const CTRL: u32 = 8;
const SPACE: u32 = 16;

#[wasm_bindgen]
pub struct Engine {
    s: Session,
    platform: Platform,
}

fn err(e: impl std::fmt::Display) -> JsValue {
    JsValue::from_str(&e.to_string())
}

#[wasm_bindgen]
impl Engine {
    /// A session with one new, empty file. `mac`: shortcuts use Cmd rather than Ctrl.
    #[wasm_bindgen(constructor)]
    pub fn new(mac: bool) -> Engine {
        // A dark interface: new files get Figma's dark canvas (#1E1E1E).
        let mut s = Session::empty();
        s.ui_dark = Some(true);
        if s.execute("file.new", &json!({})).is_err() || s.docs.is_empty() {
            s = Session::new();
            s.ui_dark = Some(true);
        }
        if let Ok(ds) = s.ds_mut() {
            ds.view.zoom = 1.0;
        }
        Engine { s, platform: if mac { Platform::Mac } else { Platform::Other } }
    }

    /// Run an engine command. `params` is JSON text; the result comes back as JSON text.
    pub fn exec(&mut self, id: &str, params: &str) -> Result<String, JsValue> {
        let p: Value = if params.trim().is_empty() { json!({}) } else { serde_json::from_str(params).map_err(err)? };
        let v = self.s.execute(id, &p).map_err(err)?;
        Ok(v.to_string())
    }

    /// Every engine command: id, label, params doc, whether it is an undo step, menu and shortcut.
    pub fn commands(&self) -> String {
        let list: Vec<Value> = figcraft_engine::cmd::all_commands()
            .iter()
            .map(|c| {
                let key = keymap::primary(c.id, self.platform).map(|k| keymap::display(k, self.platform));
                json!({"id": c.id, "label": c.label, "params": c.params, "history": c.history, "menu": c.menu(), "key": key})
            })
            .collect();
        Value::Array(list).to_string()
    }

    /// Figma's main menu with FigCraft's command ids: `{menu, label, id, key, engine}` per item
    /// (`engine`: the engine runs it; otherwise the UI must, or it is not available yet).
    pub fn menu(&self) -> String {
        let list: Vec<Value> = figcraft_engine::catalog::MENU
            .iter()
            .map(|m| {
                let key = keymap::primary(m.id, self.platform).map(|k| keymap::display(k, self.platform));
                json!({"menu": m.menu, "label": m.label, "id": m.id, "key": key, "engine": figcraft_engine::cmd::find_command(m.id).is_some()})
            })
            .collect();
        Value::Array(list).to_string()
    }

    /// The canvas's size in CSS pixels (zoom-to-fit and the view centre use it).
    pub fn viewport(&mut self, w: f64, h: f64) {
        if let Ok(ds) = self.s.ds_mut() {
            ds.view.vw = w;
            ds.view.vh = h;
        }
    }

    /// A pointer event at canvas CSS pixel (x, y). kind: 0 down, 1 move, 2 up, 3 hover, 4 double-click.
    pub fn pointer(&mut self, kind: u8, x: f64, y: f64, mods: u32, pressure: f32) -> Result<(), JsValue> {
        let kind = match kind {
            0 => PointerKind::Down,
            1 => PointerKind::Move,
            2 => PointerKind::Up,
            4 => PointerKind::DoubleClick,
            _ => PointerKind::Hover,
        };
        let (px, py, zoom) = self.to_page(x, y);
        let mut ev = PointerEvent::at(kind, px, py, zoom);
        ev.sx = x;
        ev.sy = y;
        ev.shift = mods & SHIFT != 0;
        ev.alt = mods & ALT != 0;
        ev.cmd = mods & CMD != 0;
        ev.ctrl = mods & CTRL != 0;
        ev.space = mods & SPACE != 0;
        ev.pressure = (pressure > 0.0 && pressure < 1.0).then_some(pressure);
        self.s.pointer(&ev).map_err(err)
    }

    /// The pointer left the canvas.
    pub fn pointer_left(&mut self) {
        self.s.pointer_left();
    }

    /// Wheel: zoom about (x, y) by `factor`, or pan by (dx, dy) CSS pixels.
    pub fn zoom_at(&mut self, x: f64, y: f64, factor: f64) {
        let (px, py, _) = self.to_page(x, y);
        let Ok(ds) = self.s.ds_mut() else { return };
        let v = &mut ds.view;
        let z = (v.zoom * factor).clamp(0.02, 256.0);
        // Keep the page point under the pointer where it is.
        v.cx = px - (x - v.vw / 2.0) / z;
        v.cy = py - (y - v.vh / 2.0) / z;
        v.zoom = z;
    }

    pub fn pan(&mut self, dx: f64, dy: f64) {
        let Ok(ds) = self.s.ds_mut() else { return };
        let z = ds.view.zoom.max(1e-6);
        ds.view.cx += dx / z;
        ds.view.cy += dy / z;
    }

    /// A key on the canvas or in a text being edited. Returns what happened, as JSON:
    /// `{handled, command?}`; `command` is a binding the UI must run itself (not an engine command).
    pub fn key(&mut self, key: &str, mods: u32) -> String {
        let m = Mods { shift: mods & SHIFT != 0, alt: mods & ALT != 0, cmd: mods & CMD != 0, ctrl: mods & CTRL != 0 };
        let editing = self.s.ds().is_ok_and(|d| d.text_edit.is_some());
        if editing {
            let named = matches!(
                key,
                "Backspace" | "Delete" | "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End" | "Enter" | "Tab" | "Escape"
            );
            if named {
                let (word, line) = keymap::text_motion(self.platform, key, m);
                let _ = textedit::key(&mut self.s, key, m.shift, word, line);
                return json!({"handled": true}).to_string();
            }
            if (m.cmd || m.ctrl) && key.eq_ignore_ascii_case("a") {
                let _ = textedit::key(&mut self.s, "SelectAll", false, false, false);
                return json!({"handled": true}).to_string();
            }
        }
        let context = if editing { Context::Text } else { Context::Canvas };
        let board = self.s.doc().is_ok_and(|d| d.kind == figcraft_doc::FileKind::Board);
        let Some(b) = keymap::lookup_in(self.platform, context, board, key, m) else {
            if !editing && key == "Escape" {
                let _ = self.s.escape();
                return json!({"handled": true}).to_string();
            }
            return json!({"handled": false}).to_string();
        };
        if figcraft_engine::cmd::find_command(b.id).is_some() {
            match self.s.execute(b.id, &json!({})) {
                Ok(_) => json!({"handled": true, "ran": b.id}).to_string(),
                Err(e) => json!({"handled": true, "ran": b.id, "error": e.to_string()}).to_string(),
            }
        } else {
            json!({"handled": false, "command": b.id}).to_string()
        }
    }

    /// Typed text while editing a text layer.
    pub fn text(&mut self, text: &str) -> Result<(), JsValue> {
        textedit::insert(&mut self.s, text).map_err(err)
    }

    pub fn undo(&mut self) -> Result<bool, JsValue> {
        self.s.undo().map_err(err)
    }

    /// Render the current page into a `w`×`h` device-pixel RGBA buffer (straight alpha).
    pub fn render(&mut self, w: u32, h: u32, dpr: f64) -> Vec<u8> {
        let Ok(ds) = self.s.ds() else { return vec![0; (w * h * 4) as usize] };
        let doc = ds.doc.clone();
        let page = ds.page;
        let v = &ds.view;
        let zoom = v.zoom;
        let scale = zoom * dpr;
        let origin = (v.cx - (w as f64 / scale) / 2.0, v.cy - (h as f64 / scale) / 2.0);
        let view = figcraft_render::View { origin, scale, width: w.max(1), height: h.max(1) };
        let background = match doc.node(page).map(|n| &n.kind) {
            Some(NodeKind::Page { background, .. }) => Some(*background),
            _ => None,
        };
        let opts = figcraft_render::Options { background, lod: true, ..Default::default() };
        let Some(pix) = figcraft_render::render_view(&doc, page, &view, &opts) else {
            return vec![0; (w * h * 4) as usize];
        };
        // tiny-skia keeps premultiplied pixels; ImageData wants straight alpha.
        let mut out = pix.take();
        for px in out.chunks_exact_mut(4) {
            let a = px[3];
            if a != 0 && a != 255 {
                let f = 255.0 / a as f32;
                px[0] = (px[0] as f32 * f).min(255.0) as u8;
                px[1] = (px[1] as f32 * f).min(255.0) as u8;
                px[2] = (px[2] as f32 * f).min(255.0) as u8;
            }
        }
        out
    }

    /// What the UI shows around the canvas, as JSON.
    pub fn state(&self) -> String {
        let Ok(ds) = self.s.ds() else { return json!({"empty": true}).to_string() };
        let doc = &ds.doc;
        let boxes: Vec<Value> = ds.selection.iter().filter_map(|id| corners(doc, *id).map(|c| json!({"id": id, "c": c}))).collect();
        let hover = ds.hover.and_then(|id| corners(doc, id));
        let (undo, redo) = self.s.undo_depth();
        let pages: Vec<Value> = doc
            .pages
            .iter()
            .filter_map(|p| doc.node(*p).map(|n| json!({"id": p, "name": n.name})))
            .collect();
        let page_bg = match doc.node(ds.page).map(|n| &n.kind) {
            Some(NodeKind::Page { background, .. }) => background.to_css_hex(),
            _ => String::new(),
        };
        json!({
            "pageBg": page_bg,
            "file": doc.name,
            "board": doc.kind == figcraft_doc::FileKind::Board,
            "dirty": ds.is_dirty(),
            "revision": ds.revision,
            "page": ds.page,
            "pages": pages,
            "selection": ds.selection,
            "boxes": boxes,
            "hover": hover,
            "view": {"cx": ds.view.cx, "cy": ds.view.cy, "zoom": ds.view.zoom},
            "tool": self.s.tool.tool.id(),
            "overlay": self.s.tool.overlay,
            "busy": self.s.tool.busy(),
            "textEdit": ds.text_edit,
            "vectorEdit": ds.vector_edit.is_some(),
            "undo": undo,
            "redo": redo,
            "message": self.s.message,
        })
        .to_string()
    }

    /// While editing text: the caret (two page points) and the selected chars' boxes (corner
    /// quads in page coordinates), as JSON; `null` when not editing.
    pub fn text_caret(&self) -> String {
        let Ok(ds) = self.s.ds() else { return "null".into() };
        let Some(te) = ds.text_edit.as_ref() else { return "null".into() };
        let doc = &ds.doc;
        let Some(node) = doc.node(te.id) else { return "null".into() };
        let Some((layout, _)) = figcraft_text::layout_node(node) else { return "null".into() };
        let t = doc.world_transform(te.id);
        let p = |x: f64, y: f64| {
            let q = t * Point::new(x, y);
            [q.x, q.y]
        };
        let (x, li) = layout.caret(te.caret);
        let caret = layout.lines.get(li).map(|l| [p(x, l.top), p(x, l.top + l.height)]);
        let sel: Vec<[[f64; 2]; 4]> = if te.caret == te.anchor {
            vec![]
        } else {
            layout.selection_rects(te.caret, te.anchor).iter().map(|r| [p(r.x0, r.y0), p(r.x1, r.y0), p(r.x1, r.y1), p(r.x0, r.y1)]).collect()
        };
        json!({"caret": caret, "sel": sel, "box": corners(doc, te.id)}).to_string()
    }

    /// The current page's layer tree (names, types, visibility, lock), as JSON.
    pub fn tree(&self) -> String {
        let Ok(ds) = self.s.ds() else { return "[]".into() };
        let doc = &ds.doc;
        let Some(page) = doc.node(ds.page) else { return "[]".into() };
        Value::Array(page.children.iter().rev().map(|c| layer(doc, *c, 0)).collect()).to_string()
    }

    /// One layer's properties as the engine reports them to agents (`document.inspect`'s shape).
    pub fn node(&self, id: &str) -> String {
        let Ok(doc) = self.s.doc() else { return "null".into() };
        let Ok(id) = id.parse::<NodeId>() else { return "null".into() };
        figcraft_engine::inspect::node_json(doc, id, 0).to_string()
    }

    /// Add a font file's bytes (TTF/OTF/TTC) to the fonts text layers can use. Returns its families.
    pub fn load_font(&mut self, bytes: Vec<u8>) -> String {
        json!(figcraft_text::load_font_bytes(bytes)).to_string()
    }

    /// Open a file's bytes (.figcraft, .fig, .sketch, .svg, .pdf, .xd, images…) as the document.
    pub fn open(&mut self, name: &str, bytes: &[u8]) -> Result<String, JsValue> {
        let data = base64::engine::general_purpose::STANDARD.encode(bytes);
        let v = self.s.execute("file.open", &json!({"name": name, "data": data})).map_err(err)?;
        Ok(v.to_string())
    }

    /// The document as a `.figcraft` file's bytes.
    pub fn save(&mut self) -> Result<Vec<u8>, JsValue> {
        let doc = self.s.doc().map_err(err)?;
        figcraft_format::save_bytes(doc, None).map_err(err)
    }

    /// The saved state is now the current one (after the UI wrote the bytes `save` gave).
    pub fn mark_saved(&mut self, path: Option<String>) {
        if let Ok(ds) = self.s.ds_mut() {
            ds.mark_saved();
            if path.is_some() {
                ds.path = path;
            }
        }
    }

    /// A layer rendered to PNG at `scale`.
    pub fn export_png(&self, id: &str, scale: f64) -> Result<Vec<u8>, JsValue> {
        let doc = self.s.doc().map_err(err)?;
        let id = id.parse::<NodeId>().map_err(err)?;
        let pix = figcraft_render::render_node(doc, id, scale).ok_or_else(|| err("nothing to export"))?;
        figcraft_render::encode_export(&pix, figcraft_doc::ExportFormat::Png, doc.color_profile).map_err(err)
    }
}

#[wasm_bindgen]
impl Engine {
    /// A preview of the file for the projects screen: the first page's content fitted into
    /// `w`×`h` pixels on the page's background, as PNG. Empty when the file has nothing on it.
    pub fn thumbnail(&self, w: u32, h: u32) -> Vec<u8> {
        let Ok(doc) = self.s.doc() else { return vec![] };
        let Some(&page) = doc.pages.first() else { return vec![] };
        let Some(p) = doc.node(page) else { return vec![] };
        let background = match &p.kind {
            NodeKind::Page { background, .. } => Some(*background),
            _ => None,
        };
        let kids: Vec<NodeId> = p.children.iter().copied().filter(|c| doc.node(*c).is_some_and(|n| n.visible)).collect();
        let (w, h) = (w.max(16), h.max(16));
        let view = match doc.bounds_of(&kids) {
            Some(b) if b.width() > 0.0 && b.height() > 0.0 => {
                let pad = 0.08;
                let scale = ((w as f64 * (1.0 - 2.0 * pad)) / b.width()).min((h as f64 * (1.0 - 2.0 * pad)) / b.height()).min(4.0);
                let cx = (b.x0 + b.x1) / 2.0;
                let cy = (b.y0 + b.y1) / 2.0;
                figcraft_render::View { origin: (cx - w as f64 / scale / 2.0, cy - h as f64 / scale / 2.0), scale, width: w, height: h }
            }
            _ => figcraft_render::View { origin: (0.0, 0.0), scale: 1.0, width: w, height: h },
        };
        let opts = figcraft_render::Options { background, lod: true, ..Default::default() };
        let Some(pix) = figcraft_render::render_view(doc, page, &view, &opts) else { return vec![] };
        figcraft_render::encode_export(&pix, figcraft_doc::ExportFormat::Png, doc.color_profile).unwrap_or_default()
    }

    /// Requests commands left for the UI (present, preview, dialogs…), oldest first, as JSON
    /// `[{kind, data}]`; each is returned once.
    pub fn take_ui_requests(&mut self) -> String {
        let reqs: Vec<Value> = self.s.ui_requests.drain(..).map(|r| json!({"kind": r.kind, "data": r.data})).collect();
        Value::Array(reqs).to_string()
    }

    /// The prototype hotspots of a screen (a top-level frame or an overlay): layers with
    /// interactions, bottom-most first, as JSON `[{id, x, y, w, h, interactions}]` with the
    /// rectangle relative to the screen's top-left.
    pub fn hotspots(&self, root: &str) -> String {
        let Ok(doc) = self.s.doc() else { return "[]".into() };
        let Ok(root) = root.parse::<NodeId>() else { return "[]".into() };
        let Some(rb) = doc.world_bounds(root) else { return "[]".into() };
        let list: Vec<Value> = figcraft_engine::proto_run::hotspots(doc, root)
            .into_iter()
            .filter_map(|(id, r)| {
                let n = doc.node(id)?;
                Some(json!({
                    "id": id,
                    "name": n.name,
                    "x": r.x0 - rb.x0, "y": r.y0 - rb.y0, "w": r.width(), "h": r.height(),
                    "interactions": serde_json::to_value(&n.interactions).unwrap_or(Value::Null),
                }))
            })
            .collect();
        Value::Array(list).to_string()
    }

    /// The top-level frames of every page, with flows, for the prototype panel and the presenter:
    /// `{pages: [{id, name, frames: [{id, name, w, h}], flows: [{name, start, description?}]}]}`.
    pub fn screens(&self) -> String {
        let Ok(doc) = self.s.doc() else { return "{}".into() };
        let pages: Vec<Value> = doc
            .pages
            .iter()
            .filter_map(|p| {
                let n = doc.node(*p)?;
                let frames: Vec<Value> = n
                    .children
                    .iter()
                    .filter_map(|c| {
                        let f = doc.node(*c)?;
                        f.kind.is_frame_like().then(|| json!({"id": c, "name": f.name, "w": f.width, "h": f.height}))
                    })
                    .collect();
                let flows = match &n.kind {
                    NodeKind::Page { flows, .. } => serde_json::to_value(flows).unwrap_or(Value::Null),
                    _ => Value::Null,
                };
                Some(json!({"id": p, "name": n.name, "frames": frames, "flows": flows}))
            })
            .collect();
        json!({ "pages": pages }).to_string()
    }
}

impl Engine {
    /// Canvas CSS pixels to page coordinates, and the zoom.
    fn to_page(&self, x: f64, y: f64) -> (f64, f64, f64) {
        let Ok(ds) = self.s.ds() else { return (x, y, 1.0) };
        let v = &ds.view;
        let z = v.zoom.max(1e-6);
        (v.cx + (x - v.vw / 2.0) / z, v.cy + (y - v.vh / 2.0) / z, z)
    }
}

/// A layer's four corners in page coordinates (its own box under its world transform).
fn corners(doc: &Document, id: NodeId) -> Option<[[f64; 2]; 4]> {
    let n = doc.node(id)?;
    if n.is_page() {
        return None;
    }
    let t = doc.world_transform(id);
    let p = |x: f64, y: f64| {
        let q = t * Point::new(x, y);
        [q.x, q.y]
    };
    if n.width == 0.0 && n.height == 0.0 {
        let r = doc.world_bounds(id)?.bounding_box();
        return Some([[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]]);
    }
    Some([p(0.0, 0.0), p(n.width, 0.0), p(n.width, n.height), p(0.0, n.height)])
}

fn layer(doc: &Document, id: NodeId, depth: usize) -> Value {
    let Some(n) = doc.node(id) else { return Value::Null };
    let mut v = json!({
        "id": id,
        "name": n.name,
        "type": n.kind.type_name(),
        "visible": n.visible,
        "locked": n.locked,
    });
    if !n.children.is_empty() && depth < 64 {
        v["children"] = Value::Array(n.children.iter().rev().map(|c| layer(doc, *c, depth + 1)).collect());
    }
    v
}
