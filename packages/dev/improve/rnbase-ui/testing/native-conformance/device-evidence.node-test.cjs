const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { attachDeviceEvidence, isUnportedPublic } = require("#device-evidence");
const { inventory } = require("#inventory");

void test("accounts for each unported public declaration with a unique device receipt", () => {
  const report = inventory();
  const { cases, upstreamCommit } = report;
  const rows = cases.filter(isUnportedPublic);
  assert.deepEqual(report.unportedPublicDeviceEvidence, {
    "device-backed-partial": { declarations: 2, knownRows: 2, unresolvedDeclarations: 0 },
    "device-assertion-unmet": { declarations: 1, knownRows: 1, unresolvedDeclarations: 0 },
  });
  assert.deepEqual(
    rows.map(({ line, deviceFixture }) => [line, deviceFixture.id]),
    [
      [1133, "avatar-cached-src-immediate-image"],
      [204, "native-selection-retained"],
      [2150, "native-selection-handle"],
    ],
  );
  for (const { deviceFixture } of rows.filter(({ file }) => file.includes("/drawer/"))) {
    assert.equal(deviceFixture.sourceCommit, "cec2d6521372187822f0d0e6ae0aae0e1b405465");
    assert.deepEqual(deviceFixture.priorReceipts, [
      {
        sourceCommit: "d046f53b0be8007400116143d002d8f520a1d554",
        identity: "../device/drawer-android-selection/retained/identity.json",
      },
    ]);
  }

  const drawerCases = JSON.parse(
    readFileSync(join(__dirname, "../device/drawer-android-selection/cases.json"), "utf8"),
  );
  const [hold, handle] = drawerCases;
  const sources = rows.map(({ file, line, title, status }) => ({ file, line, title, status }));

  const audit = (sourcesToCheck, receipts) =>
    attachDeviceEvidence(structuredClone(sourcesToCheck), upstreamCommit, receipts);

  assert.throws(() => audit(sources, [hold]), /Missing device evidence.*:2150/);
  assert.throws(
    () => audit(sources, [hold, { ...handle, id: hold.id }]),
    /duplicate device receipt ID/,
  );
  assert.throws(() => audit(sources, [hold, handle, hold]), /duplicate Drawer trial receipt/);
  assert.throws(
    () => audit(sources, [{ ...hold, priorReceipts: [hold.receipt] }, handle]),
    /duplicate Drawer trial receipt/,
  );
  assert.throws(
    () => audit(sources.slice(0, -1), drawerCases),
    /unique unported public source.*:2150/,
  );
  assert.throws(
    () => audit(sources.with(2, { ...sources[2], title: sources[1].title }), drawerCases),
    /unique unported public source.*:2150/,
  );
  assert.throws(
    () => audit([...sources, sources.at(-1)], drawerCases),
    /unique unported public source.*:2150/,
  );
});
