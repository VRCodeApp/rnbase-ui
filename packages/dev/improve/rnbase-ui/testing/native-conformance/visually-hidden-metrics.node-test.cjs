const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { plan } = require("#utils-runtime");

const fixture = join(__dirname, "../device/visually-hidden");
const evidence = process.env.RNBASE_HIDDEN_METRICS ?? join(fixture, "android");
const styles = ["visuallyHidden", "visuallyHiddenInputPinned"];
const directions = ["ltr", "rtl"];

function read(name) {
  return JSON.parse(readFileSync(join(evidence, name + ".json"), "utf8"));
}

void test("binds the installed Fabric measurements to the pinned Utils declarations", () => {
  const report = plan();
  const rows = report.cases.filter((row) => row.file.endsWith("/visuallyHidden.test.tsx"));
  assert.deepEqual(
    rows.map(({ line, parameterRows, status }) => [line, parameterRows, status]),
    [
      [13, 8, "native"],
      [40, 2, "partial"],
      [55, 1, "native"],
    ],
  );
  const measured = read("matched").rows;
  assert.deepEqual(
    rows[0].originalTitles,
    measured
      .filter((s) => s.kind === "width" && s.name !== "wide")
      .map(
        (s) =>
          `visuallyHidden › ${s.name} › does not overflow a ${s.scroller} scroller with ${s.content} content`,
      ),
  );
  assert.deepEqual(
    rows[1].originalTitles,
    measured
      .filter((s) => s.kind === "focus" && s.stock && s.name !== "visible")
      .map((s) => `visuallyHidden › ${s.name} › does not scroll the page when focused`),
  );
  assert.deepEqual(rows[2].originalTitles, [
    "visuallyHidden › places visuallyHidden just above the viewport",
  ]);
  for (const row of rows)
    assert.equal(row.platformEvidence.receipt, "../device/visually-hidden/android-metrics.md");
});

void test("checks raw Fabric geometry, scroll range and Android editor focus against both controls", () => {
  const fixtureSha = createHash("sha256")
    .update(readFileSync(join(fixture, "FabricMetrics.jsx.template")))
    .digest("hex");
  const matched = read("matched");
  const utilities = new Set();
  const archives = new Set();
  for (const run of ["matched", "wide-control", "edge-control"]) {
    const capture = read(run);
    assert.equal(capture.api, "36");
    assert.equal(capture.apkSha256, matched.apkSha256);
    assert.equal(capture.identity.source, matched.identity.source);
    assert.equal(capture.identity.fixture, fixtureSha);
    utilities.add(capture.identity.utility);
    archives.add(capture.identity.archive);
    const { rows } = capture;
    assert.equal(rows.length, 16);
    assert.ok(rows.every((s) => s.connected));
    const widths = rows.filter((s) => s.kind === "width");
    assert.equal(widths.length, 9);
    for (const name of styles) {
      for (const scroller of directions) {
        for (const content of directions) {
          const found = widths.filter(
            (s) => s.name === name && s.scroller === scroller && s.content === content,
          );
          assert.equal(found.length, 1);
          const [s] = found;
          const wide = run === "wide-control" && name === "visuallyHiddenInputPinned";
          assert.equal(s.tag, "RN:TextInput");
          assert.equal(s.scrollTag, "RN:ScrollView");
          assert.equal(s.clientWidth, 100);
          assert.equal(s.scrollWidth, wide && scroller === "ltr" ? 160 : s.clientWidth);
          assert.equal(Math.round(s.inside.width), wide ? 160 : 100);
          assert.equal(Math.round(s.endOffset), wide ? 60 : 0);
          assert.equal(s.inside.y - s.viewport.y, 20);
        }
      }
    }
    const wide = widths.find((s) => s.name === "wide");
    assert.deepEqual(
      [wide.clientWidth, wide.scrollWidth, Math.round(wide.endOffset)],
      [100, 160, 60],
    );
    const [edge] = rows.filter((s) => s.kind === "bottom");
    assert.equal(edge.tag, "RN:Paragraph");
    assert.equal(edge.root.y, 0);
    assert.ok(edge.hidden.height > 0 && edge.hidden.width > 0);
    assert.equal(edge.hidden.bottom, run === "edge-control" ? 8 : 0);
    assert.equal(capture.androidEditors.length, 6);
    for (const name of [...styles, "visible"]) {
      for (const stock of [true, false]) {
        const row = rows.find((s) => s.kind === "focus" && s.name === name && s.stock === stock);
        const editor = capture.androidEditors.find(
          (e) => e.scene === name + (stock ? "-stock" : "-optout"),
        );
        assert.ok(Math.abs(row.before - 1500) < 0.5);
        assert.equal(row.tag, "RN:TextInput");
        assert.equal(editor.editorTag, row.editorTag);
        assert.equal(row.focused, true);
        assert.equal(editor.focused, name !== "visuallyHiddenInputPinned");
        assert.equal(row.focusEvents, Number(editor.focused));
        if (!stock || !editor.focused) assert.equal(row.after, row.before);
        else if (name === "visible") assert.ok(row.after > row.before);
        else assert.equal(Math.round(row.after), run === "edge-control" ? 7 : 0);
      }
    }
  }
  assert.equal(archives.size, 3);
  assert.equal(utilities.size, 3);
});
