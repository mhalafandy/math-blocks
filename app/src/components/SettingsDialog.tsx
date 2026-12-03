import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DEFAULT_PROFILE, PRESETS, STYLE_PRESETS, largeOperatorFont, styleLabel, type MathStyleGlobal, type PresetId } from "@mathblocks/math-core";
import { DEFAULT_ACCENTS, MATHTYPE_ACCENTS } from "@mathblocks/math-render";
import { SymbolListPage } from "./SymbolList";
import { useApp } from "../lib/store";
import { useSettings, type SettingsPage } from "../lib/settingsStore";
import { CONVENTIONS, DEFAULT_FAVORITES, VECTOR_STYLES, vectorLatex, type Convention, type VectorStyle } from "../lib/palette";
import { kindSnippetPrefix, PREFIX_CHARS, setKindSnippetPrefix } from "../lib/snippets";
import { askConfirm, ModalInline } from "./Dialogs";
import { BenchmarkPage } from "./Benchmark";
import { AccentsDialog, useAccents } from "./AccentsDialog";
import { LimitsScriptsDialog, limitsPresetOf, useLimitsScripts, withLimitsScripts } from "./LimitsScriptsDialog";
import { COMPACT_LIMITS_SCRIPTS, DEFAULT_LIMITS_SCRIPTS } from "@mathblocks/math-core";
import { NotationSettings, useNotationSettings } from "./NotationSettings";
import { SnippetsDialog, useSnippets } from "./SnippetsDialog";
import { RecognitionDialog, useRecognition } from "./RecognitionDialog";
import { checkWordKeys, DEFAULT_WORD_KEYS, WORD_KEY_LABELS, type WordKeyName } from "../lib/wordKeys";
import { DocumentStyleDialog, openDocumentStyleHere, useDocumentStyle } from "./DocumentStyleDialog";
import { Drawn, Row, Section, Select, Toggle } from "./SettingsKit";
import { activeNotation, activeStyle, setActiveNotation } from "../lib/docStyle";

/**
 * Settings: six pages (Appearance, Notation, Editing, Word, Backups and updates, Developer tools). Each page has
 * sections built from SettingsKit (heading and purpose, label left / control right, More for rare options, a
 * preview beside visual choices) and "Reset this page". Editors too large for a row open in place ("Edit…",
 * "← Back"). Search finds single options and jumps to them. Every old page name still opens the right place.
 */

type Group = "Appearance" | "Notation" | "Editing" | "Word" | "Backups and updates" | "Developer tools";
const GROUPS: Group[] = ["Appearance", "Notation", "Editing", "Word", "Backups and updates", "Developer tools"];

/** An editor shown in place of its page ("Edit…"); its dialog state is opened while it shows. */
interface Detail {
  group: Group;
  title: string;
  body: () => ReactNode;
  dialog?: { isOpen: () => boolean; open: () => void; close: () => void; subscribe: (f: () => void) => () => void };
  developer?: boolean;
}
const DETAILS: Partial<Record<SettingsPage, Detail>> = {
  docstyle: { group: "Appearance", title: "Document style", body: () => <DocumentStyleDialog />, dialog: { isOpen: () => useDocumentStyle.getState().open, open: () => void openDocumentStyleHere(), close: () => useDocumentStyle.getState().set({ open: false }), subscribe: (f) => useDocumentStyle.subscribe(f) } },
  limits: { group: "Appearance", title: "Limits and scripts: fine-tune", body: () => <LimitsScriptsDialog />, dialog: { isOpen: () => useLimitsScripts.getState().open, open: () => useLimitsScripts.getState().set(true), close: () => useLimitsScripts.getState().set(false), subscribe: (f) => useLimitsScripts.subscribe(f) } },
  accents: { group: "Appearance", title: "Accents: fine-tune", body: () => <AccentsDialog />, dialog: { isOpen: () => useAccents.getState().open, open: () => useAccents.getState().set(true), close: () => useAccents.getState().set(false), subscribe: (f) => useAccents.subscribe(f) } },
  kinds: { group: "Notation", title: "Notation kinds", body: () => <NotationSettings />, dialog: { isOpen: () => useNotationSettings.getState().open, open: () => useNotationSettings.getState().set(true, useNotationSettings.getState().kind), close: () => useNotationSettings.getState().set(false), subscribe: (f) => useNotationSettings.subscribe(f) } },
  symbollist: { group: "Notation", title: "List of symbols: table layout", body: () => <SymbolListPage /> },
  snippets: { group: "Editing", title: "Snippets", body: () => <SnippetsDialog />, dialog: { isOpen: () => useSnippets.getState().open, open: () => useSnippets.getState().set(true), close: () => useSnippets.getState().set(false), subscribe: (f) => useSnippets.subscribe(f) } },
  recognition: { group: "Editing", title: "Screenshot to LaTeX", body: () => <RecognitionDialog />, dialog: { isOpen: () => useRecognition.getState().open, open: () => useRecognition.getState().set({ open: true }), close: () => useRecognition.getState().set({ open: false }), subscribe: (f) => useRecognition.subscribe(f) } },
  benchmark: { group: "Developer tools", title: "Benchmark", body: () => <BenchmarkPage />, developer: true },
};
/** The page (and section) every other old page name opens. */
const PLACES: Partial<Record<SettingsPage, { group: Group; section: string }>> = {
  word: { group: "Appearance", section: "look" },
  numbering: { group: "Notation", section: "numbers" },
  palette: { group: "Editing", section: "palette" },
  editor: { group: "Editing", section: "typing" },
  connection: { group: "Word", section: "connection" },
  wordKeys: { group: "Word", section: "wordkeys" },
  updates: { group: "Backups and updates", section: "updates" },
  backups: { group: "Backups and updates", section: "backups" },
  advanced: { group: "Developer tools", section: "devtools" },
};
const LANDING: Record<Group, SettingsPage> = { Appearance: "word", Notation: "numbering", Editing: "editor", Word: "connection", "Backups and updates": "updates", "Developer tools": "advanced" };

