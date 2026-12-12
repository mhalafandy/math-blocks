/// <reference lib="dom" />
/**
 * The app in the browser (dev server), checked like a user would:
 * - Settings: Ctrl+, opens it; every page at 1366×768 and at 125 % / 150 % scaling (1093×614, 911×512 CSS px):
 *   no button outside the window, each page's action buttons in view without scrolling; screenshots.
 * - No old settings dialog: links and Ctrl+K commands that used to open the old dialogs open the right
 *   settings page and no pop-up; closing the settings leaves nothing open.
 * - Large equations: very wide, very tall (a big matrix, cases) and a multi-line derivation — in the editor the
 *   whole equation can be scrolled to (and Fit shows it all); in the docked preview nothing is drawn outside
 *   the white page; screenshots.
 *
 * Run (dev server first: pnpm --filter @mathblocks/app exec vite --port 1420):
 *   pnpm tsx tools/ui-check.ts <screenshot folder>
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const out = process.argv[2] ?? "ui-check";
const url = process.argv[3] ?? "http://localhost:1420/";
mkdirSync(out, { recursive: true });
const failures: string[] = [];
const check = (ok: boolean, what: string) => {
  if (!ok) failures.push(what);
  console.log(`${ok ? "ok  " : "FAIL"}  ${what}`);
};

/** The app's preview fonts (Times New Roman stands in as Liberation Serif, metric-compatible), as tools/app-screenshots.ts serves them. */
const L = "/usr/share/fonts/truetype/liberation/LiberationSerif-";
const FONT_FILES: Record<string, string> = { "times.ttf": "Regular", "timesi.ttf": "Italic", "timesbd.ttf": "Bold", "timesbi.ttf": "BoldItalic" };

async function open(page: Page) {
  await page.route("**/__preview-fonts/*", async (route) => {
    const f = FONT_FILES[route.request().url().split("/").pop()!];
    if (f && existsSync(`${L}${f}.ttf`)) await route.fulfill({ body: readFileSync(`${L}${f}.ttf`), contentType: "font/ttf" });
    else await route.fulfill({ status: 404, body: "" });
  });
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.setItem("mathblocks.previewFonts", "1");
    localStorage.removeItem("mathblocks.settings.size");
  });
  await page.reload();
  await page.waitForSelector("math-field", { timeout: 30000 });
  await page.waitForTimeout(800);
}

const oldModal = (page: Page) => page.locator(".modal-backdrop .modal").count();

// ------------------------------------------------------------------ settings at three sizes
const SIZES = [
  { name: "1366x768", width: 1366, height: 768, scale: 1 },
  { name: "125pct", width: 1093, height: 614, scale: 1.25 },
  { name: "150pct", width: 911, height: 512, scale: 1.5 },
  // The app window's minimum size (tauri.conf.json: 900 × 600).
  { name: "minimum-900x600", width: 900, height: 600, scale: 1 },
];
// Scroll bars shown as in the app (Playwright hides them by default in headless runs).
const browser = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
for (const size of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.name === "1366x768" ? 1 : size.scale });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await open(page);
  await page.keyboard.press("Control+,");
  await page.waitForSelector(".settings-window", { timeout: 5000 }).catch(() => undefined);
  check((await page.locator(".settings-window").count()) === 1, `${size.name}: Ctrl+, opens the settings`);
  const pages = await page.locator(".settings-side button").allTextContents();
  for (let i = 0; i < pages.length; i++) {
    await page.locator(".settings-side button").nth(i).click();
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const win = document.querySelector(".settings-window")!.getBoundingClientRect();
      const body = document.querySelector(".settings-body")!;
      const bodyRect = body.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // Any button beyond the window (cut off sideways), and the page's action row in view without scrolling.
      const buttons = Array.from(body.querySelectorAll("button")).filter((b) => (b as HTMLElement).offsetParent);
      const outside = buttons.filter((b) => {
        const br = b.getBoundingClientRect();
        return br.right > win.right + 1 || br.left < win.left - 1;
      }).map((b) => b.textContent?.trim());
      // Each section's action row (sticky at the bottom of its section) is in view once the section is scrolled to.
      let actionsVisible = true;
      const all = Array.from(body.querySelectorAll(".modal-actions")) as HTMLElement[];
      for (const actions of all) {
        (actions.closest(".set-section, .settings-detail") as HTMLElement | null)?.scrollIntoView({ block: "start" });
        const ar = actions.getBoundingClientRect();
        if (!(ar.bottom <= body.getBoundingClientRect().bottom + 1 && ar.top >= body.getBoundingClientRect().top - 1)) actionsVisible = false;
      }
      (body as HTMLElement).scrollTop = 0;
      const actions = all[0];
      return { inViewport: win.right <= vw && win.bottom <= vh && win.left >= 0 && win.top >= 0, outside, actionsVisible, hasActions: !!actions };
    });
    const label = `${size.name}: Settings → ${pages[i]}`;
    check(r.inViewport, `${label}: the window fits the app window`);
    check(r.outside.length === 0, `${label}: no button cut off${r.outside.length ? ` (${r.outside.join(", ")})` : ""}`);
    if (r.hasActions) check(r.actionsVisible, `${label}: its action buttons are in view (fixed footer)`);
    check((await oldModal(page)) === 0, `${label}: no old dialog behind the settings`);
    if (size.name === "1366x768" || i === 0) await page.screenshot({ path: `${out}/settings-${size.name}-${String(i + 1).padStart(2, "0")}-${pages[i]!.replace(/[^A-Za-z]+/g, "-").toLowerCase()}.png` });
  }
  // Old entry points: links inside pages and Ctrl+K commands go to the right page, never an old pop-up.
  if (size.name === "1366x768") {
    // A section: through the search (its page opens scrolled to it).
    const goTo = async (_label: string) => {
      await page.evaluate(async () => (await import("/src/lib/settingsStore.ts" as string)).openSettings("docstyle"));
      await page.waitForTimeout(300);
    };
    await page.evaluate("window.__name = (f) => f");
    await goTo("Document style");
    await page.waitForTimeout(400);
    for (const [link, heading] of [["Accents…", "accents"], ["Each kind's look…", "kinds"]] as const) {
      await goTo("Document style");
      await page.waitForTimeout(300);
      const l = page.locator(".settings-body button", { hasText: link }).first();
      if (await l.count()) {
        await l.click();
        await page.waitForTimeout(500);
        const on = await shownSection(page);
        check(on === heading && (await oldModal(page)) === 0, `link “${link}” opens Settings → ${heading}, no old dialog (now: ${on})`);
      } else check(false, `link “${link}” found on the Document style page`);
    }
    // Esc in an editor goes back to its page; the next Esc closes the settings.
    for (let k = 0; k < 3 && (await page.locator(".settings-window").count()); k++) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
    }
    check((await page.locator(".settings-window").count()) === 0 && (await oldModal(page)) === 0, "closing the settings leaves no old dialog open");
    for (const [cmd, heading] of [["Snippets (trigger", "snippets"], ["Accents: how harpoons", "accents"], ["Document style: how", "docstyle"], ["Notation settings: kinds", "kinds"]] as const) {
      await page.keyboard.press("Control+k");
      await page.waitForTimeout(300);
      await page.keyboard.type(cmd, { delay: 15 });
      await page.waitForTimeout(300);
      await page.keyboard.press("Enter");
      await page.waitForTimeout(600);
      const on = await shownSection(page).catch(() => null);
      check(on === heading && (await oldModal(page)) === 0, `Ctrl+K “${cmd}” opens Settings → ${heading}, no old dialog (now: ${on ?? "no settings"})`);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
    }
    check((await oldModal(page)) === 0, "after every entry point: no old dialog anywhere");
  }
  await ctx.close();
}

