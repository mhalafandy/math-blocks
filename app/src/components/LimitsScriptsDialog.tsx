import { useEffect, useState } from "react";
import { create } from "zustand";
import { parseLatex } from "@mathblocks/math-latex";
import { COMPACT_LIMITS_SCRIPTS, DEFAULT_LIMITS_SCRIPTS, LIMIT_GROUPS, type LimitGroup, type LimitsScripts, type MathStyle, type OperatorLimits, type ScriptPlacement } from "@mathblocks/math-core";
import { renderSvg } from "@mathblocks/math-render";
import { Modal } from "./Dialogs";
import { useApp } from "../lib/store";

/**
 * Limits and scripts: where operator limits (per group, display and inline) and ordinary sub/superscripts sit.
 * Part of the document style, so the editor, the Word picture and the document all follow it. Live preview on
 * this PC's fonts at 12 pt.
 */
export const useLimitsScripts = create<{ open: boolean; set: (o: boolean) => void }>((set) => ({ open: false, set: (open) => set({ open }) }));

/** Equations that show limits and scripts: slanted integrals, sums and products, accented letters with indices. */
export const LIMITS_SAMPLE = "\\int_{V} x^2\\,dV + \\oint_{C} f\\,ds + \\sum_{i=1}^{n} a_i^2 + \\prod_{k=0}^{m} \\vec{b}_k + \\bigcup_{j} A_j";
export const SCRIPTS_SAMPLE = "x_1^2 + \\vec{r}_1 + \\overrightharpoon{\\mathbf{v}}_{0}^{\\T} + e^{-t^2}";

/** For the UI check (tools/ui-check.ts), which loads app modules by path. */
export { COMPACT_LIMITS_SCRIPTS };

const GROUP_LABEL: Record<LimitGroup, string> = { integrals: "Integrals (∫ ∮)", sums: "Sums and products (∑ ∏)", others: "Other large operators (⋃ ⋂ …)" };
const PX = 96 / 72;

export const limitsPresetOf = (ls: LimitsScripts | undefined): "default" | "compact" | "custom" => {
  if (!ls) return "default";
  const same = (a: LimitsScripts) => JSON.stringify({ ...ls, preset: "" }) === JSON.stringify({ ...a, preset: "" });
  return same(DEFAULT_LIMITS_SCRIPTS) ? "default" : same(COMPACT_LIMITS_SCRIPTS) ? "compact" : "custom";
};

/** The document style with these limits and scripts (the preset's name follows the values). */
export function withLimitsScripts(style: MathStyle, ls: LimitsScripts | null): MathStyle {
  const global = { ...style.global };
  if (ls) global.limitsScripts = { ...ls, preset: limitsPresetOf(ls) };
  else delete global.limitsScripts;
  return { ...style, global };
}