/** Every option, for the search: its row id, page, label and the words it is found by. */
const OPTIONS: { id: string; page: SettingsPage; label: string; keys: string }[] = [
  { id: "look", page: "word", label: "Equation format", keys: "classic picture native word equation look" },
  { id: "size", page: "word", label: "Equation size", keys: "size points pt" },
  { id: "preview", page: "word", label: "Word preview window", keys: "preview true size line width" },
  { id: "spacing", page: "word", label: "Spacing (native)", keys: "spacing profile tuned word default native" },
  { id: "mathfont", page: "word", label: "Math font (native)", keys: "math font cambria latin modern stix native" },
  { id: "vectors-native", page: "word", label: "Vectors (native)", keys: "vector arrow harpoon bold native" },
  { id: "docstyle", page: "word", label: "Document style", keys: "document style italic upright presets rules check" },
  { id: "bigops", page: "word", label: "Large operators font", keys: "large operators integral sum stix xits latin modern symbol" },
  { id: "accents", page: "word", label: "Accents", keys: "accents harpoon arrow hat stroke length" },
  { id: "limits", page: "word", label: "Limits and scripts", keys: "limits subscript superscript index integral sum operator compact placement script size" },
  { id: "kinds", page: "numbering", label: "Notation kinds", keys: "kinds vector matrix frame dyadic tensor notation preset" },
  { id: "rotation", page: "numbering", label: "Rotation notation", keys: "rotation matrix direction cosine attitude quaternion convention collection" },
  { id: "physvec", page: "numbering", label: "Physical vectors", keys: "physical vectors harpoon arrow bold" },
  { id: "numformat", page: "numbering", label: "Number format", keys: "numbering chapter section equation number format" },
  { id: "brackets", page: "numbering", label: "Brackets", keys: "brackets parentheses numbers" },
  { id: "references", page: "numbering", label: "References", keys: "references cross reference number brackets" },
  { id: "separator", page: "numbering", label: "Separator", keys: "separator dot hyphen" },
  { id: "restart", page: "numbering", label: "Restart at", keys: "restart chapter section" },
  { id: "chaptersource", page: "numbering", label: "Chapter numbers from", keys: "chapter headings markers appendix" },
  { id: "symbollist", page: "numbering", label: "List of symbols", keys: "symbols nomenclature list table columns" },
  { id: "stylebar", page: "editor", label: "Style bar over a selection", keys: "style bar floating toolbar context menu quick style" },
  { id: "suggestions", page: "editor", label: "Suggestions from the document", keys: "suggestions document forms autocomplete" },
  { id: "doublespace", page: "editor", label: "Space Space opens the command palette", keys: "space double command palette" },
  { id: "doublespacems", page: "editor", label: "Space Space delay", keys: "space delay milliseconds" },
  { id: "palettepos", page: "editor", label: "Symbol palette position", keys: "palette symbols position top right" },
  { id: "paletteclear", page: "editor", label: "Recent symbols and quick access", keys: "palette recent quick access favourites reset hints" },
  { id: "snippets", page: "editor", label: "Snippets", keys: "snippets triggers tab" },
  { id: "kindprefix", page: "editor", label: "Kind snippet prefix", keys: "prefix kind snippets ;pv" },
  { id: "recognition", page: "editor", label: "Screenshot to LaTeX", keys: "screenshot picture recognition api key ocr image" },
  { id: "shortcutsheet", page: "editor", label: "Keyboard shortcuts sheet", keys: "keyboard shortcuts sheet f1 latex commands" },
  { id: "status", page: "connection", label: "Word connection", keys: "word add-in connection status" },
  { id: "confirm", page: "connection", label: "Ask before whole-document commands", keys: "ask confirm whole document convert repair apply" },
  ...(Object.keys(WORD_KEY_LABELS) as WordKeyName[]).map((k) => ({ id: `wk-${k}`, page: "wordKeys" as SettingsPage, label: `Word shortcut: ${WORD_KEY_LABELS[k]}`, keys: `word shortcut keyboard ctrl alt ${k}` })),
  { id: "version", page: "updates", label: "This version", keys: "version build" },
  { id: "channel", page: "updates", label: "Update channel", keys: "channel stable test updates" },
  { id: "checknow", page: "updates", label: "Check for updates", keys: "update check download" },
  { id: "rollback", page: "updates", label: "Roll back", keys: "roll back previous stable" },
  { id: "backupsfolder", page: "backups", label: "Backups folder", keys: "backup copy restore folder" },
  { id: "devtools", page: "advanced", label: "Developer tools", keys: "developer tools tests diagnose" },
  { id: "selftest", page: "advanced", label: "Word self-test", keys: "self-test core full test" },
  { id: "longtests", page: "advanced", label: "Soak and large-document tests", keys: "soak large document thesis-size test" },
  { id: "measure", page: "advanced", label: "Benchmark and font comparison", keys: "benchmark speed large operators compare fonts" },
];

