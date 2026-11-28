import { useEffect, useState, type ReactNode } from "react";
import type { AccentRules } from "@mathblocks/math-render";
import type { MathStyle } from "@mathblocks/math-core";
import { parseLatex } from "@mathblocks/math-latex";

/**
 * The building blocks of every Settings page, so the pages look and behave alike: a section is a separated group
 * (heading and a one-line purpose); a row has its label on the left and its control on the right (details in a
 * hint on hover), optionally a live preview; rare options fold under "More".
 */

export function Section({ id, title, purpose, children, more }: { id: string; title: string; purpose: string; children?: ReactNode; more?: ReactNode }) {
  return (
    <section className="set-section" id={`sec-${id}`} aria-labelledby={`sec-${id}-h`}>
      <header className="set-section-head">
        <h3 id={`sec-${id}-h`}>{title}</h3>
        <p className="set-purpose">{purpose}</p>
      </header>
      {children && <div className="set-rows">{children}</div>}
      {more && (
        <details className="set-more">
          <summary>More</summary>
          <div className="set-rows">{more}</div>
        </details>
      )}
    </section>
  );
}

/** One option: label (and its hint on hover) on the left, the control on the right, a preview after it. */
export function Row({ id, label, hint, children, preview }: { id: string; label: string; hint?: string; children: ReactNode; preview?: ReactNode }) {
  return (
    <div className="set-row" id={`opt-${id}`} data-opt={id}>
      <div className="set-label" title={hint}>
        <span>{label}</span>
        {hint && (
          <span className="set-hint" tabIndex={0} role="note" aria-label={hint} title={hint}>
            ?
          </span>
        )}
      </div>
      <div className="set-control">{children}</div>
      {preview !== undefined && <div className="set-preview">{preview}</div>}
    </div>
  );
}

/** On/off. */
export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={checked ? "toggle on" : "toggle"} onClick={() => onChange(!checked)}>
      <span className="toggle-knob" />
    </button>
  );
}

/** A choice. */
export function Select<T extends string | number>({ value, options, onChange, label, disabled }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string; disabled?: boolean }) {
  return (
    <select aria-label={label} value={String(value)} disabled={disabled} onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)![0])}>
      {options.map(([v, l]) => (
        <option key={String(v)} value={String(v)}>
          {l}
        </option>
      ))}
    </select>
  );
}

/**
 * A small live preview: the sample drawn as a Classic picture (as Word gets it), with the given document style
 * and accent rules (both default to the current ones).
 */
export function Drawn({ latex, mathStyle, accents, sizePt = 13, display = false }: { latex: string; mathStyle?: MathStyle; accents?: AccentRules; sizePt?: number; display?: boolean }) {
  const [svg, setSvg] = useState("");
  const key = JSON.stringify([latex, mathStyle?.global ?? null, accents ?? null, sizePt, display]);
  useEffect(() => {
    let live = true;
    void (async () => {
      const [{ renderSvg }, { loadFonts, classicStyle }, { activeStyle }] = await Promise.all([import("@mathblocks/math-render"), import("../lib/render"), import("../lib/docStyle")]);
      const fonts = await loadFonts();
      try {
        const style = accents ? { ...classicStyle(), accents } : classicStyle();
        const r = renderSvg(parseLatex(latex).root, { fonts, style: { ...style, color: "#000000" }, display, sizePt, mathStyle: mathStyle ?? activeStyle() });
        if (live) setSvg(r.svg);
      } catch {
        if (live) setSvg("");
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <span className="set-drawn eq-page" aria-hidden dangerouslySetInnerHTML={{ __html: svg }} />;
}
