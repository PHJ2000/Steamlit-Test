import test from "node:test";
import assert from "node:assert/strict";
import { strFromU8, unzipSync } from "fflate";
import { examples } from "../web/core/examples";
import { encode } from "../web/core/types";
import { standalone, application } from "../web/core/publish";
import { parse } from "../web/core/validation";
import { project, summary } from "../web/core/math";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const sample = examples.shop.data;

test("shared bundles are reproducible, CSP-protected and separate code from data", () => {
  for (const item of Object.values(examples)) {
    const doc = item.data;
    const file = standalone(doc);
    assert.equal(file, standalone(doc));
    assert.ok(file.includes("connect-src 'none'"));
    const parts = [...file.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.equal(parts.length, 1);
    const sha = createHash("sha256").update(parts[0][1]).digest("base64");
    assert.ok(file.includes("sha256-" + sha));
    const raw = Buffer.from(/id="model">([^<]+)</.exec(file)![1], "base64");
    assert.deepEqual(parse(raw.toString(), true), doc);
    const zip = application(doc);
    assert.deepEqual(zip, application(doc));
    const files = unzipSync(zip);
    assert.equal(Object.keys(files).length, 6);
    for (const file of ["app.py", "charim.py", "requirements.txt"]) {
      assert.equal(strFromU8(files["Charim-app/" + file]), readFileSync(file, "utf8"));
    }
    assert.equal(strFromU8(files["Charim-app/report.json"]), encode(doc));
  }
});
test("unused fields and rows outside a selected group are absent from all exported files", () => {
  const extras = {
    ...sample,
    data: {
      columns: [...sample.data.columns, "제외할열"],
      rows: sample.data.rows.map((r) => [...r, "원본한정"]),
    },
  };
  assert.throws(() => application(extras));
  const shared = project(extras, new Map([["지점", "연남"]]));
  assert.deepEqual(shared.data.columns, sample.data.columns);
  assert.equal(shared.data.rows.length, 21);
  assert.deepEqual(summary(shared, new Map()).blocks.b1, ["324권", "5,359,300원", "271건"]);
  for (const f of Object.values(unzipSync(application(shared))))
    assert.doesNotMatch(strFromU8(f), /서촌|제외할열|원본한정/);
  const doc = standalone(shared);
  assert.doesNotMatch(doc, /서촌|제외할열|원본한정/);
  assert.doesNotMatch(
    Buffer.from(/id="model">([^<]+)</.exec(doc)![1], "base64").toString(),
    /서촌|제외할열|원본한정/,
  );
});
