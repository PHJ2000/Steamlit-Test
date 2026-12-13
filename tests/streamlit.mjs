/** Native export smoke test. Run after npm run build in the locked Python environment. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { createServer } from "node:net";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { unzipSync } from "fflate";
import { chromium, firefox, webkit } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const root = await mkdtemp(join(tmpdir(), "charim-native-"));
const home = join(root, "home");
const python = process.env.PYTHON || "python3";
const engine = process.env.ENGINE || "chromium";
const widths = (process.env.WIDTHS ?? "1376,390").split(",").map(Number);
const browser = await { chromium, firefox, webkit }[engine].launch({
  channel: engine === "chromium" ? process.env.PLAYWRIGHT_CHANNEL : undefined,
});
const errors = [];

async function run(dir, file, action) {
  const reserve = createServer();
  reserve.listen(0, "127.0.0.1");
  await once(reserve, "listening");
  const port = reserve.address().port;
  await new Promise((ok) => reserve.close(ok));
  const url = "http://127.0.0.1:" + port + "/";
  const proc = spawn(
    python,
    [
      "-m",
      "streamlit",
      "run",
      file,
      "--server.port",
      String(port),
      "--server.address",
      "127.0.0.1",
      "--server.headless",
      "true",
    ],
    {
      cwd: dir,
      env: { ...process.env, HOME: home, STREAMLIT_BROWSER_GATHER_USAGE_STATS: "false" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let log = "";
  const logLine = (data) => {
    log = (log + data).slice(-1000);
  };
  proc.stdout.on("data", logLine);
  proc.stderr.on("data", logLine);
  const done = once(proc, "exit");
  try {
    const start = Date.now();
    for (;;) {
      if (proc.exitCode !== null || Date.now() - start > 20000)
        throw Error("Streamlit startup failed " + log);
      const ok = await fetch(url + "_stcore/health", { signal: AbortSignal.timeout(1000) })
        .then((r) => r.ok)
        .catch(() => false);
      if (ok) break;
      await delay(120);
    }
    for (const w of widths) {
      const c = await browser.newContext({
        viewport: { width: w, height: 930 },
        locale: "ko-KR",
        reducedMotion: "reduce",
      });
      try {
        const p = await c.newPage();
        p.setDefaultTimeout(17500);
        p.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
        p.on("console", (e) => {
          if (e.text().includes("Infinite extent")) errors.push("non-finite chart");
        });
        p.on("request", (r) => {
          if (/^https?:/.test(r.url()) && !r.url().startsWith(url))
            errors.push("external " + r.url().slice(0, 70));
        });
        await p.goto(url);
        await action(p, w);
        assert.equal(await p.locator('[data-testid="stException"]').count(), 0);
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      } finally {
        await c.close();
      }
    }
  } finally {
    if (proc.exitCode === null) proc.kill("SIGTERM");
    const timer = setTimeout(() => proc.kill("SIGKILL"), 10000);
    await done;
    clearTimeout(timer);
  }
}
async function example(name) {
  const dir = join(root, name);
  const archive = unzipSync(await readFile("work/" + name + ".zip"));
  for (const [file, content] of Object.entries(archive)) {
    assert.ok(
      /^Charim-app\/(?:\.streamlit\/config\.toml|app\.py|charim\.py|requirements\.txt|README\.md|report\.json)$/.test(
        file,
      ),
    );
    const out = join(dir, file.slice("Charim-app/".length));
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, content);
  }
  return dir;
}
const exact = (p, text) => p.getByText(text, { exact: true }).first();
async function chart(p) {
  const target = p.locator("[data-testid=stVegaLiteChart]").first();
  await target.scrollIntoViewIfNeeded();
  await target
    .locator("svg .mark-rect path,svg .mark-line path,canvas")
    .first()
    .waitFor({ state: "attached" });
  const t = await target.textContent();
  assert.doesNotMatch(t, /NaN|Infinity/);
}
async function a11y(p, w) {
  if (engine !== "chromium" || process.env.AXE !== "yes" || ![1376, 390].includes(w)) return;
  const result = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const problems = result.violations.map((v) => [v.id, v.nodes[0]?.target]);
  assert.deepEqual(problems, [], JSON.stringify(problems));
}
try {
  await mkdir(home);
  await run(process.cwd(), "steamlitapp.py", async (p, w) => {
    const ui = p.frameLocator("iframe").first();
    await ui.locator("#publish").waitFor();
    await ui.locator("#publish").click();
    await ui.locator("#consent").check();
    const [download] = await Promise.all([p.waitForEvent("download"), ui.locator("#get-html").click()]);
    assert.deepEqual(await readFile(await download.path()), await readFile("work/report.html"));
    console.log(engine, w, "editor hosted in Streamlit");
  });
  await run(await example("report"), "app.py", async (p, w) => {
    await exact(p, "591권").waitFor();
    await chart(p);
    await a11y(p, w);
    const shop = p.locator('[data-testid="stSelectbox"] [role=combobox]').first();
    await shop.evaluate((node) => node.scrollIntoView({ block: "center", behavior: "instant" }));
    await shop.click();
    await p.getByRole("option", { name: "연남" }).first().click();
    await exact(p, "324권").waitFor();
    await chart(p);
    await p.getByText("수치 보기", { exact: false }).first().click();
    await p.locator(".charim-grid").first().getByText("토요일").waitFor();
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      p.getByText("선택한 행 CSV", { exact: true }).click(),
    ]);
    const data = await readFile(await download.path(), "utf8");
    assert.ok(!data.includes("서촌"));
    assert.equal(data.split("\r\n").filter(Boolean).length, 22);
    console.log(engine, w, "native app, chart, table and selected CSV");
  });
  await run(await example("club"), "app.py", async (p, w) => {
    await exact(p, "그림 모임 돌아보기").waitFor();
    await chart(p);
    assert.equal(await p.locator('[data-testid="stDownloadButton"]').count(), 0);
    console.log(engine, w, "native line chart, no CSV");
  });
  const dir = await example("hello");
  const path = join(dir, "report.json");
  const data = JSON.parse(await readFile(path, "utf8"));
  data.page.title = "Hello & Test: 1, 2, 3!";
  data.blocks[1].text = '![예시](https://example.invalid/pic) <b>예시</b> "ok"';
  await writeFile(path, JSON.stringify(data));
  await run(dir, "app.py", async (p, w) => {
    await exact(p, data.page.title).waitFor();
    await exact(p, data.blocks[1].text).waitFor();
    assert.equal(await p.locator("img,iframe").count(), 0);
    console.log(engine, w, "punctuation and images rendered literally");
  });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await rm(root, { recursive: true, force: true });
}
