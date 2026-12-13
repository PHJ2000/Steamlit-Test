import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const check = process.argv.includes("--check");
const read = (name) => readFileSync(name, "utf8").replaceAll("\r\n", "\n");
function output(name, data) {
  if (check && read(name) !== data) throw Error(name + " 다시 빌드하세요.");
  if (!check) writeFileSync(name, data);
  console.log(name, Buffer.byteLength(data));
}
const packages = ["react", "react-dom", "scheduler"];
const deps = [...packages, "fflate"];
const clean = (s) => s.replace(/[ \t]+$/gm, "").trim();
const notices = (list) =>
  [
    "차림 1.0 · 외부 구성 요소",
    ...list.map((k) => {
      const path = "node_modules/" + k + "/";
      return k + " " + JSON.parse(read(path + "package.json")).version + "\n" + clean(read(path + "LICENSE"));
    }),
    "Pretendard Variable\n" + clean(read("web/assets/OFL.txt")),
  ].join("\n\n") + "\n";
const readerNotices = notices(packages);
const studioNotices = notices(deps);
output("THIRD_PARTY_NOTICES.txt", studioNotices);
const shared = {
  write: false,
  bundle: true,
  charset: "utf8",
  minify: true,
  legalComments: "none",
  target: "es2022",
  supported: { "template-literal": false },
  loader: { ".txt": "text", ".py": "text", ".toml": "text" },
};
const font =
  "data:font/woff2;base64," + readFileSync("web/assets/PretendardVariable.woff2").toString("base64");
async function css(path) {
  const result = await build({ ...shared, entryPoints: [path], external: ["PretendardVariable.woff2"] });
  return result.outputFiles[0].text.replace("PretendardVariable.woff2", () => font);
}
async function script(path, constants, allow) {
  const result = await build({
    ...shared,
    entryPoints: [path],
    platform: "browser",
    format: "iife",
    metafile: true,
    define: {
      "process.env.NODE_ENV": '"production"',
      ...Object.fromEntries(Object.entries(constants).map(([key, value]) => [key, JSON.stringify(value)])),
    },
  });
  for (const file of Object.keys(result.metafile.inputs)) {
    if (file.startsWith("node_modules/") && !allow.some((k) => file.startsWith("node_modules/" + k + "/")))
      throw Error("고지 확인 " + file);
  }
  return result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
}
const board = await css("web/view/board.css");
function html(title, script, style, reader) {
  const sig = createHash("sha256").update(script).digest("base64");
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${sig}'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; object-src 'none'; form-action 'none'; img-src data:; connect-src 'none'">
<title>${title}</title>
<style>${board}${style}</style>
</head>
<body>
${reader ? '<div hidden id="model">%%CHARIM_DOCUMENT%%</div>' : ""}
<div id="root"><noscript>JavaScript를 켜고 다시 여세요.</noscript></div>
<script>${script}</script>
</body>
</html>
`;
}
mkdirSync("work", { recursive: true });
const reader = html(
  "차림 · 보고서",
  await script("web/view/reader.tsx", { __READER_NOTICES__: readerNotices }, packages),
  await css("web/view/reader.css"),
  true,
);
const constants = { __NOTICES__: studioNotices, __READER__: reader };
const index = html(
  "차림 · Streamlit 작업실",
  await script("web/main.tsx", constants, deps),
  await css("web/studio/studio.css"),
  false,
);
output("Charim.html", index);
if (!index.includes(font) || !reader.includes(font)) throw Error("서체 누락");
const define = Object.fromEntries(Object.entries(constants).map(([k, v]) => [k, JSON.stringify(v)]));
const node = {
  ...shared,
  platform: "node",
  format: "esm",
  target: "node22",
  minify: false,
  write: true,
  define,
};
await build({ ...node, entryPoints: ["web/core/publish.ts"], outfile: "work/publish.mjs" });
const { standalone, application } = await import("../work/publish.mjs");
for (const file of ["report.json", "examples/club.json", "examples/hello.json", "examples/letter.json"]) {
  const doc = JSON.parse(read(file)),
    id = file.split("/").at(-1).split(".")[0];
  writeFileSync("work/" + id + ".html", standalone(doc));
  writeFileSync("work/" + id + ".zip", application(doc));
}
if (check) {
  const entryPoints = readdirSync("tests")
    .filter((f) => f.endsWith(".test.ts"))
    .map((f) => "tests/" + f);
  if (entryPoints.length)
    await build({ ...node, entryPoints, outdir: "work/tests", outExtension: { ".js": ".mjs" } });
}
