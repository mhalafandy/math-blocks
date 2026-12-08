import { TUNED_PROFILE, WORD_DEFAULT_PROFILE, type StyleProfile } from "@mathblocks/math-omml";
import { openDocx, parseRegistry, parseTag, serializeRegistry, type PatchItem } from "@mathblocks/ooxml";
import { planUpdate, type UpdatePlan } from "./linkPlan";
import type { Equation } from "./library/types";
import { chapterOf, docxEquations, type Chapter } from "./thesis";

/**
 * Updating linked copies in chapter files that are not open in Word (M11): the file is read from
 * disk, its out-of-date linked copies get the library's current version, and it is written back in
 * place after a copy goes to the backups folder. A chapter that is open in Word is updated through
 * Word instead (same as saving a new library version), so Word's copy and the file never disagree.
 */

export type Target = UpdatePlan["update"][number];

export interface ChapterPlan {
  /** Copies to replace, per library equation. */
  updates: { block: Pick<Equation, "id" | "name" | "latex" | "display" | "currentVersion">; targets: Target[] }[];
  /** Copies changed directly in Word since MathBlocks last wrote them. */
  conflicts: { block: Pick<Equation, "id" | "name" | "latex" | "display" | "currentVersion">; targets: Target[] }[];
}

export interface ChapterResult {
  replaced: number;
  /** Copies changed in Word that were left as they are. */
  kept: number;
  /** Copies listed but not found when writing (the file changed in between). */
  missing: number;
  /** New file content; null when nothing had to change. */
  docx: Uint8Array | null;
}

export interface Builders {
  /** What propagate() builds for one copy (Flat OPC), in the chapter's own style. */
  build(latex: string, target: Target, tag: string): Promise<string>;
  /** The registry source of a native equation written with this LaTeX (kinds), or null if it needs none. */
  source(latex: string): { latex: string; hash: string } | null;
  profiles: StyleProfile[];
}

type Block = ChapterPlan["updates"][number]["block"];

/** Which linked copies of these library equations in this file need the new version. */
export function planChapter(bytes: Uint8Array, blocks: Block[], profiles: StyleProfile[]): ChapterPlan {
  const pkg = openDocx(bytes);
  const reg = parseRegistry(pkg.registry());
  const read = docxEquations(bytes, chapterOf("chapter.docx"));
  const plan: ChapterPlan = { updates: [], conflicts: [] };
  for (const block of blocks) {
    const tags = [...new Set(read.equations.filter((e) => e.blockId === block.id).map((e) => e.tag))];
    if (!tags.length) continue;
    const instances = tags.map((tag) => ({ tag, flatOpc: pkg.instanceFlatOpc(tag) ?? "" }));
    const p = planUpdate(instances, reg.blocks[block.id]?.latex ?? null, block.latex, profiles);
    if (p.update.length) plan.updates.push({ block, targets: p.update });
    if (p.conflicts.length) plan.conflicts.push({ block, targets: p.conflicts });
  }
  return plan;
}

/** Writes the planned copies (and the conflicting ones when `overwriteEdited`) into the file, and its registry. */
export async function patchChapter(bytes: Uint8Array, plan: ChapterPlan, overwriteEdited: boolean, b: Builders): Promise<ChapterResult> {
  const pkg = openDocx(bytes);
  const reg = parseRegistry(pkg.registry());
  const groups = overwriteEdited ? [...plan.updates, ...plan.conflicts] : plan.updates;
  const items: PatchItem[] = [];
  const written: { tag: string; latex: string; native: boolean }[] = [];
  for (const g of groups) {
    for (const t of g.targets) {
      items.push({ tag: t.tag, flatOpc: await b.build(g.block.latex, t, t.tag) });
      written.push({ tag: t.tag, latex: g.block.latex, native: t.kind === "native" });
    }
  }
  const { replaced, missing } = pkg.replace(items);
  let registryChanged = false;
  for (const g of [...plan.updates, ...plan.conflicts]) {
    const q = g.block;
    const before = reg.blocks[q.id];
    if (!before || before.latex !== q.latex || before.version !== q.currentVersion || before.display !== q.display) {
      reg.blocks[q.id] = { id: q.id, name: q.name, version: q.currentVersion, latex: q.latex, display: q.display };
      registryChanged = true;
    }
  }
  for (const w of written) {
    const id = parseTag(w.tag)?.instanceId;
    if (!id || !replaced.includes(w.tag)) continue;
    const src = w.native ? b.source(w.latex) : null;
    if (src) (reg.sources ??= {})[id] = { id, ...src };
    else if (reg.sources?.[id]) delete reg.sources[id];
    registryChanged = true;
  }
  if (registryChanged) pkg.setRegistry(serializeRegistry(reg));
  const kept = overwriteEdited ? 0 : plan.conflicts.reduce((n, g) => n + g.targets.length, 0);
  return { replaced: replaced.length, kept, missing: missing.length, docx: replaced.length || registryChanged ? pkg.toBytes() : null };
}