// ------------------------------------------------------------------ Settings: every link and button reaches its target
// With Word simulated as connected (requests recorded, none sent) and developer tools on: on every page, each button
// (not the on/off switches and choices, which are settings) must open or run something: another page or an editor
// in place, a dialog, a request to Word, a message, a progress window or a changed setting. Then: search jumps to an
// option and highlights it (also one folded under More); Reset this page asks first and puts the defaults back; an
// editor opened in place goes back with "← Back"; every old page name opens the right place.
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await open(page);
  await page.evaluate("window.__name = (f) => f");
  const setup = () =>
    page.evaluate(async () => {
      const st = await import("/src/lib/store.ts" as string);
      st.useApp.getState().setConnector({ connected: true, available: true, hostVersion: "Word (test)", methods: ["smoke", "setDeveloperTools", "listInstances"] });
      st.useApp.getState().setPrefs({ developerTools: true });
      const c = await import("/src/lib/connector.ts" as string);
      const w = window as unknown as { __reqs: string[]; __hooked?: boolean };
      w.__reqs ??= [];
      if (!w.__hooked) {
        w.__hooked = true;
        c.connector.request = async (m: string) => {
          w.__reqs.push(m);
          throw new Error("no Word in the UI check");
        };
      }
    });
  const openAt = (p: string) => page.evaluate(async (p) => (await import("/src/lib/settingsStore.ts" as string)).openSettings(p), p);
  /** Everything a button can change, as one string. */
  const snapshot = () =>
    page.evaluate(async () => {
      const st = (await import("/src/lib/store.ts" as string)).useApp.getState();
      const ss = (await import("/src/lib/settingsStore.ts" as string)).useSettings.getState();
      const prog = (await import("/src/lib/progress.ts" as string)).useProgress.getState().op;
      const plain = Object.fromEntries(Object.entries(st).filter(([, v]) => typeof v !== "function"));
      return JSON.stringify({
        page: ss.page,
        open: ss.open,
        modals: Array.from(document.querySelectorAll(".modal h2, .modal-backdrop .modal")).length,
        reqs: (window as unknown as { __reqs: string[] }).__reqs.length,
        prog: !!prog,
        st: plain,
      });
    });
  const SKIP = /^(Reset this page to defaults)$/;
  const landings = ["word", "numbering", "editor", "connection", "updates", "advanced"];
  for (const landing of landings) {
    await setup();
    await openAt(landing);
    await page.waitForTimeout(500);
    // Folded options too.
    await page.evaluate(() => document.querySelectorAll(".settings-body details").forEach((d) => ((d as HTMLDetailsElement).open = true)));
    const labels = await page.locator(".settings-body button:not(.toggle)").allInnerTexts();
    const groupName = (await page.locator(".settings-head h2").textContent())?.trim();
    for (const [i, label] of labels.entries()) {
      if (SKIP.test(label.trim())) continue;
      await setup();
      await openAt(landing);
      await page.waitForTimeout(250);
      await page.evaluate(() => document.querySelectorAll(".settings-body details").forEach((d) => ((d as HTMLDetailsElement).open = true)));
      const b = page.locator(".settings-body button:not(.toggle)").nth(i);
      if ((await b.innerText()).trim() !== label.trim()) continue;
      if (await b.isDisabled()) {
        check(false, `Settings → ${groupName}: “${label.trim()}” is disabled with Word connected`);
        continue;
      }
      const before = await snapshot();
      await b.click();
      await page.waitForTimeout(700);
      const after = await snapshot();
      check(before !== after, `Settings → ${groupName}: “${label.trim()}” opens or runs its target`);
      // Back to a clean state: close whatever opened (a dialog, a file picker stand-in, the progress window).
      await page.evaluate(async () => {
        (await import("/src/lib/progress.ts" as string)).useProgress.getState().set(null);
      });
      for (let k = 0; k < 3; k++) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(120);
      }
    }
  }
  // Search: jumps to the option and highlights it (one folded under More opens its fold).
  for (const [q, opt] of [["delay", "doublespacems"], ["references", "references"], ["channel", "channel"]] as const) {
    await openAt("word");
    await page.waitForTimeout(300);
    await page.fill(".settings-search", q);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(600);
    const r = await page.evaluate((opt) => {
      const el = document.getElementById(`opt-${opt}`);
      const body = document.querySelector(".settings-body")!.getBoundingClientRect();
      const box = el?.getBoundingClientRect();
      return { found: !!el, inView: !!box && box.top >= body.top && box.bottom <= body.bottom, lit: !!el?.classList.contains("set-found") };
    }, opt);
    check(r.found && r.inView && r.lit, `Settings search “${q}”: jumps to the option and highlights it`);
    await page.keyboard.press("Escape");
  }
  // Reset this page: asks first, then puts the defaults back.
  await openAt("editor");
  await page.waitForTimeout(300);
  await page.evaluate(async () => (await import("/src/lib/store.ts" as string)).useApp.getState().setPrefs({ quickStyleBar: false, doubleSpaceMs: 600 }));
  await page.locator(".settings-body button", { hasText: "Reset this page to defaults" }).click();
  await page.waitForTimeout(300);
  const asked = await page.locator(".modal h2", { hasText: "Reset" }).count();
  await page.locator(".modal button", { hasText: /^Reset$/ }).click().catch(() => undefined);
  await page.waitForTimeout(300);
  const restored = await page.evaluate(async () => {
    const st = (await import("/src/lib/store.ts" as string)).useApp.getState();
    return st.quickStyleBar === true && st.doubleSpaceMs === 300;
  });
  check(asked === 1 && restored, "Settings → Reset this page: asks first, then puts the page's defaults back");
  // An editor in place: "Edit kinds…" opens it, "← Back" returns to the page.
  await openAt("numbering");
  await page.waitForTimeout(300);
  await page.locator(".settings-body button", { hasText: "Edit kinds…" }).click();
  await page.waitForTimeout(400);
  const inDetail = (await shownSection(page)) === "kinds";
  await page.locator(".settings-back").click();
  await page.waitForTimeout(300);
  check(inDetail && (await page.locator(".settings-detail").count()) === 0 && (await page.locator(".settings-head h2").textContent())?.trim() === "Notation", "Settings → an editor in place opens from its section and “← Back” returns to the page");
  // Every old page name opens the right place.
  const OLD: [string, string, string][] = [["word", "Appearance", "look"], ["docstyle", "Appearance", "docstyle"], ["accents", "Appearance", "accents"], ["kinds", "Notation", "kinds"], ["numbering", "Notation", "numbers"], ["symbollist", "Notation", "symbollist"], ["snippets", "Editing", "snippets"], ["palette", "Editing", "palette"], ["editor", "Editing", "typing"], ["recognition", "Editing", "recognition"], ["connection", "Word", "connection"], ["wordKeys", "Word", "wordkeys"], ["backups", "Backups and updates", "backups"], ["updates", "Backups and updates", "updates"], ["advanced", "Developer tools", "devtools"], ["benchmark", "Developer tools", "benchmark"]];
  for (const [old, group, where] of OLD) {
    await openAt(old);
    await page.waitForTimeout(450);
    const on = (await page.locator(".settings-side button.on").textContent().catch(() => ""))?.trim();
    // An editor in place is shown; a section is in view (a short page cannot bring a low section to the top).
    const shown = await page.evaluate((where) => {
      const detail = document.querySelector(".settings-detail") as HTMLElement | null;
      if (detail) return detail.dataset.detail === where ? where : `editor ${detail.dataset.detail}`;
      const el = document.getElementById(`sec-${where}`);
      const body = document.querySelector(".settings-body")?.getBoundingClientRect();
      const box = el?.getBoundingClientRect();
      return el && body && box && box.top >= body.top - 2 && box.top < body.bottom - 60 ? where : `${where} not in view`;
    }, where);
    check(on === group && shown === where, `Settings: the old page “${old}” opens ${group} → ${where} (now: ${on} → ${shown})`);
  }
  await ctx.close();
}

