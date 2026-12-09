const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { attachDeviceEvidence, isUnportedPublic } = require("#device-evidence");
const { inventory } = require("#inventory");

void test("accounts for renderer and device evidence for both Drawer selection declarations", () => {
  const report = inventory();
  const { cases, upstreamCommit } = report;
  assert.deepEqual(cases.filter(isUnportedPublic), []);
  const rows = cases.filter((row) => row.nativeFile === "drawer-text-selection.native.test.tsx");
  const rendererPartials = cases.filter(
    (row) => row.status === "dedicated-partial" && row.deviceFixture && !rows.includes(row),
  );
  const portableIndicators = cases.filter(
    ({ status, deviceFixture }) =>
      status === "dedicated" && deviceFixture?.id.startsWith("ios-choice-indicator-"),
  );
  const portableStepper = cases.find(
    ({ deviceFixture }) => deviceFixture?.id === "ios-number-field-stepper-quick-touch-389",
  );
  const portalledCombobox = cases.filter(({ deviceFixture }) =>
    deviceFixture?.id.startsWith("ios-combobox-portalled-press-"),
  );
  assert.deepEqual(report.unportedPublicDeviceEvidence, {});
  assert.deepEqual(report.rendererPartialPublicDeviceEvidence, {
    "device-backed-partial": { declarations: 41, knownRows: 52, unresolvedDeclarations: 0 },
  });
  assert.deepEqual(
    rows.map(({ line, deviceFixture }) => [line, deviceFixture.id]),
    [
      [204, "native-selection-retained"],
      [2150, "native-selection-handle"],
    ],
  );
  assert.deepEqual(
    rendererPartials
      .filter(({ deviceFixture }) => deviceFixture.id.startsWith("ios-avatar-source-transition-"))
      .map(({ line }) => line)
      .sort((a, b) => a - b),
    [204, 244, 797],
  );
  assert.deepEqual(
    rendererPartials
      .filter(({ deviceFixture }) => deviceFixture.id.startsWith("ios-choice-indicator-"))
      .map(({ file, line }) => [file.split("/").at(-1), line]),
    [
      ["CheckboxIndicator.test.tsx", 131],
      ["CheckboxIndicator.test.tsx", 255],
      ["CheckboxIndicator.test.tsx", 302],
      ["MenuCheckboxItemIndicator.test.tsx", 96],
      ["MenuCheckboxItemIndicator.test.tsx", 155],
      ["MenuRadioItemIndicator.test.tsx", 101],
      ["MenuRadioItemIndicator.test.tsx", 165],
    ],
  );
  assert.deepEqual(
    portableIndicators.map(({ file, line }) => [file.split("/").at(-1), line]),
    [
      ["CheckboxIndicator.test.tsx", 101],
      ["MenuCheckboxItemIndicator.test.tsx", 43],
      ["MenuRadioItemIndicator.test.tsx", 41],
    ],
  );
  for (const { title, nativeTitle, remaining, deviceFixture } of portableIndicators) {
    assert.equal(nativeTitle, title);
    assert.equal(remaining, undefined);
    assert.equal(deviceFixture.status, "device-backed-partial");
    assert.match(deviceFixture.remaining.join(" "), /DOM host absence/);
    assert.match(deviceFixture.remaining.join(" "), /UIKit mounting transactions/);
  }
  const quickStepper = rendererPartials.find(
    ({ deviceFixture }) => deviceFixture.id === "ios-number-field-stepper-quick-touch-356",
  );
  assert.equal(quickStepper.parameterRows, 4);
  assert.equal(quickStepper.nativeTitle, quickStepper.title);
  assert.match(quickStepper.remaining, /compatibility mouse events/);
  assert.equal(portableStepper.status, "dedicated");
  assert.equal(portableStepper.parameterRows, 2);
  assert.equal(portableStepper.nativeTitle, portableStepper.title);
  assert.equal(portableStepper.remaining, undefined);
  assert.deepEqual(portableStepper.deviceFixture.remaining, []);
  assert.deepEqual(
    portalledCombobox.map(({ line, parameterRows }) => [line, parameterRows]),
    [
      [1167, 1],
      [1198, 1],
    ],
  );
  for (const { status, title, nativeTitle, remaining, deviceFixture } of portalledCombobox) {
    assert.equal(status, "dedicated");
    assert.equal(nativeTitle, title);
    assert.equal(remaining, undefined);
    assert.deepEqual(deviceFixture.remaining, []);
  }
  const menubarPans = cases.filter(({ deviceFixture }) =>
    deviceFixture?.id.startsWith("ios-menubar-page-pan-"),
  );
  assert.deepEqual(
    menubarPans.map(({ line, parameterRows }) => [line, parameterRows]),
    [
      [902, 6],
      [936, 3],
      [962, 3],
    ],
  );
  for (const { status, exactNativeTitles, remaining, deviceFixture } of menubarPans) {
    assert.equal(status, "dedicated");
    assert.equal(exactNativeTitles, true);
    assert.equal(remaining, undefined);
    assert.deepEqual(deviceFixture.remaining, []);
  }
  const otpFocus = cases.filter(({ deviceFixture }) =>
    deviceFixture?.id.startsWith("ios-otp-controlled-clear-"),
  );
  assert.deepEqual(
    otpFocus.map(({ line, parameterRows, status }) => [line, parameterRows, status]),
    [
      [845, 2, "dedicated-partial"],
      [872, 1, "dedicated-partial"],
      [957, 1, "dedicated"],
    ],
  );
  assert.ok(otpFocus.every(({ exactNativeTitles }) => exactNativeTitles));
  assert.deepEqual(
    otpFocus[0].nativeTitleVariants.map((title) => title.split("value is ")[1]),
    ["cleared while focused", "shortened while focused"],
  );
  assert.deepEqual(otpFocus[2].deviceFixture.remaining, []);
  const otpInvalidForm = rendererPartials.find(
    ({ deviceFixture }) => deviceFixture.id === "ios-otp-form-first-invalid-1579",
  );
  assert.equal(otpInvalidForm.line, 1579);
  assert.equal(otpInvalidForm.parameterRows, 1);
  assert.equal(otpInvalidForm.nativeTitle, otpInvalidForm.title);
  assert.deepEqual(otpInvalidForm.deviceFixture.deviceSteps, ["invalid"]);
  assert.match(otpInvalidForm.remaining, /browser aria-invalid/);
  const drawerTouchRows = rendererPartials.filter(({ deviceFixture }) =>
    deviceFixture.identity.endsWith("/touch-targets/observations.json"),
  );
  assert.deepEqual(
    drawerTouchRows.map(({ line, nativeFile, parameterRows }) => [line, nativeFile, parameterRows]),
    [1023, 1270, 1389, 1434].map((line) => [line, "drawer-keyboard.native.test.tsx", 1]),
  );
  assert.ok(drawerTouchRows.every(({ nativeTitle, title }) => nativeTitle === title));
  assert.match(drawerTouchRows[1].remaining, /starting editor takes stock UIKit focus/);
  assert.match(
    drawerTouchRows[3].remaining,
    /becomes first responder without an RN focus callback/,
  );
  const inlineBlur = rendererPartials.find(({ deviceFixture }) =>
    deviceFixture.identity.endsWith("/inline-blur/observations.json"),
  );
  assert.equal(inlineBlur.line, 2599);
  assert.equal(inlineBlur.nativeFile, "drawer-keyboard.native.test.tsx");
  assert.equal(inlineBlur.nativeTitle, inlineBlur.title);
  assert.deepEqual(inlineBlur.deviceFixture.deviceSteps, [
    "outside-blur",
    "outside-keep",
    "inside-blur",
    "inside-keep",
  ]);
  assert.match(inlineBlur.remaining, /--drawer-keyboard-inset CSS custom property/);
  const avatar = cases.find(
    ({ deviceFixture }) => deviceFixture?.id === "avatar-cached-src-immediate-image",
  );
  assert.equal(avatar.line, 1133);
  assert.equal(avatar.status, "dedicated-partial");
  assert.equal(avatar.nativeTitle, avatar.title);
  assert.equal(avatar.exactNativeTitles, true);
  assert.equal(avatar.deviceFixture.status, "device-backed-partial");
  assert.match(avatar.remaining, /Android raw-cache warming/);
  assert.match(avatar.remaining, /HTMLImageElement\.complete/);
  for (const { deviceFixture } of rows.filter(({ file }) => file.includes("/drawer/"))) {
    assert.equal(deviceFixture.sourceCommit, "cec2d6521372187822f0d0e6ae0aae0e1b405465");
    assert.equal(deviceFixture.platform, "android-api-36");
    assert.deepEqual(deviceFixture.iosObservation, {
      platform: "ios-simulator",
      result: "whole-paragraph-copy",
      sourceCommit: "14d88b422777722e8de99447cb084add4221ad2c",
      identity: "../device/drawer-ios-text-selection/uikit/observations.json",
    });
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
  const sources = [
    ...rows,
    ...rendererPartials,
    ...portableIndicators,
    portableStepper,
    ...portalledCombobox,
    ...menubarPans,
    otpFocus[2],
  ].map(({ file, line, title, status, nativeFile, nativeTitle, remaining }) => ({
    file,
    line,
    title,
    status,
    nativeFile,
    nativeTitle,
    remaining,
  }));

  const audit = (sourcesToCheck, receipts) =>
    attachDeviceEvidence(structuredClone(sourcesToCheck), upstreamCommit, receipts);

  assert.doesNotThrow(() => audit(sources, drawerCases));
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
    () => audit(sources.toSpliced(1, 1), drawerCases),
    /unique dedicated-partial public source.*:2150/,
  );
  assert.throws(
    () => audit(sources.with(1, { ...sources[1], title: sources[0].title }), drawerCases),
    /unique dedicated-partial public source.*:2150/,
  );
  assert.throws(
    () => audit([...sources, sources[1]], drawerCases),
    /unique dedicated-partial public source.*:2150/,
  );
  const avatarIndex = rows.length + rendererPartials.indexOf(avatar);
  assert.throws(
    () =>
      audit(
        sources.with(avatarIndex, { ...sources[avatarIndex], status: "unported-behavior" }),
        drawerCases,
      ),
    /unique dedicated-partial public source.*:1133/,
  );
  assert.throws(
    () =>
      audit(
        sources.with(avatarIndex, { ...sources[avatarIndex], nativeTitle: "unrelated title" }),
        drawerCases,
      ),
    /unique dedicated-partial public source.*:1133/,
  );
});