const run = (f: () => Promise<unknown>) => void f().catch((e: unknown) => useApp.getState().notify(e instanceof Error ? e.message : String(e), "error"));
const SAMPLE = "\\int_0^1 f(x)\\,dx=\\vec{v}_i";

// ------------------------------------------------------------------ Appearance

function AppearancePage({ go }: { go: (p: SettingsPage) => void }) {
  const s = useApp();
  const sizePt = s.docStyle?.stored ? s.docStyle.style.global.sizePt : s.equationSizePt;
  const style = activeStyle();
  const opsFont = largeOperatorFont(style, "∫");
  const opsChoice = opsFont === "stix-two" && largeOperatorFont(style, "∮") === "xits" ? "stix-xits" : opsFont;
  const OPS: [string, string, Pick<MathStyleGlobal, "largeOperators" | "largeOperatorGroups">][] = [
    ["current", "Symbol", { largeOperators: "current" }],
    ["latin-modern", "Latin Modern Math", { largeOperators: "latin-modern" }],
    ["stix-two", "STIX Two Math", { largeOperators: "stix-two" }],
    ["xits", "XITS Math", { largeOperators: "xits" }],
    ["stix-xits", "STIX Two Math, contour integrals XITS Math", { largeOperators: "stix-two", largeOperatorGroups: { contour: "xits" } }],
  ];
  const withOps = (v: string) => {
    const o = OPS.find(([id]) => id === v)![2];
    const global = { ...style.global, largeOperators: o.largeOperators, largeOperatorGroups: o.largeOperatorGroups };
    if (!o.largeOperatorGroups) delete global.largeOperatorGroups;
    return { ...style, global };
  };
  const accentPreset = JSON.stringify(s.accentRules) === JSON.stringify(MATHTYPE_ACCENTS) ? "thin" : JSON.stringify(s.accentRules) === JSON.stringify(DEFAULT_ACCENTS) ? "default" : "custom";
  return (
    <>
      <Section
        id="look"
        title="Equations in Word"
        purpose="What MathBlocks writes into the document."
        more={
          s.look === "native" ? (
            <>
              <Row id="spacing" label="Spacing" hint="How native equations are spaced: MathBlocks' tuned spacing or Word's own.">
                <Select label="Spacing" value={s.profileBase} options={[["tuned", "MathBlocks tuned"], ["word-default", "Word default"]]} onChange={(v) => s.setPrefs({ profileBase: v })} />
              </Row>
              <Row id="mathfont" label="Math font" hint="Fonts other than Cambria Math must be installed on every PC that opens the document." preview={<span className="set-sample" style={{ fontFamily: `"${s.mathFont}"` }}>∫ x² + α</span>}>
                <Select label="Math font" value={s.mathFont} options={["Cambria Math", "Latin Modern Math", "STIX Two Math", "XITS Math", "Asana Math"].map((f) => [f, f] as [string, string])} onChange={(v) => s.setPrefs({ mathFont: v })} />
              </Row>
              <Row id="vectors-native" label="Vectors" hint="How vectors are written in native equations.">
                <Select label="Vectors" value={s.vectorStyle} options={[["arrow", "Arrow accent (v⃗)"], ["harpoon", "Harpoon accent (v⃑)"], ["bold", "Bold upright (𝐯)"], ["bold-italic", "Bold italic (𝒗)"]]} onChange={(v) => s.setPrefs({ vectorStyle: v })} />
              </Row>
            </>
          ) : (
            <p className="hint set-note">Spacing, math font and vectors apply to native Word equations only.</p>
          )
        }
      >
        <Row id="look" label="Format" hint="Classic: a picture drawn by MathBlocks with Times New Roman and Symbol, the same on every PC (double-click it in Word to edit). Native: a Word equation, editable with Word's tools." preview={s.look === "classic" ? <Drawn latex={SAMPLE} sizePt={sizePt} /> : <span className="set-sample" style={{ fontFamily: `"${s.mathFont}"` }}>∫₀¹ f(x) dx</span>}>
          <Select label="Format" value={s.look} options={[["classic", "Classic picture"], ["native", "Native Word equation"]]} onChange={(v) => s.setPrefs({ look: v })} />
        </Row>
        {s.look === "classic" && (
          <Row id="size" label="Size" hint={s.docStyle?.stored ? "This document has its own style: the size is kept in it." : "Equation size in points (12 pt matches body text in most documents)."}>
            <Select
              label="Size"
              value={sizePt}
              options={[10, 10.5, 11, 12, 14, 16].map((n) => [n, `${n} pt${n === 12 ? " (default)" : ""}`] as [number, string])}
              onChange={(n) => {
                if (s.docStyle?.stored) void import("../lib/docStyle").then((m) => m.updateActiveStyle((st) => ({ ...st, sizePt: n })));
                else s.setPrefs({ equationSizePt: n });
              }}
            />
          </Row>
        )}
        <Row id="preview" label="Word preview window" hint="The equation exactly as Word gets it, at true size and zoomable, with the line width (Ctrl+Alt+P).">
          <button onClick={() => run(() => import("../lib/previewWindow").then((m) => m.togglePreview()))}>Open</button>
        </Row>
      </Section>
      <Section id="docstyle" title="Document style" purpose="Which letters are italic or upright, in this document.">
        <Row id="docstyle" label="Style" hint="The style travels with the document; Check finds equations that do not follow it." preview={<Drawn latex={"e^{i\\pi}+\\sin x=\\mathrm{d}y"} />}>
          <span className="set-value">{styleLabel(style, [...STYLE_PRESETS, ...s.stylePresets])}</span>
          <button onClick={() => go("docstyle")}>Edit…</button>
          <button onClick={() => run(() => import("./CheckStyleDialog").then((m) => m.openCheckStyle()))}>Check the document…</button>
        </Row>
      </Section>
      <Section id="bigops" title="Large operators" purpose="The font of ∫ ∮ ∑ ∏ in Classic pictures (part of the document style).">
        <Row id="bigops" label="Font" hint="Apply style redraws the equations already in the document." preview={<Drawn latex={"\\int_0^1\\oint_C\\sum_{k=1}^{n}"} mathStyle={withOps(opsChoice)} display />}>
          <Select
            label="Large operators font"
            value={opsChoice}
            options={OPS.map(([id, label]) => [id, label] as [string, string])}
            onChange={(v) => run(async () => (await import("../lib/docStyle")).saveDocumentStyle(withOps(v)))}
          />
        </Row>
      </Section>
      <Section id="accents" title="Accents" purpose="How harpoons, arrows and hats sit over letters in Classic pictures.">
        <Row id="accents" label="Preset" hint="Default: stroke 1.5 × standard, the harpoon's length fits the letter. Thin: standard stroke, one fixed length." preview={<Drawn latex={"\\overrightharpoon{\\mathbf{r}}+\\vec{v}+\\hat{x}"} />}>
          <Select
            label="Accent preset"
            value={accentPreset}
            options={[["default", "Default: heavier, fits the letter"], ["thin", "Thin, fixed length"], ...(accentPreset === "custom" ? ([["custom", "Fine-tuned"]] as [string, string][]) : [])]}
            onChange={(v) => v !== "custom" && s.setPrefs({ accentRules: v === "thin" ? MATHTYPE_ACCENTS : DEFAULT_ACCENTS })}
          />
          <button onClick={() => go("accents")}>Fine-tune…</button>
        </Row>
      </Section>
      <Section id="limits" title="Limits and scripts" purpose="Where operator limits and sub/superscripts sit (part of the document style: the editor and the Word pictures follow it).">
        <Row id="limits" label="Preset" hint="Default: the standard placement. Compact: limits close to the operator, scripts tight. Fine-tune sets each group and the scripts; Save and redraw applies it to the document." preview={<Drawn latex={"\\int_{V} x^2\\,dV + \\sum_{i=1}^{n} \\vec{b}_i^2"} mathStyle={style} display />}>
          <Select
            label="Limits and scripts preset"
            value={limitsPresetOf(style.global.limitsScripts)}
            options={[["default", "Default"], ["compact", "Compact"], ...(limitsPresetOf(style.global.limitsScripts) === "custom" ? ([["custom", "Custom"]] as [string, string][]) : [])]}
            onChange={(v) => v !== "custom" && run(async () => (await import("../lib/docStyle")).saveDocumentStyle(withLimitsScripts(style, v === "compact" ? COMPACT_LIMITS_SCRIPTS : DEFAULT_LIMITS_SCRIPTS)))}
          />
          <button onClick={() => go("limits")}>Fine-tune…</button>
          {/* Only when the style has the setting: with the standard placement there is nothing to reset. */}
          {style.global.limitsScripts && (
            <button title="Back to the standard placement (the setting is removed from the style)" onClick={() => run(async () => (await import("../lib/docStyle")).saveDocumentStyle(withLimitsScripts(style, null)))}>
              Reset
            </button>
          )}
        </Row>
      </Section>
    </>
  );
}

