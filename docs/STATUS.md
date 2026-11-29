# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.183 (shortcut probe: longer wait, reason when a key does not fire)

**Stable: 0.1.183** (promoted 29 Nov 2026; previous stable 0.1.175 kept for one-click rollback). **Test channel:** 0.1.183 — CI passed. **Gate (unchanged):** core self-test `RESULT: PASS`, the 4 manual checks, then Promote.

**0.1.182 core self-test on the owner's PC: `RESULT: FAIL`** — 339 checks, 306 passed, 12 failed (0.1.181: 1). The second-run fix held (0 items to convert, the 6 deliberate issues). All 12 failures: the 6 Word shortcuts did not fire in the probe, with the current and the Arabic (101) layout. They passed on 0.1.179–0.1.181 (Word 16.0.19628); 0.1.182 ran on Word 16.0.20625. "All registered by this process" passed.

**Checked on the owner's PC since:**
- A real Ctrl+Alt+J press in Word works (owner).
- An injected hotkey (a spare Ctrl+Alt+Y, sent as the probe sends keys) fires with Word 16.0.20625 in front: a fresh Word instance and the owner's open Word (with permission). So Word does not drop simulated keys (cause: a Ctrl key held down outside the test, found by the 0.1.183 probe, below).

**Changed: the probe** waits up to 1.5 s per key (was a fixed 300 ms) and reports, per key, the time it took or why it may not have fired: key events Windows refused, modifiers already down.

**0.1.183 core self-test on the owner's PC: `RESULT: PASS`**: 339 checks, 0 failed (18:23 run). Two earlier runs that day failed only in the shortcut probe (12, then 4). Every key that missed had Ctrl already held down before the test pressed anything (in the second run it was released partway through). So the 0.1.182 failures came from a Ctrl key held down outside the test, not from Word or the shortcuts. Open (not urgent): the probe could release modifiers already down before pressing, or report them as information.

**Gate met:** the owner's 4 manual checks passed; Promote run 46280188827 succeeded and the stable manifest shows 0.1.183.

**Open for the next round (none blocking; the owner picks):**
- Shortcut probe: release modifiers already down before pressing (`probe_blocking` in `app/src-tauri/src/shortcuts.rs`), so a stuck Ctrl cannot fail the gate.
- Convert LaTeX: a new `\mbnumbering` marker right after an existing marker still hides Word's joined paragraph (`WriteInterchangeItem`, case "marker"); harmless today (both parts are markers), untested.

**Local tools:** GitHub CLI 2.106.0 installed and signed in (`C:\Program Files\GitHub CLI\gh.exe`), so Promote and CI checks can run from here.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