/** The settings section scrolled into view at the top of its page (its id), or null without settings. */
async function shownSection(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const body = document.querySelector(".settings-body");
    if (!body) return null;
    const detail = body.querySelector(".settings-detail") as HTMLElement | null;
    if (detail) return detail.dataset.detail ?? null;
    const top = body.getBoundingClientRect().top;
    let best: HTMLElement | null = null;
    for (const sec of Array.from(body.querySelectorAll(".set-section")) as HTMLElement[]) {
      const d = sec.getBoundingClientRect().top - top;
      if (d <= 150 && (!best || d > best.getBoundingClientRect().top - top)) best = sec;
    }
    return best ? best.id.replace("sec-", "") : null;
  });
}

/** The docked preview's white page is inside its canvas (with a margin) and nothing has to be scrolled. */
async function previewFits(page: Page, margin = 0) {
  return page.evaluate((m) => {
    const c = document.querySelector(".preview-canvas") as HTMLElement;
    const p = document.querySelector(".preview-page") as HTMLElement | null;
    const cr = c.getBoundingClientRect();
    const pr = p?.getBoundingClientRect();
    return {
      noScroll: c.scrollWidth <= c.clientWidth + 1 && c.scrollHeight <= c.clientHeight + 1,
      inside: !!pr && pr.left >= cr.left + m && pr.right <= cr.right - m && pr.top >= cr.top + m && pr.bottom <= cr.bottom - m,
      canvas: `${Math.round(cr.width)}×${Math.round(cr.height)}`,
      page: pr ? `${Math.round(pr.width)}×${Math.round(pr.height)}` : "none",
    };
  }, margin);
}

// ------------------------------------------------------------------ heights always fit the window
/** Every region of the window; none may intersect, the status bar is never overlapped, the equation box shows. */
async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel: Record<string, string> = { topbar: ".topbar", sidebar: ".sidebar", symbols: ".symbol-panel", palette: ".palette-top", editor: ".canvas", splitter: ".hsplitter", bottom: ".bottom-panel", status: ".statusbar" };
    const rects: [string, DOMRect][] = [];
    for (const [name, q] of Object.entries(sel)) {
      const el = document.querySelector(q);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) rects.push([name, r]);
    }
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const [a, ra] = rects[i]!;
        const [b, rb] = rects[j]!;
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (w > 0.5 && h > 0.5) out.push(`${a} and ${b} overlap (${Math.round(w)}×${Math.round(h)} px)`);
      }
    const status = document.querySelector(".statusbar")!.getBoundingClientRect();
    if (status.bottom > window.innerHeight + 0.5) out.push(`the status bar is below the window (${Math.round(status.bottom)} > ${window.innerHeight})`);
    // Nothing of the panel's content is drawn over the status bar (content is clipped to the panel).
    for (const q of [".bottom-panel", ".panel-body", ".preview-view", ".canvas", ".palette-top"]) {
      const el = document.querySelector(q);
      if (el && el.getBoundingClientRect().height > 0 && el.getBoundingClientRect().bottom > status.top + 0.5) out.push(`${q} runs under the status bar`);
    }
    const sc = document.querySelector(".canvas-scroll")!.getBoundingClientRect();
    const field = document.querySelector("math-field")!.getBoundingClientRect();
    if (field.top < sc.top - 0.5 || field.bottom > sc.bottom + 0.5 || field.left < sc.left - 0.5 || field.right > sc.right + 0.5)
      out.push(`the equation box is cut off (box ${Math.round(field.top)}–${Math.round(field.bottom)}, area ${Math.round(sc.top)}–${Math.round(sc.bottom)})`);
    return out;
  });
}
{
  const LAYOUT_SIZES: [string, number, number, number][] = [
    ["1280x720", 1280, 720, 1],
    ["1920x1080 at 150%", 1280, 720, 1.5],
    ["1366x768", 1366, 768, 1],
    ["1093x614", 1093, 614, 1],
    ["900x600", 900, 600, 1],
  ];
  for (const [label, w, h, dpr] of LAYOUT_SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    const page = await ctx.newPage();
    await open(page);
    for (const location of ["top", "right"] as const)
      for (const sides of [false, true])
        for (const preview of [true, false]) {
          await page.evaluate(
            ([loc, sd, pv]) => {
              const key = "mathblocks.prefs.v3";
              const p = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, unknown>;
              Object.assign(p, { paletteLocation: loc, paletteTab: "tab-spacecraft", paletteCollapsed: false, leftOpen: sd, rightOpen: sd || loc === "right", bottomOpen: pv, bottomTab: "preview", bottomHeight: 280 });
              localStorage.setItem(key, JSON.stringify(p));
            },
            [location, sides, preview] as const,
          );
          await page.reload();
          await page.waitForSelector("math-field", { timeout: 30000 });
          await page.evaluate(() => {
            const mf = document.querySelector("math-field") as unknown as HTMLElement & { value: string };
            mf.value = "\\class{nk-pvec}{{\\overrightharpoon{\\mathbf{r}}}_{P/O}}=\\hat{x}_{i}^{2}+\\bar{y}_{max}";
            mf.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
          });
          await page.waitForTimeout(700);
          const what = `layout ${label}, symbols ${location}, side panels ${sides ? "shown" : "collapsed"}, Preview ${preview ? "open" : "closed"}`;
          const problems = await layoutProblems(page);
          check(problems.length === 0, `${what}: regions fit${problems.length ? ` — ${problems.join("; ")}` : ""}`);
          if (location === "top" && !sides && preview) await page.screenshot({ path: `${out}/layout-${label.replace(/[^0-9a-z]+/gi, "-")}-top-collapsed-preview.png` });
        }
    // The palette collapses to its Quick access row (remembered).
    await page.evaluate(() => {
      const key = "mathblocks.prefs.v3";
      const p = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, unknown>;
      Object.assign(p, { paletteLocation: "top", leftOpen: false, rightOpen: false, bottomOpen: true, bottomTab: "preview" });
      localStorage.setItem(key, JSON.stringify(p));
    });
    await page.reload();
    await page.waitForSelector("math-field", { timeout: 30000 });
    const full = (await page.locator(".palette-top").boundingBox())!.height;
    await page.locator(".pal-collapse").click();
    await page.waitForTimeout(300);
    const small = (await page.locator(".palette-top").boundingBox())!.height;
    await page.reload();
    await page.waitForSelector("math-field", { timeout: 30000 });
    const kept = await page.locator(".pal-row:not(.quick)").count();
    check(small < full - 30 && kept === 0, `layout ${label}: the top palette collapses to its Quick access row (${Math.round(full)} → ${Math.round(small)} px) and stays collapsed after a reload`);
    const problems = await layoutProblems(page);
    check(problems.length === 0, `layout ${label}, palette collapsed: regions fit${problems.length ? ` — ${problems.join("; ")}` : ""}`);
    await page.locator(".pal-collapse").click();
    // Drop-downs close on Esc, on an outside click and after inserting.
    const dd = page.locator(".pal-group").first();
    await dd.click();
    const opened = await page.locator(".pal-popover").count();
    await page.keyboard.press("Escape");
    const afterEsc = await page.locator(".pal-popover").count();
    await dd.click();
    await page.mouse.click(5, h - 60);
    const afterOutside = await page.locator(".pal-popover").count();
    await dd.click();
    await page.locator(".pal-popover button").first().click();
    const afterInsert = await page.locator(".pal-popover").count();
    check(opened === 1 && afterEsc === 0 && afterOutside === 0 && afterInsert === 0, `layout ${label}: a palette drop-down closes on Esc (${afterEsc === 0}), an outside click (${afterOutside === 0}) and after inserting (${afterInsert === 0})`);
    await ctx.close();
  }
}