// ------------------------------------------------------------------ Notation

function NotationPage({ go }: { go: (p: SettingsPage) => void }) {
  const s = useApp();
  const profile = activeNotation();
  const ns = s.numberStyle;
  const setNs = (patch: Partial<typeof ns>) => {
    const next = { ...ns, ...patch };
    next.chapter = (next.parts ?? (ns.chapter ? "chapter" : "eq")) !== "eq";
    s.setPrefs({ numberStyle: next });
  };
  const parts = ns.parts ?? (ns.chapter ? "chapter" : "eq");
  const sep = ns.separator ?? ".";
  const sample = `${ns.open}${parts === "section" ? `2${sep}3${sep}` : parts === "chapter" ? `2${sep}` : ""}4${ns.close}`;
  return (
    <>
      <Section id="kinds" title="Notation kinds" purpose="Vectors, matrices, frames…: how each kind of symbol is drawn.">
        <Row id="kinds" label="Preset" hint="A preset sets every kind's look; each kind can be changed on its own in the editor." preview={<Drawn latex={"\\pvec{r}+\\cmat{v}+\\uvec{e}"} />}>
          <Select label="Notation preset" value={profile.preset} options={(Object.keys(PRESETS) as PresetId[]).map((p) => [p, PRESETS[p].name] as [PresetId, string])} onChange={(v) => setActiveNotation({ ...profile, preset: v })} />
          <button onClick={() => go("kinds")}>Edit kinds…</button>
        </Row>
      </Section>
      <Section id="rotation" title="Rotation notation" purpose="How the Rotational dynamics collection in the palette writes its symbols.">
        <Row id="rotation" label="Notation" hint="Rotation matrices, cross matrices and quaternions in the collection's templates.">
          <Select label="Rotation notation" value={s.spacecraftConvention} options={Object.entries(CONVENTIONS) as [Convention, string][]} onChange={(v) => s.setPrefs({ spacecraftConvention: v })} />
        </Row>
        <Row id="physvec" label="Physical vectors" hint="How the collection writes vectors (r, ω, h…)." preview={<Drawn latex={vectorLatex("r", s.spacecraftVector)} />}>
          <Select label="Physical vectors" value={s.spacecraftVector} options={Object.entries(VECTOR_STYLES) as [VectorStyle, string][]} onChange={(v) => s.setPrefs({ spacecraftVector: v })} />
        </Row>
      </Section>
      <Section
        id="numbers"
        title="Equation numbers"
        purpose="How numbered equations and their references read."
        more={
          parts !== "eq" ? (
            <>
              <Row id="separator" label="Separator">
                <Select label="Separator" value={sep} options={[[".", ". (2.4)"], ["-", "- (2-4)"]]} onChange={(v) => setNs({ separator: v })} />
              </Row>
              {parts === "section" && (
                <Row id="restart" label="Restart at each">
                  <Select label="Restart at each" value={ns.restart ?? "chapter"} options={[["chapter", "chapter"], ["section", "section"]]} onChange={(v) => setNs({ restart: v })} />
                </Row>
              )}
              <Row id="chaptersource" label="Chapter numbers from" hint="Word's heading numbering (Heading 1/2; appendix headings numbered A, B… give (A.1)), or hidden MathBlocks chapter markers (Ctrl+K → Insert equation chapter marker).">
                <Select label="Chapter numbers from" value={ns.source ?? "headings"} options={[["headings", "Word's heading numbering"], ["markers", "MathBlocks chapter markers"]]} onChange={(v) => setNs({ source: v })} />
              </Row>
            </>
          ) : (
            <p className="hint set-note">Separator and chapter numbering apply to chapter or section numbers.</p>
          )
        }
      >
        <Row id="numformat" label="Format" hint="New settings apply to new numbers; Ctrl+K → Upgrade numbering rebuilds the existing ones." preview={<span className="set-sample">{sample}</span>}>
          <Select label="Number format" value={parts} options={[["eq", "1 (equation)"], ["chapter", "1.1 (chapter.equation)"], ["section", "1.2.3 (chapter.section.equation)"]]} onChange={(v) => setNs({ parts: v })} />
        </Row>
        <Row id="brackets" label="Brackets">
          <Select label="Brackets" value={`${ns.open}${ns.close}`} options={[["()", "( )"], ["[]", "[ ]"], ["", "none"]]} onChange={(v) => setNs({ open: v[0] ?? "", close: v[1] ?? "" })} />
        </Row>
        <Row id="references" label="References" hint="A reference with brackets reads (2.4); number only reads 2.4 (for “Eq. 2.4”).">
          <Select label="References" value={ns.references ?? "brackets"} options={[["brackets", "with brackets"], ["number", "number only"]]} onChange={(v) => setNs({ references: v })} />
        </Row>
      </Section>
      <Section id="symbollist" title="List of symbols" purpose="The table of symbols the add-in writes into the document.">
        <Row id="symbollist" label="Table layout" hint="Columns, grouping and sorting of the list of symbols.">
          <button onClick={() => go("symbollist")}>Edit…</button>
        </Row>
      </Section>
    </>
  );
}

