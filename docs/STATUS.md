# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.180 (insert crash in new documents)

**Stable: 0.1.175.** **Test channel:** 0.1.180 — CI passed. **Gate unchanged:** core self-test `RESULT: PASS`, the 4 manual checks, then Promote.

**0.1.179 core self-test on the owner's PC: `RESULT: FAIL`** — 144 checks, 107 passed, 24 failed. Word shortcuts: no "could not be registered" bar after start; "all registered by this process, each once (after start)" passed.

**1. Fixed: every insert into a new blank document failed** ("Object reference not set to an instance of an object", in `FindByTag` after `insertEquation`; connector.log).
- Cause: Word 16.0.19628 returns null, not an empty collection, from `SelectContentControlsByTag` when the document has no content controls at all (checked directly in a new blank document; with any control present it returns an empty collection).
- Now: `WordOps.ControlsWithTag` returns an empty list; `FindByTag` and the double-click adopt path use it. Connector test: Word's call is made only there.
- Most of the 24 failures followed from it (inserts, object menu, toggle LaTeX, objects end to end, whole-document operations, two documents, numbering with 0 equations). The rest (Convert MathType "nothing changed", numbers out of date after Convert LaTeX / edited elsewhere / Track Changes, Word 2010 mode, the second-run check) to be read again in the next core run before any further change.

**Local build on the owner's PC (new):** pnpm 10.28.0 (via `npx`; the pnpm on PATH is broken), .NET SDK 10.0.404 installed (connector build and tests; tests need `DOTNET_ROLL_FORWARD=Major`, no .NET 8 runtime), VS Build Tools 2022, Rust 1.100. `tauri build --no-bundle` builds the full app. Unit tests: 2 suites need the Linux Liberation font path (CI only).

**Owner's PC:** update to 0.1.180 (Test channel), core self-test with a new blank document; if `RESULT: PASS`, the 4 manual checks, then Promote.

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
