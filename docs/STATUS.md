# Status

Updated at the end of every round. Public repository: generic content only. Earlier rounds: `docs/status-archive/`.

## Latest round — 0.1.179 (fixes for stable + Settings redesign)

**Stable: 0.1.175.** **Test channel:** 0.1.179 — CI passed (incl. Windows build and the new Settings link/button checks). **Gate unchanged:** core self-test `RESULT: PASS`, the 4 manual checks, then Promote.

**1. Word shortcuts "could not be registered" at every start (all six):**
- Cause: the shell registered the six defaults at start, then the app's set replaced them with `unregister_all()`, whose result was ignored. That call forgets every shortcut before Windows has released them and stops at the first failure, so Windows kept all six and every new registration was refused "already registered".
- Now: registered from one place only (the app's main window, once it has read Settings); the same set again is a no-op; a changed set releases and registers shortcut by shortcut; a key Windows still reports held is released once and tried again.
- Single instance: a second start (Start menu, Word's add-in, a restart while the old one closes) hands over to the running one, which comes to the front.
- If another program really holds a key: a bar names the keys and the command ("… is in use by another program"), with **Retry** and **Settings**; no raw HotKey text.
- Self-test (core, Word shortcuts section): every shortcut registered by this process, each once, after start (also the first start after an update) and after a change in Settings (one key moved and back).

**2. Self-test could not be started:** the run's first request failing went nowhere (no message), and every message and question opened from Settings was drawn *behind* the Settings window (messages at a lower layer; question dialogs earlier in the page). Now: messages, questions and dialogs are above Settings; the run turns developer tools on in the add-in again and retries; any failure to start says why; Settings closes when a run starts; the ribbon button explains itself when developer tools are off.

**3. Settings redesigned** (structure and screenshots below): six pages of separated sections (heading + purpose), label left / control right, toggles and dropdowns, rare options under More, hints on hover, live previews for visual choices, Reset this page, search that jumps to an option and highlights it, editors opened in place with ← Back. Duplicates removed (numbering, "ask before", kind prefix, editor zoom).

**CI (new):** every Settings button on every page opens or runs its target (26), search jumps and highlights (3), Reset this page, editors in place and back, every old page name (16).

## Details

### Settings: the new structure (written before building, then built as written)

Every page: a short title; sections as separated groups (heading + one-line purpose); the most used options first, rare ones folded under **More**; label on the left, control on the right; toggles for on/off, dropdowns for choices; one-line descriptions, details on hover; a live preview next to visual choices; **Reset this page** at the bottom. Search jumps to the option and highlights it. Editors too large for a row (document style, kinds, accents fine-tuning, snippets, screenshot to LaTeX, list of symbols, benchmark) open inside the window from their section ("Edit…", with "← Back").

- **Appearance** — how equations look in Word
  - *Equations in Word*: Format (Classic picture / Native Word equation) [preview] · Size [preview] · Word preview window. More (native only): Spacing, Math font [sample], Vectors.
  - *Document style*: current style [preview] · Edit… · Check the document…
  - *Large operators*: Font (Symbol / Latin Modern / STIX Two / XITS / STIX Two + XITS contour) [preview].
  - *Accents*: Preset (Default: heavier, fits the letter / Thin, fixed length) [preview] · Fine-tune…
- **Notation** — what symbols mean and how equations are numbered
  - *Notation kinds*: current preset [preview] · Edit kinds…
  - *Rotation notation* (the Rotational dynamics collection): Notation · Physical vectors [preview].
  - *Equation numbers*: Format · Brackets · References [sample]. More: Separator, Restart at, Chapter numbers from.
  - *List of symbols*: Edit table layout…
- **Editing** — how the editor behaves while you type
  - *Typing*: Style bar over a selection · Suggestions from the document · Space Space opens the command palette. More: its delay.
  - *Symbol palette*: Position. More: reset quick access, clear Recent and use counts, show the hints again.
  - *Snippets*: Kind snippet prefix · Edit snippets…
  - *Screenshot to LaTeX*: Set up…  · More: keyboard shortcuts sheet.
- **Word** — the connection and the Ctrl+Alt shortcuts
  - *Connection*: status · Ask before whole-document commands.
  - *Word shortcuts*: one row per command (6) with its keys and a check; Reset to the default set.
- **Backups and updates**
  - *Updates*: this version · Channel (Stable / Test) · Check now. More: Roll back to the previous stable build.
  - *Backups*: Open the backups folder.
- **Developer tools** — tests and measurements for diagnosing a problem
  - *Developer tools*: on/off. When on: *Self-tests* (core, full) · *Long tests* (soak, large-document) · *Measurements* (benchmark, large operators comparison sheet).

**Merged / moved / removed:** numbering was shown twice (Equation look and Numbering) → once, under Notation; "Ask before whole-document commands" was twice (Equation look and Connection) → Word; the kind-snippet prefix was twice (Editor and Snippets) → Snippets; Rotation notation and Physical vectors moved from Equation look to Notation; links to sections now on the same page removed; Editor zoom removed (the zoom control on the editor does the same); the large operators comparison sheet stays in Developer tools (the choice itself is now a dropdown with a preview under Appearance).

**Screenshots** (browser preview, generic): [Appearance](status-img/2026-11/settings-1-appearance.png) · [Notation](status-img/2026-11/settings-2-notation.png) · [Editing](status-img/2026-11/settings-3-editing.png) · [Word](status-img/2026-11/settings-4-word.png) · [Backups and updates](status-img/2026-11/settings-5-backups-and-updates.png) · [Developer tools](status-img/2026-11/settings-6-developer-tools.png)

- Editors opened in place (document style, kinds, accents fine-tuning, snippets, screenshot to LaTeX, list of symbols, benchmark) keep their own layout inside the window for now.
- Code: `SettingsKit.tsx` (Section, Row, Toggle, Select, Drawn preview), `SettingsDialog.tsx` (pages, editors in place, search over options, resets); `shortcuts.rs` (`HELD`, `set_word_shortcuts`, `held_word_shortcuts`); `tauri-plugin-single-instance`.
- Checks: 708 unit tests, typecheck, editor-keys-check, accent-index-check, UI check (272): all passed. The Rust side is compiled by CI's Windows build (this environment cannot build it).
- **Rule:** anything new written into Word gets a guard fixture first (`docs/DEVELOPMENT.md` §4); working style: `CLAUDE.md`.
