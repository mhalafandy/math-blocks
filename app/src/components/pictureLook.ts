import type { MathfieldElement } from "mathlive";
import type { PictureLeaf, RenderResult } from "@mathblocks/math-render";

/**
 * The visual editor drawn as Word gets it: the equation is drawn by the picture renderer (the Word picture's
 * fonts, document style, accents, limits and spacing) over the MathLive field, whose own drawing is made
 * invisible. MathLive stays the typing engine; its caret, selection and clicks are mapped onto the picture by
 * matching the picture's characters (`RenderResult.leaves`) with MathLive's atoms in reading order.
 *
 * Display only: the LaTeX is MathLive's, unchanged.
 */

/** MathLive's atom (internal; the fields this module reads). */
interface Atom {
  type: string;
  value?: string;
  command?: string;
  parent?: Atom;
  parentBranch?: string | [number, number];
  leftDelim?: string;
  rightDelim?: string;
  rows?: (Atom[] | undefined)[][];
  branch(name: string): Atom[] | undefined;
}

interface Model {
  root: Atom;
  atoms: Atom[];
  offsetOf(a: Atom): number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const BRANCHES = ["body", "above", "below", "superscript", "subscript"];

/** Characters compared in one form on both sides (MathLive keeps ASCII where the picture draws the typographic one). */
const CANON: Record<string, string> = {
  "−": "-",
  "∗": "*",
  "′": "'",
  "∣": "|",
  "∥": "‖",
  "□": "⬚",
  "▢": "⬚",
  "⬚": "⬚",
  "⟨": "⟨",
  "〈": "⟨",
  "⟩": "⟩",
  "〉": "⟩",
};
const DELIMS: Record<string, string> = {
  "\\lbrace": "{",
  "\\{": "{",
  "\\rbrace": "}",
  "\\}": "}",
  "\\langle": "⟨",
  "\\rangle": "⟩",
  "\\vert": "|",
  "\\lvert": "|",
  "\\rvert": "|",
  "\\Vert": "‖",
  "\\lVert": "‖",
  "\\rVert": "‖",
  "\\|": "‖",
  "\\lbrack": "[",
  "\\rbrack": "]",
  "\\lfloor": "⌊",
  "\\rfloor": "⌋",
  "\\lceil": "⌈",
  "\\rceil": "⌉",
  ".": "",
  "\\.": "",
};
const canon = (ch: string) => CANON[ch] ?? ch;

/** Atoms whose value is not a character of the equation (structure, accents, spacing). */
const NO_OWN = new Set(["first", "root", "accent", "genfrac", "surd", "leftright", "subsup", "array", "group", "overunder", "overlap", "box", "enclose", "spacing", "space", "line", "phantom", "tooltip", "rule", "chem", "macro", "composition", "error", "latex", "latexgroup", "sizeddelim", "delim"]);

function ownChars(a: Atom): string[] {
  if (a.type === "placeholder") return ["⬚"];
  if (NO_OWN.has(a.type) || typeof a.value !== "string") return [];
  let v = a.value;
  if (v.startsWith("\\")) v = v.slice(1);
  return [...v].filter((c) => c.trim() !== "").map(canon);
}

/** One character of MathLive's equation in reading order: the atom it belongs to and its part. */
interface MLChar {
  ch: string;
  off: number;
  role: "own" | "open" | "close";
}

/** MathLive's characters in the order the picture renderer lays them out (base, then above/below, sup, sub). */
function readingOrder(model: Model): { chars: MLChar[]; first: number[] } {
  const chars: MLChar[] = [];
  const first: number[] = [];
  const visitList = (list: Atom[] | undefined) => {
    for (const a of list ?? []) visit(a);
  };
  const visit = (a: Atom): number => {
    const off = a.type === "root" ? 0 : model.offsetOf(a);
    let lo = off;
    const before = chars.length;
    if (a.type === "leftright" || (a.type === "array" && (a.leftDelim || a.rightDelim))) {
      const l = DELIMS[a.leftDelim ?? ""] ?? a.leftDelim ?? "";
      if (l) chars.push({ ch: canon(l), off, role: "open" });
    } else for (const ch of ownChars(a)) chars.push({ ch, off, role: "own" });
    for (const name of BRANCHES) {
      const list = a.branch(name);
      if (!list) continue;
      for (const c of list) {
        if (c.type === "first") lo = Math.min(lo, model.offsetOf(c));
        else lo = Math.min(lo, visit(c));
      }
    }
    if (a.rows)
      for (const row of a.rows)
        for (const cell of row)
          for (const c of cell ?? []) {
            if (c.type === "first") lo = Math.min(lo, model.offsetOf(c));
            else lo = Math.min(lo, visit(c));
          }
    if (a.type === "leftright" || (a.type === "array" && (a.leftDelim || a.rightDelim))) {
      const r = DELIMS[a.rightDelim ?? ""] ?? a.rightDelim ?? "";
      if (r) chars.push({ ch: canon(r), off, role: "close" });
    }
    void before;
    if (off >= 0) first[off] = lo;
    return lo;
  };
  visitList(model.root.branch("body"));
  return { chars, first };
}

/** Longest common subsequence of two character sequences: for each picture leaf, the MathLive character it is. */
export function alignChars(a: string[], b: string[]): Int32Array {
  const n = a.length;
  const m = b.length;
  const match = new Int32Array(m).fill(-1);
  if (!n || !m) return match;
  const w = m + 1;
  const dp = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i * w + j] = a[i] === b[j] ? dp[(i + 1) * w + j + 1]! + 1 : Math.max(dp[(i + 1) * w + j]!, dp[i * w + j + 1]!);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      match[j] = i;
      i++;
      j++;
    } else if (dp[(i + 1) * w + j]! >= dp[i * w + j + 1]!) i++;
    else j++;
  }
  return match;
}

