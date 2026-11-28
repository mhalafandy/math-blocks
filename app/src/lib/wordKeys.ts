/**
 * Word keyboard shortcuts (0.1.170 convention): Ctrl+Alt + a key under the right hand, only for the most frequent
 * commands. No Alt+Shift or Ctrl+Shift base (they switch the Windows input language), no function keys, at most
 * two held modifiers. Changeable in Settings; the shell registers them system-wide and acts only while Word is in
 * front. The self-test checks each against Word's own assignments on this PC.
 */

export type WordKeyName = "inline" | "display" | "latex" | "edit" | "reference" | "number";

export const WORD_KEY_LABELS: Record<WordKeyName, string> = {
  inline: "New inline equation at the cursor",
  display: "New display equation at the cursor",
  latex: "Toggle LaTeX (equation ↔ its LaTeX text)",
  edit: "Edit the equation at the cursor",
  reference: "Insert a reference",
  number: "Number / un-number the equation",
};

/** The default set (keep in step with app/src-tauri/src/shortcuts.rs DEFAULTS). */
export const DEFAULT_WORD_KEYS: Record<WordKeyName, string> = {
  inline: "Ctrl+Alt+J",
  display: "Ctrl+Alt+;",
  latex: "Ctrl+Alt+'",
  edit: "Ctrl+Alt+[",
  reference: "Ctrl+Alt+,",
  number: "Ctrl+Alt+/",
};

const KEYS = new Set([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", ";", "'", ",", ".", "/", "[", "]", "\\", "-", "="]);

/**
 * The MathBlocks editor's own keys (equation type): handled inside its windows only, never registered system-wide,
 * so in Word they keep Word's meaning (Ctrl+Alt+I print preview, Ctrl+Alt+N draft view). A Word shortcut may not
 * use them (it would be registered system-wide and take them from Word and from the editor).
 */
export const MODE_KEYS = { display: "Ctrl+Alt+U", inline: "Ctrl+Alt+I", numbered: "Ctrl+Alt+N" } as const;

/** Null when the shortcut follows the convention (or is empty: switched off); else why not. */
export function checkWordKeys(keys: string): string | null {
  const k = keys.trim();
  if (!k) return null;
  const norm = (x: string) => x.replace(/\s+/g, "").toLowerCase().replace("control", "ctrl");
  if (Object.values(MODE_KEYS).some((m) => norm(m) === norm(k))) return "Used in the MathBlocks editor for the equation type (display, inline, numbered), and kept for Word's own command there.";
  const parts = k.split("+").map((p) => p.trim());
  // "Ctrl+Alt+," / "Ctrl+Alt++" : the last part is the key.
  const key = parts.pop() ?? "";
  const mods = parts.map((p) => p.toLowerCase());
  if (!KEYS.has(key.toUpperCase())) return /^F\d+$/i.test(key) ? "Function keys are taken in Word and need Fn on laptops." : `"${key}" is not a letter, digit or one of ; ' , . / [ ] \\ - =.`;
  if (mods.some((m) => !["ctrl", "control", "alt", "shift"].includes(m))) return "Use Ctrl and Alt.";
  if (mods.includes("shift")) return "Not with Shift: Alt+Shift and Ctrl+Shift switch the Windows input language.";
  if (mods.length === 0 || mods.length > 2) return "One or two modifiers (Ctrl+Alt).";
  return null;
}

/** Word's key code for a shortcut (Application.FindKey / BuildKeyCode), for the self-test's clash check. */
export function wordKeyCode(keys: string): number | null {
  const parts = keys.split("+").map((p) => p.trim());
  const key = parts.pop() ?? "";
  let code = 0;
  for (const m of parts.map((p) => p.toLowerCase())) {
    if (m === "ctrl" || m === "control") code |= 512; // wdKeyControl
    else if (m === "alt") code |= 1024; // wdKeyAlt
    else if (m === "shift") code |= 256; // wdKeyShift
  }
  const special: Record<string, number> = { ";": 186, "=": 187, ",": 188, "-": 189, ".": 190, "/": 191, "[": 219, "\\": 220, "]": 221, "'": 222 };
  const k = key.toUpperCase();
  if (special[k] !== undefined) return code | special[k];
  if (/^[A-Z0-9]$/.test(k)) return code | k.charCodeAt(0);
  return null;
}

/** The MathBlocks ribbon tab's key tip (Alt, K): Microsoft 365's Search box has Alt, Q. Keep in step with Ribbon.xml. */
export const TAB_KEYTIP = "K";

/** Earlier defaults that a saved set still carries move to the current ones (Ctrl+Alt+K is Word's AutoFormat). */
export function migrateWordKeys(keys: Record<string, string>): Record<string, string> {
  const out = { ...keys };
  if (out.edit === "Ctrl+Alt+K") out.edit = DEFAULT_WORD_KEYS.edit;
  return out;
}

/** One shortcut the shell could not register: `taken` when Windows says another program holds those keys. */
export interface ShortcutFailure {
  name: string;
  keys: string;
  taken: boolean;
  detail: string;
}

/** Sends the set to the shell (system-wide registration); returns the ones it could not register. */
export async function applyWordKeys(keys: Record<string, string>): Promise<ShortcutFailure[]> {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const r = await invoke<(ShortcutFailure | string)[]>("set_word_shortcuts", { shortcuts: Object.entries(keys).filter(([, v]) => !checkWordKeys(v)) });
    // An older shell answered with text.
    return r.map((f) => (typeof f === "string" ? { name: "", keys: f.split(":")[1]?.trim().split(" ")[0] ?? f, taken: /already registered/i.test(f), detail: f } : f));
  } catch {
    return []; // browser preview, or an older shell
  }
}

/** The message for shortcuts that could not be registered: which keys, and why in plain words. */
export function shortcutFailureText(failed: ShortcutFailure[]): string {
  const taken = failed.filter((f) => f.taken);
  const other = failed.filter((f) => !f.taken);
  const label = (f: ShortcutFailure) => `${f.keys}${f.name && WORD_KEY_LABELS[f.name as WordKeyName] ? ` (${WORD_KEY_LABELS[f.name as WordKeyName].toLowerCase()})` : ""}`;
  const parts: string[] = [];
  if (taken.length) parts.push(`${taken.map(label).join(", ")} ${taken.length === 1 ? "is" : "are"} in use by another program, so ${taken.length === 1 ? "it does" : "they do"} not work in Word. Close that program and press Retry, or choose other keys in Settings → Word.`);
  if (other.length) parts.push(`${other.map(label).join(", ")} could not be set up.`);
  return parts.join(" ");
}
