import { PreviewView } from "./PreviewView";
import type { MathNode, Row } from "@mathblocks/math-core";
import { childRows } from "@mathblocks/math-core";
import type { CompiledEquation } from "../lib/equation";
import { useApp, type BottomTab } from "../lib/store";
import { DetailsPanel } from "./DetailsPanel";
import { LatexEditor } from "./LatexEditor";
import { SymbolsPanel } from "./SymbolsPanel";

const TABS: { id: BottomTab; label: string }[] = [
  { id: "latex", label: "LaTeX" },
  { id: "preview", label: "Preview" },
  { id: "details", label: "Library" },
  { id: "symbols", label: "Symbol index" },
  { id: "structure", label: "Structure" },
  { id: "omml", label: "OMML" },
];

/** Collapsible panel under the equation canvas (like VS Code's panel): source and details. */
export function BottomPanel({ eq }: { eq: CompiledEquation }) {
  const tab = useApp((s) => s.bottomTab);
  const open = useApp((s) => s.bottomOpen);
  const setPrefs = useApp((s) => s.setPrefs);
  const problems = eq.diagnostics.length;
  return (
    <section className={open ? "bottom-panel" : "bottom-panel collapsed"} aria-label="LaTeX and details">
      <div className="panel-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={open && tab === t.id}
            className={open && tab === t.id ? "tab active" : "tab"}
            onClick={() => setPrefs(open && tab === t.id ? { bottomOpen: false } : { bottomTab: t.id, bottomOpen: true })}
          >
            {t.label}
            {t.id === "latex" && problems > 0 && <span className={eq.errors ? "badge bad" : "badge warn"}>{problems}</span>}
          </button>
        ))}
        <div className="spacer" />
        <button className="icon-btn" title={open ? "Hide panel (Ctrl+J)" : "Show panel (Ctrl+J)"} onClick={() => setPrefs({ bottomOpen: !open })}>
          {open ? "▾" : "▴"}
        </button>
      </div>
      {open && (
        <div className="panel-body">
          {tab === "latex" && <LatexEditor diagnostics={eq.diagnostics} />}
          {tab === "preview" && <DockedPreview />}
          {tab === "details" && <div className="scroll pad"><DetailsPanel /></div>}
          {tab === "symbols" && <div className="scroll pad"><SymbolsPanel /></div>}
          {tab === "structure" && <div className="scroll pad"><StructureTree root={eq.root} /></div>}
          {tab === "style" && (
            <div className="scroll pad">
              <p className="hint">The Word style settings are in Settings now.</p>
              <button onClick={() => void import("../lib/settingsStore").then((m) => m.openSettings("word"))}>Open Settings → Equation look</button>
            </div>
          )}
          {tab === "omml" && <pre className="code scroll pad">{eq.omml}</pre>}
        </div>
      )}
    </section>
  );
}

function label(n: MathNode): string {
  switch (n.kind) {
    case "ident":
    case "number":
    case "operator":
    case "text":
      return `${n.kind} "${n.text}"${"variant" in n && n.variant ? ` · ${n.variant}` : ""}`;
    case "nary":
      return `large operator ${n.op}`;
    case "function":
      return `function ${n.name}`;
    case "accent":
      return `accent ${n.accent}`;
    case "matrix":
      return `matrix (${n.matrixKind}) ${n.rows.length}×${Math.max(...n.rows.map((r) => r.length))}`;
    case "delimited":
      return `delimiters ${n.open || "·"} ${n.close || "·"}`;
    case "space":
      return `space ${n.width}`;
    case "raw":
      return `⚠ unparsed ${n.latex}`;
    default:
      return n.kind;
  }
}

function StructureTree({ root }: { root: Row }) {
  if (root.children.length === 0) return <p className="empty">Empty equation.</p>;
  return <ul className="tree">{root.children.map((c, i) => <TreeNode key={i} node={c} />)}</ul>;
}

function TreeNode({ node }: { node: MathNode }) {
  if (node.kind === "matrix" || node.kind === "cases" || node.kind === "aligned") {
    return (
      <li>
        <span>{label(node)}</span>
        <ul>
          {node.rows.map((cells, r) => (
            <li key={r}>
              <span className="muted">line {r + 1}</span>
              <ul>
                {cells.map((cell, c) => (
                  <li key={c}>
                    <span className="muted">cell {c + 1}</span>
                    {cell.children.length > 0 && <ul>{cell.children.map((n, i) => <TreeNode key={i} node={n} />)}</ul>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </li>
    );
  }
  const kids = node.kind === "row" ? node.children : childRows(node).flatMap((r) => r.children);
  return (
    <li className={node.kind === "raw" ? "warn" : undefined}>
      <span>{label(node)}</span>
      {kids.length > 0 && <ul>{kids.map((c, i) => <TreeNode key={i} node={c} />)}</ul>}
    </li>
  );
}

/** The Word preview docked under the editor (it widens with the editor); ⧉ pops it out into its own window. */
function DockedPreview() {
  const s = useApp();
  const sizePt = s.docStyle?.stored ? s.docStyle.style.global.sizePt : s.equationSizePt;
  if (!s.previewDocked)
    return (
      <div className="scroll pad">
        <p className="hint">The preview is in its own window.</p>
        <button onClick={() => void import("../lib/previewWindow").then((m) => m.dockPreview())}>Dock it here</button>
      </div>
    );
  return <PreviewView latex={s.latex} display={s.display} numbered={s.numbered} sizePt={sizePt} textWidthPt={s.textWidthPt} onPopOut={() => void import("../lib/previewWindow").then((m) => m.popOutPreview())} />;
}
