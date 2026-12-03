import type { MathfieldElement } from "mathlive";
import type { RenderResult } from "@mathblocks/math-render";
import { buildMap, caretAt, modelOf, offsetAt, rangeRect, type PictureMap, type Rect } from "./pictureLook";

/**
 * The picture look of the visual editor (see pictureLook.ts): the overlay, its caret and selection, and the
 * pointer. MathLive's geometry methods are routed through the picture, so the code that asks MathLive where
 * things are (tooltips, placeholders, drops, the right-click menu) gets the picture's places.
 */

/** Hides MathLive's own drawing (its layout stays, invisible, for typing). */
export const PICTURE_LOOK_CSS = [
  `:host([data-look="picture"]) .ML__content, :host([data-look="picture"]) .ML__content *{color:transparent!important;border-color:transparent!important;background:transparent!important;box-shadow:none!important;fill:transparent!important;stroke:transparent!important;outline:none!important}`,
  `:host([data-look="picture"]) .ML__content *::before, :host([data-look="picture"]) .ML__content *::after{border-color:transparent!important;background:transparent!important;color:transparent!important}`,
].join("\n");

export interface PictureLook {
  /** Draws `r` (the equation rendered for the editor) and maps MathLive onto it; null: MathLive's own look. */
  show(r: RenderResult | null, sizePt: number): void;
  /** Caret and selection again (after a move). */
  refresh(): void;
  caretElement(): HTMLElement | null;
  dispose(): void;
}

let current: PictureLook | null = null;
/** The picture look's caret (or selection) element, when the editor is drawn as Word gets it. */
export const pictureCaretElement = () => current?.caretElement() ?? null;