const union = (r: Rect | undefined, s: Rect | undefined): Rect | undefined => {
  if (!r) return s;
  if (!s) return r;
  const x = Math.min(r.x, s.x);
  const y = Math.min(r.y, s.y);
  return { x, y, w: Math.max(r.x + r.w, s.x + s.w) - x, h: Math.max(r.y + r.h, s.y + s.h) - y };
};

/** The mapping between MathLive's offsets and the picture (SVG units). */
export interface PictureMap {
  /** Each atom's own characters, and its whole extent (with what it contains). */
  own: (Rect | undefined)[];
  extent: (Rect | undefined)[];
  /** First offset of each atom's subtree (the caret before it is one less). */
  first: number[];
  leaves: PictureLeaf[];
  /** For each picture leaf: the MathLive character it was matched to (or none). */
  leafChar: (MLChar | undefined)[];
  model: Model;
}

export function modelOf(mf: MathfieldElement): Model | null {
  const m = (mf as unknown as { _mathfield?: { model?: Model } })._mathfield?.model;
  return m && Array.isArray(m.atoms) && typeof m.offsetOf === "function" && m.root ? m : null;
}

export function buildMap(model: Model, leaves: PictureLeaf[]): PictureMap {
  const { chars, first } = readingOrder(model);
  const match = alignChars(
    chars.map((c) => c.ch),
    leaves.map((l) => canon(l.ch)),
  );
  const own: (Rect | undefined)[] = [];
  const leafChar: (MLChar | undefined)[] = leaves.map((_, j) => (match[j]! >= 0 ? chars[match[j]!] : undefined));
  leaves.forEach((l, j) => {
    const c = leafChar[j];
    if (c) own[c.off] = union(own[c.off], l);
  });
  // Extent: an atom with all it contains (offsets first[off]…off, children before their parent).
  const extent: (Rect | undefined)[] = [];
  for (let off = 1; off < model.atoms.length; off++) {
    let r = own[off];
    for (let k = first[off] ?? off; k < off; k++) r = union(r, own[k]);
    extent[off] = r;
  }
  return { own, extent, first, leaves, leafChar, model };
}

/** Caret at MathLive offset `pos` (after the atom there), in SVG units: x and the vertical span. */
export function caretAt(map: PictureMap, pos: number, fallbackH: number): { x: number; y: number; h: number } | null {
  const a = map.model.atoms[pos];
  if (!a) return null;
  // One line tall, as a text caret: after something taller (a matrix, an integral with limits) it is centred on it.
  const span = (r: Rect | undefined) => (r ? (r.h > fallbackH * 1.3 ? { y: r.y + r.h / 2 - fallbackH * 0.6, h: fallbackH * 1.2 } : { y: r.y, h: Math.max(r.h, fallbackH * 0.6) }) : null);
  if (a.type === "first") {
    // Start of a branch: left of what follows in it, else the branch's place inside its parent.
    const list = siblings(a);
    const next = list?.[1];
    const nextOff = next ? map.model.offsetOf(next) : -1;
    const r = nextOff > 0 ? map.extent[nextOff] : undefined;
    if (r) return { x: r.x, ...span(r)! };
    const cell = emptyCellCaret(map, a, fallbackH);
    if (cell) return cell;
    const parent = a.parent;
    const pOff = parent && parent.type !== "root" ? map.model.offsetOf(parent) : -1;
    const pr = pOff > 0 ? map.extent[pOff] : undefined;
    if (pr) return { x: pr.x + pr.w / 2, ...span(pr)! };
    return null;
  }
  const r = map.extent[pos];
  if (r) return { x: r.x + r.w, ...span(r)! };
  // Nothing drawn for it (a space): after the previous atom.
  return pos > 0 ? caretAt(map, pos - 1, fallbackH) : null;
}

