# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.192 (tested on the owner's PC: self-test, manual checks, closed-chapter Update)

**Stable: 0.1.183.** **Test channel:** 0.1.192 — CI: passed (run 48965784792). 0.1.191 CI passed (run 48962313251). **Gate:** core self-test `RESULT: PASS`, the manual checks, then Promote.

**Run on this PC with 0.1.191 (app and add-in):**
- Core self-test: `RESULT: PASS`, 341 checks, 0 failed (report 2026-12-12 13.44.19).
- Manual checks on a copy of 'objects test.docx': right-click → only the floating editor, edit + Apply stays an object ✓; double-click → opens in MathBlocks, Update in Word replaces it, still an object ✓; drag to another line moves only the equation, one Ctrl+Z restores ✓. **Drag to another document: not done** (Word's cross-window drag does not take simulated mouse input) — owner.
- Enter in the floating editor (0.1.191): new line, caret on it, text lands there; Apply gives a two-line object ✓.
- Closed-chapter Update: generic chapter with 2 linked copies, library version changed, chapter closed → Check all chapter files lists both → Update all → backup in the backups folder, Word reopens it cleanly, text unchanged, both copies new, still objects ✓.

**Fixed (found while testing):**
- **Closing the window left a dead app:** the hidden floating editor and preview windows kept the process running without its main window; a second start and Word's Open MathBlocks showed nothing, and the downloaded update never installed. Closing the main window now quits.
- **Core self-test skipped the closed-chapter section** (it was only in the full run); now in the core run.
- **Manual checks pointed to 'self-test A.docx'**, which has no equations after a core run; now 'objects test.docx'.
- **Conversion report left open** by the self-test: closed at the end of the run.
- Local: JS 705 passed (2 files need the Linux font, CI only), type check clean, Rust 18.

**Needs the owner's PC:** drag an equation into another document (the one manual check not done here). Then Promote 0.1.192 once its self-test passes (asks the owner first).

**Open:** a test library equation "Update try (test)" was saved in the library for the Update try (delete it if not wanted).

**Local tools:** GitHub CLI 2.106.0 installed and signed in (`C:\Program Files\GitHub CLI\gh.exe`), so Promote and CI checks can run from here.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