// ------------------------------------------------------------------ Editing

function EditingPage({ go }: { go: (p: SettingsPage) => void }) {
  const s = useApp();
  const [prefix, setPrefix] = useState(kindSnippetPrefix());
  return (
    <>
      <Section
        id="typing"
        title="Typing"
        purpose="Help while you write an equation."
        more={
          <Row id="doublespacems" label="Space Space delay" hint="The longest pause between the two Spaces.">
            <input aria-label="Space Space delay" type="number" min={150} max={800} step={25} value={s.doubleSpaceMs} disabled={!s.doubleSpace} onChange={(e) => s.setPrefs({ doubleSpaceMs: Math.max(150, Math.min(800, Number(e.target.value) || 300)) })} /> ms
          </Row>
        }
      >
        <Row id="editorlook" label="Editor looks like Word" hint="The editor draws the equation exactly as Word gets it (document style, fonts, accents, limits and spacing). Off: MathLive's own drawing, with TeX fonts.">
          <Toggle label="Editor looks like Word" checked={s.editorLook !== "mathlive"} onChange={(on) => s.setPrefs({ editorLook: on ? "picture" : "mathlive" })} />
        </Row>
        <Row id="stylebar" label="Style bar over a selection" hint="Bold, italic/upright, accents, Make → kind, Plain, Style… over a selection or a kind. Off, the same actions are in the right-click menu.">
          <Toggle label="Style bar over a selection" checked={s.quickStyleBar} onChange={(on) => s.setPrefs({ quickStyleBar: on })} />
        </Row>
        <Row id="suggestions" label="Suggestions from the document" hint="After a letter, the forms of that symbol the open document already uses, most used first; Tab takes the first.">
          <Toggle label="Suggestions from the document" checked={s.docSuggestions} onChange={(on) => s.setPrefs({ docSuggestions: on })} />
        </Row>
        <Row id="doublespace" label="Space Space opens the command palette" hint="Only outside every structure; Ctrl+K always opens it.">
          <Toggle label="Space Space opens the command palette" checked={s.doubleSpace} onChange={(on) => s.setPrefs({ doubleSpace: on })} />
        </Row>
      </Section>
      <Section
        id="palette"
        title="Symbol palette"
        purpose="Where the symbols are and what they remember."
        more={
          <Row id="paletteclear" label="Recent and quick access" hint="Recent keeps the last 16 symbols; search ranks the ones you use most first. Right-click a symbol to pin it.">
            <button onClick={() => (s.setPrefs({ favorites: DEFAULT_FAVORITES }), s.notify("Quick access: back to the default symbols."))}>Reset quick access</button>
            <button onClick={() => (s.setPrefs({ recents: [], paletteUse: {} }), s.notify("Recent symbols and use counts cleared."))}>Clear Recent</button>
            <button onClick={() => (s.setPrefs({ paletteHints: [] }), s.notify("The “Faster: …” hints show again."))}>Show the hints again</button>
          </Row>
        }
      >
        <Row id="palettepos" label="Position">
          <Select label="Symbol palette position" value={s.paletteLocation} options={[["right", "Right-hand panel"], ["top", "Above the editor"]]} onChange={(v) => s.setPrefs({ paletteLocation: v, rightOpen: true })} />
        </Row>
      </Section>
      <Section id="snippets" title="Snippets" purpose="A short trigger and Tab becomes a longer expression.">
        <Row id="snippets" label="Snippets" hint="ddt, pdv, mat3… and your own.">
          <button onClick={() => go("snippets")}>Edit snippets…</button>
        </Row>
        <Row id="kindprefix" label="Kind snippet prefix" hint="Type the prefix and the kind's short name, then Tab (;pv Tab → physical vector).">
          <Select
            label="Kind snippet prefix"
            value={prefix}
            options={[...PREFIX_CHARS, ""].map((c) => [c, c ? `${c}  (${c}pv)` : "none  (pv)"] as [string, string])}
            onChange={(v) => {
              setKindSnippetPrefix(v);
              setPrefix(v);
            }}
          />
        </Row>
      </Section>
      <Section id="recognition" title="Screenshot to LaTeX" purpose="Turn a picture of an equation into LaTeX." more={<Row id="shortcutsheet" label="Keyboard shortcuts sheet" hint="Every shortcut and LaTeX command (F1)."><button onClick={() => run(() => import("./ShortcutsDialog").then((m) => m.openShortcuts()))}>Show</button></Row>}>
        <Row id="recognition" label="Recognition service" hint="The service and its API key.">
          <button onClick={() => go("recognition")}>Set up…</button>
        </Row>
      </Section>
    </>
  );
}

