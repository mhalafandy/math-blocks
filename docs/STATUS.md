# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.191 (editor: new lines again)

**Stable: 0.1.183.** **Test channel:** 0.1.191 — CI: passed (run 48962313251). 0.1.189 and 0.1.190 (CI passed, not promoted yet) are included. **Gate (unchanged):** core self-test `RESULT: PASS`, the 4 manual checks, then Promote.

**Fixed (tested in the browser preview on this PC):**
- **Enter makes a new line you can see:** the new line is empty, so the editor picture (0.1.189) drew nothing there and its caret jumped back to the first line; Enter looked dead. The caret is now drawn on the empty line: at the alignment point (aligned at =) or centred (lines without a relation), one line pitch per row.
- **Centred lines:** after Enter on a line without a relation, MathLive left the caret after the whole equation, so typing went outside it (`…\end{gathered}c`). The caret is put back in the new line.
- **Style bar:** no longer pops up at the start of an empty line.
- **Tests:** caret on an empty line (unit), ui-check "editor, Enter (aligned at = / centred lines)": caret on the new line, typed text lands there. Local: JS 705 passed (2 files need the Linux font, CI only), type checks clean, the new ui-check case passes.

**Needs the owner's PC:**
- Try Enter in the installed app (and in the floating editor from Word): type, Enter, type on the new line; Enter after `=` and on a line without `=`.
- Still open: core self-test on 0.1.190/0.1.191, the 4 manual checks, the 0.1.190 manual Update on test chapters, then Promote.

**Open:**
- Not tested in the Tauri app or in Word here (browser preview only).
- From 0.1.190: symbol renames in closed chapter files not included; a chapter open in Word without MathBlocks connected is refused (file in use).

**Local tools:** GitHub CLI 2.106.0 installed and signed in (`C:\Program Files\GitHub CLI\gh.exe`), so Promote and CI checks can run from here.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
