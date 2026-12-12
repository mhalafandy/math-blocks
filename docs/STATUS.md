# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.194 (the editor's caret shows where typing goes)

**Stable: 0.1.193** (promoted 2026-12-12, run 48992571252). **Test channel:** 0.1.194 — CI: passed (run 48994141947). **Gate:** core self-test `RESULT: PASS`, the manual checks, then Promote.

**Built:**
- **Caret size:** as tall as the text where it is, on its baseline: smaller in superscripts, subscripts and small fractions, back to the line's size after them; it follows into numerators, denominators, roots and brackets. The renderer now tells the editor each character's size.
- **Empty slots:** a new denominator, a script opened with ^ or _, an empty root or bracket show a dotted box with the caret in it; clicking the box puts the caret there. Function arguments and multi-line lines unchanged.
- **Fixed:** after typing ^ the caret was invisible until a character was typed (no redraw without an input event).
- Tests: unit tests for caret size and empty slots; ui-check "editor caret" case (line 34 px, empty superscript 14.9, with a letter 19.7, back to 34). The Enter check now measures against the picture (it grows after Enter). Local: JS 709 passed (the 2 Linux-font files run in CI), type check clean.

**Needs the owner's PC:** try typing in the editor: x^2, a fraction (numerator, then denominator), brackets with a subscript inside. The caret should shrink in scripts and come back after. Then the core self-test on 0.1.194 when convenient.

**Open:** a test library equation "Update try (test)" is in the library (delete it if not wanted). An empty new line in a centred (gathered) equation draws no height, so its caret sits just below the picture (as before).

**Local tools:** GitHub CLI 2.106.0 installed and signed in (`C:\Program Files\GitHub CLI\gh.exe`), so Promote and CI checks can run from here.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
