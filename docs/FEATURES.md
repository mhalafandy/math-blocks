# Features

Legend: ✅ done · 🚧 in progress · 📋 planned · 🐞 known bug

## Implemented

| Feature | Since | Notes |
|---|---|---|
| ✅ Canonical equation AST | M1 | 20 node kinds, JSON-serialisable |
| ✅ LaTeX parser with diagnostics | M1 | Fractions, scripts, primes, roots, ∑∏∫∬∭∮∯, limits placement, functions (sin…lim, `\operatorname`), `\left…\middle…\right`, accents, fonts (`\mathbf`, `\mathrm`, `\mathbb`…), `\text`, spaces, binomials, over/under braces, `\overset`, `\boxed`, tensor prescripts, matrices (6 kinds), `cases`, `aligned`/`align*`/`gathered`/`split`. Unknown commands kept as raw. |
| ✅ LaTeX serializer | M1 | Normalised output; structural round trip guaranteed |
| ✅ OMML writer | M1 | Native Word equations for every AST node, inline and display |
| ✅ Style Profiles | M1 | Math font, matrix/derivation spacing, vectors as arrows or bold |
| ✅ Word packaging | M1 | Content controls, Flat OPC for `InsertXML`, `.docx` builder, registry custom XML |
| ✅ Equation IDs and tags | M1 | `mb1\|block\|instance` |
| ✅ Spike documents | M1 | 5 style variants in `fixtures/spike/` |
| ✅ Desktop app shell (Tauri 2 + React) | M1 | Library sidebar with the reference set, MathLive visual editor, LaTeX editor with diagnostics, Visual/Both/LaTeX layouts, display/inline, structure toolbar, command palette (Ctrl+K), inspector (structure tree, Word style, OMML), resizable panels, light/dark/system theme, status bar |
| ✅ Word connector (COM add-in) | M1 | Ribbon tab, self-test insertion, named-pipe connection with auto-reconnect, insert equation in one undo step, read equation, document info, double-click detection |
| ✅ Connector protocol v1 | M1 | JSON-RPC over a named pipe, typed in `packages/connector-protocol` |
| ✅ Windows CI | M1 | Installer + connector DLL as downloadable artifacts |
| ✅ Spacecraft-dynamics notation | M2 | Palette tab with vectrix notation (bold arrow vectors, vectrix transpose, bold column matrices, unit vectors, body integrals, dm/dA/dV, iterated integrals with limits, ranges, cross matrices, bold Greek, dyadics); generic mechanics equations in the reference set |
| ✅ Matrix bracket padding | M2 | Brackets slightly taller than the entries (variant 3, default in the tuned profile, D-017) |
| ✅ Workspace layout | M2 | Collapsible/resizable library, symbols and bottom panels (Ctrl+B, Ctrl+Alt+B, Ctrl+J), focus mode, canvas zoom (Ctrl +/−/0), panel state remembered (D-016) |
| ✅ LaTeX editor (CodeMirror 6) | M2 | Syntax colours, completion of every supported command with fill-in templates (Tab between fields), bracket matching, auto-closing { and [, error underlines with hover messages, undo/redo, two-way sync with the visual editor |
| ✅ Read Word equations (OMML → AST) | M3 | Exact round trip for all reference equations; Word's own markup (defaults, multi-letter runs, styles) understood; unknown parts kept in red |
| ✅ Edit equations from Word | M5 | Double-click an equation in Word → it opens in MathBlocks → **Update in Word** replaces it in one undo step; equations typed in Word are adopted on first double-click (D-018) |
| ✅ Equation library | M4 | Local SQLite database: folders and sub-folders, names, descriptions, tags, favourites, recently used; search by name, `#tag`, `is:fav`, description or LaTeX; drag-and-drop into folders; right-click menu (rename, duplicate, move, favourite, delete); built-in examples (D-019) |
| ✅ Version history | M4 | Every save keeps a version; view or restore any version (restoring adds a new version) |
| ✅ Autosave & crash recovery | M4 | Editor content saved as a draft 1.5 s after each change and restored at the next start; daily database backups (14 kept) |
| ✅ Library import/export | M4 | One JSON file with folders, tags and history; import merges (newer wins) |
| ✅ Linked equations | M6 | Insert library equations as linked copies; a new version updates every copy in all open documents (one undo per document); pasted copies stay linked; copies edited in Word are detected and you choose Replace or Keep (unlink); reopened documents are checked ("Update now"); equations from other computers can be added to the library; Unlink; Library tab lists copies with Go to; ribbon toggle "Show linked equations" (D-020) |
| ✅ Document registry | M5 | Each .docx stores the definitions of the linked equations it uses |
| ✅ .doc warning | M5 | Saving a .doc that contains MathBlocks equations asks first |
| ✅ Harpoon vectors | M6+ | `\overrightharpoon` / `\overleftharpoon` accents (U+20D1/20D0 in Word), palette templates (bold vector and vectrix with harpoon), Word style option "Harpoon" for all `\vec` |
| ✅ MathType conversion | M9 | Sidebar → "Convert MathType document…" (or Ctrl+K): turns every MathType equation (MathType 4–7, `Equation.DSMT4`) in a .docx into a native, editable MathBlocks equation, saved as a new file "… (MathBlocks).docx"; the original is untouched. Equation numbers, bookmarks and cross-references (MathType's SEQ / REF / GOTOBUTTON fields) keep working. Bold vectors, harpoons, hats, dots, primes, integrals with limits, matrices, piles (aligned), cases, fences, spaces are converted. A report lists every display equation with its number and anything that needs a look; objects that cannot be read are left as MathType objects |
| ✅ MathType conversion in Word | M9 | Ribbon **MathBlocks → Convert MathType equations** (or Ctrl+K): converts the open document in place, one Ctrl+Z in Word undoes it. Double-clicking a MathType equation offers "Convert and edit" (Cancel opens MathType as before) |
| ✅ Equation numbering | M8 | Toolbar **Numbered** (next to Display/Inline) or ribbon **Number equation** toggles a number: the equation gets its own paragraph, centred, with the number at the right margin, as Word fields (SEQ) that renumber automatically. Styles (1), [1], 1, and with chapter number (2.1) from numbered Heading 1 (Word style tab) |
| ✅ Cross-references | M8 | Ribbon **Insert reference** (or Ctrl+K → "Insert reference to an equation…"): pick a numbered equation (MathBlocks or MathType numbers, with preview and search); inserts a Word REF field that follows renumbering. **Update numbers** renumbers and refreshes references |
| ✅ Templates (use with other symbols) | M7 | Any equation (library right-click → "Use with other symbols…", or Ctrl+K) lists its symbols (v₀, θ, 𝐫, ŝ₂…); type replacements and see the result live; powers are kept (v₀² → u₁²); open it in the editor or send it to Word as an independent equation |
| ✅ Symbol index | M11 | Bottom panel **Symbols** tab: every symbol of the current equation, or (with Word) of the whole document: how often and in which equations it appears, where it is defined (first "v₀ = …"), Go to each equation; **Rename everywhere** replaces a symbol in all the document's equations in one undo step (linked copies through their library equation) |
| ✅ Export | M10 | Canvas **⤓** menu (or Ctrl+K): copy as image (PNG) or MathML, save as SVG or PNG in LaTeX quality (MathJax, New Computer Modern, works offline); "Export the Word document's equations as LaTeX…" writes a compilable .tex with numbered equations as `\tag`/`\label` |
| ✅ Classic equations (MathType look) | Step 2 | Default for new equations: MathBlocks typesets them itself with MathType's fonts and rules (Times New Roman, Symbol; MathType's spacing, 150 % integrals) and places them in Word as sharp pictures (SVG + PNG for Word 2016) inside the MathBlocks wrapper; the source travels with them, so double-click edits them in MathBlocks. Word style tab: Classic or native Word equation, size, live preview. Numbering, references, linked copies, renaming and MathType conversion all work with Classic equations |
| ✅ Floating editor | Step 3 | Right-click a MathBlocks equation in Word: a small MathBlocks editor opens right next to it instead of Word's menu: the equation, a command line (type /frac, /matrix, /bold, /numbered… with suggestions), and collapsible sections (Preview in Word, Symbols and templates, LaTeX, Style). Enter applies (linked copies: updates every copy), Esc cancels; ☰ shows Word's own menu (cut, copy, paste), ↗ opens the full MathBlocks window. Double-click still opens the full window |
| ✅ Change notation across the document | Next | Ctrl+K → "Change notation across the document…" (or Symbols tab → Change notation…): lists the decorated-symbol notations the document uses (arrow, bold, harpoon, hat, double bar, double arrow, double underline…, with counts and letters); choose one, optionally only some letters, and the notation to use instead: every equation changes in one undo step (linked copies through the library); live before/after example |
| ✅ Keyboard shortcuts in Word | Next | While Word is in front (changeable in Settings → Word shortcuts; full list in docs/SHORTCUTS.md): **Ctrl+Alt+J** new inline equation, **Ctrl+Alt+;** new display equation, **Ctrl+Alt+'** Toggle LaTeX (also a ribbon button), **Ctrl+Alt+[** edit the equation at the cursor, **Ctrl+Alt+,** insert a reference, **Ctrl+Alt+/** number / un-number. Every other command: Alt, Q, then its key tip on the MathBlocks tab. |
| ✅ Large operators font | Next | Document style → "Large operators (∫ ∬ ∮ ∑ ∏): their font": the current one (Symbol, as MathType), or Latin Modern Math, STIX Two Math, XITS Math (slanted TeX integrals; display sizes about the integrand's height). Bundled, installed for the user by the installer (licences in `app/src/assets/math-fonts/`). Developer tools: "Large operators: compare the fonts". |
| ✅ Editor looks like Word | Next | The visual editor draws the equation with the Word picture's renderer (document style, fonts, accents, limits, spacing); MathLive types underneath, its caret, selection and clicks mapped onto the picture. The caret takes the size of the text where it is (smaller in scripts); empty slots show a dotted box. Settings → Editing → "Editor looks like Word" switches back to MathLive's own drawing. CI: ui-check compares editor and picture glyph by glyph. |
| ✅ Limits and scripts | Next | Settings → Appearance → Limits and scripts (part of the document style): per group (integrals, sums/products, others) limits beside or above/below for display and inline, horizontal shift and vertical gap of each limit; sub/superscript drop and raise, gap after the base, extra shift after an accented letter, script sizes. Presets Default, Compact; Fine-tune… with live preview; Reset. |
| ✅ Convert LaTeX in a document | Next | Ribbon **Convert LaTeX** (or Ctrl+K): every expression written as $…$, $$…$$, \(…\) or \[…\] in the text becomes a MathBlocks equation (display LaTeX alone in its paragraph becomes a display equation), one undo step; LaTeX with errors stays as text and is counted |
| ✅ MathType keyboard shortcuts | Next | In the equation editor: Ctrl+F fraction, Ctrl+/ slash fraction, Ctrl+R root, Ctrl+Shift+R n-th root, Ctrl+H / Ctrl+L super/subscript, Ctrl+J both, Ctrl+I integral, Ctrl+Shift+S sum, Ctrl+9 ( ), Ctrl+[ [ ], Ctrl+Shift+[ { }, Ctrl+Shift+\\ \| \|, Ctrl+Shift+V vector, Ctrl+Shift+H hat, Ctrl+Shift+D / E dot / double dot, Ctrl+Shift+O bar, Ctrl+Shift+M 2×2 matrix, Ctrl+Space thin space, Ctrl+G then a letter: Greek (q θ, f φ, w ω, D Δ…). With a selection, the selection goes inside |
| ✅ Autocorrect | Next | Typing -> → ←  => ⇒  <=> ⇔  <= ≤  >= ≥  != ≠  ~= ≈  +- ±  -+ ∓  xx ×  ** ⋅  oo ∞  grad ∇  ... …  \|\| ∥ (plus MathLive's alpha → α, sqrt, sum, int…) |
| ✅ Shortcut sheet | Next | F1 or the ⌨ Shortcuts button in the status bar: every shortcut (editor, autocorrect, Word, app) on one page |
| ✅ Floating editor extras | Next | One-click favourite symbols row; the command line takes LaTeX (\\alpha_1 + Enter inserts it) and finds library equations by name or #tag; Ctrl+K jumps to it |
| ✅ Equation from a screenshot | Next | Paste an image of an equation (Ctrl+V in the editor or the floating editor), or Ctrl+K → "Recognise an equation from an image file…": Claude reads it and the LaTeX opens in the editor for checking. Needs your own Anthropic API key (Ctrl+K → "Equation recognition settings"), stored only on this computer; the image is sent to Anthropic only when you paste or pick it |
| ✅ Snippets | Next | Type a trigger and press Tab: `ddt` → d/dt, `pdv` → ∂□/∂□, `intab` → ∫ₐᵇ, `mat3` → 3×3 matrix, `skew` → cross matrix, `dyad`, `cases`, `evalat`… Tab moves between the slots. Edit, add or restore them via Ctrl+K → "Snippets" |
| ✅ Notation consistency check | Next | Change notation dialog: "Written in more than one way" lists letters written in several forms (e.g. r⃗ ten times, 𝐫 twice) with a one-click "Make all …" (the most used form), one undo step |
| ✅ Equation numbers in lists | Next | Linked copies (Library tab) and the Symbols tab show each equation's number, e.g. (2.3) |
| ✅ List of symbols (nomenclature) | M11 | Ribbon **List of symbols** (key tip Y), Ctrl+K or the Symbols tab: a table Symbol / Description / First appears made from the document's equations, grouped Latin, Greek, other in nomenclature order; untick indices and dummy variables; type descriptions in the dialog or directly in Word. Running it again regenerates the list in place (new symbols added, removed ones dropped) and keeps every description, with its formatting. One undo step |
| ✅ Definition check | M11 | Symbols tab (after indexing the document): filters "Used before defined", "Not defined by an equation", "Defined first"; symbols used before the equation that defines them are flagged |
| ✅ Equation dependencies | M11 | Symbols tab, for the equation being edited: which symbols it takes from earlier definitions (with Go to), and which equations use the symbols it defines |
| ✅ Check all chapter files | M11 | Ctrl+K → "Check all chapter files…": add the chapter files (one .docx per chapter, remembered); they are read from disk, open in Word or not, and checked together: notation written differently between chapters (which chapters use which form), symbols defined differently in different chapters, linked equations out of date (Update writes the library version into the chapter file: on disk after a copy goes to the backups folder, or through Word if the chapter is open; copies edited in Word are asked about first), MathType equations not yet converted; one list of symbols for the whole thesis ("First appears" = chapter and number) inserted into the active document |
| ✅ Derivation lines | M8 | Ctrl+Shift+Enter in the editor: an equation A = B becomes an aligned derivation with a second line "= B" to edit; in a derivation, a new line starts from the last right-hand side (aligned at =, ≈, ≤…) |
| ✅ Bold shortcut | M6+ | Ctrl+Shift+B toggles bold on the selection or the symbol before the cursor (as in MathType) |
| ✅ Auto-update | M2 | App checks the latest build, downloads in the background, one-click restart; app installs and updates the Word add-in itself (D-014) |
| ✅ Symbol palette (MathType-style) | M2 | ~300 symbols and templates: 9 symbol groups (relations, spaces/dots, operators, arrows, logic, sets, calculus symbols, Greek, Greek capitals), 8 template groups (brackets, fractions/roots, scripts, sums/products, integrals, accents/bars, labeled arrows, matrices/cases), topic tabs (Algebra, Derivatives, Vectors & mechanics, Matrices, Orbital & control, Trig, Statistics), Recent tab, quick-access bar (right-click to pin/unpin), search by name/meaning/LaTeX, rendered previews, top or side layout (switchable), works in visual and LaTeX-only modes; every item is also a Ctrl+K command |

## In progress

| Feature | Milestone |
|---|---|
| 🚧 M1 validation on a real Word installation (checklist) | M1 |

## Planned

See [ROADMAP.md](ROADMAP.md) for milestones. Highlights: MathLive visual editor, LaTeX mode with
completion, command palette, library on SQLite, linked blocks, parameterized templates, symbol search
by meaning, numbering/references, MathType migration, precision mode, dependency manager.

### Order of work
1. ✅ LaTeX interchange; ✅ embedded-object build (steps 1–6); ✅ one-day trial checklist
   ([TRIAL-CHECKLIST.md](TRIAL-CHECKLIST.md)).
2. ✅ **Priority 2:** own notation kinds, quick-style bar, bold Greek, frame-label shape (per kind, and the
   document style's index labels).
3. ✅ 1c, finished in 0.1.126 (it was wrongly marked done in 0.1.124–0.1.125: the tiles were still drawn by
   MathLive). Every tile in the app — right panel, top palette, floating editor, Quick access, Recent, search
   results, My notation, the LaTeX cheat sheet, the quick-style bar — is drawn by math-render in the current
   document style (lib/tiles.ts through components/MathTile.tsx): one font size, centred on the math axis,
   one placeholder look, currentColor, cached and redrawn when the style changes. Favourites reorder by drag;
   Recent keeps 16, one per LaTeX; search ranks exact LaTeX/name > alias > meaning > category, favourites and
   frequent items first; a one-time "Faster: type … Tab" hint after an item with a shortcut or snippet is
   clicked three times. A test fails if a palette component draws tiles any other way.
4. ✅ The Accents page.
5. **MathType parity and beyond** (below) — in progress.

### MathType parity and beyond (from the MathType Add-in for Microsoft 365)
Not started. Ordered by value for the thesis.
1. **Handwriting pad:** draw an equation (pen, touch, mouse) in the editor. It is recognised through
   the existing screenshot-to-LaTeX path and reviewed before it is inserted.
2. **Accessible alt text:** a spoken description (MathSpeak-style, English) plus MathML for every
   equation.
   - The ID stays in a separate part of the alt text, or only in the object data. Identification must
     never depend on text a user might edit.
   - Check that Word's PDF export carries it as alternative text.
3. **Rich clipboard:** copying a MathBlocks equation puts LaTeX, MathML and an image on the clipboard,
   so pasting into Overleaf, Google Docs or email works. LaTeX or MathML pasted into the editor is
   converted.
4. **Context-aware quick-style bar**, extending Priority 2's bar:
   - matrix: add or delete a row or column, column alignment, separators;
   - bracket: style and size;
   - fraction: slashed or stacked;
   - operator: limits above/below or at the side.
5. **Entry points in Word:** a MathBlocks button in Word's Insert tab next to Equation. Open LaTeX
   and Open MathML on the ribbon.
6. **Higher-fidelity MathType conversion:**
   - measure on the owner's documents (locally, never committed) which MathType formatting is lost:
     nudges, custom spacing, colours, matrix lines, custom alignment, fence alignment;
   - keep it where the model and the Classic renderer allow (MathType's own add-in drops these).
7. **Export one equation as PDF**, next to PNG, SVG and MathML.
8. *Optional:* right-to-left (Arabic) equations, only if asked.
9. *Long term, evaluate only:* an Office.js companion add-in, so MathBlocks objects can be edited in
   Word on the web and on Mac. Report the effort; don't build it.

### Backlog
- Numbered multi-line equations: option to put the number on the last line (default stays centred).
- Suggested line breaks: balance the lines (today each line is filled as far as it fits, so the last can be short).

## Known limitations

- OMML cannot draw column rules in matrices (`\hline`, `|c|c|` are ignored).
- Negative space `\!` has no OMML equivalent and is dropped.
- Several different `\middle` delimiters in one group: only the first is used (warning shown).
- `\color`, font sizes and `\newcommand` are not supported yet.

## Known bugs

| Bug | Status |
|---|---|
| 🐞 Installer error "Error opening file for writing …\MathBlocks\connector\MathBlocks.WordConnector.dll": the add-in was installed into the app's own folder (Windows paths ignore case), so Word locked a file the installer must replace | Fixed in 0.1.14 (separate add-in folder) and 0.1.17 (DLL embedded in the app, no loose file for the installer to overwrite) |
| 🐞 Drag and drop in the library did nothing in the desktop app (the window's file-drop handler swallowed drag events) | Fixed: file drop disabled for the window |
| 🐞 "Unknown method replaceEquation": Word was still running the previous add-in | The app now detects an outdated add-in and asks to restart Word |
| 🐞 After saving, the next equation was saved as a new version of the first one | Fixed: **New** button (Ctrl+N), clearing the editor detaches, title shows "Library: name" |
| 🐞 Empty boxes inside bold templates (vectrix, bold vectors, unit vectors, dyadics…) could not be filled by clicking, and lost their bold | Fixed: click selects the box under the pointer; bold slots insert a selected bold sample letter whose first keystroke keeps the style. Verified on all 172 templates (Tab and click) |
| 🐞 Letters typed after an upright `d` became upright (`\mathrm{dx}`) | Fixed: the editor uses a dedicated differential-d atom |
| 🐞 Clicking empty canvas space did not focus the equation | Fixed |
| 🐞 Empty boxes drawn too heavy | Fixed: thin outline box |
| 🐞 Equation wrapper box drawn around Word's equation frame | Fixed: wrapper hidden (D-013) |
| 🐞 Vector / dot / hat buttons inserted an empty slot that could not be typed into | Fixed |
| 🐞 Toolbar buttons did not wrap the selected expression (focus lost on click) | Fixed |
| 🐞 MathLive `\\placeholder{}` reached Word as red text | Fixed: parsed as an empty slot |
| 🐞 Connector failed to load (0x80070002) when the Windows user name contains a space: install.ps1 wrote a URL-escaped CodeBase (`%20`) | Fixed in install.ps1; reinstall |
