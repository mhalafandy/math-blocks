import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { escapeXml } from "@mathblocks/math-omml";
import { REGISTRY_NS } from "./registry";
import { flatOpc, paragraph, type FlatOpcMedia } from "./wordml";

/**
 * Updating equations inside a .docx file that is not open in Word (linked copies in closed
 * chapter files). Only the equations named by their ID are touched: their content is swapped for
 * the new version, with its pictures and object data; every other byte of the document text
 * stays as it was. The document registry (custom XML part) is rewritten when asked.
 */

const DOC = "word/document.xml";
const DOC_RELS = "word/_rels/document.xml.rels";
const TYPES = "[Content_Types].xml";
const REL_CUSTOM_XML = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml";
const REL_CUSTOM_XML_PROPS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps";
const NAMESPACES: Record<string, string> = {
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  m: "http://schemas.openxmlformats.org/officeDocument/2006/math",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  v: "urn:schemas-microsoft-com:vml",
  o: "urn:schemas-microsoft-com:office:office",
};
const KNOWN_TYPES: Record<string, string> = {
  emf: "image/x-emf",
  wmf: "image/x-wmf",
  png: "image/png",
  svg: "image/svg+xml",
  bin: "application/vnd.openxmlformats-officedocument.oleObject",
};

export interface PatchItem {
  /** The equation's ID (content-control tag, or the picture's/object's title or alt text). */
  tag: string;
  /** The new version, as built for Word (Flat OPC with its pictures and object data). */
  flatOpc: string;
}

interface Rel {
  id: string;
  type: string;
  target: string;
  external: boolean;
}

const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const attr = (tag: string, name: string) => {
  const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag);
  return m ? decode(m[1]!) : null;
};

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const s = atob(b64.replace(/\s+/g, ""));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Index just after the </w:sdt> matching the <w:sdt> at `start` (nested controls counted); -1 if none. */
function sdtEnd(xml: string, start: number): number {
  const re = /<w:sdt[\s>]|<\/w:sdt>/g;
  re.lastIndex = start;
  let depth = 0;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    if (m[0] === "</w:sdt>") {
      depth--;
      if (depth === 0) return m.index + m[0].length;
    } else depth++;
  }
  return -1;
}

const lastOpen = (xml: string, name: string, before: number) => Math.max(xml.lastIndexOf(`<${name}>`, before), xml.lastIndexOf(`<${name} `, before));

/** Where an equation sits in document.xml: a content control, or a picture/object run. */
export function findEquation(xml: string, tag: string): { start: number; end: number; kind: "sdt" | "run" } | null {
  const esc = escapeXml(tag);
  const tagAt = xml.indexOf(`<w:tag w:val="${esc}"/>`);
  if (tagAt >= 0) {
    const start = lastOpen(xml, "w:sdt", tagAt);
    const end = start < 0 ? -1 : sdtEnd(xml, start);
    if (end > tagAt) return { start, end, kind: "sdt" };
  }
  // Classic: the ID is the picture's title, or in the alt text "MathBlocks display (ID): …".
  const quoted = esc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`<(?:v:shape|wp:docPr)\\b[^>]*?\\b(?:title="${quoted}"|(?:alt|descr)="MathBlocks [a-z]+ \\(${quoted}\\))`);
  const m = re.exec(xml);
  if (!m) return null;
  const start = lastOpen(xml, "w:r", m.index);
  const close = xml.indexOf("</w:r>", m.index);
  if (start < 0 || close < 0) return null;
  return { start, end: close + "</w:r>".length, kind: "run" };
}

function parseRels(xml: string): Rel[] {
  return [...xml.matchAll(/<Relationship\b[^>]*\/?>/g)].map((m) => ({
    id: attr(m[0], "Id") ?? "",
    type: attr(m[0], "Type") ?? "",
    target: attr(m[0], "Target") ?? "",
    external: attr(m[0], "TargetMode") === "External",
  }));
}

