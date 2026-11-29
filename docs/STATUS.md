# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.182 (Convert LaTeX: a marker's hidden paragraph scanned on its own)

**Stable: 0.1.175.** **Test channel:** 0.1.182 — CI passed. **Gate unchanged:** core self-test `RESULT: PASS`, the 4 manual checks, then Promote.

**0.1.181 core self-test on the owner's PC: `RESULT: FAIL`** — 338 checks, 316 passed, 1 failed (0.1.180: 9). Both 0.1.181 fixes held. The one left, "a second run finds only the deliberate errors" (1 item still to convert), failed the same way on 0.1.179–0.1.181: 0.1.181 did not fix it.

**Fixed: a second Convert LaTeX run found a deliberate error as still to convert.**
- Cause: the same Word behaviour as in 0.1.181, in `ScanInterchange`, which walked Word's paragraphs. A marker's hidden paragraph and the one after it came back as one paragraph, with the marker's start and style Normal. The planner took it for the marker and skipped its equation check, so the deliberately unnumbered `eq:newton` equation (no section marker yet) counted as still to convert.
- Now: `ScanInterchange` splits Word's paragraphs at their own marks (`OwnParagraphs`), keys numbers and markers by each field's own paragraph, and reads a split part's style from its mark. Convert LaTeX sets a display equation's tabs on its own paragraph and looks for moved text in it (`OwnParagraph`), so the marker before it is untouched.
- Checked on the owner's PC: the saved test document, scanned in a hidden Word instance with the fixed logic, finds 0 items to convert and the 6 deliberate issues.

**Owner's PC:** update to 0.1.182 (Test channel), core self-test with a new blank document; if `RESULT: PASS`, the 4 manual checks, then Promote.

**0.1.182 core self-test on the owner's PC: `RESULT: FAIL`**: 339 checks, 306 passed, 12 failed. The second-run check now passes (0 items to convert, the 6 deliberate issues). New since 0.1.181: Word updated 16.0.19628 → 16.0.20625, and all 6 Word shortcuts (Ctrl+Alt+J ; ' [ , /) do not fire in the probe, with the current and the Arabic (101) layout, although they are registered ("all registered by this process" passes). Shortcut code unchanged since 0.1.181. Open: does a real key press work in Word?

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.

## Latest round — 0.1.181 (MathType objects without MathType; markers read as numbers)

**Stable: 0.1.175.** **Test channel:** 0.1.181 — CI passed. **Gate unchanged:** core self-test `RESULT: PASS`, the 4 manual checks, then Promote.

**0.1.180 core self-test on the owner's PC: `RESULT: FAIL`** — 333 checks, 303 passed, 9 failed (0.1.179: 24). The insert crash fix held: every insert check passed.

**1. Fixed: Convert MathType found no MathType equation (4 failures).**
- Cause: on a PC without MathType, Word 16.0.19628 returns an empty `OLEFormat.ProgID` for MathType objects; `ClassType` (and the EMBED field) still say `Equation.DSMT4`. `IsMathType` read only the ProgID.
- Now: `IsMathType` uses `ProgIdOf`, which also accepts an `Equation.*` class name.

**2. Fixed: numbers "out of date" after Convert LaTeX, edited elsewhere, Track Changes, Word 2010 mode; second run (5 failures).**
- Cause: while hidden text is not shown, Word reports a paragraph whose mark is hidden (a `\mbnumbering` marker) as part of the next paragraph (7 paragraphs instead of 9 in the test document; the file itself is right). The marker's restarting SEQ counters made the text paragraph after it look numbered: it was listed as a number and Repair added a number bookmark over it. `RemoveNumber` on an equation right after a marker would have deleted the marker.
- Now: `OwnParagraph` finds the document's paragraph (marks read with hidden text included, each checked); used wherever a number is looked for, removed or rebuilt (`HasNumberField` callers, `RemoveNumber`, `UpgradeNumbering`, `ListNumbered`, `NumberText`). `NumberFields.IsNumberCode`: a SEQ field with `\r` (a marker's counter) is not a number. Connector tests: markers and references are not numbers; every number format's fields are.

**Diagnosis on the owner's PC:** each cause checked in a hidden Word instance with the self-test's own generic test documents (read-only) or a new blank document.

**Owner's PC:** update to 0.1.181 (Test channel), core self-test with a new blank document; if `RESULT: PASS`, the 4 manual checks, then Promote.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
