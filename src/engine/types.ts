export type Pt = [number, number];

export interface Overlay {
  marquee: [number, number, number, number] | null;
  guides: Array<any>;
  cursor: any;
  pen: Pt[];
  rubber: [number, number, number, number] | null;
  pen_handles: [number, number, number, number][];
  drop_target: number | null;
  insert_line: [number, number, number, number] | null;
  measure_box: [number, number, number, number] | null;
  lasso: Pt[];
  [k: string]: any;
}

export interface EngineState {
  empty?: boolean;
  pageBg: string;
  file: string;
  board: boolean;
  dirty: boolean;
  revision: number;
  page: number;
  pages: { id: number; name: string }[];
  selection: number[];
  boxes: { id: number; c: [Pt, Pt, Pt, Pt] }[];
  hover: [Pt, Pt, Pt, Pt] | null;
  view: { cx: number; cy: number; zoom: number };
  tool: string;
  overlay: Overlay;
  busy: boolean;
  textEdit: { id: number; caret: number; anchor: number } | null;
  vectorEdit: boolean;
  undo: number;
  redo: number;
  message: string | null;
}

export interface Layer {
  id: number;
  name: string;
  type: string;
  visible: boolean;
  locked: boolean;
  children?: Layer[];
}

export interface CommandInfo {
  id: string;
  label: string;
  params: string;
  history: boolean;
  menu: string | null;
  key: string | null;
}

export interface MenuEntry {
  menu: string;
  label: string;
  id: string;
  key: string | null;
  engine: boolean;
}
