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

**Local tools:** GitHub CLI 2.106.0 installed and signed in (`C:\Program Files\GitHub CLI\gh.exe`), so Promote and CI checks can run from here.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
