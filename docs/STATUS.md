# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.193 (self-test of 0.1.192 on the owner's PC)

**Stable: 0.1.193** (promoted 2026-12-12, run 48992571252; previous 0.1.183). **Test channel:** 0.1.193 — CI: passed (run 48983267374). 0.1.192 CI passed (run 48965784792). **Gate:** core self-test `RESULT: PASS`, the manual checks, then Promote.

**Run on this PC with 0.1.192 (app and add-in):**
- Core self-test: 345 checks, 323 passed, **1 failed**, 21 information (report 2026-12-12 16.58.15). Everything else passed, including the new "Chapter file not open in Word" section: 3 linked copies replaced on disk, Word reads all three as the new version, the file's registry holds version 2.
- The failure was in the test, not the app: "same text" compared the whole text, which includes the characters of the copy drawn as a native Word equation, and those change with the version as they should.

**Fixed:**
- **Self-test, closed chapter file:** the text check now compares the text around the native-look copy (the number and the rest of the text are still compared).

**Self-test 0.1.193 (this PC, app and add-in 0.1.193):** `RESULT: PASS`, 345 checks, 0 failed (report 2026-12-12 18.10.22); the closed-chapter section passes in full.

**Needs the owner's PC:** drag an equation into another document (the one manual check not done here) (0.1.193 is already on stable).

**Open:** a test library equation "Update try (test)" is in the library (delete it if not wanted).

**Local tools:** GitHub CLI 2.106.0 installed and signed in (`C:\Program Files\GitHub CLI\gh.exe`), so Promote and CI checks can run from here.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