// ------------------------------------------------------------------ Word

function WordPage() {
  const s = useApp();
  const keys = { ...DEFAULT_WORD_KEYS, ...s.wordKeys };
  const set = (name: WordKeyName, v: string) => s.setPrefs({ wordKeys: { ...keys, [name]: v } });
  return (
    <>
      <Section id="connection" title="Connection" purpose="MathBlocks and its add-in in Word.">
        <Row id="status" label="Status">
          <span className={s.connector.connected ? "set-value good" : "set-value"}>{s.connector.connected ? `Connected to Word${s.connector.hostVersion ? ` (${s.connector.hostVersion})` : ""}` : s.connector.available ? "Not connected: start Word" : "Browser preview: no Word here"}</span>
        </Row>
        <Row id="confirm" label="Ask before whole-document commands" hint="Convert, Repair, Apply style… show what they will do first.">
          <Toggle label="Ask before whole-document commands" checked={s.confirmWordCommands} onChange={(on) => s.setPrefs({ confirmWordCommands: on })} />
        </Row>
      </Section>
      <Section id="wordkeys" title="Word shortcuts" purpose="Ctrl+Alt and a key under the right hand, pressed in Word.">
        {(Object.keys(WORD_KEY_LABELS) as WordKeyName[]).map((name) => {
          const problem = checkWordKeys(keys[name] ?? "");
          const twin = (Object.keys(keys) as WordKeyName[]).find((o) => o !== name && keys[o] && keys[o]!.toLowerCase() === (keys[name] ?? "").toLowerCase());
          const issue = problem ?? (twin ? `Also used for: ${WORD_KEY_LABELS[twin]}` : null);
          return (
            <Row key={name} id={`wk-${name}`} label={WORD_KEY_LABELS[name]} hint="Not with Shift, no function keys; empty switches it off. Other commands: Alt, Q and the letter on the MathBlocks tab.">
              <input type="text" aria-label={WORD_KEY_LABELS[name]} value={keys[name] ?? ""} spellCheck={false} className="set-keys" aria-invalid={!!issue} onChange={(e) => set(name, e.target.value)} />
              {issue && <span className="set-issue">{issue}</span>}
            </Row>
          );
        })}
      </Section>
    </>
  );
}

// ------------------------------------------------------------------ Backups and updates

function UpdatesPage() {
  const s = useApp();
  const u = s.update;
  return (
    <>
      <Section
        id="updates"
        title="Updates"
        purpose="Which builds this PC installs."
        more={
          <Row id="rollback" label="Roll back" hint="Installs the stable build before the current stable one (asks first).">
            <button onClick={() => run(() => import("../lib/updates").then((m) => m.rollbackToPreviousStable()))}>Roll back to the previous stable build</button>
          </Row>
        }
      >
        <Row id="version" label="This version">
          <span className="set-value">{u.currentVersion ?? "—"}</span>
        </Row>
        <Row id="channel" label="Channel" hint="Stable: builds that passed the self-test on your PC. Test: every new build as soon as it is built (the status bar says “test build”).">
          <Select label="Update channel" value={s.updateChannel} options={[["stable", "Stable (recommended)"], ["test", "Test"]]} onChange={(v) => s.setPrefs({ updateChannel: v })} />
        </Row>
        <Row id="checknow" label="Check for updates" hint="Checked at start and every 2 hours; an update downloads in the background and installs on restart.">
          <button onClick={() => run(() => import("../lib/updates").then((m) => m.checkForUpdate(true)))}>Check now</button>
          <span className="hint">{u.status === "ready" ? `${u.newVersion} is ready: restart to install` : u.status === "downloading" ? `downloading ${u.newVersion}…` : ""}</span>
        </Row>
      </Section>
      <Section id="backups" title="Backups" purpose="A copy of the document before every whole-document change.">
        <Row id="backupsfolder" label="Backups folder" hint="Convert, Repair, Apply style, Convert numbering… save a copy first; old copies are removed after the retention period.">
          <button
            onClick={() =>
              run(async () => {
                const { invoke } = await import("@tauri-apps/api/core");
                await invoke<string>("backups_open");
              })
            }
          >
            Open
          </button>
        </Row>
      </Section>
    </>
  );
}