/** What is drawn of one cell of a multi-line equation (or matrix). */
function cellRect(map: PictureMap, arr: Atom, r: number, c: number): Rect | undefined {
  let rect: Rect | undefined;
  for (const x of arr.rows?.[r]?.[c] ?? []) if (x.type !== "first") rect = union(rect, map.extent[map.model.offsetOf(x)]);
  return rect;
}

/**
 * The caret in an empty cell (a new line after Enter draws nothing): on that line, at the alignment
 * point of its column, so the caret goes down to the new line instead of jumping back to the first.
 */
function emptyCellCaret(map: PictureMap, a: Atom, fallbackH: number): { x: number; y: number; h: number } | null {
  const arr = a.parent;
  const at = a.parentBranch;
  if (!arr?.rows || !Array.isArray(at)) return null;
  const [r, c] = at;
  const rows = arr.rows;
  const cols = Math.max(...rows.map((row) => row.length));
  // The line: another cell of the same row, else one line pitch per row from the nearest drawn line.
  const h = fallbackH * 0.7;
  const pitch = fallbackH * 1.3;
  const lineRect = (k: number) => rows[k]?.reduce<Rect | undefined>((acc, _, j) => union(acc, cellRect(map, arr, k, j)), undefined);
  let mid: number | undefined;
  for (let d = 0; d < rows.length && mid === undefined; d++)
    for (const k of d ? [r - d, r + d] : [r]) {
      const line = k >= 0 && k < rows.length ? lineRect(k) : undefined;
      if (line) {
        mid = line.y + line.h / 2 + (r - k) * pitch;
        break;
      }
    }
  if (mid === undefined) return null;
  const y = mid - h / 2;
  // The column: aligned has right-aligned (even) and left-aligned (odd) columns meeting at the & point;
  // one column (gathered, multline) is centred.
  let x: number | undefined;
  const column = (j: number) => rows.map((_, k) => cellRect(map, arr, k, j)).filter((q): q is Rect => !!q);
  if (cols > 1) {
    const own = column(c);
    if (own.length) x = c % 2 ? Math.min(...own.map((q) => q.x)) : Math.max(...own.map((q) => q.x + q.w));
    else if (c % 2) {
      const left = column(c - 1);
      if (left.length) x = Math.max(...left.map((q) => q.x + q.w));
    } else if (c + 1 < cols) {
      const right = column(c + 1);
      if (right.length) x = Math.min(...right.map((q) => q.x));
    }
  }
  if (x === undefined) {
    const all = rows.reduce<Rect | undefined>((acc, _, k) => union(acc, lineRect(k)), undefined);
    if (!all) return null;
    x = all.x + all.w / 2;
  }
  return { x, y, h };
}

function siblings(a: Atom): Atom[] | undefined {
  const p = a.parent;
  if (!p) return undefined;
  const b = a.parentBranch;
  if (Array.isArray(b)) return p.rows?.[b[0]]?.[b[1]];
  return typeof b === "string" ? p.branch(b) : undefined;
}

/** Union of the atoms in a selection range (a, b]. */
export function rangeRect(map: PictureMap, a: number, b: number): Rect | undefined {
  let r: Rect | undefined;
  for (let k = Math.min(a, b) + 1; k <= Math.max(a, b); k++) r = union(r, map.own[k]);
  return r;
}

/** The caret offset for a point on the picture (SVG units). */
export function offsetAt(map: PictureMap, x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  map.leaves.forEach((l, j) => {
    if (!map.leafChar[j]) return;
    const dx = x < l.x ? l.x - x : x > l.x + l.w ? x - l.x - l.w : 0;
    const dy = y < l.y ? l.y - y : y > l.y + l.h ? y - l.y - l.h : 0;
    // Horizontal distance counts more: a click beside a letter belongs to its line.
    const d = dx * dx + 4 * dy * dy;
    if (d < bestD) {
      bestD = d;
      best = j;
    }
  });
  if (best < 0) return map.model.atoms.length - 1;
  const l = map.leaves[best]!;
  const c = map.leafChar[best]!;
  const right = x > l.x + l.w / 2;
  const before = Math.max(0, (map.first[c.off] ?? c.off) - 1);
  if (c.role === "open") return right ? (map.first[c.off] ?? c.off) : before;
  if (c.role === "close") return right ? c.off : c.off - 1;
  // A letter with scripts or limits: right of it is inside them, so the end of the whole atom.
  return right ? c.off : before;
}

/** The SVG with its glyphs in the text colour (the renderer writes the style's colour). */
export function pictureSvg(r: RenderResult): string {
  return r.svg;
}