// ------------------------------------------------------------------ the empty editor: one placeholder, one hint line
{
  for (const [w, h] of [[1366, 768], [900, 600]] as const)
    for (const zoom of [0.5, 1, 2, 4]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      await open(page);
      await page.evaluate((z) => {
        const key = "mathblocks.prefs.v3";
        const p = JSON.parse(localStorage.getItem(key) ?? "{}") as Record<string, unknown>;
        Object.assign(p, { zoom: z });
        localStorage.setItem(key, JSON.stringify(p));
      }, zoom);
      await page.reload();
      await page.waitForSelector("math-field", { timeout: 30000 });
      await page.evaluate(() => {
        const mf = document.querySelector("math-field") as unknown as HTMLElement & { value: string };
        mf.value = "";
        mf.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
        mf.focus();
      });
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => {
        const field = document.querySelector("math-field") as HTMLElement;
        const f = field.getBoundingClientRect();
        const bw = parseFloat(getComputedStyle(field).borderTopWidth) || 0;
        const ph = document.querySelectorAll(".math-editor-placeholder");
        const p = ph[0]?.getBoundingClientRect();
        const hint = document.querySelectorAll(".canvas-hint");
        const hr = hint[0]?.getBoundingClientRect();
        const sc = document.querySelector(".canvas-scroll")!.getBoundingClientRect();
        // MathLive's own placeholder (drawn as a selected atom) is not used.
        const mlPlaceholder = !!field.shadowRoot?.querySelector(".ML__placeholder, [part=placeholder]:not(:empty)") && (field as unknown as { placeholder: string }).placeholder !== "";
        const inside = !!p && p.left >= f.left + bw && p.right <= f.right - bw && p.top >= f.top + bw && p.bottom <= f.bottom - bw;
        const below = !!hr && hr.top >= f.bottom + 8;
        const tools = document.querySelector(".canvas-tools")!.getBoundingClientRect();
        // The editing area (which clips what scrolls) ends above the zoom tools, so nothing is drawn under them.
        const clearOfTools = sc.bottom <= tools.top + 0.5;
        const hintInView = !!hr && hr.bottom <= sc.bottom + 0.5;
        return { placeholders: ph.length, hints: hint.length, inside, below, hintInView, clearOfTools, mlPlaceholder, gap: hr ? Math.round(hr.top - f.bottom) : null };
      });
      const what = `empty editor ${w}×${h} at ${zoom * 100}%`;
      check(r.placeholders === 1 && r.hints === 1 && !r.mlPlaceholder, `${what}: one plain placeholder and one hint line (no MathLive placeholder)`);
      check(r.inside, `${what}: the placeholder is inside the field, clear of its border`);
      check(r.below, `${what}: the shortcut line is below the field with a gap (${r.gap} px)`);
      check(r.clearOfTools, `${what}: nothing scrolls under the zoom tools`);
      if (w === 1366 && zoom <= 1) check(r.hintInView, `${what}: the shortcut line is in view`);
      if (zoom === 1 || zoom === 4) await page.screenshot({ path: `${out}/empty-editor-${w}x${h}-${zoom * 100}.png` });
      await page.keyboard.type("x");
      await page.waitForTimeout(200);
      const gone = await page.evaluate(() => document.querySelectorAll(".math-editor-placeholder, .canvas-hint").length === 0);
      check(gone, `${what}: the placeholder and the hint go on the first keystroke`);
      await ctx.close();
    }
}

