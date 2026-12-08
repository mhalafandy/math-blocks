import { describe, expect, it } from "vitest";
import { parseLatex } from "@mathblocks/math-latex";
import { toOmml, WORD_DEFAULT_PROFILE } from "@mathblocks/math-omml";
import { buildDocx, contentControl, flatOpc, formatTag, openDocx, paragraph, parseRegistry, REGISTRY_NS, serializeRegistry, textRun } from "@mathblocks/ooxml";
import { patchChapter, planChapter, type Builders } from "./closedUpdate";
import { chapterOf, docxEquations } from "./thesis";

// Generic test content only.
const BLOCK = "BLOCK1BLOCK1BLOC";
const tag = (n: number) => formatTag({ blockId: BLOCK, instanceId: `inst0000000${n}` });
const native = (t: string, latex: string) => contentControl(toOmml(parseLatex(latex).root, { display: false, profile: WORD_DEFAULT_PROFILE }), { tag: t, title: "MathBlocks equation" });
const block = { id: BLOCK, name: "Force", latex: "F=m\\ddot{x}", display: false, currentVersion: 2 };

function chapter(): Uint8Array {
  const reg = parseRegistry(null);
  reg.blocks[BLOCK] = { id: BLOCK, name: "Force", version: 1, latex: "F=ma", display: false };
  return buildDocx({
    paragraphs: [
      paragraph(textRun("Newton: ") + native(tag(1), "F=ma") + textRun(".")),
      paragraph(textRun("Again ") + native(tag(2), "F=ma")),
      paragraph(textRun("Edited in Word: ") + native(tag(3), "F=mb")),
      paragraph(native("mb1|-|other0000001", "a=b")),
    ],
    customXml: [{ namespace: REGISTRY_NS, xml: serializeRegistry(reg) }],
  });
}

const builders: Builders = {
  profiles: [WORD_DEFAULT_PROFILE],
  build: async (latex, t, tg) => flatOpc([paragraph(native(tg, latex))]),
  source: () => null,
};

const latexes = (bytes: Uint8Array) => docxEquations(bytes, chapterOf("C:\\Docs\\Chapter 1.docx")).equations.map((e) => e.latex);

describe("updating linked copies in a closed chapter file", () => {
  it("plans the copies still showing the last written version, and sets edited ones apart", () => {
    const plan = planChapter(chapter(), [block], builders.profiles);
    expect(plan.updates[0]!.targets.map((t) => t.tag)).toEqual([tag(1), tag(2)]);
    expect(plan.conflicts[0]!.targets.map((t) => t.tag)).toEqual([tag(3)]);
  });

  it("writes the new version and the registry, leaving edited copies and everything else as they were", async () => {
    const bytes = chapter();
    const r = await patchChapter(bytes, planChapter(bytes, [block], builders.profiles), false, builders);
    expect(r).toMatchObject({ replaced: 2, kept: 1, missing: 0 });
    expect(latexes(r.docx!)).toEqual(["F=m\\ddot{x}", "F=m\\ddot{x}", "F=mb", "a=b"]);
    const reg = parseRegistry(openDocx(r.docx!).registry());
    expect(reg.blocks[BLOCK]).toMatchObject({ version: 2, latex: "F=m\\ddot{x}" });
    const text = (b: Uint8Array) => [...openDocx(b).documentXml().matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("|");
    expect(text(r.docx!)).toBe(text(bytes));
  });

  it("replaces edited copies too when asked, and changes nothing once up to date", async () => {
    const bytes = chapter();
    const r = await patchChapter(bytes, planChapter(bytes, [block], builders.profiles), true, builders);
    expect(latexes(r.docx!).slice(0, 3)).toEqual(["F=m\\ddot{x}", "F=m\\ddot{x}", "F=m\\ddot{x}"]);
    const again = await patchChapter(r.docx!, planChapter(r.docx!, [block], builders.profiles), false, builders);
    expect(again).toMatchObject({ replaced: 0, docx: null });
  });
});
