# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.189 (editor looks like Word; Limits and scripts; two markers in a row)

**Stable: 0.1.183.** **Test channel:** 0.1.189 — CI passed (run 47170545431). 0.1.185–0.1.187 failed the UI check and 0.1.188 the type check (fixed below; none published); 0.1.184 (shortcut probe) was not promoted either, and 0.1.189 includes it. **Gate (unchanged):** core self-test `RESULT: PASS`, the 4 manual checks, then Promote.

**Built:**
- **Editor looks like Word:** the visual editor draws the equation with the picture renderer (`app/src/components/pictureLook*.ts`), so fonts, large operators and limits, arrows over adjacent letters, accent length/weight and binary-operator spacing are the Word picture's. MathLive types underneath (invisible); caret, selection, clicks, drag-select, tooltips and the right-click menu are mapped onto the picture. Settings → Editing → "Editor looks like Word" switches back. Display only: stored LaTeX and Word output unchanged.
- **Limits and scripts** (Settings → Appearance, next to Accents; part of the document style): per group (integrals incl. contour, sums/products, others) limits beside or above/below for display and inline, shift and gap for each limit; subscript drop, superscript raise, gap after the base, extra shift after an accented letter, script and second-level sizes. Presets Default and Compact (Custom when fine-tuned), Fine-tune… with live preview, Reset. Absent in older documents: standard placement, same style fingerprint. `\limits`/`\nolimits` in the LaTeX still win.
- **Convert LaTeX:** a new `\mbnumbering` after a hidden marker hides only its own paragraph (`OwnParagraph`); new self-test step "two markers in a row".
- **Fixes from the UI check (0.1.186–0.1.189):** the editor picture's size follows the zoom (Fit works); the caret is one line tall and scrolls into view while typing (only while the editor has focus); Limits and scripts "Reset" shows only when the style has the setting; ui-check clicks the editor through the picture and can run the editor-vs-picture comparison (`__name` defined in that page too). Local UI check (Edge): 297 passed.
- **Tests:** unit tests (character matching, Limits and scripts reading/fingerprint/placement); guard fixtures `gen-style-limits-scripts(-text)`; ui-check "editor = Word picture" for 6 generic equations × display/inline × Default/Compact (every glyph within 0.001 em). Local: JS 697 passed (2 files need the Linux font, CI only), Rust 17, guard tests pass.

**Needs the owner's PC:**
- Core self-test on 0.1.189 (`RESULT: PASS`; new step in "Convert LaTeX: interchange convention document"), the 4 manual checks, then Promote.
- Manual look: type the generic example `\vec{\mathbf{A}}_1 = \int_{V} \left( x^2 \vec{\mathbf{1}} - \vec{\mathbf{u}}\,\vec{\mathbf{u}} \right) dV` in display: the editor and the Word preview should look the same. Click between letters, drag-select, Backspace, arrows: the caret should sit where expected.
- Try Limits and scripts → Compact, then Fine-tune → Save and redraw on a test document.

**Open:**
- Not matchable exactly: the caret, selection and empty-slot box are drawn by the editor over the picture; caret placement in constructs whose characters cannot be matched to MathLive's falls back to the nearest matched character. Kind colour hints in the editor (dashed outline on hover) are not drawn in the picture look; the tooltip still works.
- Seen once in the browser test: the quick-style bar stayed visible after opening Settings. Not checked whether this is new.

**Details:** how the editor gets there — the picture renderer records each character's box (`RenderResult.leaves`); MathLive's atoms are put in the renderer's reading order and matched by character (longest common subsequence); MathLive's `getElementInfo`/`getOffsetFromPoint` return picture places, so existing code (tooltips, placeholders, drops, menu) works unchanged. Restyling MathLive was rejected: TeX metrics, accents as font glyphs, no settings for limits or scripts.

**Screenshots:** none committed (generic preview checks only).

**Local tools:** GitHub CLI 2.106.0 installed and signed in (`C:\Program Files\GitHub CLI\gh.exe`), so Promote and CI checks can run from here.

**Local build (owner's PC):** pnpm 10.28.0 via `npx`; .NET SDK 10.0.404 (connector tests need `DOTNET_ROLL_FORWARD=Major`); `tauri build --no-bundle` builds the full app. Code lookups: graphify code graph in `graphify-out/` (local only, git-excluded).

**Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
