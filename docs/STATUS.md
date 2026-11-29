# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.184 (shortcut probe lets go of modifiers already down)

**Stable: 0.1.183** (previous stable 0.1.175 kept for rollback). **Test channel:** 0.1.184 — CI passed (run 46287617461). **Gate (unchanged):** core self-test `RESULT: PASS`, the 4 manual checks, then Promote.

**Built:**
- Shortcut probe (`probe_blocking`, `app/src-tauri/src/shortcuts.rs`): before each key, any Shift/Ctrl/Alt/Win already down is let go (left or right key; for Alt and Win an unassigned key is pressed first, so no Word key tips or Start menu). A stuck Ctrl can no longer fail the gate. It is still reported in the key's detail: `already down: Ctrl (let go first)`, or `(could not be let go)` if a key is physically held.
- Unit test `lets_go_of_modifiers_already_down`. Local: Rust 17 passed; JS 686 passed (2 files need the Linux font, CI only).

**Needs the owner's PC:** core self-test on 0.1.184 (`RESULT: PASS`), the 4 manual checks, then Promote. Optional: hold Ctrl while the shortcut section runs; all 12 keys should still pass with "let go first" in the detail.

**Open (none blocking):**
- Convert LaTeX: a new `\mbnumbering` marker right after an existing marker still hides Word's joined paragraph (`WriteInterchangeItem`, case "marker"); harmless today, untested.

## Plan (round in progress) — the editor looks like the Word picture

**How:** the editor draws the equation with the picture renderer itself (`renderSvg`, the same fonts, document style, accent settings, sizes and spacing as the Word picture and the Preview pane). MathLive stays underneath as the typing engine (keys, commands, undo, palette, kinds), with its own glyphs, caret and selection made invisible. The caret, selection and clicks are mapped between the two: each letter or symbol in the picture records its character, the sequence is matched to MathLive's atoms, and a click on the picture puts MathLive's caret on the matching atom. This covers all five differences in one change (fonts, large operators and their limits, arrows over adjacent letters, accent length/weight, spacing around binary operators), and the "Limits and scripts" settings will then apply to the editor automatically. Restyling MathLive was rejected: it lays out with TeX metrics, draws accents as font glyphs and has no settings for limits or scripts, so it could only come close.

**Display only:** the stored LaTeX and what is written to Word stay the same. A setting (Settings → Editor, "Editor look") switches back to MathLive's own drawing if the mapping misbehaves.

**What can't match exactly:** the caret, selection and the empty-slot placeholder exist only in the editor (drawn over the picture). LaTeX that the renderer does not support is drawn with its fallback, exactly as in the Preview pane. While typing in `\text{}` or a command name, MathLive's partial input shows as the renderer draws it. Caret placement inside constructs whose characters cannot be matched to MathLive's (rare) falls back to the nearest matched character.

**CI check:** `tools/ui-check.ts` types generic equations (operators with limits, arrows over adjacent bold letters, binary-operator spacing) and compares the editor's drawing with the Preview pane's picture, glyph by glyph (positions in em).

**Local tools:** GitHub CLI 2.106.0 installed and signed in (`C:\Program Files\GitHub CLI\gh.exe`), so Promote and CI checks can run from here.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
