import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildDocx, contentControl, flatOpc, oleObjectRun, openDocx, paragraph, REL_OLE_OBJECT, textRun, vmlPictureRun } from "../src";

// Generic test content only.
const NATIVE = "mb1|BlockA|inst1";
const PICTURE = "mb1|BlockA|inst2";
const OTHER = "mb1|-|inst3";
const omml = (letter: string) => `<m:oMath><m:r><m:t>${letter}</m:t></m:r></m:oMath>`;
const b64 = (s: string) => btoa(s);

function chapter(): Uint8Array {
  return buildDocx({
    paragraphs: [
      paragraph(textRun("Before the first equation.")),
      paragraph(textRun("Inline ") + contentControl(omml("x"), { tag: NATIVE, title: "MathBlocks equation", id: 77 }) + textRun(" after it.")),
      paragraph(vmlPictureRun({ rId: "rIdPic", widthPt: 20, heightPt: 10, depthPt: 2, id: 5, alt: `MathBlocks inline (${PICTURE}): y`, title: PICTURE }) + textRun(" (2.1)")),
      paragraph(contentControl(omml("z"), { tag: OTHER })),
      paragraph(textRun("The end.")),
    ],
    media: [{ rId: "rIdPic", name: "old.emf", data: new Uint8Array([1, 2, 3]) }],
  });
}

const texts = (xml: string) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("|");

describe("updating equations in a closed .docx", () => {
  it("replaces a native equation inside its content control, keeping the control and all text", () => {
    const pkg = openDocx(chapter());
    const before = texts(pkg.documentXml().replace(/<m:oMath>[\s\S]*?<\/m:oMath>/g, ""));
    const next = flatOpc([paragraph(contentControl(omml("w"), { tag: NATIVE, title: "MathBlocks equation", id: 999 }))]);
    expect(pkg.replace([{ tag: NATIVE, flatOpc: next }])).toEqual({ replaced: [NATIVE], missing: [] });
    const doc = strFromU8(unzipSync(pkg.toBytes())["word/document.xml"]!);
    expect(doc).toContain(`<w:tag w:val="${NATIVE}"/><w:id w:val="77"/>`);
    expect(doc).not.toContain('w:val="999"');
    expect(doc).toContain("<m:t>w</m:t>");
    expect(doc).not.toContain("<m:t>x</m:t>");
    expect(doc).toContain("<m:t>z</m:t>"); // the other equation is untouched
    expect(texts(doc.replace(/<m:oMath>[\s\S]*?<\/m:oMath>/g, ""))).toBe(before);
  });

  it("replaces a picture with an object, moving its parts in and dropping the old picture", () => {
    const pkg = openDocx(chapter());
    const run = oleObjectRun({ imageRId: "rIdMbE1", oleRId: "rIdMbO1", progId: "MathBlocks.Equation.1", widthPt: 22, heightPt: 11, depthPt: 2, id: 9, alt: `MathBlocks inline (${PICTURE}): y+1` });
    const next = flatOpc([paragraph(run)], [
      { rId: "rIdMbE1", target: "media/mathblocks1.emf", contentType: "image/x-emf", base64: b64("EMF") },
      { rId: "rIdMbO1", target: "embeddings/mathblocks1.bin", contentType: "application/vnd.openxmlformats-officedocument.oleObject", base64: b64("BIN"), relType: REL_OLE_OBJECT },
    ]);
    expect(pkg.replace([{ tag: PICTURE, flatOpc: next }]).replaced).toEqual([PICTURE]);
    const files = unzipSync(pkg.toBytes());
    const doc = strFromU8(files["word/document.xml"]!);
    const rels = strFromU8(files["word/_rels/document.xml.rels"]!);
    const types = strFromU8(files["[Content_Types].xml"]!);
    expect(doc).toContain("y+1");
    expect(doc).toContain(" (2.1)"); // the number after it stays
    expect(files["word/media/old.emf"]).toBeUndefined();
    expect(rels).not.toContain("rIdPic");
    expect(strFromU8(files["word/media/mathblocks1.emf"]!)).toBe("EMF");
    expect(strFromU8(files["word/embeddings/mathblocks1.bin"]!)).toBe("BIN");
    for (const id of [...doc.matchAll(/r:(?:id|embed)="([^"]*)"/g)].map((m) => m[1])) expect(rels).toContain(`Id="${id}"`);
    expect(types).toContain('Extension="emf"');
    expect(types).toContain('Extension="bin"');
    expect(doc).toMatch(/^<\?xml[^>]*\?><w:document[^>]*xmlns:o=/);
  });

  it("reads an equation back with its parts, and reports IDs it cannot find", () => {
    const pkg = openDocx(chapter());
    const read = pkg.instanceFlatOpc(PICTURE)!;
    expect(read).toContain(`title="${PICTURE}"`);
    expect(read).toContain(`<pkg:binaryData>${btoa(String.fromCharCode(1, 2, 3))}</pkg:binaryData>`);
    expect(pkg.instanceFlatOpc("mb1|BlockA|nope")).toBeNull();
    expect(pkg.replace([{ tag: "mb1|BlockA|nope", flatOpc: flatOpc([paragraph(omml("q"))]) }])).toEqual({ replaced: [], missing: ["mb1|BlockA|nope"] });
  });

  it("writes the registry, creating its part when the document has none", () => {
    const pkg = openDocx(chapter());
    expect(pkg.registry()).toBeNull();
    const xml = '<mb:registry xmlns:mb="urn:mathblocks:registry:v1" schemaVersion="1" docId="D"></mb:registry>';
    pkg.setRegistry(xml);
    const again = openDocx(pkg.toBytes());
    expect(again.registry()).toBe(xml);
    again.setRegistry(xml.replace('docId="D"', 'docId="E"'));
    const files = unzipSync(again.toBytes());
    expect(Object.keys(files).filter((f) => /^customXml\/item\d+\.xml$/.test(f))).toHaveLength(1);
    expect(strFromU8(files["word/_rels/document.xml.rels"]!)).toContain("customXml/item1.xml");
  });
});