/** Package path of a document relationship's target ("media/a.emf" → "word/media/a.emf"). */
function partPath(target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = ["word", ...target.split("/")];
  const out: string[] = [];
  for (const p of parts) {
    if (p === "..") out.pop();
    else if (p && p !== ".") out.push(p);
  }
  return out.join("/");
}

/** Relationship ids referenced from an XML fragment. */
const relIdsIn = (xml: string) => new Set([...xml.matchAll(/\br:(?:id|embed|link|pict)="([^"]*)"/g)].map((m) => m[1]!));

/** The first paragraph's run-level content in a Flat OPC package, plus its parts. */
function readFlatOpc(pkg: string): { content: string; rels: Rel[]; parts: Map<string, { contentType: string; data: Uint8Array }> } {
  const docPart = /<pkg:part\b[^>]*pkg:name="\/word\/document\.xml"[^>]*>([\s\S]*?)<\/pkg:part>/.exec(pkg)?.[1] ?? "";
  const body = /<w:body>([\s\S]*?)<\/w:body>/.exec(docPart)?.[1] ?? "";
  const pOpen = /<w:p[\s>]/.exec(body);
  let content = "";
  if (pOpen) {
    const inner = body.slice(body.indexOf(">", pOpen.index) + 1, body.indexOf("</w:p>", pOpen.index));
    content = inner.replace(/^<w:pPr>[\s\S]*?<\/w:pPr>/, "");
  }
  const relsPart = /<pkg:part\b[^>]*pkg:name="\/word\/_rels\/document\.xml\.rels"[^>]*>([\s\S]*?)<\/pkg:part>/.exec(pkg)?.[1] ?? "";
  const parts = new Map<string, { contentType: string; data: Uint8Array }>();
  for (const m of pkg.matchAll(/<pkg:part\b([^>]*)>\s*<pkg:binaryData>([\s\S]*?)<\/pkg:binaryData>/g)) {
    const name = attr(m[1]!, "pkg:name");
    if (name) parts.set(name.replace(/^\//, ""), { contentType: attr(m[1]!, "pkg:contentType") ?? "", data: fromBase64(m[2]!) });
  }
  return { content, rels: parseRels(relsPart), parts };
}

/** The inside of a content control's <w:sdtContent>. */
const sdtContentOf = (sdt: string) => {
  const a = sdt.indexOf("<w:sdtContent>");
  const b = sdt.lastIndexOf("</w:sdtContent>");
  return a < 0 || b < 0 ? null : { from: a + "<w:sdtContent>".length, to: b };
};

export interface DocxPackage {
  /** The equation as Word's connector reports it (Flat OPC with its own pictures/object data), for reading it back. */
  instanceFlatOpc(tag: string): string | null;
  /** Replaces equations; returns the IDs found and not found. */
  replace(items: PatchItem[]): { replaced: string[]; missing: string[] };
  /** The registry XML, if the document has one. */
  registry(): string | null;
  /** A custom XML part by its root namespace (the document style), if present. */
  customXml(namespace: string): string | null;
  setRegistry(xml: string): void;
  /** The current text of document.xml. */
  documentXml(): string;
  toBytes(): Uint8Array;
}

/** Opens a .docx for patching. Throws if it is not a Word document. */
export function openDocx(bytes: Uint8Array): DocxPackage {
  const files: Record<string, Uint8Array> = unzipSync(bytes);
  if (!files[DOC]) throw new Error("Not a Word document");
  let doc = strFromU8(files[DOC]);
  let rels = files[DOC_RELS] ? parseRels(strFromU8(files[DOC_RELS])) : [];
  let types = files[TYPES] ? strFromU8(files[TYPES]) : `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>`;
  let relsChanged = false;

  const contentTypeOf = (path: string) => {
    const over = new RegExp(`<Override\\b[^>]*PartName="/${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>`, "i").exec(types);
    if (over) return attr(over[0], "ContentType") ?? "";
    const ext = path.split(".").pop()!.toLowerCase();
    const def = new RegExp(`<Default\\b[^>]*Extension="${ext}"[^>]*>`, "i").exec(types);
    return def ? (attr(def[0], "ContentType") ?? "") : (KNOWN_TYPES[ext] ?? "application/octet-stream");
  };

  const ensureType = (path: string, contentType: string) => {
    const ext = path.split(".").pop()!.toLowerCase();
    const def = new RegExp(`<Default\\b[^>]*Extension="${ext}"[^>]*>`, "i").exec(types);
    if (!def) types = types.replace("</Types>", `<Default Extension="${ext}" ContentType="${escapeXml(contentType)}"/></Types>`);
    else if (attr(def[0], "ContentType") !== contentType) types = types.replace("</Types>", `<Override PartName="/${escapeXml(path)}" ContentType="${escapeXml(contentType)}"/></Types>`);
  };

  const newRelId = () => {
    const used = new Set(rels.map((r) => r.id));
    let n = 1;
    while (used.has(`rIdMb${n}`)) n++;
    return `rIdMb${n}`;
  };

  const newPartName = (folder: string, ext: string) => {
    let n = 1;
    while (files[`word/${folder}/mathblocks${n}.${ext}`]) n++;
    return `${folder}/mathblocks${n}.${ext}`;
  };

  /** Declares the namespaces the inserted XML uses on the document root, if missing. */
  const ensureNamespaces = (fragment: string) => {
    const rootAt = doc.indexOf("<w:document");
    const rootEnd = doc.indexOf(">", rootAt);
    let root = doc.slice(rootAt, rootEnd);
    for (const [prefix, ns] of Object.entries(NAMESPACES)) {
      if (fragment.includes(`<${prefix}:`) || fragment.includes(` ${prefix}:`)) {
        if (!root.includes(`xmlns:${prefix}=`)) root += ` xmlns:${prefix}="${ns}"`;
      }
    }
    doc = doc.slice(0, rootAt) + root + doc.slice(rootEnd);
  };

  const customXmlPath = (ns: string) =>
    Object.keys(files).find((p) => /^customXml\/item\d+\.xml$/.test(p) && strFromU8(files[p]!).includes(ns)) ?? null;
  const registryPath = () => customXmlPath(REGISTRY_NS);

  return {
    instanceFlatOpc(tag) {
      const at = findEquation(doc, tag);
      if (!at) return null;
      const fragment = doc.slice(at.start, at.end);
      const media: FlatOpcMedia[] = [];
      for (const id of relIdsIn(fragment)) {
        const rel = rels.find((r) => r.id === id);
        if (!rel || rel.external) continue;
        const path = partPath(rel.target);
        const data = files[path];
        if (!data || !path.startsWith("word/")) continue;
        media.push({ rId: id, target: path.slice("word/".length), contentType: contentTypeOf(path), base64: toBase64(data), relType: rel.type });
      }
      return flatOpc([paragraph(fragment)], media);
    },

    replace(items) {
      const replaced: string[] = [];
      const missing: string[] = [];
      const dropped = new Set<string>();
      for (const item of items) {
        const at = findEquation(doc, item.tag);
        if (!at) {
          missing.push(item.tag);
          continue;
        }
        const next = readFlatOpc(item.flatOpc);
        let content = next.content;
        // The new version's pictures and object data become parts of this document, under new names and ids.
        for (const id of relIdsIn(content)) {
          const rel = next.rels.find((r) => r.id === id);
          if (!rel) continue;
          const src = `word/${rel.target.replace(/^\/?word\//, "")}`;
          const part = next.parts.get(src);
          if (!part) continue;
          const folder = rel.target.includes("/") ? rel.target.slice(0, rel.target.lastIndexOf("/")).replace(/^\/?word\//, "") : "media";
          const ext = rel.target.split(".").pop()!.toLowerCase();
          const target = newPartName(folder, ext);
          files[`word/${target}`] = part.data;
          ensureType(`word/${target}`, part.contentType || KNOWN_TYPES[ext] || "application/octet-stream");
          const newId = newRelId();
          rels.push({ id: newId, type: rel.type, target, external: false });
          relsChanged = true;
          content = content.replace(new RegExp(`(\\br:(?:id|embed|link|pict)=")${id}"`, "g"), `$1${newId}"`);
        }
        const old = doc.slice(at.start, at.end);
        for (const id of relIdsIn(old)) dropped.add(id);
        let replacement = content;
        if (at.kind === "sdt") {
          // Keep the content control as Word has it (ID, title, lock); only the equation inside changes.
          const newInner = (() => {
            const c = sdtContentOf(content);
            return c ? content.slice(c.from, c.to) : content;
          })();
          const c = sdtContentOf(old);
          if (c) {
            const inside = old.slice(c.from, c.to);
            const pOpen = /^\s*<w:p[\s>]/.exec(inside);
            if (pOpen) {
              // A block-level control: the equation is inside its paragraph.
              const pStart = inside.indexOf(">", pOpen.index) + 1;
              const pPr = /^<w:pPr>[\s\S]*?<\/w:pPr>/.exec(inside.slice(pStart))?.[0] ?? "";
              const pClose = inside.lastIndexOf("</w:p>");
              replacement = old.slice(0, c.from) + inside.slice(0, pStart) + pPr + newInner + inside.slice(pClose) + old.slice(c.to);
            } else {
              replacement = old.slice(0, c.from) + newInner + old.slice(c.to);
            }
          }
        }
        ensureNamespaces(replacement);
        const fresh = findEquation(doc, item.tag)!;
        doc = doc.slice(0, fresh.start) + replacement + doc.slice(fresh.end);
        replaced.push(item.tag);
      }
      // Pictures and object data of the old versions that nothing uses any more.
      const stillUsed = relIdsIn(doc);
      for (const id of dropped) {
        if (stillUsed.has(id)) continue;
        const rel = rels.find((r) => r.id === id);
        if (!rel) continue;
        rels = rels.filter((r) => r.id !== id);
        relsChanged = true;
        if (rel.external) continue;
        const path = partPath(rel.target);
        if (rels.some((r) => !r.external && partPath(r.target) === path)) continue;
        delete files[path];
        types = types.replace(new RegExp(`<Override\\b[^>]*PartName="/${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*/>`, "i"), "");
      }
      return { replaced, missing };
    },

    registry() {
      const p = registryPath();
      return p ? strFromU8(files[p]!) : null;
    },

    customXml(namespace) {
      const p = customXmlPath(namespace);
      return p ? strFromU8(files[p]!) : null;
    },

    setRegistry(xml) {
      const existing = registryPath();
      if (existing) {
        files[existing] = strToU8(xml);
        return;
      }
      let n = 1;
      while (files[`customXml/item${n}.xml`]) n++;
      files[`customXml/item${n}.xml`] = strToU8(xml);
      const guid = "{" + crypto.randomUUID().toUpperCase() + "}";
      files[`customXml/itemProps${n}.xml`] = strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="no"?><ds:datastoreItem ds:itemID="${guid}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml">` +
          `<ds:schemaRefs><ds:schemaRef ds:uri="${REGISTRY_NS}"/></ds:schemaRefs></ds:datastoreItem>`,
      );
      files[`customXml/_rels/item${n}.xml.rels`] = strToU8(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="${REL_CUSTOM_XML_PROPS}" Target="itemProps${n}.xml"/></Relationships>`,
      );
      types = types.replace("</Types>", `<Override PartName="/customXml/itemProps${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/></Types>`);
      rels.push({ id: newRelId(), type: REL_CUSTOM_XML, target: `../customXml/item${n}.xml`, external: false });
      relsChanged = true;
    },

    documentXml: () => doc,

    toBytes() {
      files[DOC] = strToU8(doc);
      files[TYPES] = strToU8(types);
      if (relsChanged) {
        files[DOC_RELS] = strToU8(
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
            rels
              .map((r) => `<Relationship Id="${escapeXml(r.id)}" Type="${escapeXml(r.type)}" Target="${escapeXml(r.target)}"${r.external ? ' TargetMode="External"' : ""}/>`)
              .join("") +
            `</Relationships>`,
        );
      }
      return zipSync(files, { level: 6 });
    },
  };
}