// ------------------------------------------------------------------ large equations: editor and docked preview
const BIG = {
  wide: "E=" + Array.from({ length: 30 }, (_, i) => `a_{${i}}x^{${i}}`).join("+"),
  tall: "\\mathbf{M}=\\begin{bmatrix}" + Array.from({ length: 12 }, (_, r) => Array.from({ length: 6 }, (_, c) => `m_{${r}${c}}`).join("&")).join("\\\\") + "\\end{bmatrix}+\\begin{cases}1&x>0\\\\0&x=0\\\\-1&x<0\\end{cases}",
  derivation: "\\begin{aligned}" + Array.from({ length: 8 }, (_, i) => `f_{${i}}(x)&=\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(\\sum_{k=0}^{${i + 3}}c_k x^k\\right)+\\int_0^x g_{${i}}(t)\\,\\mathrm{d}t`).join("\\\\") + "\\end{aligned}",
};
// Enter in a display equation: a new line, the caret drawn on it, and what is typed next goes there.
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await open(page);
  for (const [name, latex, after] of [["aligned at =", "x=a+b", /\\\\\s*&\s*c\s*\\end\{aligned\}$/], ["centred lines", "a+b", /\\\\\s*c\s*\\end\{gathered\}$/]] as const) {
    await page.evaluate((l) => {
      const mf = document.querySelector("math-field") as unknown as HTMLElement & { value: string; focus: () => void; executeCommand: (c: string) => void };
      mf.value = l;
      mf.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
      mf.focus();
      mf.executeCommand("moveToMathfieldEnd");
    }, latex);
    await page.waitForTimeout(800);
    // After Enter the picture is two lines tall (and centred again): the caret is in its lower half.
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    const at = await page.evaluate(() => {
      const c = document.querySelector(".picture-look-caret") as HTMLElement | null;
      const p = document.querySelector(".picture-look")!.getBoundingClientRect();
      return c && c.style.display === "block" ? { mid: c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2 - p.top, h: p.height } : null;
    });
    check(!!at && at.mid > at.h / 2, `editor, Enter (${name}): the caret is drawn on the new line (${at ? `${at.mid.toFixed(0)} of ${at.h.toFixed(0)} px` : "no caret"})`);
    await page.keyboard.type("c");
    await page.waitForTimeout(400);
    const value = await page.evaluate(() => (document.querySelector("math-field") as unknown as { value: string }).value);
    check(after.test(value), `editor, Enter (${name}): what is typed next goes on the new line (${value})`);
  }
  // The caret shows the level: smaller in a superscript (empty, then with a letter), the line's size after it.
  {
    const caretBox = () =>
      page.evaluate(() => {
        const c = document.querySelector(".picture-look-caret") as HTMLElement | null;
        return c && c.style.display === "block" ? c.getBoundingClientRect().height : 0;
      });
    await page.evaluate(() => {
      const mf = document.querySelector("math-field") as unknown as HTMLElement & { value: string; focus: () => void; executeCommand: (c: string) => void };
      mf.value = "x";
      mf.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
      mf.focus();
      mf.executeCommand("moveToMathfieldEnd");
    });
    await page.waitForTimeout(800);
    const line = await caretBox();
    await page.keyboard.type("^");
    await page.waitForTimeout(800);
    const empty = await caretBox();
    await page.keyboard.type("n");
    await page.waitForTimeout(800);
    const sup = await caretBox();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(800);
    const back = await caretBox();
    check(line > 0 && empty > 0 && empty < line * 0.85 && sup > 0 && sup < line * 0.85, `editor caret: smaller in a superscript (line ${line.toFixed(1)}, empty slot ${empty.toFixed(1)}, with n ${sup.toFixed(1)})`);
    check(Math.abs(back - line) < 1, `editor caret: the line's size again after the superscript (${back.toFixed(1)} / ${line.toFixed(1)})`);
  }
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await open(page);
  for (const [name, latex] of Object.entries(BIG)) {
    await page.evaluate((l) => {
      const mf = document.querySelector("math-field") as unknown as HTMLElement & { value: string; focus: () => void; executeCommand: (c: string) => void };
      mf.value = l;
      mf.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
      mf.focus();
      mf.executeCommand("moveToMathfieldEnd");
    }, latex);
    await page.waitForTimeout(1500);
    // Editor: the whole equation reachable (scroll both ways; the start is not cut off), the caret in view.
    const ed = await page.evaluate(() => {
      const sc = document.querySelector(".canvas-scroll") as HTMLElement;
      const mf = document.querySelector("math-field") as HTMLElement;
      const scr = sc.getBoundingClientRect();
      // The caret the user sees: the picture look's (MathLive's own is invisible then), else MathLive's.
      const shown = document.querySelector(".picture-look-caret") as HTMLElement | null;
      const caret = (shown && shown.style.display === "block" ? shown : (mf.shadowRoot?.querySelector(".ML__caret, .ML__text-caret") as HTMLElement | null))?.getBoundingClientRect();
      const caretInView = !caret || (caret.left >= scr.left - 2 && caret.right <= scr.right + 2 && caret.top >= scr.top - 2 && caret.bottom <= scr.bottom + 2);
      const fieldW = mf.scrollWidth;
      const fieldH = mf.scrollHeight;
      sc.scrollLeft = 0;
      sc.scrollTop = 0;
      const left = mf.getBoundingClientRect().left - sc.getBoundingClientRect().left;
      // A scroll bar takes room where the equation is larger than the area (it is there to drag).
      const barX = sc.offsetHeight - sc.clientHeight > 0;
      const barY = sc.offsetWidth - sc.clientWidth > 0;
      return { barX, barY, overflowX: sc.scrollWidth > sc.clientWidth + 1, overflowY: sc.scrollHeight > sc.clientHeight + 1, fitsW: fieldW <= sc.scrollWidth + 1, fitsH: fieldH <= sc.scrollHeight + 1, startVisible: left >= -1, caretInView };
    });
    check(ed.fitsW && ed.fitsH && ed.startVisible, `editor, ${name} equation: every part can be scrolled to (start visible at scroll 0; ${ed.overflowX ? "scrolls sideways" : "fits width"}, ${ed.overflowY ? "scrolls down" : "fits height"})`);
    check((!ed.overflowX || ed.barX) && (!ed.overflowY || ed.barY), `editor, ${name} equation: scroll bars shown where it is larger than the area`);
    check(ed.caretInView, `editor, ${name} equation: the caret is in view after typing at the end`);
    await page.screenshot({ path: `${out}/editor-${name}.png` });
    await page.locator(".canvas-tools button", { hasText: "Fit" }).click();
    await page.waitForTimeout(500);
    const fit = await page.evaluate(() => {
      const sc = document.querySelector(".canvas-scroll") as HTMLElement;
      return sc.scrollWidth <= sc.clientWidth + 2 && sc.scrollHeight <= sc.clientHeight + 2;
    });
    check(fit, `editor, ${name} equation: Fit shows the whole equation`);
    await page.screenshot({ path: `${out}/editor-${name}-fit.png` });
    await page.locator(".canvas-tools .zoom-label").first().click(); // back to 100 %
    // Docked preview: open the Preview tab; nothing drawn outside the white page.
    // The Preview tab (clicking it again would close the panel).
    if (!(await page.locator(".preview-view").count())) await page.locator(".panel-tabs button", { hasText: "Preview" }).click();
    await page.waitForTimeout(1200);
    const pv = await page.evaluate(() => {
      const pageEl = document.querySelector(".preview-page")?.getBoundingClientRect();
      const eq = document.querySelector(".preview-eq")?.getBoundingClientRect();
      if (!pageEl || !eq) return null;
      return { inside: eq.left >= pageEl.left - 1 && eq.right <= pageEl.right + 1 && eq.top >= pageEl.top - 1 && eq.bottom <= pageEl.bottom + 1 };
    });
    check(!!pv?.inside, `docked preview, ${name} equation: drawn inside the white page`);
    await page.screenshot({ path: `${out}/preview-docked-${name}.png` });
    await page.locator(".preview-bar button", { hasText: "Fit" }).click();
    await page.waitForTimeout(500);
    const pf = await previewFits(page);
    check(pf.noScroll && pf.inside, `docked preview, ${name} equation: Fit shows it all, width and height, without scrolling (canvas ${pf.canvas}, page ${pf.page})`);
    await page.screenshot({ path: `${out}/preview-docked-${name}-fit.png` });
    await page.locator(".preview-bar button", { hasText: "%" }).click(); // back to 100 %: Fit off
  }
  // Side panels collapsed: the docked preview widens with the editor.
  const before = await page.evaluate(() => document.querySelector(".preview-view")?.getBoundingClientRect().width ?? 0);
  await page.keyboard.press("Control+b");
  await page.keyboard.press("Control+Alt+b");
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => document.querySelector(".preview-view")?.getBoundingClientRect().width ?? 0);
  check(after > before + 100, `docked preview widens when the side panels are collapsed (${Math.round(before)} → ${Math.round(after)} px)`);
  await page.screenshot({ path: `${out}/preview-docked-wide-panels-collapsed.png` });
  await ctx.close();
}
// ------------------------------------------------------------------ docked preview: default height, splitter
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  await open(page);
  await page.evaluate(() => {
    localStorage.setItem("mathblocks.preview.zoom", "2");
    localStorage.removeItem("mathblocks.prefs.v3");
  });
  await page.reload();
  await page.waitForSelector("math-field", { timeout: 30000 });
  await page.evaluate(() => {
    const mf = document.querySelector("math-field") as unknown as HTMLElement & { value: string };
    mf.value = "x_{i}^{2}+y_{j}^{n}=z_{k}^{2}";
    mf.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
  });
  if (!(await page.locator(".preview-view").count())) await page.locator(".panel-tabs button", { hasText: "Preview" }).click();
  await page.waitForTimeout(1200);
  // The line (text width) is wider than the panel at 200 %, so it may scroll sideways; the equation itself, centred
  // in view, and the page's height must be clear of the panel's edges, with nothing to scroll down.
  const at200 = await page.evaluate(() => {
    const c = document.querySelector(".preview-canvas") as HTMLElement;
    const cr = c.getBoundingClientRect();
    const pr = document.querySelector(".preview-page")!.getBoundingClientRect();
    const er = document.querySelector(".preview-eq")!.getBoundingClientRect();
    const right = cr.left + c.clientWidth;
    const bottom = cr.top + c.clientHeight;
    return {
      ok: c.scrollHeight <= c.clientHeight + 1 && pr.top >= cr.top + 4 && pr.bottom <= bottom - 4 && er.left >= cr.left + 8 && er.right <= right - 8 && er.top >= cr.top + 8 && er.bottom <= bottom - 8,
      what: `canvas ${Math.round(c.clientWidth)}×${Math.round(c.clientHeight)}, equation ${Math.round(er.width)}×${Math.round(er.height)} at ${Math.round(er.left - cr.left)},${Math.round(er.top - cr.top)}`,
    };
  });
  check(at200.ok, `docked preview at the default height, 200 %: a one-line equation with indices clear of the edges (${at200.what})`);
  await page.screenshot({ path: `${out}/preview-docked-default-200.png` });
  // Editor and Word preview of a run of accent-style vectors with indices (generic repro), at 200 %.
  await page.evaluate(() => {
    const mf = document.querySelector("math-field") as unknown as HTMLElement & { value: string };
    mf.value = "{\\overrightharpoon{\\mathbf{r}}}_{P/O}{\\overrightharpoon{\\mathbf{v}}}_{P/O}{\\overrightharpoon{\\boldsymbol{\\omega}}}_{ba}{\\overrightharpoon{\\mathbf{h}}}_{c}";
    mf.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
  });
  await page.waitForTimeout(1200);
  await page.locator(".canvas").screenshot({ path: `${out}/accent-index-app-editor.png` });
  await page.locator(".preview-canvas").screenshot({ path: `${out}/accent-index-word-preview.png` });
  // The splitter above the tabs: drag it up 150 px; the height is remembered after a reload.
  const sp = (await page.locator(".hsplitter").boundingBox())!;
  const h0 = await page.evaluate(() => document.querySelector(".bottom-panel")!.getBoundingClientRect().height);
  await page.mouse.move(sp.x + sp.width / 2, sp.y + sp.height / 2);
  await page.mouse.down();
  await page.mouse.move(sp.x + sp.width / 2, sp.y - 150, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  const h1 = await page.evaluate(() => document.querySelector(".bottom-panel")!.getBoundingClientRect().height);
  check(Math.abs(h1 - h0 - 150) <= 4, `bottom panel: the splitter drags its height (${Math.round(h0)} → ${Math.round(h1)} px)`);
  await page.reload();
  await page.waitForSelector("math-field", { timeout: 30000 });
  await page.waitForTimeout(500);
  const h2 = await page.evaluate(() => document.querySelector(".bottom-panel")?.getBoundingClientRect().height ?? 0);
  check(Math.abs(h2 - h1) <= 2, `bottom panel: its height is remembered (${Math.round(h2)} px after a reload)`);
  // Fit stays on while the panel is resized.
  if (!(await page.locator(".preview-view").count())) await page.locator(".panel-tabs button", { hasText: "Preview" }).click();
  await page.evaluate((l) => {
    const mf = document.querySelector("math-field") as unknown as HTMLElement & { value: string };
    mf.value = l;
    mf.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
  }, BIG.derivation);
  await page.waitForTimeout(1200);
  await page.locator(".preview-bar button", { hasText: "Fit" }).click();
  const sp2 = (await page.locator(".hsplitter").boundingBox())!;
  await page.mouse.move(sp2.x + sp2.width / 2, sp2.y + 1);
  await page.mouse.down();
  await page.mouse.move(sp2.x + sp2.width / 2, sp2.y + 200, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  const refit = await previewFits(page);
  check(refit.noScroll && refit.inside, `docked preview: Fit follows the panel when it is made lower (canvas ${refit.canvas}, page ${refit.page})`);
  await page.screenshot({ path: `${out}/preview-docked-derivation-lower-fit.png` });
  await ctx.close();
}
// ------------------------------------------------------------------ the progress window; the style bar setting
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await open(page);
  await page.evaluate("window.__name = (f) => f");
  await page.evaluate(async () => {
    const m = await import("/src/lib/progress.ts" as string);
    const p = m.beginProgress("Checking the chapter files", { total: 4, cancel: true });
    p.update(1, 4, "Chapter 2");
    (window as unknown as { __p: unknown }).__p = p;
  });
  await page.waitForTimeout(200);
  const shown = await page.evaluate(() => {
    const w = document.querySelector(".progress-window") as HTMLElement | null;
    return { visible: !!w && w.offsetParent !== null, text: w?.textContent ?? "" };
  });
  check(shown.visible && /Checking the chapter files/.test(shown.text) && /1 \/ 4/.test(shown.text) && /Chapter 2/.test(shown.text), `progress window: title, count and step shown (${shown.text.slice(0, 80)})`);
  await page.locator(".progress-window button", { hasText: "Cancel" }).click();
  const cancelled = await page.evaluate(() => (window as unknown as { __p: { cancelled: boolean } }).__p.cancelled);
  check(cancelled, "progress window: Cancel reaches the operation");
  // Another dialog comes first: the progress window steps aside while it is open.
  await page.evaluate(async () => void (await import("/src/components/Dialogs.tsx" as string)).askConfirm("A question", "Shown above the progress window?", "OK"));
  await page.waitForTimeout(200);
  const hidden = await page.evaluate(() => (document.querySelector(".progress-window") as HTMLElement | null)?.offsetParent === null);
  check(hidden, "progress window: steps aside while another dialog is open");
  await page.keyboard.press("Escape");
  await page.evaluate(() => (window as unknown as { __p: { end: () => void } }).__p.end());
  await page.waitForTimeout(150);
  check((await page.locator(".progress-window").count()) === 0, "progress window: closes when the operation ends");
  // Settings → Editing → Style bar over a selection: off, a selection shows no bar.
  const barAfterSelect = async () => {
    await page.evaluate(async () => {
      (await import("/src/lib/store.ts" as string)).useApp.getState().setLatex("a+b+c", "external");
      await new Promise((r) => setTimeout(r, 150));
      const mf = document.querySelector("math-field") as unknown as { focus: () => void; selection: unknown };
      mf.focus();
      mf.selection = { ranges: [[0, 3]] };
    });
    await page.waitForTimeout(600);
    return page.locator(".quick-style").count();
  };
  check((await barAfterSelect()) === 1, "style bar: shown over a selection (default on)");
  await page.evaluate(async () => (await import("/src/lib/store.ts" as string)).useApp.getState().setPrefs({ quickStyleBar: false }));
  check((await barAfterSelect()) === 0, "style bar: off in Settings, a selection shows none");
  await ctx.close();
}