export function LimitsScriptsDialog() {
  const { open, set } = useLimitsScripts();
  const docStyle = useApp((s) => s.docStyle);
  const [ls, setLs] = useState<LimitsScripts>(DEFAULT_LIMITS_SCRIPTS);
  const [svg, setSvg] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!open) return;
    void import("../lib/docStyle").then((m) => setLs(m.activeStyle().global.limitsScripts ?? DEFAULT_LIMITS_SCRIPTS));
    setNote("");
  }, [open, docStyle]);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void (async () => {
      const { loadFonts, classicStyle } = await import("../lib/render");
      const { activeStyle } = await import("../lib/docStyle");
      const fonts = await loadFonts();
      const ms = withLimitsScripts(activeStyle(), ls);
      const out = [
        [LIMITS_SAMPLE, true],
        [LIMITS_SAMPLE, false],
        [SCRIPTS_SAMPLE, false],
      ].map(([l, display]) => {
        const r = renderSvg(parseLatex(l as string).root, { fonts, style: { ...classicStyle(), color: "#000000" }, display: display as boolean, sizePt: 24, mathStyle: ms });
        return r.svg.replace(/width="([\d.]+)pt" height="([\d.]+)pt"/, (_, w: string, h: string) => `width="${(+w * PX).toFixed(1)}px" height="${(+h * PX).toFixed(1)}px"`);
      });
      if (live) setSvg(out);
    })();
    return () => {
      live = false;
    };
  }, [open, ls]);
  if (!open) return null;
  const upLimits = (g: LimitGroup, p: Partial<OperatorLimits>) => setLs({ ...ls, preset: "custom", limits: { ...ls.limits, [g]: { ...ls.limits[g], ...p } } });
  const upScripts = (p: Partial<ScriptPlacement>) => setLs({ ...ls, preset: "custom", scripts: { ...ls.scripts, ...p } });
  const save = async (redraw: boolean) => {
    setBusy(true);
    try {
      const m = await import("../lib/docStyle");
      await m.saveDocumentStyle(withLimitsScripts(m.activeStyle(), ls));
      if (!redraw) {
        setNote("Saved in the document style: new equations and the editor use it.");
        return;
      }
      const { applyStyleToDocument } = await import("../lib/styleRun");
      const r = await applyStyleToDocument();
      setNote(`Saved and redrew ${r.equations} equation(s); one Ctrl+Z in Word undoes the redraw.${r.note}`);
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const range = (label: string, value: number, min: number, max: number, step: number, unit: string, onChange: (v: number) => void) => (
    <label key={label} style={{ display: "grid", gridTemplateColumns: "240px 1fr 70px", alignItems: "center", gap: 8 }}>
      {label}
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span>
        {value}
        {unit}
      </span>
    </label>
  );
  const place = (label: string, value: OperatorLimits["display"], onChange: (v: OperatorLimits["display"]) => void) => (
    <label key={label}>
      {label}{" "}
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as OperatorLimits["display"])}>
        <option value="beside">beside (right)</option>
        <option value="aboveBelow">above and below</option>
      </select>
    </label>
  );
  return (
    <Modal title="Limits and scripts" onClose={() => set(false)} width={900} page="limits">
      <div className="form">
        <p className="hint">Where operator limits and sub/superscripts sit. Part of the document style: the editor, the Word pictures and the document follow it. Shifts and gaps in em (0 = standard); + moves away from the operator.</p>
        {LIMIT_GROUPS.map((g) => (
          <fieldset key={g} style={{ display: "grid", gap: 6 }}>
            <legend>{GROUP_LABEL[g]}</legend>
            <div style={{ display: "flex", gap: 16 }}>
              {place("Display equations", ls.limits[g].display, (v) => upLimits(g, { display: v }))}
              {place("Inline equations", ls.limits[g].inline, (v) => upLimits(g, { inline: v }))}
            </div>
            {range("Lower limit: horizontal shift", ls.limits[g].lowerShift, -0.4, 0.4, 0.01, " em", (v) => upLimits(g, { lowerShift: v }))}
            {range("Lower limit: vertical gap", ls.limits[g].lowerGap, -0.3, 0.4, 0.01, " em", (v) => upLimits(g, { lowerGap: v }))}
            {range("Upper limit: horizontal shift", ls.limits[g].upperShift, -0.4, 0.4, 0.01, " em", (v) => upLimits(g, { upperShift: v }))}
            {range("Upper limit: vertical gap", ls.limits[g].upperGap, -0.3, 0.4, 0.01, " em", (v) => upLimits(g, { upperGap: v }))}
          </fieldset>
        ))}
        <fieldset style={{ display: "grid", gap: 6 }}>
          <legend>Sub- and superscripts</legend>
          {range("Subscript drop (1 = standard)", ls.scripts.subDrop, 0.5, 1.5, 0.05, "×", (v) => upScripts({ subDrop: v }))}
          {range("Superscript raise (1 = standard)", ls.scripts.supRaise, 0.5, 1.5, 0.05, "×", (v) => upScripts({ supRaise: v }))}
          {range("Gap after the base letter", ls.scripts.gap, -0.1, 0.2, 0.01, " em", (v) => upScripts({ gap: v }))}
          {range("Extra shift after an accented letter", ls.scripts.accentShift, -0.15, 0.25, 0.01, " em", (v) => upScripts({ accentShift: v }))}
          {range("Script size (of the base)", ls.scripts.size, 0.5, 0.9, 0.01, "×", (v) => upScripts({ size: v }))}
          {range("Second-level script size (of the base)", ls.scripts.size2, 0.35, 0.8, 0.01, "×", (v) => upScripts({ size2: v }))}
        </fieldset>
        <div style={{ display: "grid", gap: 6, background: "#fff", padding: 8, borderRadius: 6 }}>
          <div className="hint">Display (12 pt, shown ×2)</div>
          <div data-testid="ls-preview-display" dangerouslySetInnerHTML={{ __html: svg[0] ?? "" }} />
          <div className="hint">Inline</div>
          <div dangerouslySetInnerHTML={{ __html: svg[1] ?? "" }} />
          <div className="hint">Scripts</div>
          <div dangerouslySetInnerHTML={{ __html: svg[2] ?? "" }} />
        </div>
        {note && <p>{note}</p>}
        <div className="modal-actions">
          <button onClick={() => setLs(DEFAULT_LIMITS_SCRIPTS)} disabled={busy} title="The standard placement">
            Reset (Default)
          </button>
          <button onClick={() => setLs(COMPACT_LIMITS_SCRIPTS)} disabled={busy} title="Limits close to the operator, scripts tight">
            Compact
          </button>
          <div className="spacer" />
          <button onClick={() => set(false)} disabled={busy}>
            Close
          </button>
          <button onClick={() => void save(false)} disabled={busy}>
            Save
          </button>
          <button className="primary" onClick={() => void save(true)} disabled={busy || !useApp.getState().connector.connected}>
            {busy ? "Redrawing…" : "Save and redraw the document"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