// ------------------------------------------------------------------ Developer tools

function DeveloperPage({ go }: { go: (p: SettingsPage) => void }) {
  const s = useApp();
  const noWord = !s.connector.connected;
  const why = noWord ? "Needs Word with the MathBlocks add-in." : undefined;
  return (
    <>
      <Section id="devtools" title="Tests and diagnostics" purpose="Tests and measurements for diagnosing a problem.">
        <Row id="devtools" label="Show developer tools" hint="Shows the tests here, in Ctrl+K and on the ribbon; off, the add-in refuses test requests.">
          <Toggle label="Developer tools" checked={s.developerTools} onChange={(on) => s.setPrefs({ developerTools: on })} />
        </Row>
      </Section>
      {s.developerTools && (
        <>
          <Section id="selftest" title="Self-tests" purpose="Every MathBlocks operation in Word, on test documents (yours are not touched).">
            <Row id="selftest" label="Word self-test" hint={why ?? "Core: the stable channel's gate (~12 min). Full: every section (~30 min)."}>
              <button className="primary" disabled={noWord} data-action="selftest-core" onClick={() => run(() => import("../lib/selfTest").then((m) => m.runWordSelfTest()))}>
                Run core (~12 min)
              </button>
              <button disabled={noWord} data-action="selftest-full" onClick={() => run(() => import("../lib/selfTest").then((m) => m.runWordSelfTest({ full: true })))}>
                Run full (~30 min)
              </button>
              {noWord && <span className="set-value">Needs Word with the MathBlocks add-in</span>}
            </Row>
          </Section>
          <Section id="longtests" title="Long tests" purpose="Many operations in a row, on their own documents.">
            <Row id="longtests" label="Soak and large document" hint={why ?? "Soak: 1000 random operations (~30 min). Large document: about 300 pages through every whole-document operation (20–40 min)."}>
              <button disabled={noWord} data-action="soak" onClick={() => run(() => import("../lib/soakTest").then((m) => m.soakTestCommand()))}>
                Soak test…
              </button>
              <button disabled={noWord} data-action="large-document" onClick={() => run(() => import("../lib/thesisTest").then((m) => m.thesisTestCommand()))}>
                Large-document test…
              </button>
              {noWord && <span className="set-value">Needs Word with the MathBlocks add-in</span>}
            </Row>
          </Section>
          <Section id="measure" title="Measurements" purpose="Speed, and the large operators in each bundled font.">
            <Row id="measure" label="Benchmark and fonts">
              <button data-action="benchmark" onClick={() => go("benchmark")}>
                Benchmark…
              </button>
              <button data-action="compare-fonts" onClick={() => run(() => import("./LargeOperatorsSheet").then((m) => m.openLargeOperatorsSheet()))}>
                Compare the fonts…
              </button>
            </Row>
          </Section>
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ Reset this page

/** What "Reset this page" puts back, per page (document-specific settings stay with the document). */
const RESETS: Record<Group, { what: string; run: () => void }> = {
  Appearance: { what: "the equation format and size, native spacing, math font and vectors, and the accents. The document style and its large operators stay (they belong to the document).", run: () => useApp.getState().setPrefs({ look: "classic", equationSizePt: 12, profileBase: "tuned", mathFont: "Latin Modern Math", vectorStyle: "arrow", accentRules: DEFAULT_ACCENTS }) },
  Notation: { what: "the notation preset, the rotation notation and physical vectors, and the equation numbers. Your own kinds stay.", run: () => useApp.getState().setPrefs({ notationProfile: DEFAULT_PROFILE, spacecraftConvention: "hughes", spacecraftVector: "harpoon", numberStyle: { open: "(", close: ")", chapter: false } }) },
  Editing: {
    what: "the style bar, document suggestions, Space Space and its delay, the palette position and the kind snippet prefix. Your snippets stay.",
    run: () => {
      useApp.getState().setPrefs({ quickStyleBar: true, docSuggestions: true, doubleSpace: true, doubleSpaceMs: 300, paletteLocation: "right" });
      setKindSnippetPrefix(";");
    },
  },
  Word: { what: "“Ask before whole-document commands” and the six Word shortcuts.", run: () => useApp.getState().setPrefs({ confirmWordCommands: true, wordKeys: { ...DEFAULT_WORD_KEYS } }) },
  "Backups and updates": { what: "the update channel (Stable).", run: () => useApp.getState().setPrefs({ updateChannel: "stable" }) },
  "Developer tools": { what: "developer tools (off).", run: () => useApp.getState().setPrefs({ developerTools: false }) },
};

// ------------------------------------------------------------------ the window

const SIZE_KEY = "mathblocks.settings.size";
const PAGES: Record<Group, (p: { go: (page: SettingsPage) => void }) => ReactNode> = {
  Appearance: (p) => <AppearancePage {...p} />,
  Notation: (p) => <NotationPage {...p} />,
  Editing: (p) => <EditingPage {...p} />,
  Word: () => <WordPage />,
  "Backups and updates": () => <UpdatesPage />,
  "Developer tools": (p) => <DeveloperPage {...p} />,
};

export function SettingsDialog() {
  const { open, page, focus, set } = useSettings();
  const [query, setQuery] = useState("");
  const developer = useApp((s) => s.developerTools);
  const detail = DETAILS[page] && (!DETAILS[page]!.developer || developer) ? DETAILS[page]! : undefined;
  const place = PLACES[page];
  const group: Group = detail?.group ?? place?.group ?? "Appearance";
  const go = (p: SettingsPage) => set({ page: p, focus: null });
  const close = () => {
    for (const d of Object.values(DETAILS)) if (d?.dialog?.isOpen()) d.dialog.close();
    set({ open: false, focus: null });
  };
  // An editor shown in place: its dialog state opened while it shows; its own Close (or Cancel) goes back.
  useEffect(() => {
    const d = detail?.dialog;
    if (!open || !d) return;
    let shown = false;
    if (!d.isOpen()) d.open();
    if (d.isOpen()) shown = true;
    const off = d.subscribe(() => {
      if (d.isOpen()) shown = true;
      else if (shown) set({ page: LANDING[group] });
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, page]);
  // A section or a searched option: scrolled into view; an option is highlighted for a moment.
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const target = focus ? `#opt-${CSS.escape(focus)}` : place && page !== LANDING[group] ? `#sec-${place.section}` : null;
    const goTo = () => {
      const body = bodyRef.current;
      if (!body) return;
      if (!target) return void (body.scrollTop = 0);
      const el = body.querySelector(target) as HTMLElement | null;
      if (!el) return;
      // An option folded under More: the fold opens.
      const fold = el.closest("details");
      if (fold && !fold.open) fold.open = true;
      el.scrollIntoView({ block: focus ? "center" : "start" });
      if (focus) {
        el.classList.remove("set-found");
        void el.offsetWidth;
        el.classList.add("set-found");
      }
    };
    requestAnimationFrame(goTo);
    const t = setTimeout(goTo, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, page, focus]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && (detail ? set({ page: LANDING[group] }) : close());
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, page]);
  const winRef = useRef<HTMLDivElement>(null);
  const savedSize = useMemo(() => {
    try {
      const v = JSON.parse(localStorage.getItem(SIZE_KEY) ?? "null") as { w: number; h: number } | null;
      return v && v.w > 300 && v.h > 200 ? { width: v.w, height: v.h } : undefined;
    } catch {
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    const el = winRef.current;
    if (!open || !el || typeof ResizeObserver === "undefined") return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) return void (first = false);
      try {
        localStorage.setItem(SIZE_KEY, JSON.stringify({ w: Math.round(el.offsetWidth), h: Math.round(el.offsetHeight) }));
      } catch {
        // Not remembered.
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const visible = OPTIONS.filter((o) => developer || PLACES[o.page]?.group !== "Developer tools" || o.id === "devtools");
    return visible.filter((o) => q.split(/\s+/).every((w) => `${o.label} ${o.keys}`.toLowerCase().includes(w))).slice(0, 12);
  }, [query, developer]);
  if (!open) return null;
  const pick = (o: (typeof OPTIONS)[number]) => {
    set({ page: o.page, focus: o.id });
    setQuery("");
  };
  const reset = async () => {
    const r = RESETS[group];
    if (await askConfirm(`Reset “${group}” to defaults?`, `This puts back ${r.what}`, "Reset", false)) r.run();
  };
  return (
    <div className="modal-backdrop settings-backdrop" onMouseDown={close}>
      <div className="settings-window" ref={winRef} style={savedSize} role="dialog" aria-modal="true" aria-label="Settings" onMouseDown={(e) => e.stopPropagation()}>
        <nav className="settings-side">
          <input className="settings-search" type="search" placeholder="Search settings…" value={query} autoFocus onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && matches[0] && pick(matches[0])} />
          {query.trim()
            ? matches.map((o) => (
                <button key={o.id} className="settings-result" onClick={() => pick(o)}>
                  <span>{o.label}</span>
                  <span className="muted">{PLACES[o.page]?.group}</span>
                </button>
              ))
            : GROUPS.map((g) => (
                <button key={g} className={g === group ? "on" : undefined} aria-current={g === group ? "page" : undefined} onClick={() => go(LANDING[g])}>
                  {g}
                </button>
              ))}
          {query.trim() && !matches.length && <p className="hint">No setting matches “{query}”.</p>}
        </nav>
        <div className="settings-main">
          <div className="settings-head">
            {detail ? (
              <button className="link-button settings-back" onClick={() => go(LANDING[group])}>
                ← {group}
              </button>
            ) : (
              <h2>{group}</h2>
            )}
            <div className="spacer" />
            <button className="icon-btn" title="Close (Esc)" aria-label="Close settings" onClick={close}>
              ✕
            </button>
          </div>
          <div className="settings-body" ref={bodyRef}>
            {detail ? (
              <ModalInline.Provider value={true}>
                <div className="settings-detail" data-detail={page}>
                  {detail.body()}
                </div>
              </ModalInline.Provider>
            ) : (
              <>
                {PAGES[group]({ go })}
                <div className="set-page-foot">
                  <button className="link-button" onClick={() => void reset()}>
                    Reset this page to defaults
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
