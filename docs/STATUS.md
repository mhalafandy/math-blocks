# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.190 (linked copies updated in chapter files not open in Word)

**Stable: 0.1.183.** **Test channel:** 0.1.190 — CI: pending (pushed, checked once after the run). 0.1.189 (CI passed, not promoted yet) is included. **Gate (unchanged):** core self-test `RESULT: PASS`, the 4 manual checks, then Promote.

**Built:**
- **Update closed chapter files** (Ctrl+K → Check all chapter files): "Linked equations out of date" now has **Update** per row and **Update all**. A chapter open in Word is updated through Word (undoable there); a closed one on disk: a copy goes to the backups folder first (`<name> <time>.docx`, pruned like the add-in's), then the file is patched and written back by rename. Copies edited in Word since MathBlocks wrote them: asked (Replace, or leave as they are). Drawn in the chapter's own stored style. "Open" stays beside Update. Decision D-027.
- **docx patcher** (`packages/ooxml/src/docxPatch.ts`): finds an equation by its ID; a content control keeps its properties and gets the new equation inside; a Classic picture/object run is replaced, its new parts added under new names, unused old parts removed; registry rewritten (created if missing). Rust: `document_backup`.
- **Tests:** ooxml patcher (4), closed-chapter plan/patch (3: out-of-date copies replaced, edited copy kept or replaced, text unchanged, registry version, nothing written once up to date), Rust backup name check. New core self-test step "closed chapter file" (real Word: 3 linked copies — object, native, numbered object — saved, closed, updated on disk, reopened: same text and number, every copy reads as the new version, registry version 2). Local: JS 704 passed (2 files need the Linux font, CI only), Rust 18, connector tests pass. No guard fixture: the add-in writes nothing new (closed files don't go through it; the text-unchanged check is in the unit test and the self-test step).

**Needs the owner's PC:**
- Core self-test on 0.1.190 (`RESULT: PASS`; new section "Chapter file not open in Word"), the 4 manual checks, then Promote. Still open from 0.1.189: the editor look and Limits and scripts manual tries.
- Manual: on generic test chapters (copies, not the thesis), change a linked library equation, close a chapter, Check all chapter files → Update; reopen it in Word. Settings → open backups folder shows the copy.

**Open:**
- Symbol renames in closed chapter files: not included (linked copies only, as decided).
- A chapter that Word has open but MathBlocks is not connected to: the write is refused (file in use) after the backup is made; the message says to close it.
- Seen once in the browser test: the quick-style bar stayed visible after opening Settings. Not checked whether this is new.

**Screenshots:** none (dialog needs files from disk; no browser preview).

**Local tools:** GitHub CLI 2.106.0 installed and signed in (`C:\Program Files\GitHub CLI\gh.exe`), so Promote and CI checks can run from here.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
