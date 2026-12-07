const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const { join } = require("node:path");

function verify(mode, report) {
  assert.ok(["android", "no-reset", "no-reveal", "ios"].includes(mode));
  const ios = mode === "ios";
  const { reset, inline } = report.cases;
  const { beforeTyping, afterTyping } = reset;
  const { beforeKeys, afterKeys } = inline;

  assert.equal(
    report.metro.fixtureSha256,
    createHash("sha256")
      .update(readFileSync(join(__dirname, "collection-device-fixture.jsx")))
      .digest("hex"),
  );
  for (const scene of [reset, inline]) {
    const rows = Object.values(scene);
    for (const row of rows) {
      assert.equal(row.host, "RN:ScrollView");
      assert.equal(row.connected, true);
      assert.equal(row.open, true);
      assert.ok(row.listTag > 0);
      assert.equal(row.listTag, rows[0].listTag);
      assert.equal(row.clientHeight, 100);
      assert.equal(row.scrollHeight, row.count * 24);
      assert.ok(row.scrollHeight > row.clientHeight);
      assert.equal(row.scrollTop, row.list);
      assert.ok(Math.abs(row.outerTop - 36) < 0.5);
      assert.equal(row.outerTop, rows[0].outerTop);
      assert.equal(row.editorFocused, true);
      if (!ios) assert.equal(row.androidFocus, true);
    }
  }
  assert.deepEqual(
    [beforeTyping.first, beforeTyping.count, beforeTyping.editorValue, beforeTyping.scrollTop],
    ["alpha-0", 50, "", 40],
  );
  assert.deepEqual(
    [afterTyping.first, afterTyping.count, afterTyping.query, afterTyping.editorValue],
    ["beta-0", 25, "b", "b"],
  );
  assert.equal(afterTyping.scrollTop, mode === "no-reset" ? beforeTyping.scrollTop : 0);

  assert.equal(beforeKeys.scrollTop, 0);
  assert.equal(beforeKeys.editorValue, "item");
  assert.equal(afterKeys.query, "item");
  assert.equal(afterKeys.count, 50);
  if (ios) {
    assert.equal(report.downUsages, 20);
    assert.deepEqual(report.nativeHighlights, []);
    assert.equal(afterKeys.scrollTop, 0);
    assert.equal(afterKeys.editorValue, "item");
    assert.equal(inline.afterHandlerControl.editorValue, "item-19");
    assert.equal(inline.afterHandlerControl.highlight, "item-19");
    assert.equal(inline.afterHandlerControl.scrollTop, 380);
  } else {
    assert.deepEqual(
      report.keyHighlights,
      Array.from({ length: 20 }, (_, i) => "item-" + i),
    );
    assert.deepEqual(report.nativeText, { reset: ["b"], inline: ["i", "it", "ite", "item"] });
    assert.equal(afterKeys.highlight, "item-19");
    assert.equal(afterKeys.editorValue, "item-19");
    assert.ok(
      mode === "no-reveal" ? afterKeys.scrollTop === 0 : Math.abs(afterKeys.scrollTop - 380) < 0.5,
    );
  }
}

function read(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

if (process.argv.length > 2) {
  verify(process.argv[2], read(process.argv[3]));
} else {
  void test("verifies installed Autocomplete viewport measurements and isolated controls", () => {
    const reports = ["android", "no-reset", "no-reveal", "ios"].map((mode) => {
      const name = mode.startsWith("no-") ? "android-" + mode : mode;
      const report = read(join(__dirname, "../device/collections/scroll-metrics", name + ".json"));
      verify(mode, report);
      return report;
    });
    const [android, noReset, noReveal, ios] = reports;
    assert.deepEqual(android.packages, ios.packages);
    assert.deepEqual(android.metro.modules, ios.metro.modules);
    const scrollHook = "utils/popups/viewport/useNativeListHighlightScroll.native.js";
    for (const control of [noReset, noReveal]) {
      assert.equal(control.apkSha256, android.apkSha256);
      assert.equal(control.packages.utils, android.packages.utils);
      assert.notEqual(control.packages.react, android.packages.react);
      assert.deepEqual(
        Object.keys(android.metro.modules).filter(
          (name) => android.metro.modules[name] !== control.metro.modules[name],
        ),
        [scrollHook],
      );
    }
    assert.notEqual(noReset.metro.modules[scrollHook], noReveal.metro.modules[scrollHook]);
  });
}