/** "2026-12-09 14-05-33", local time: the backup's name. */
const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
};

export interface ChapterOutcome {
  chapter: Chapter;
  replaced: number;
  kept: number;
  viaWord: boolean;
  error?: string;
}

/**
 * Brings the linked copies of `blocks` up to date in each chapter file. Chapters open in Word go
 * through Word (undoable there); the others are changed on disk after a backup.
 */
export async function updateChapters(chapters: Chapter[], blocks: Equation[], onProgress?: (i: number, name: string) => void): Promise<ChapterOutcome[]> {
  const { invoke } = await import("@tauri-apps/api/core");
  const { useApp } = await import("./store");
  const { askConfirm } = await import("../components/Dialogs");
  const { buildInsertion, currentProfile } = await import("./equation");
  const { needsSource, nativeHash } = await import("./nativeSources");
  const { parseStyleXml, parseStyleExtras, userDefaultStyle, STYLE_NS } = await import("./docStyle");
  const app = useApp.getState();

  let open: { fullName: string }[] = [];
  if (app.connector.connected) {
    const { connector } = await import("./connector");
    open = (await connector.request("listDocuments", {}).catch(() => ({ documents: [] }))).documents;
  }
  const openAs = (path: string) => open.find((d) => d.fullName.toLowerCase() === path.toLowerCase())?.fullName;

  const out: ChapterOutcome[] = [];
  for (const [i, chapter] of chapters.entries()) {
    onProgress?.(i, chapter.name);
    try {
      const inWord = openAs(chapter.path);
      if (inWord) {
        const { propagate } = await import("./linking");
        let n = 0;
        for (const q of blocks) n += await propagate(q, null, { onlyDocument: inWord });
        out.push({ chapter, replaced: n, kept: 0, viaWord: true });
        continue;
      }
      const bytes = new Uint8Array(await invoke<ArrayBuffer>("document_read", { path: chapter.path }));
      const pkg = openDocx(bytes);
      // Drawn in the chapter's own style (stored in the file), as Word would draw it there.
      const styleXmlText = pkg.customXml(STYLE_NS);
      const saved = useApp.getState().docStyle;
      const stored = parseStyleXml(styleXmlText);
      // A chapter without a stored style is drawn as an existing document without one is.
      useApp.setState({ docStyle: { document: chapter.path, name: chapter.name, style: stored ?? userDefaultStyle({ existing: true }), stored: !!stored, history: parseStyleExtras(styleXmlText).history } });
      let result: ChapterResult;
      let plan: ChapterPlan;
      try {
        const profiles = [currentProfile(), TUNED_PROFILE, WORD_DEFAULT_PROFILE];
        plan = planChapter(bytes, blocks, profiles);
        let overwrite = false;
        const edited = plan.conflicts.reduce((n, g) => n + g.targets.length, 0);
        if (edited) {
          overwrite = await askConfirm(
            `${edited} linked cop${edited > 1 ? "ies were" : "y was"} changed in Word`,
            `In “${chapter.name}”, ${edited > 1 ? "these copies" : "a copy"} no longer match${edited > 1 ? "" : "es"} the last version MathBlocks wrote, so ${edited > 1 ? "they were" : "it was"} edited directly in Word.\n\nReplace with the library version? Choose Cancel to leave ${edited > 1 ? "them" : "it"} as ${edited > 1 ? "they are" : "it is"}.`,
            "Replace",
            false,
          );
        }
        result = await patchChapter(bytes, plan, overwrite, {
          profiles,
          build: async (latex, t, tag) =>
            (await buildInsertion(latex, t.numbered ? false : t.display, currentProfile(), tag, t.kind === "picture" ? "classic" : t.kind === "native" ? "native" : undefined, t.display)).flatOpc,
          source: (latex) => (needsSource(latex) ? { latex, hash: nativeHash(latex) } : null),
        });
      } finally {
        useApp.setState({ docStyle: saved });
      }
      if (result.docx) {
        await invoke("document_backup", { path: chapter.path, stamp: stamp() });
        await invoke("document_write", result.docx, { headers: { "x-path": encodeURIComponent(chapter.path) } });
      }
      out.push({ chapter, replaced: result.replaced, kept: result.kept, viaWord: false, ...(result.missing ? { error: `${result.missing} cop${result.missing > 1 ? "ies" : "y"} not found` } : {}) });
    } catch (e) {
      out.push({ chapter, replaced: 0, kept: 0, viaWord: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}
