import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { unzipSync, strFromU8 } from "fflate";
import { execFileSync } from "node:child_process";
import { chromium, firefox, webkit } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const engine = process.env.ENGINE || "chromium";
const widths = (process.env.WIDTHS ?? "1376,390,320,360,580,768,940,1040,1920")
  .split(",")
  .map(Number)
  .filter(Boolean);
const browser = await { chromium, firefox, webkit }[engine].launch({
  channel: engine === "chromium" ? process.env.PLAYWRIGHT_CHANNEL : undefined,
});
const editor = pathToFileURL(resolve("Charim.html")).href;
const temp = await mkdtemp(resolve(tmpdir(), "charim-test-"));
const errors = [];
const by = (p, id) => p.locator("#" + id);
const click = (p, id) => by(p, id).click();
const press = (p, id, value) => by(p, id).press(value);
const fill = (p, id, value) => by(p, id).fill(value);
const select = (p, id, value) => by(p, id).selectOption(value);
const close = (p) => click(p, "dismiss");
const chooseFilter = (p, i, index) => p.locator('[data-filter="' + i + '"]').selectOption(String(index));
const checkWhen = (p, key) => by(p, key).waitFor();
const confirm = (p) => p.once("dialog", (d) => d.accept());
const small = (w) => w < 1040;
async function size(p, w, tag, axe = false) {
  const issue = await p.evaluate(async () => {
    await document.fonts.ready;
    const problems = [];
    // The edit handle intentionally straddles the section outline by 13 px.
    if (document.documentElement.scrollWidth > innerWidth + 2) problems.push("body");
    for (const x of document.querySelectorAll(
      ".toolbar,.view-tabs,.tools,.ui-btn,.index,.dialog-body,.dialog-top,.dialog-end,.ch-column,.ch-filters,.ch-section,.ch-chart,.ch-metric,.canvas,.structure,.data-sample,.sheet-wrap,.code-panel,.code-head,.settings-list,.block-list,.ch-table-title,.ch-chart-title,.dock,.stage-tools,.feedback,.scope,.summary-card,.saved-row,.choose-field,.tick,.switch,.switch button,.choices-grid,.layout,.source-mode",
    )) {
      if (x.clientWidth && x.scrollWidth > x.clientWidth + (x.classList.contains("ch-click") ? 13 : 2))
        problems.push([x.id || x.className, x.scrollWidth - x.clientWidth]);
    }
    for (const x of document.querySelectorAll('[id]:not([id=""])')) {
      if (document.getElementById(x.id) !== x) problems.push(["repeated", x.id]);
    }
    const nodes = [...document.querySelectorAll(".toolbar>*,.tools>*,.dialog-end>*")].filter(
      (n) => n.clientWidth,
    );
    for (const a of nodes) {
      const x = a.getBoundingClientRect();
      for (const b of nodes) {
        if (a === b || a.parentElement !== b.parentElement) continue;
        const y = b.getBoundingClientRect();
        if (
          Math.min(x.bottom, y.bottom) > Math.max(x.top, y.top) + 1 &&
          Math.min(x.right, y.right) > Math.max(x.left, y.left) + 1
        )
          problems.push(["overlap", a.className, b.className]);
      }
    }
    return problems;
  });
  assert.deepEqual(issue, [], tag + " " + w + " " + JSON.stringify(issue));
  if (axe && engine === "chromium" && process.env.AXE === "yes" && [1376, 390].includes(w)) {
    const result = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const issues = result.violations.map((v) => [v.id, v.nodes.slice(0, 2).map((node) => node.target)]);
    assert.deepEqual(issues, [], tag + " " + w + " " + JSON.stringify(issues));
  }
}
async function open(c, url = editor, editorMode = true) {
  const p = await c.newPage();
  p.setDefaultTimeout(14000);
  p.on("pageerror", (e) => errors.push(e.message.slice(0, 160)));
  p.on("request", (r) => {
    if (!r.url().startsWith(url) && !r.url().match(/^(blob|data|about):/)) errors.push(r.url().slice(0, 90));
  });
  await p.goto(url);
  await p.waitForSelector(editorMode ? "#publish" : ".ch-board");
  return p;
}
async function file(p, button) {
  const [download] = await Promise.all([p.waitForEvent("download"), button.click()]);
  return readFile(await download.path());
}
async function json(p) {
  await click(p, "save");
  const data = await file(p, by(p, "backup"));
  await by(p, "backup").waitFor({ state: "detached" });
  return JSON.parse(data);
}
async function upload(p, id, name, bytes) {
  await by(p, id).setInputFiles({
    name,
    mimeType: name.endsWith(".csv") ? "text/csv" : "application/json",
    buffer: Buffer.from(bytes),
  });
}
async function focus(p, w, id) {
  if (small(w)) await click(p, "outline");
  await p.locator('[data-node="' + id + '"]').click();
}
async function accept(p, w) {
  if (small(w)) await click(p, "done");
}
async function visit(p, key) {
  await click(p, "file");
  await click(p, "sample-" + key);
}
async function basic(w) {
  const c = await browser.newContext({ viewport: { width: w, height: w > 600 ? 916 : 833 } });
  const p = await open(c);
  const tap = (id) => click(p, id);
  const scan = (tag, axe = true) => size(p, w, tag, axe);
  await scan("home");
  assert.equal(await p.locator('[data-metric="b1-0"]').textContent(), "591권");
  await chooseFilter(p, 0, 0);
  assert.equal(await p.locator('[data-metric="b1-0"]').textContent(), "324권");
  await tap("publish");
  assert.equal(await by(p, "scope-size").innerText(), "21행 · 6열");
  assert.equal(await by(p, "get-zip").isDisabled(), true);
  await by(p, "consent").check();
  await tap("use-all");
  assert.equal(await by(p, "get-zip").isDisabled(), true);
  assert.equal(await by(p, "scope-size").innerText(), "42행 · 6열");
  await tap("use-picked");
  await by(p, "consent").check();
  await scan("scope");
  const html = await file(p, by(p, "get-html"));
  const zip = unzipSync(await file(p, by(p, "get-zip")));
  const doc = JSON.parse(strFromU8(zip["Charim-app/report.json"]));
  assert.equal(doc.data.rows.length, 21);
  assert.ok(doc.data.rows.every((r) => r[1] === "연남"));
  const path = resolve(temp, "shared-" + w + ".html");
  await writeFile(path, html);
  const r = await open(c, pathToFileURL(path).href, false);
  assert.equal(await r.locator('[data-metric="b1-0"]').textContent(), "324권");
  assert.equal(await r.locator('[data-filter="0"] option').count(), 2);
  await size(r, w, "shared", true);
  await r.locator(".ch-hover button").first().focus();
  await r.locator(".ch-tip").waitFor();
  await r.keyboard.press("Escape");
  await r.locator(".ch-figures summary").first().click();
  assert.equal(await r.locator(".ch-figures").first().locator("tbody tr").count(), 7);
  await r.locator(".ch-pager select").selectOption("2");
  assert.equal(await r.locator(".ch-table tbody tr").count(), 1);
  const csv = (await file(r, r.locator("[data-csv]"))).toString();
  assert.equal(csv.split("\r\n").filter(Boolean).length, 22);
  assert.equal(csv.includes("서촌"), false);
  await r.close();
  await close(p);
  await p.locator("[data-reset]").click();
  if (small(w)) await tap("modify");
  await tap("line");
  await fill(p, "chart-title", "요일별 방문 기록");
  await select(p, "chart-order", "desc");
  await select(p, "chart-limit", "3");
  await scan("chart");
  await accept(p, w);
  assert.equal(await p.locator("[data-section=b2] [data-point]").count(), 3);
  await tap("undo");
  assert.equal(await p.locator("[data-section=b2] [data-point]").count(), 7);
  await tap("redo");
  assert.equal(await p.locator("[data-section=b2] [data-point]").count(), 3);
  await focus(p, w, "b1");
  await select(p, "item-0-op", "mean");
  await select(p, "item-0-places", "2");
  await tap("add-measure");
  await scan("metrics");
  await accept(p, w);
  assert.equal(await p.locator('[data-metric="b1-0"]').textContent(), "14.07권");
  await focus(p, w, "page");
  await fill(p, "page-title", "보고서 · " + w);
  await tap("dark");
  await p.locator("[data-color=sea]").click();
  await accept(p, w);
  await scan("theme");
  await tap(small(w) ? "insert" : "add");
  await scan("insert");
  await tap("add-body");
  await fill(p, "block-text", "첫 문단\n둘째 문단");
  await tap("raise");
  await tap("duplicate");
  await tap("remove");
  await tap("delete");
  const before = await json(p);
  assert.equal(before.blocks.filter((b) => b.kind === "body").length, 1);
  assert.equal(before.page.title, "보고서 · " + w);
  await visit(p, "hello");
  assert.equal(await p.locator("h1").textContent(), "Test Title");
  assert.equal(await p.locator(".ch-copy").textContent(), "Hello, World!!");
  await tap("file");
  await upload(p, "project-input", "bad.json", '{"format": "bad"}');
  await p.locator("dialog [role=alert]").waitFor();
  await scan("invalid");
  await upload(p, "project-input", "work.json", JSON.stringify(before));
  await tap("restore");
  await checkWhen(p, "publish");
  assert.deepEqual(await json(p), before);
  await tap("mode-preview");
  await scan("preview");
  await tap("mode-source");
  await scan("source");
  await p.locator('[data-source="report.json"]').click();
  assert.deepEqual(JSON.parse(await p.locator(".preview-code").textContent()), before);
  await tap("mode-edit");
  await tap(small(w) ? "open-data" : "data");
  await tap("paste-data");
  await fill(p, "paste", "키,값\na,1,2");
  await p.locator("dialog [role=alert]").waitFor();
  assert.equal(await by(p, "accept-data").isDisabled(), true);
  await fill(p, "paste", "구분\t참석\t빼기\n토\t10\t숨겨진값\n일\t30\t숨겨진값");
  await p.locator("dialog .disclosure summary").click();
  await p.locator('[data-keep="2"]').uncheck();
  await fill(p, "auto-title", "주말 교실");
  await scan("paste");
  await tap("accept-data");
  assert.equal(await p.locator('[data-metric="b1-1"]').textContent(), "40");
  assert.equal(await by(p, "undo").isDisabled(), true);
  const fresh = await json(p);
  assert.deepEqual(fresh.data.columns, ["구분", "참석"]);
  assert.ok(!JSON.stringify(fresh).includes("숨겨진값"));
  await tap(small(w) ? "open-data" : "data");
  await tap("replace-data");
  await upload(p, "input-csv", "later.csv", "이름,인원\n금,13\n토,24");
  await tap("bind");
  assert.equal(await by(p, "accept-data").isDisabled(), true);
  await p.locator('[data-bind="0"]').selectOption("이름");
  await p.locator('[data-bind="1"]').selectOption("인원");
  await scan("binding");
  await tap("accept-data");
  const remapped = await json(p);
  assert.equal(remapped.page.title, "주말 교실");
  assert.equal(remapped.blocks[0].items[1].field, "인원");
  assert.equal(await p.locator('[data-metric="b1-1"]').textContent(), "37");
  await c.close();
  console.log(engine, w, "edits, filters, undo, two exports, import, CSV, rebind");
}
async function storage() {
  const src = await readFile("Charim.html");
  const server = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(src);
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const origin = "http://127.0.0.1:" + server.address().port + "/";
  try {
    const context = await browser.newContext({ viewport: { width: 1376, height: 900 } });
    const a = await open(context, origin);
    await focus(a, 1376, "page");
    await fill(a, "page-title", "첫 번째 개인 기록");
    await press(a, "page-title", "Control+s");
    await click(a, "save-local");
    await by(a, "save-local").waitFor({ state: "detached" });
    await size(a, 1376, "saved", true);
    const b = await open(context, origin);
    await click(b, "library");
    await b.locator("[data-open]").click();
    assert.equal(await by(b, "page-title").inputValue(), "첫 번째 개인 기록");
    await fill(a, "page-title", "새로 저장");
    await click(a, "save");
    await click(a, "update-local");
    await by(a, "update-local").waitFor({ state: "detached" });
    await fill(b, "page-title", "두 번째 탭");
    await click(b, "save");
    await click(b, "update-local");
    await b.locator("dialog [role=alert]").filter({ hasText: "다른 탭" }).waitFor();
    await click(b, "save-local");
    await by(b, "save-local").waitFor({ state: "detached" });
    await a.reload();
    await click(a, "library");
    await a.locator("[data-open]").nth(1).waitFor();
    assert.equal(await a.locator("[data-open]").count(), 2);
    await size(a, 1376, "two drafts", true);
    assert.match(await a.locator("dialog").innerText(), /새로 저장/);
    assert.match(await a.locator("dialog").innerText(), /두 번째 탭/);
    confirm(a);
    await a.locator("[data-delete]").first().click();
    await a.locator("[data-open]").nth(1).waitFor({ state: "detached" });
    await a.locator("[data-open]").first().click();
    assert.equal(await by(a, "page-title").inputValue(), "새로 저장");
    await fill(b, "page-title", "기록 보존");
    await click(b, "save");
    await click(b, "update-local");
    await b.locator("dialog [role=alert]").filter({ hasText: "다른 탭" }).waitFor();
    const backup = JSON.parse(await file(b, by(b, "backup")));
    assert.equal(backup.page.title, "기록 보존");
    await context.close();
    const denied = await browser.newContext();
    await denied.addInitScript(() =>
      Object.defineProperty(window, "indexedDB", {
        get() {
          throw new Error("denied");
        },
      }),
    );
    const d = await open(denied, origin);
    await click(d, "save");
    await click(d, "save-local");
    await d.locator("dialog [role=alert]").waitFor();
    assert.equal(JSON.parse(await file(d, by(d, "backup"))).page.title, "작은숲 책방 주간 보고서");
    await denied.close();
    console.log(engine, "optional local storage, stale writes, stale deletion, recovery and storage denial");
  } finally {
    await new Promise((ok) => {
      server.close(ok);
      server.closeAllConnections();
    });
  }
}
async function loadCase(p, doc) {
  await click(p, "file");
  await upload(p, "project-input", "korean.json", JSON.stringify(doc));
  await click(p, "restore");
  await by(p, "restore").waitFor({ state: "detached" });
}
async function unusual(w) {
  const c = await browser.newContext({ viewport: { width: w, height: 840 } });
  const p = await open(c);
  const doc = JSON.parse(await readFile("report.json", "utf8"));
  doc.page.title = "여백없는한글제목".repeat(12);
  doc.page.kicker = "A".repeat(80);
  doc.page.footer = "</script> <em>텍스트</em> ![링크](https://example.invalid/figure)";
  doc.page.description = "**강조** 그대로 두기 & 기호 시험";
  doc.page.mode = "dark";
  doc.blocks[0].items[1].places = 4;
  doc.blocks[0].items[1].unit = "단위".repeat(5);
  doc.blocks[0].items[0].label = "A".repeat(40);
  doc.blocks[1].title = "A".repeat(96);
  doc.blocks[1].limit = 24;
  doc.blocks[2].text = " ".repeat(5) + doc.page.footer + "  한글  " + doc.page.description;
  const ids = doc.data.columns;
  doc.data.rows = Array.from({ length: 5000 }, (_, i) => [
    "가".repeat(50) + (i % 24),
    "부산",
    "분야 " + (i % 31),
    (i % 2 ? "+" : "-") + "9999999999.9999",
    "9999999999.9999",
    "100",
  ]);
  assert.equal(ids.length, 6);
  await loadCase(p, doc);
  assert.equal(await p.locator('[data-metric="b1-0"]').textContent(), "0권");
  assert.equal(
    await p.locator('[data-metric="b1-1"]').textContent(),
    "49,999,999,999,999.5000" + "단위".repeat(5),
  );
  await size(p, w, "5k-rows", true);
  await click(p, "publish");
  await by(p, "consent").check();
  const html = await file(p, by(p, "get-html"));
  const path = resolve(temp, "stress-" + w + ".html");
  await writeFile(path, html);
  const r = await open(c, pathToFileURL(path).href, false);
  assert.equal(await r.locator(".ch-footer").textContent(), doc.page.footer);
  assert.equal(await r.locator("img,.ch-copy a,.ch-note em,.ch-footer em").count(), 0);
  assert.equal(await r.locator("[data-section=b2] [data-point]").count(), 24);
  await size(r, w, "5k-reader", true);
  await close(p);
  const shared = JSON.parse(strFromU8(unzipSync(await exportZip(p))["Charim-app/report.json"]));
  const model = resolve(temp, "stress-" + w + ".json");
  await writeFile(model, JSON.stringify(shared));
  const summary = JSON.parse(execFileSync(process.env.PYTHON || "python3", ["charim.py", "summary", model]));
  assert.equal(summary.blocks.b1[1], await r.locator('[data-metric="b1-1"]').textContent());
  await c.close();
  console.log(engine, w, "5,000 rows, long text, literal characters, Python parity");
}
async function exportZip(p) {
  await click(p, "publish");
  await by(p, "consent").check();
  const fileData = await file(p, by(p, "get-zip"));
  await close(p);
  return fileData;
}
try {
  if (!process.env.ONLY_EXTRA) for (const w of widths) await basic(w);
  for (const w of widths.filter((w) => [1376, 320].includes(w))) await unusual(w);
  await storage();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