export function attachPictureLook(mf: MathfieldElement, host: HTMLElement, onPointer: () => void): PictureLook {
  const layer = document.createElement("div");
  layer.className = "picture-look";
  layer.setAttribute("aria-hidden", "true");
  const art = document.createElement("div");
  art.className = "picture-look-art";
  const sel = document.createElement("div");
  sel.className = "picture-look-sel";
  const caret = document.createElement("div");
  caret.className = "picture-look-caret";
  layer.append(sel, art, caret);
  host.appendChild(layer);

  let map: PictureMap | null = null;
  let lastAt = "";
  let result: RenderResult | null = null;
  let emPx = 16;
  let sizeEm = 1;
  const origInfo = mf.getElementInfo.bind(mf);
  const origOffset = mf.getOffsetFromPoint.bind(mf);

  const svgEl = () => art.querySelector("svg");
  /** SVG units → client px. */
  const toClient = (r: Rect): DOMRect | null => {
    const s = svgEl();
    if (!s || !result) return null;
    const b = s.getBoundingClientRect();
    const k = b.width / result.viewW;
    return new DOMRect(b.left + r.x * k, b.top + r.y * k, r.w * k, r.h * k);
  };
  const toLocal = (x: number, y: number) => {
    const s = svgEl();
    if (!s || !result) return null;
    const b = s.getBoundingClientRect();
    const k = result.viewW / b.width;
    return { x: (x - b.left) * k, y: (y - b.top) * k };
  };

  // MathLive's geometry through the picture (only while it is shown and mapped).
  const routed = mf as unknown as { getElementInfo: typeof mf.getElementInfo; getOffsetFromPoint: typeof mf.getOffsetFromPoint };
  routed.getElementInfo = (offset) => {
    const info = origInfo(offset);
    if (!map || !info) return info;
    const r = map.extent[offset] ?? map.own[offset];
    const bounds = r ? toClient(r) : null;
    return { ...info, bounds: bounds ?? undefined };
  };
  routed.getOffsetFromPoint = (x, y, options) => {
    if (!map) return origOffset(x, y, options);
    const p = toLocal(x, y);
    return p ? offsetAt(map, p.x, p.y) : origOffset(x, y, options);
  };

  const place = () => {
    // The overlay sits centred over the field; the field grows to hold the picture.
    const hr = host.parentElement?.getBoundingClientRect();
    const fr = mf.getBoundingClientRect();
    if (!hr || !result) return;
    // The font size now (the editor's zoom changes it): sizes follow it.
    emPx = parseFloat(getComputedStyle(mf).fontSize) || emPx;
    const wPx = (result.widthPt / sizeEm) * emPx;
    const hPx = (result.heightPt / sizeEm) * emPx;
    layer.style.left = `${fr.left - hr.left + (fr.width - wPx) / 2}px`;
    layer.style.top = `${fr.top - hr.top + (fr.height - hPx) / 2}px`;
    layer.style.width = `${wPx}px`;
    layer.style.height = `${hPx}px`;
  };

  const refresh = () => {
    sel.style.display = "none";
    caret.style.display = "none";
    if (!map || !result) return;
    place();
    const k = parseFloat(layer.style.width) / result.viewW;
    const range = mf.selection.ranges[0];
    const focused = mf.hasFocus();
    if (range && range[0] !== range[1]) {
      const r = rangeRect(map, range[0], range[1]);
      if (r) {
        Object.assign(sel.style, { display: "block", left: `${r.x * k}px`, top: `${r.y * k}px`, width: `${r.w * k}px`, height: `${r.h * k}px` });
        return;
      }
    }
    if (!focused) return;
    const c = caretAt(map, mf.position, 1000);
    if (!c) return;
    Object.assign(caret.style, { display: "block", left: `${c.x * k - 1}px`, top: `${c.y * k}px`, height: `${c.h * k}px` });
    // After a move or an edit: the blink restarts, and a large equation scrolls to show the caret.
    const at = `${mf.position}|${mf.value.length}`;
    if (at !== lastAt) {
      lastAt = at;
      caret.style.animation = "none";
      void caret.offsetWidth;
      caret.style.animation = "";
      // Only while typing in it: scrolling into view moves every scrolled box around it (dialogs too).
      if (mf.hasFocus()) caret.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  const show = (r: RenderResult | null, sizePt: number) => {
    const model = r ? modelOf(mf) : null;
    if (!r || !model) {
      map = null;
      result = null;
      mf.removeAttribute("data-look");
      layer.style.display = "none";
      mf.style.minWidth = "";
      mf.style.minHeight = "";
      return;
    }
    result = r;
    sizeEm = sizePt;
    emPx = parseFloat(getComputedStyle(mf).fontSize) || 16;
    art.innerHTML = r.svg;
    const s = svgEl();
    if (s) {
      s.removeAttribute("width");
      s.removeAttribute("height");
      s.style.width = "100%";
      s.style.height = "100%";
    }
    map = buildMap(model, r.leaves);
    mf.setAttribute("data-look", "picture");
    layer.style.display = "block";
    // Room for the picture (and the field's own padding).
    const cs = getComputedStyle(mf);
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 4;
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + 4;
    // In em, so the field keeps fitting the picture when the zoom changes the font size.
    mf.style.minWidth = `max(var(--field-min-width, 240px), calc(${(r.widthPt / sizePt).toFixed(4)}em + ${padX}px))`;
    mf.style.minHeight = `calc(${(r.heightPt / sizePt).toFixed(4)}em + ${padY}px)`;
    // Placed now (the field's new size is laid out on reading it), and again after the paint.
    refresh();
    requestAnimationFrame(refresh);
  };

  // The pointer on the picture: caret, drag to select, then what MathLive's own click does after.
  let anchor: number | null = null;
  const down = (e: PointerEvent) => {
    if (!map || e.button !== 0) return;
    e.preventDefault();
    onPointer();
    mf.focus();
    const o = routed.getOffsetFromPoint(e.clientX, e.clientY);
    try {
      if (e.shiftKey) mf.selection = { ranges: [[mf.selection.ranges[0]?.[0] ?? mf.position, o]], direction: "forward" };
      else mf.position = o;
    } catch {
      // A place MathLive does not take: caret unchanged.
    }
    anchor = e.shiftKey ? (mf.selection.ranges[0]?.[0] ?? o) : o;
    layer.setPointerCapture(e.pointerId);
    refresh();
  };
  const move = (e: PointerEvent) => {
    if (anchor === null || !map) return;
    const o = routed.getOffsetFromPoint(e.clientX, e.clientY);
    try {
      mf.selection = o === anchor ? { ranges: [[o, o]] } : { ranges: [[anchor, o]], direction: o > anchor ? "forward" : "backward" };
    } catch {
      // Across branches MathLive may refuse: the previous selection stays.
    }
    refresh();
  };
  const up = (e: PointerEvent) => {
    if (anchor === null) return;
    anchor = null;
    layer.releasePointerCapture(e.pointerId);
    // MathLive's own listeners for a click (placeholders under the pointer) run on the field.
    mf.dispatchEvent(new PointerEvent("pointerup", { clientX: e.clientX, clientY: e.clientY, bubbles: true }));
  };
  const dbl = (e: MouseEvent) => {
    if (!map) return;
    e.preventDefault();
    // A double click selects the letter (or the whole atom) under the pointer.
    const o = routed.getOffsetFromPoint(e.clientX, e.clientY);
    const first = map.first[o] ?? o;
    try {
      mf.selection = { ranges: [[Math.max(0, first - 1), o]], direction: "forward" };
    } catch {
      // Unchanged.
    }
    refresh();
  };
  const hover = (e: MouseEvent) => mf.dispatchEvent(new MouseEvent("mousemove", { clientX: e.clientX, clientY: e.clientY }));
  const leave = () => mf.dispatchEvent(new MouseEvent("mouseleave"));
  layer.addEventListener("pointerdown", down);
  layer.addEventListener("pointermove", move);
  layer.addEventListener("pointerup", up);
  layer.addEventListener("dblclick", dbl);
  layer.addEventListener("mousemove", hover);
  layer.addEventListener("mouseleave", leave);
  const onSel = () => setTimeout(refresh, 0);
  mf.addEventListener("selection-change", onSel);
  mf.addEventListener("focusin", onSel);
  mf.addEventListener("focusout", onSel);
  const ro = new ResizeObserver(() => refresh());
  ro.observe(mf);

  const look: PictureLook = {
    show,
    refresh,
    caretElement: () => (sel.style.display === "block" ? sel : caret.style.display === "block" ? caret : null),
    dispose: () => {
      ro.disconnect();
      mf.removeEventListener("selection-change", onSel);
      mf.removeEventListener("focusin", onSel);
      mf.removeEventListener("focusout", onSel);
      delete (routed as { getElementInfo?: unknown }).getElementInfo;
      delete (routed as { getOffsetFromPoint?: unknown }).getOffsetFromPoint;
      mf.removeAttribute("data-look");
      layer.remove();
      if (current === look) current = null;
    },
  };
  current = look;
  return look;
}