// ------------------------------------------------------------------ nested notation kinds (two and three levels)
// A kind inside another kind: it loads unchanged; making a kind of any one-atom selection keeps every kind there
// (a selection on an inner kind's drawing nests the new kind around it, never takes the inner one apart); typing
// and Backspace at every caret position give the equation back.
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await open(page);
  await page.evaluate("window.__name = (f) => f");
  const KIND_RE = /\\(pvec|uvec|bvec|vectrix|cmat|mat|dcm|crossmat|dyadic|tens|quat|frm|body|diff)(?![A-Za-z])/g;
  const kindsIn = (l: string) => (l.match(KIND_RE) ?? []).length;
  const load = (l: string) =>
    page.evaluate(async (l) => {
      const m = await import("/src/lib/store.ts" as string);
      m.useApp.getState().setLatex(l, "external");
      await new Promise((r) => setTimeout(r, 200));
      const mf = document.querySelector("math-field") as unknown as { lastOffset: number; shadowRoot: ShadowRoot };
      return { last: mf.lastOffset, errs: mf.shadowRoot.querySelectorAll(".ML__error").length };
    }, l);
  const stored = () => page.evaluate(async () => (await import("/src/lib/store.ts" as string)).useApp.getState().latex as string);
  // The caret's colour says which kind it is in: none in plain maths, one for the outer kind, another inside the inner one.
  {
    const { last } = await load("x+\\tens{a+\\pvec{b}}");
    const kinds: string[] = [];
    for (let p = 0; p <= last; p++) {
      await page.evaluate((p) => {
        const mf = document.querySelector("math-field") as unknown as { focus: () => void; position: number };
        mf.focus();
        mf.position = p;
      }, p);
      await page.waitForTimeout(80);
      kinds.push(await page.evaluate(() => (document.querySelector("math-field") as HTMLElement).dataset.caretKind ?? "-"));
    }
    const distinct = new Set(kinds.filter((k) => k !== "-"));
    check(kinds[0] === "-" && distinct.size >= 2, `nested kinds: the caret's colour follows the kind it is in (plain, outer, inner: ${kinds.join(" ")})`);
  }
  for (const src of ["\\tens{a+\\pvec{b}}", "\\crossmat{\\cmat{\\pvec{h}}}+c"]) {
    const { last, errs } = await load(src);
    check(errs === 0 && (await stored()) === src, `nested kinds ${src}: loads unchanged, drawn without errors`);
    const broken: string[] = [];
    for (let a = 0; a < last; a++) {
      await load(src);
      await page.evaluate(async (a) => {
        const mf = document.querySelector("math-field") as unknown as { focus: () => void; selection: unknown };
        mf.focus();
        mf.selection = { ranges: [[a, a + 1]] };
        (await import("/src/components/MathEditor.tsx" as string)).makeKindFromSelection("cmat");
        await new Promise((r) => setTimeout(r, 150));
      }, a);
      const out = await stored();
      if (kindsIn(out) < kindsIn(src) + (out === src ? 0 : 1)) broken.push(`${a}: ${out}`);
    }
    check(broken.length === 0, `nested kinds ${src}: making a kind of any one-atom selection keeps every kind${broken.length ? ` (${broken.slice(0, 3).join("; ")})` : ""}`);
    const changed: string[] = [];
    for (let p = 0; p <= last; p++) {
      await load(src);
      await page.evaluate((p) => {
        const mf = document.querySelector("math-field") as unknown as { focus: () => void; position: number };
        mf.focus();
        mf.position = p;
      }, p);
      await page.keyboard.type("x");
      await page.waitForTimeout(80);
      await page.keyboard.press("Backspace");
      await page.waitForTimeout(120);
      const out = await stored();
      if (out !== src) changed.push(`${p}: ${out}`);
    }
    check(changed.length === 0, `nested kinds ${src}: typing and Backspace at every caret position give it back${changed.length ? ` (${changed.slice(0, 3).join("; ")})` : ""}`);
  }
  await ctx.close();
}
// ------------------------------------------------------------------ Change symbol… (the dialog, on a generic document)
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await open(page);
  await page.evaluate("window.__name = (f) => f");
  const openDialog = async (withClash: boolean) =>
    page.evaluate(async (clash) => {
      const m = await import("/src/components/ChangeSymbolDialog.tsx" as string);
      const eq = (tag: string, latex: string, display: boolean, numbered: boolean, number: string | null, section: string) => ({ tag, latex, display, numbered, number, section, eq: { tag, latex, display, numbered, number, page: 1, context: "", blockId: null } });
      const eqs = [
        eq("a", "\\pvec{\\omega}=\\dot{\\theta}\\bvec{f}_3", false, false, null, "1 Kinematics"),
        eq("b", "\\pvec{h}=\\mat{I}\\pvec{\\omega}_{ba}", true, true, "(1.1)", "1 Kinematics"),
        eq("c", "\\cmat{\\omega}=\\mat{C}\\cmat{\\omega}", true, false, null, "2 Matrices"),
        ...(clash ? [eq("d", "\\pvec{\\Omega}=0", false, false, null, "2 Matrices")] : []),
      ];
      const defs = [
        { start: 10, symbol: "\\pvec{\\omega}", meaning: "angular velocity of the body", unit: "rad/s", equationsBefore: 0 },
        { start: 50, symbol: "\\cmat{\\omega}", meaning: "angular velocity in the body frame", unit: "rad/s", equationsBefore: 2 },
      ];
      (window as unknown as { __applied: unknown }).__applied = null;
      m.openChangeSymbol({
        from: "\\pvec{\\omega}",
        ctx: { doc: { defs, eqs: eqs.map((e) => ({ ...e, index: 0 })), listAt: 0, settings: {}, unreadable: [] }, eqs },
        apply: async (c: { skip: Set<string>; related: Set<string> }, o: unknown) => {
          (window as unknown as { __applied: unknown }).__applied = { skip: [...c.skip], related: [...c.related], o };
          return { equations: 2, definitions: 1, rules: 0, blocks: 0, list: true, skipped: 0, note: "", cancelled: false };
        },
      });
    }, withClash);
  await openDialog(false);
  await page.waitForSelector("[data-testid=cs-to]");
  await page.fill("[data-testid=cs-to]", "\\pvec{\\Omega}");
  await page.waitForSelector("[data-testid=cs-preview]", { timeout: 5000 });
  const r1 = await page.evaluate(() => {
    const q = (s: string) => document.querySelector(`[data-testid=${s}]`);
    return {
      quantity: q("cs-quantity")?.textContent ?? "",
      exact: !!q("cs-group-exact"),
      decorated: !!q("cs-group-decorated"),
      related: !!q("cs-group-related"),
      relatedTicked: (q("cs-related-all") as HTMLInputElement | null)?.checked,
      left: q("cs-related-left")?.textContent ?? "",
      counts: q("cs-counts")?.textContent ?? "",
      defs: q("cs-definitions")?.textContent ?? "",
      apply: (q("cs-apply") as HTMLButtonElement).disabled,
    };
  });
  check(r1.quantity.includes("angular velocity of the body") && r1.quantity.includes("rad/s"), `Change symbol: the quantity's meaning and unit are shown (${r1.quantity.slice(0, 80)})`);
  check(r1.exact && r1.decorated && r1.related, "Change symbol: the preview has the symbol, its decorated forms and the related forms in separate groups");
  check(r1.relatedTicked === false && /2 related occurrence/.test(r1.left), `Change symbol: related forms are unticked by default and counted as left alone (${r1.left})`);
  check(/2 equation\(s\) change/.test(r1.counts) && /1 definition/.test(r1.counts), `Change symbol: the counts (${r1.counts.slice(0, 120)})`);
  check(r1.defs.includes("angular velocity of the body") && !r1.apply, "Change symbol: the definition is listed with its meaning kept, Apply enabled");
  await page.screenshot({ path: `${out}/change-symbol-preview.png` });
  await page.click("[data-testid=cs-related-all]");
  await page.waitForTimeout(200);
  const r2 = await page.evaluate(() => document.querySelector("[data-testid=cs-counts]")?.textContent ?? "");
  check(/3 equation\(s\) change/.test(r2) && /2 definition/.test(r2), `Change symbol: "Include all" adds the related forms and their definition (${r2.slice(0, 120)})`);
  await page.screenshot({ path: `${out}/change-symbol-related.png` });
  await page.click("[data-testid=cs-apply]");
  await page.waitForTimeout(300);
  const applied = await page.evaluate(() => (window as unknown as { __applied: { related: string[] } | null }).__applied);
  check(!!applied && applied.related.includes("\\cmat{\\omega}"), `Change symbol: Apply passes the choices (related: ${applied?.related.join(", ")})`);
  // A clash: the new symbol is used already — warned, Apply waits for a merge choice.
  await openDialog(true);
  await page.waitForSelector("[data-testid=cs-to]");
  await page.fill("[data-testid=cs-to]", "\\pvec{\\Omega}");
  await page.waitForSelector("[data-testid=cs-clash]", { timeout: 5000 });
  const blocked = await page.evaluate(() => (document.querySelector("[data-testid=cs-apply]") as HTMLButtonElement).disabled);
  await page.locator("[data-testid=cs-clash] input[type=radio]").first().check();
  const unblocked = await page.evaluate(() => !(document.querySelector("[data-testid=cs-apply]") as HTMLButtonElement).disabled);
  check(blocked && unblocked, "Change symbol: a clash with an existing symbol is shown and Apply waits for a merge choice");
  await page.screenshot({ path: `${out}/change-symbol-clash.png` });
  await ctx.close();
}
// ------------------------------------------------------------------ Check document (the report, on given results)
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await open(page);
  await page.evaluate("window.__name = (f) => f");
  await page.evaluate(async () => {
    const m = await import("/src/components/CheckDocumentDialog.tsx" as string);
    (window as unknown as { __repaired: unknown }).__repaired = null;
    m.openCheckDocument({
      result: {
        document: "generic.docx",
        equations: 120,
        ms: 1800,
        problems: [
          { id: "p1", group: "equations", severity: "error", message: "Its stored LaTeX does not parse: Missing closing brace", tag: "a" },
          { id: "p2", group: "style", severity: "warning", message: "Drawn in an older document style", tag: "b", repair: "redraw", latex: "x" },
          { id: "p3", group: "references", severity: "error", message: "A reference shows (1.1) but its equation is (1.2)", start: 40, repair: "updateNumbers" },
          { id: "p4", group: "markers", severity: "warning", message: "A symbol definition marker is not hidden (it would print)", start: 12, repair: "hide" },
          { id: "p5", group: "mathtype", severity: "warning", message: "3 MathType equation(s) left", start: 90, command: "convertMathType" },
        ],
      },
      repair: async (chosen: Set<string>) => {
        (window as unknown as { __repaired: string[] }).__repaired = [...chosen];
        return "repaired";
      },
    });
  });
  await page.waitForSelector("[data-testid=cd-summary]");
  const r = await page.evaluate(() => ({
    summary: document.querySelector("[data-testid=cd-summary]")?.textContent ?? "",
    groups: ["equations", "style", "references", "markers", "mathtype"].filter((g) => document.querySelector(`[data-testid=cd-group-${g}]`)).length,
    boxes: document.querySelectorAll(".cd-problem input[type=checkbox]").length,
    goto: Array.from(document.querySelectorAll(".cd-problem button")).filter((b) => b.textContent === "Go to").length,
  }));
  check(/120 equation\(s\) checked in 1\.8 s/.test(r.summary) && /2 error\(s\), 3 warning\(s\); 3 can be repaired/.test(r.summary), `Check document: the summary (${r.summary})`);
  check(r.groups === 5 && r.boxes === 3 && r.goto === 5, `Check document: grouped problems, a tick for each repairable one, Go to for each (${r.groups} groups, ${r.boxes} ticks, ${r.goto} Go to)`);
  await page.screenshot({ path: `${out}/check-document.png` });
  await page.locator(".cd-problem input[type=checkbox]").first().uncheck();
  await page.click("[data-testid=cd-repair]");
  await page.waitForTimeout(300);
  const repaired = await page.evaluate(() => (window as unknown as { __repaired: string[] | null }).__repaired);
  check(JSON.stringify(repaired) === JSON.stringify(["p3", "p4"]), `Check document: Repair runs the ticked repairs only (${JSON.stringify(repaired)})`);
  await ctx.close();
}
// ------------------------------------------------------------------ a block pinned to Quick access
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    const blk = { id: "bpin1", name: "Square", description: "", body: "#v\\cdot#v", slots: [{ name: "v" }], trigger: "", groupId: null, tags: [], display: false, position: 0, createdAt: 0, updatedAt: 0, useCount: 0, version: 1 };
    localStorage.setItem("mathblocks.blocks.v1", JSON.stringify({ groups: [], blocks: [blk] }));
    const key = "mathblocks.prefs.v3";
    const had = JSON.parse(localStorage.getItem(key) ?? "{}") as { favorites?: string[] };
    localStorage.setItem(key, JSON.stringify({ ...had, rightOpen: true, favorites: ["block:bpin1", ...(had.favorites ?? ["symbols:greek:alpha"])] }));
  });
  await open(page);
  const pinned = page.locator(".pinned-block").first();
  check((await pinned.count()) === 1, "a block pinned to Quick access shows there (its tile)");
  if (await pinned.count()) {
    // Where a user clicks: the picture over the field when the editor is drawn as Word gets it, else the field.
    const look = page.locator(".picture-look:visible");
    await ((await look.count()) ? look : page.locator("math-field")).click();
    await pinned.click();
    await page.waitForTimeout(500);
    const v = await page.evaluate(() => (document.querySelector("math-field") as unknown as { value: string }).value);
    check(v.includes("mbb-") && v.includes("cdot"), "clicking it inserts the block with its slots to fill");
    await page.screenshot({ path: `${out}/quick-access-pinned-block.png` });
  }
  await ctx.close();
}
// ------------------------------------------------------------------ the editor looks like the Word picture
// The visual editor draws the equation with the picture renderer: for generic equations (operators with limits,
// arrows over adjacent letters, spacing around binary operators), display and inline, every glyph, rule and
// accent in the editor sits where the Preview pane's picture has it (em, relative to the first one).
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("page error:", e.message));
  await open(page);
  await page.evaluate("window.__name = (f) => f");
  await page.getByRole("tab", { name: "Preview" }).click().catch(() => undefined);
  const EQUATIONS = [
    "\\vec{\\mathbf{A}}_1 = \\int_{V} \\left( x^2 \\vec{\\mathbf{1}} - \\vec{\\mathbf{u}}\\,\\vec{\\mathbf{u}} \\right) dV",
    "\\sum_{i=1}^{n} a_i + \\prod_{k=0}^{m} b_k = \\int_{0}^{\\infty} f(x)\\,dx",
    "\\oint_{C} \\vec{F}\\cdot d\\vec{r} + \\lim_{t \\to 0} g(t)",
    "\\vec{\\mathbf{a}}\\vec{\\mathbf{b}} + \\overrightarrow{AB} + \\hat{x}_2 \\dot{q}^2",
    "a - b + c \\times d = -e \\pm f",
    "\\vec{b}_1^2 + x_{i}^{2} + \\overrightharpoon{\\mathbf{v}}_{0}",
  ];
  // Also with "Limits and scripts" set to Compact in the document style: the editor follows it as the picture does.
  for (const compact of [false, true])
  for (const display of [true, false]) {
    for (const l of EQUATIONS) {
      const r = await page.evaluate(
        async ({ l, display, compact }) => {
          const m = await import("/src/lib/store.ts" as string);
          const ds = await import("/src/lib/docStyle.ts" as string);
          const lsd = await import("/src/components/LimitsScriptsDialog.tsx" as string);
          const style = lsd.withLimitsScripts(ds.activeStyle(), compact ? lsd.COMPACT_LIMITS_SCRIPTS : null);
          m.useApp.setState({ docStyle: { document: "ui-check", name: "ui-check", style, stored: true, history: [] } });
          m.useApp.getState().setDisplay(display);
          m.useApp.getState().setLatex(l, "external");
          await new Promise((res) => setTimeout(res, 700));
          /** Each drawn piece: its origin (translate / matrix, or the first point of an accent path, or a rect) and its outline size. */
          const pieces = (root: Element | null) => {
            if (!root) return null;
            const out: [number, number, number][] = [];
            for (const el of Array.from(root.querySelectorAll("path, rect"))) {
              if (el.tagName === "rect") {
                out.push([Number(el.getAttribute("x")), Number(el.getAttribute("y")), Number(el.getAttribute("width"))]);
                continue;
              }
              const t = el.getAttribute("transform") ?? "";
              const d = el.getAttribute("d") ?? "";
              // Outline size as its number of commands (accent paths carry absolute coordinates, so their text differs).
              const n = d.replace(/[^MLQCZ]/g, "").length;
              const mt = /matrix\(([^)]*)\)/.exec(t);
              const tr = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(t);
              if (mt) {
                const v = mt[1]!.trim().split(/[ ,]+/).map(Number);
                out.push([v[4]!, v[5]!, n]);
              } else if (tr) out.push([Number(tr[1]), Number(tr[2]), n]);
              else {
                const p = /M([-\d.]+) ([-\d.]+)/.exec(d);
                out.push([Number(p?.[1]), Number(p?.[2]), n]);
              }
            }
            const [x0, y0] = out[0] ?? [0, 0];
            return out.map(([x, y, n]) => [x - x0, y - y0, n]);
          };
          const editor = pieces(document.querySelector(".picture-look-art svg"));
          const picture = pieces(document.querySelector(".preview-eq svg"));
          const look = document.querySelector("math-field")?.getAttribute("data-look");
          return { editor, picture, look };
        },
        { l, display, compact },
      );
      let same = !!r.editor && !!r.picture && r.editor.length === r.picture.length;
      let worst = 0;
      if (same)
        r.editor!.forEach((e, i) => {
          const p = r.picture![i]!;
          worst = Math.max(worst, Math.abs(e[0]! - p[0]!), Math.abs(e[1]! - p[1]!));
          if (e[2] !== p[2]) same = false;
        });
      check(r.look === "picture" && same && worst <= 1, `editor = Word picture (${display ? "display" : "inline"}${compact ? ", Compact limits and scripts" : ""}) ${l}: ${r.editor?.length ?? 0} vs ${r.picture?.length ?? 0} pieces, largest offset ${(worst / 1000).toFixed(3)} em`);
    }
  }
  await page.evaluate(async () => (await import("/src/lib/store.ts" as string)).useApp.getState().setDisplay(true));
  await page.screenshot({ path: `${out}/editor-picture-look.png`, clip: { x: 0, y: 0, width: 1366, height: 420 } });
  await ctx.close();
}
await browser.close();
if (failures.length) {
  console.log(`\n${failures.length} failure(s):\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log("\nUI check: all passed.");
