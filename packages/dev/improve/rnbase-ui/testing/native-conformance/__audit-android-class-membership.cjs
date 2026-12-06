#!/usr/bin/env node
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { gunzipSync } = require("node:zlib");
const { inventory } = require("#inventory");
const fixtureDirectory = join(__dirname, "../device/shared-class-selectors-android");

const paths = process.argv.slice(2);
if (paths.length !== 0 && paths.length !== 2)
  throw new Error("Pass both captures or omit both to verify the recorded runs");
const [matchedPath, controlPath] = paths.length
  ? paths
  : ["matched", "render-token-control"].map((name) => join(fixtureDirectory, name + ".json.gz"));
function read(path) {
  const bytes = readFileSync(path);
  return JSON.parse((path.endsWith(".gz") ? gunzipSync(bytes) : bytes).toString("utf8"));
}
const matched = read(matchedPath);
const control = read(controlPath);
const originals = {
  default: [
    "prop: className › should apply the className to the root element when passed as a string",
    "test-class",
  ],
  element: [
    "prop: render › should merge the rendering element className with the custom component className",
    "component-classname",
  ],
  resolved: [
    "prop: render › should merge the rendering element resolved className with the custom component className",
    "conditional-component-classname",
  ],
};
const { cases, upstreamCommit } = inventory();
const expected = new Map(
  cases.filter((row) => row.classMembershipAssertions).map((row) => [row.nativeTitle, row]),
);
function title(row) {
  const variant = row.alternate ? " › with a non-native button" : "";
  return row.suite + variant + " › " + originals[row.mode][0];
}

function verify(capture, dropped) {
  const seen = new Set();
  const classes = {};
  const byHost = {};
  let membershipAssertions = 0;
  let missingRenderToken = 0;
  const heldMouse = capture.rows
    .filter((row) => row.fixture === "NumberField.ScrubAreaCursor")
    .map((row) => row.index);
  assert.equal(heldMouse.length, 3);
  assert.deepEqual(
    capture.mouse.map((event) => event.index),
    heldMouse,
  );
  assert.equal(capture.androidApi, "36");
  for (const [index, row] of capture.rows.entries()) {
    const key = title(row);
    const original = expected.get(key);
    assert.ok(original && original.fixture === row.fixture && !seen.has(key), key);
    assert.equal(
      original.platformEvidence.receipt,
      "../device/shared-class-selectors-android/README.md",
    );
    assert.equal(original.status, "generated-api-partial");
    seen.add(key);
    assert.equal(row.index, index, key);
    assert.equal(row.error, undefined, key);
    assert.equal(row.phases.length, 3, key);
    assert.equal(row.state, row.mode === "resolved", key);
    const merged = row.mode !== "default";
    const tag = row.phases[0].tag;
    assert.match(tag, /^RN:/, key);
    for (const [phase, sample] of row.phases.entries()) {
      const tokens =
        phase === 0 ? [originals[row.mode][1]] : phase === 1 ? ["replacement-class"] : [];
      if (phase === 0 && merged && !dropped) tokens.push("render-prop-classname");
      assert.deepEqual(
        sample,
        {
          tag,
          connected: true,
          same: true,
          componentRef: phase > 0,
          renderRef: phase > 0 && merged,
          present: tokens,
          classAttribute: phase < 2,
          rawClassList: false,
          rawClass: null,
        },
        key + " phase " + phase,
      );
    }
    membershipAssertions += original.classMembershipAssertions;
    missingRenderToken += Number(dropped && merged);
    classes[row.mode] = (classes[row.mode] ?? 0) + 1;
    byHost[tag] = (byHost[tag] ?? 0) + 1;
  }
  assert.equal(seen.size, expected.size);
  assert.deepEqual(classes, { default: 218, element: 233, resolved: 233 });
  assert.equal(membershipAssertions, 1150);
  return { registrations: seen.size, membershipAssertions, missingRenderToken, byHost };
}
const normal = verify(matched, false);
const fault = verify(control, true);
assert.equal(fault.missingRenderToken, 466);
assert.equal(matched.identity.fixtureSources, 199);
assert.equal(matched.apkSha256, control.apkSha256);
assert.equal(matched.identity.source, control.identity.source);
assert.equal(matched.identity.fixtureMapSha256, control.identity.fixtureMapSha256);
assert.deepEqual(matched.identity.packages.utils, control.identity.packages.utils);
assert.notEqual(
  matched.identity.packages.react.archiveSha256,
  control.identity.packages.react.archiveSha256,
);
assert.deepEqual(matched.rows.map(title), control.rows.map(title));
// Bind both censuses to their exact upstream titles, including variants and adapted skipped rows.
const titleSha256 = createHash("sha256")
  .update(JSON.stringify(matched.rows.map(title)))
  .digest("hex");
console.log(
  JSON.stringify(
    {
      upstreamCommit,
      androidApi: matched.androidApi,
      apkSha256: matched.apkSha256,
      titleSha256,
      matched: { identity: matched.identity, ...normal },
      control: { identity: control.identity, ...fault },
    },
    null,
    2,
  ),
);
