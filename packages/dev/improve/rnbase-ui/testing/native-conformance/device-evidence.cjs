const { readFileSync, statSync } = require("node:fs");
const { join } = require("node:path");
const { menubarFile, menubarRows } = require("#anchored-touch-scroll-catalog");

const drawer = "../device/drawer-android-selection";
const drawerManifest = `${drawer}/cases.json`;
const iosDrawerKeyboard = "../device/drawer-ios-keyboard";
const androidDrawerKeyboard = "../device/drawer-android-keyboard";
const avatar = "../device/avatar-presentation";
const choiceIndicators = "../device/choice-indicator-exits";

function read(path) {
  return JSON.parse(readFileSync(join(__dirname, path), "utf8"));
}

function isUnportedPublic(row) {
  return row.status === "unported-behavior" && (row.coverageScope ?? "public") === "public";
}

function choiceIndicatorEvidence(upstreamCommit) {
  const identity = `${choiceIndicators}/observations.json`;
  const { upstream, sourceCommit, reactNative, packages, metro, cases } = read(identity);
  const checkbox = "src/checkbox/indicator/CheckboxIndicator.test.tsx";
  const prefix = "<Checkbox.Indicator />";
  const animations = "choice-indicator-animation.native.test.tsx";
  const noExit = "should remove the indicator when there is no exit animation defined";
  const finish = "should remove the indicator when the animation finishes";
  const registeredExit =
    "keeps the indicator mounted to play its exit animation when unchecked without keepMounted";
  /** @type {Array<[file: string, line: number, title: string, nativeFile: string, deviceSteps: string[]]>} */
  const declarations = [
    [
      checkbox,
      101,
      `${prefix} › ${noExit}`,
      "choice-interactions.native.test.tsx",
      ["checkbox-none"],
    ],
    [checkbox, 131, `${prefix} › ${finish}`, animations, ["checkbox-keep"]],
    [
      checkbox,
      255,
      `${prefix} › animations › applies data-ending-style before unmount`,
      animations,
      ["checkbox-exit"],
    ],
    [
      checkbox,
      302,
      `${prefix} › animations › removes all indicators in a single commit when multiple checkboxes are unchecked`,
      animations,
      ["group", "late-control"],
    ],
  ];
  for (const [kind, lines] of Object.entries({ Checkbox: [43, 96, 155], Radio: [41, 101, 165] })) {
    const file = `src/menu/${kind.toLowerCase()}-item-indicator/Menu${kind}ItemIndicator.test.tsx`;
    const labels = [noExit, finish, registeredExit];
    const modes = [["menu-none", "menu-flat-none"], ["menu-keep"], ["menu-exit"]];
    for (const [index, line] of lines.entries()) {
      declarations.push([
        file,
        line,
        `<Menu.${kind}ItemIndicator /> › ${labels[index]}`,
        "menu-indicator-exit.native.test.tsx",
        modes[index],
      ]);
    }
  }
  const sha256 = (value) => /^[0-9a-f]{64}$/.test(value);
  const browserChecks = {
    "checkbox-none": "The original queries DOM host absence after a click.",
    "checkbox-keep": "The original waits for CSS animationend with keepMounted.",
    "checkbox-exit":
      "The original synchronously queries data-ending-style after fireEvent.click and waits for DOM removal.",
    group: "The original counts DOM nodes in its browser Profiler during ten 1 ms CSS keyframes.",
    "menu-none":
      "The original drains the intercepted window requestAnimationFrame queue and then queries DOM host absence.",
    "menu-keep": "The original waits for CSS animationend on the keepMounted indicator.",
    "menu-exit":
      "The original queries data-ending-style immediately after the browser click and then waits for DOM removal.",
  };
  if (
    upstream.commit !== upstreamCommit ||
    reactNative !== "0.88.1" ||
    !/^[0-9a-f]{40}$/.test(sourceCommit) ||
    ![packages.react, packages.utils, metro.fixtureSha256].every(sha256) ||
    !declarations.every(([file, line]) => upstream.files[file].lines.includes(line)) ||
    ![
      "@exports/checkbox/index.js",
      "@exports/menu/index.js",
      "checkbox/indicator/CheckboxIndicator.native.js",
      "menu/checkbox-item-indicator/MenuCheckboxItemIndicator.native.js",
      "menu/radio-item-indicator/MenuRadioItemIndicator.native.js",
      "internals/useNativeAnimation.native.js",
      "rn-host.native.js",
      "utils/useStableCallback.js",
    ].every((name) => sha256(metro.modules[name])) ||
    !Object.values(cases).every(
      ({ initial, final, video }) =>
        initial.connected.every(Boolean) &&
        final.attached.length === initial.attached.length &&
        sha256(video.videoSha256) &&
        video.previous.tiles.every((value) => value < 40) &&
        video.last.tiles.every((value) => value > 220),
    ) ||
    !["checkbox-keep", "menu-keep"].every((mode) => {
      const { initial, final, video } = cases[mode];
      return (
        final.connected.every(Boolean) &&
        final.attached.every((tag, index) => tag === initial.attached[index]) &&
        video.middle
      );
    }) ||
    !cases["checkbox-keep"].afterPressAccessibility["indicator-0"] ||
    Object.hasOwn(cases["checkbox-keep"].final.accessibility, "indicator-0") ||
    ![
      "checkbox-none",
      "checkbox-exit",
      "menu-none",
      "menu-flat-none",
      "menu-exit",
      "group",
      "late-control",
    ].every((mode) => cases[mode].final.connected.every((connected) => connected === false)) ||
    !["checkbox-none", "menu-none", "menu-flat-none"].every((mode) => {
      const { initial, events } = cases[mode];
      const tap = events.find(([event]) => event === "tap");
      return (
        tap &&
        events.every(([event]) => event !== "start") &&
        initial.attached.length > 0 &&
        initial.attached.every((tag, index) =>
          events.some(
            ([event, at, slot, detached]) =>
              event === "detach" && at >= tap[1] && slot === index && detached === tag,
          ),
        ) &&
        events.some(
          ([event, at, , state]) =>
            event === "commit" &&
            at >= tap[1] &&
            state.connected.length === initial.attached.length &&
            state.connected.every((connected) => !connected),
        )
      );
    }) ||
    !["menu-flat-none", "menu-keep", "menu-exit"].every((mode) => {
      const { initial, final } = cases[mode];
      return (
        initial.accessibility["radio-a"]?.value === "radio button, checked" &&
        final.accessibility["radio-a"]?.value === "radio button, unchecked" &&
        final.accessibility["radio-b"]?.value === "radio button, checked"
      );
    }) ||
    !["menu-none", "menu-flat-none", "menu-keep", "menu-exit"].every((mode) => {
      const { initial, final } = cases[mode];
      return [initial, final].every(
        ({ accessibility }) =>
          accessibility["menu-popup"] &&
          !Object.keys(accessibility).some((id) => id.startsWith("indicator-")),
      );
    }) ||
    !["checkbox-keep", "checkbox-exit", "menu-keep", "menu-exit", "group", "late-control"].every(
      (mode) => {
        const { events, initial, video } = cases[mode];
        return (
          video.middle &&
          events.filter(([event, , , finished]) => event === "finish" && finished === true)
            .length === initial.attached.length
        );
      },
    ) ||
    !["checkbox-exit", "menu-exit", "group", "late-control"].every((mode) => {
      const { events } = cases[mode];
      return events
        .filter(([event]) => event === "finish")
        .every(([, finishedAt, index]) =>
          events.some(
            ([event, at, , state]) =>
              event === "commit" && at >= finishedAt && state.connected[index] === false,
          ),
        );
    }) ||
    !cases.group.connectedCounts.includes(0) ||
    !cases.group.connectedCounts.every((count) => count === 10 || count === 0) ||
    !cases["late-control"].connectedCounts.includes(1) ||
    !cases["late-control"].video.lastOnly
  ) {
    throw new Error(`Invalid packed iPhone indicator exit evidence in ${identity}`);
  }
  return declarations.map(([file, line, title, nativeFile, deviceSteps]) => ({
    file,
    line,
    title,
    rendererStatus: title.endsWith(noExit) ? "dedicated" : "dedicated-partial",
    nativeFile,
    fixture: {
      id: `ios-choice-indicator-${file.split("/").at(-1).split(".")[0]}-${line}`,
      platform: "ios",
      status: "device-backed-partial",
      sourceCommit,
      identity,
      deviceSteps,
      remaining: [
        browserChecks[deviceSteps[0]],
        "Other native configurations, UIKit mounting transactions between sampled frames and external accessibility-service delivery remain open.",
      ],
    },
  }));
}

function avatarEvidence(upstreamCommit) {
  const file = "src/avatar/image/AvatarImage.test.tsx";
  const line = 1133;
  const declaration = `packages/react/${file}:${line}`;
  const iosPath = `${avatar}/raw-cache-observations.json`;
  const fabricPath = `${avatar}/ios-fabric-receipt.json`;
  const displayPath = `${avatar}/ios-fabric-display.json`;
  const androidPath = `${avatar}/android-decoded-cache-observations.json`;
  const remountPath = `${avatar}/warm-remount-observations.json`;
  const ios = read(iosPath);
  const fabric = read(fabricPath);
  const display = read(displayPath);
  const android = read(androidPath);
  const remount = read(remountPath);
  const iosBaseline = ios.runs.baseline;
  const androidBaseline = android.runs.baseline;
  const androidDefault = androidBaseline.cases["4-default"];
  const remountRuns = remount.runs.filter(({ archive }) => archive === "green");

  if (
    fabric.upstreamCommit !== upstreamCommit ||
    fabric.declaration !== declaration ||
    fabric.reactNative !== "0.88.1" ||
    !/^[0-9a-f]{40}$/.test(fabric.sourceCommit) ||
    !/^[0-9a-f]{64}$/.test(fabric.reactArchiveSha256) ||
    ![
      "dist/native/@exports/avatar/index.js",
      "dist/native/avatar/fallback/AvatarFallback.js",
      "dist/native/avatar/image/AvatarImage.native.js",
      "dist/native/avatar/root/AvatarRoot.native.js",
      "dist/native/avatar/root/AvatarRootContext.native.js",
      "ios/RnbaseAvatarDecodedImage.mm",
    ].every((module) => /^[0-9a-f]{64}$/.test(fabric.packedSources[module])) ||
    !fabric.logicPassed ||
    !fabric.hostedPassed ||
    Object.keys(fabric.stockRequests).length !== 5 ||
    !["/alpha.png", "/cold.png", "/changed.png", "/missing.png", "/evicted-raw.png"].every(
      (path) => fabric.stockRequests[path] === 1,
    ) ||
    display.pulse.pinkFrames < 1 ||
    !["warm-default", "warm-cache-only"].every((phase) => {
      const { count, first, firstFabricMount: mount, pinkFrames } = display[phase];
      return (
        count > 0 &&
        pinkFrames === 0 &&
        first.priorGap > 0 &&
        first.nextGap > 0 &&
        first.displayClock.every(Number.isFinite) &&
        first.displayClock[0] !== first.displayClock[1] &&
        first.displayClock[1] !== first.displayClock[2] &&
        mount.window &&
        mount.mounted &&
        mount.drawable &&
        !mount.fallback &&
        !mount.load &&
        mount.viewClass === "RnbaseAvatarDecodedImageView" &&
        mount.label === phase &&
        mount.accessible &&
        mount.exposed &&
        mount.imageTrait &&
        mount.imageWidth === 96 &&
        mount.imageHeight === 96 &&
        mount.left === "ffffffff" &&
        mount.right === "2563ebff"
      );
    })
  ) {
    throw new Error(`Invalid packed iPhone Avatar first-mount evidence in ${fabricPath}`);
  }
  if (
    ios.upstream !== upstreamCommit ||
    ios.upstreamDeclaration !== declaration ||
    !["3-default", "4-cached"].every((name) => {
      const sample = iosBaseline.cases[name];
      return (
        sample.preMountCache === "disk/memory" &&
        sample.newImageRequests === 0 &&
        sample.firstMountedFrame.tile === "pink"
      );
    })
  ) {
    throw new Error(`Invalid iPhone Avatar raw-cache counterexample in ${iosPath}`);
  }
  if (
    android.upstream !== upstreamCommit ||
    android.declaration !== declaration ||
    androidDefault.cacheBeforeMount !== "memory" ||
    androidDefault.requestsAfterMount !== 0 ||
    androidDefault.firstMountedFrame.tile !== "pink"
  ) {
    throw new Error(`Invalid Android Avatar raw-cache counterexample in ${androidPath}`);
  }
  if (
    remount.upstreamCommit !== upstreamCommit ||
    remount.sourceLine !== line ||
    remountRuns.length !== 3 ||
    new Set(remountRuns.map(({ capture }) => capture)).size !== 3 ||
    !remountRuns.every(
      ({ cases }) =>
        cases.pulse.pinkFrames === 1 &&
        ["reuse-default", "reuse-cached"].every((name) => {
          const sample = cases[name];
          return (
            sample.previousAvatarConfirmed &&
            sample.nativeCache === "disk/memory" &&
            sample.requestsAfterMountStart === 0 &&
            sample.firstMountedFrame.tile === "image" &&
            sample.pinkFrames === 0
          );
        }),
    )
  ) {
    throw new Error(`Invalid confirmed iPhone Avatar remount in ${remountPath}`);
  }
  return {
    file,
    line,
    title: "<Avatar.Image /> › shows the image immediately for a cached src",
    rendererStatus: "dedicated-partial",
    nativeFile: "avatar-ios-decoded-cache.native.test.tsx",
    fixture: {
      id: "avatar-cached-src-immediate-image",
      status: "device-backed-partial",
      platform: fabric.platform,
      sourceCommit: fabric.sourceCommit,
      identity: fabricPath,
      display: displayPath,
      counterexamples: [
        { platform: "ios", sourceCommit: iosBaseline.package, path: iosPath },
        { platform: "android", sourceCommit: androidBaseline.sourceCommit, path: androidPath },
      ],
      confirmedRemount: {
        platform: "ios",
        sourceCommit: remount.archives.green.sourceCommit,
        path: remountPath,
        assertion:
          "The same request showed the image in the first sampled frame after a prior stock Avatar load.",
      },
      remaining: [
        "Show an image immediately without a fallback after a separate Image warms the Android cache.",
        "Verify other iOS request shapes, RN versions, display frames between recorder samples, and external accessibility-service delivery.",
        "Browser synchronous HTMLImageElement.complete is outside the native replay.",
      ],
    },
  };
}

function avatarTransitionEvidence(upstreamCommit) {
  const identity = `${avatar}/source-transition-observations.json`;
  const { sourceCommit, upstream, reactNative, packages, metro, cases, repeat, baseline } =
    read(identity);
  const fallback = "src/avatar/fallback/AvatarFallback.test.tsx";
  const image = "src/avatar/image/AvatarImage.test.tsx";
  const declarations = [
    {
      file: fallback,
      line: 204,
      title:
        "<Avatar.Fallback /> › keeps fallback mounted and image unmounted while the image is loading",
      deviceSteps: ["stock"],
      remaining: "The hidden one-point probe stays mounted to receive the native event.",
    },
    {
      file: fallback,
      line: 244,
      title:
        "<Avatar.Fallback /> › regression › keeps only one of image or fallback mounted when switching to image",
      deviceSteps: ["exit", "overlap-control", "blank-control"],
      remaining:
        "The browser CSS exit selector and presentations between sampled frames remain outside the replay.",
    },
    {
      file: image,
      line: 797,
      title:
        "<Avatar.Image /> › prop: keepMounted › resets the status when the source changes to an unloaded one",
      deviceSteps: ["replace", "fail"],
      remaining:
        "The browser uses synchronous complete and keeps the same HTML element. Native replaces its request host.",
    },
  ];
  const sha256 = (value) => /^[0-9a-f]{64}$/.test(value);
  const status = (step) =>
    cases[step].lifecycle.filter(({ phase }) => phase === "status").map((event) => event.status);
  const fallbackOnly = ({ fallback, image }) => fallback === "Avatar fallback" && image === null;
  const imageOnly = ({ fallback, image }) => fallback === null && image === "Avatar image";
  if (
    upstream.commit !== upstreamCommit ||
    reactNative !== "0.88.1" ||
    !/^[0-9a-f]{40}$/.test(sourceCommit) ||
    !/^[0-9a-f]{40}$/.test(baseline.sourceCommit) ||
    baseline.sourceCommit === sourceCommit ||
    baseline.replace.overlap.tile !== "replacement" ||
    baseline.replace.overlap.leftTile !== "pink" ||
    baseline.replace.overlap.fallbackMarker !== "fallback-marker" ||
    baseline.fail.finalHosts.image !== "Avatar image" ||
    ![packages.react, packages.utils, metro.fixtureSha256].every(sha256) ||
    ![
      "@exports/avatar/index.js",
      "avatar/image/AvatarImage.native.js",
      "avatar/fallback/AvatarFallback.js",
      "avatar/root/AvatarRoot.native.js",
      "avatar/root/AvatarRootContext.native.js",
      "rn-host.native.js",
    ].every((name) => sha256(metro.modules[name])) ||
    !declarations.every(({ file, line }) => upstream.files[file].lines.includes(line)) ||
    !Object.values(cases).every(
      (trial) =>
        sha256(trial.videoSha256) &&
        trial.frameCounts.fallback > 0 &&
        trial.maxSampleGapMs > 0 &&
        fallbackOnly(trial.pendingHosts),
    ) ||
    cases["overlap-control"].frameCounts.overlap < 1 ||
    cases["blank-control"].frameCounts.blank < 1 ||
    !["stock", "exit"].every(
      (step) =>
        fallbackOnly(cases[step].initialHosts) &&
        imageOnly(cases[step].finalHosts) &&
        status(step).join(",") === "error,loading,loaded" &&
        cases[step].lifecycle.some(
          ({ phase, width, height }) => phase === "image-layout" && width === 1 && height === 1,
        ),
    ) ||
    !["replace", "fail"].every(
      (step) =>
        imageOnly(cases[step].initialHosts) && cases[step].lastBeforeChange.tile === "image",
    ) ||
    status("replace").join(",") !== "loading,loaded,loading,loaded" ||
    status("fail").join(",") !== "loading,loaded,loading,error" ||
    repeat.videoSha256 === cases.replace.videoSha256 ||
    !sha256(repeat.videoSha256) ||
    !fallbackOnly(repeat.pendingHosts) ||
    !imageOnly(repeat.finalHosts) ||
    ![cases.replace, repeat].every(
      (trial) =>
        trial.previousAtHandoff.tile === "pink" && trial.first.image.leftTile === "waiting",
    ) ||
    ![cases.stock, cases.exit, cases.replace, cases.fail, repeat].every(
      ({ frameCounts }) =>
        frameCounts.overlap === 0 && frameCounts.blank === 0 && frameCounts.previousImage === 0,
    ) ||
    !imageOnly(cases.replace.finalHosts) ||
    !fallbackOnly(cases.fail.finalHosts)
  ) {
    throw new Error(`Invalid iOS Avatar source transition evidence in ${identity}`);
  }
  return declarations.map(({ file, line, title, deviceSteps, remaining }) => ({
    file,
    line,
    title,
    rendererStatus: "dedicated-partial",
    nativeFile: "avatar.native.test.tsx",
    fixture: {
      id: `ios-avatar-source-transition-${line}`,
      platform: "ios",
      status: "device-backed-partial",
      sourceCommit,
      identity,
      deviceSteps,
      remaining: [
        remaining,
        "Other native platforms and accessibility-service delivery remain open.",
      ],
    },
  }));
}

function comboboxCaretEvidence(upstreamCommit) {
  const file = "src/combobox/input/ComboboxInput.test.tsx";
  const identity = "../device/combobox-android-overflow/viewport-observations.json";
  const { cases, device, source, sourceCommit } = read(identity);
  const overflow = cases["overflow-end"].viewportMeasurement.nativeOffsetPx;
  const verifies = (name, focus, offset, viewport) => {
    const sample = cases[name];
    const measured = sample.viewportMeasurement;
    return (
      sample.inputFocus === focus &&
      sample.selection.length === 2 &&
      sample.selection.every((endpoint) => endpoint === offset) &&
      (viewport === undefined
        ? measured.unchangedGlyphPixels === true && sample.nativeScrollEvent === null
        : measured.nativeOffsetPx === viewport && measured.glyphOffsetPx === viewport)
    );
  };
  if (
    source.revision !== upstreamCommit ||
    source.file !== `packages/react/${file}` ||
    source.lines.join(",") !== "505,524,543" ||
    device.api !== 36 ||
    overflow <= 0 ||
    !verifies("banana-home", "home", 0) ||
    !verifies("apple-end", "end", 5) ||
    !verifies("apple-end-from-interior", "end", 5) ||
    !verifies("overflow-typed", "overflow", 34, overflow) ||
    !verifies("overflow-home", "overflow", 0, 0) ||
    !verifies("overflow-end", "overflow", 34, overflow) ||
    !verifies("overflow-left", "overflow", 33, overflow) ||
    !verifies("overflow-after-other-end", "end", 34, overflow) ||
    !verifies("stock-home", "stock", 0, 0) ||
    !verifies("stock-end", "stock", 34, overflow)
  ) {
    throw new Error(`Invalid Android Combobox caret or viewport evidence in ${identity}`);
  }
  return [
    {
      line: 505,
      title: "pressing Home moves caret to start",
      deviceSteps: ["banana-typed", "banana-home"],
    },
    {
      line: 524,
      title: "pressing End moves caret to end",
      deviceSteps: ["apple-typed", "apple-end", "apple-end-from-interior"],
    },
    {
      line: 543,
      title: "scrolls to the start and end when pressing Home/End on overflowing input",
      deviceSteps: [
        "overflow-typed",
        "overflow-home",
        "overflow-end",
        "overflow-left",
        "overflow-after-other-end",
      ],
    },
  ].map(({ line, title, deviceSteps }) => ({
    file,
    line,
    title: `<Combobox.Input /> › interaction behavior › ${title}`,
    rendererStatus: "dedicated-partial",
    nativeFile: "combobox-native-caret.native.test.tsx",
    fixture: {
      id: `android-combobox-editor-caret-${line}`,
      platform: "android",
      status: "device-backed-partial",
      sourceCommit,
      identity,
      deviceSteps,
      remaining: [
        "Browser editor selection and layout metrics, and native delivery on other platforms.",
      ],
    },
  }));
}

function readDrawerCases() {
  return read(drawerManifest);
}

function comboboxPortalledPressEvidence(upstreamCommit) {
  const directory = "../device/combobox-portalled-press-ios";
  const identity = `${directory}/observations.json`;
  const receipt = read(identity);
  const { owned, foreign, pad } = receipt.matched.cases;
  const [portalledPress, outsidePress] = owned.steps;
  if (
    receipt.upstreamCommit !== upstreamCommit ||
    portalledPress.after.views.list?.tag !== owned.before.views.list?.tag ||
    !portalledPress.after.views.list?.visible ||
    outsidePress.after.views.list?.visible ||
    foreign.steps[0].after.views.list?.visible ||
    !pad.steps[0].after.views.list?.visible ||
    pad.steps[1].after.views.list?.visible
  ) {
    throw new Error(`Invalid Combobox portal or plain-wrapper press evidence in ${identity}`);
  }
  return [
    [1167, "dismisses the popup when clicking a plain wrapper around the input", ["pad"]],
    [
      1198,
      "does not dismiss when pressing portalled content inside the popup but outside the list",
      ["owned", "foreign"],
    ],
  ].map(([line, title, deviceSteps]) => ({
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    line,
    title: `<Combobox.Root /> › ${title}`,
    rendererStatus: "dedicated",
    nativeFile: "combobox-pointer-boundaries.native.test.tsx",
    fixture: {
      id: `ios-combobox-portalled-press-${line}`,
      platform: "ios",
      status: "device-backed-partial",
      sourceCommit: receipt.sourceCommit,
      identity,
      verifier: `${directory}/verify.py`,
      deviceSteps,
      remaining: [],
    },
  }));
}

function menubarPagePanEvidence(upstreamCommit) {
  const directory = "../device/menubar-ios-page-pan/arrangements";
  const identity = `${directory}/observations.json`;
  const { upstreamCommit: pinned, sourceCommit, matched, fault } = read(identity);
  const pan = (lane, scenario, target) =>
    lane.cases
      .find((entry) => entry.scenario === scenario && entry.panTarget === target)
      ?.steps.findLast((step) => step.action === "pan" && step.target === target);
  if (
    pinned !== upstreamCommit ||
    pan(matched, "wide", "File-trigger")?.after.page.offset !== 0 ||
    pan(matched, "wide-kept", "bar-cutout")?.after.page.offset !== 0 ||
    !(pan(matched, "narrow", "File-trigger")?.after.page.offset > 60) ||
    !(pan(matched, "handoff", "Edit-trigger")?.after.page.offset > 60) ||
    !(pan(fault, "wide", "File-trigger")?.after.page.offset > 60)
  ) {
    throw new Error(`Invalid Menubar page-pan evidence in ${identity}`);
  }
  const deviceSteps = [
    ["wide/File-trigger", "wide/bar-cutout", "wide-kept/File-trigger", "wide-kept/bar-cutout"],
    ["narrow/File-trigger", "narrow/bar-cutout"],
    ["handoff/Edit-trigger", "handoff-kept/bar-cutout"],
  ];
  return menubarRows.map(({ line, title, nativeTitle }, index) => ({
    file: `src/${menubarFile}`,
    line,
    title,
    nativeTitle,
    rendererStatus: "dedicated-partial",
    nativeFile: "menubar-touch-scroll.native.test.tsx",
    fixture: {
      id: `ios-menubar-page-pan-${line}`,
      platform: "ios",
      status: "device-backed-partial",
      sourceCommit,
      identity,
      verifier: `${directory}/verify.py`,
      deviceSteps: deviceSteps[index],
    },
  }));
}

function otpControlledClearEvidence(upstreamCommit) {
  const directory = "../device/otp-controlled-clear-ios";
  const identity = `${directory}/observations.json`;
  const receipt = read(identity);
  const { timed, cleared, shortened, trailing } = receipt.matched.scenes;
  if (
    receipt.upstreamCommit !== upstreamCommit ||
    timed.steps["after-timer"].uiKit.focus !== "slot-1" ||
    timed.steps["backspace-two"].uiKit.focus !== "slot-1" ||
    cleared.steps.updated.uiKit.focus !== "slot-1" ||
    shortened.steps.updated.uiKit.focus !== "slot-3" ||
    trailing.steps.updated.uiKit.focus !== "slot-4" ||
    receipt.fault.scenes.timed.steps["after-timer"].uiKit.focus !== "slot-6"
  ) {
    throw new Error(`Invalid OTP controlled-clear evidence in ${identity}`);
  }
  return [
    {
      line: 845,
      leaf: "moves focus to the first empty slot when a controlled value is $name while focused",
      deviceSteps: ["cleared", "shortened"],
    },
    {
      line: 872,
      leaf: "keeps focus on the tab stop when leading slots unmount as the value is cleared",
      deviceSteps: ["trailing"],
    },
    {
      line: 957,
      leaf: "accepts typing and Backspace after a controlled clear while focused",
      deviceSteps: ["timed"],
    },
  ].map(({ line, leaf, deviceSteps }) => ({
    file: "src/otp-field/root/OTPFieldRoot.test.tsx",
    line,
    title: `<OTPField.Root /> › interactions › external value changes › ${leaf}`,
    rendererStatus: line === 957 ? "dedicated" : "dedicated-partial",
    nativeFile: "otp-input.native.test.tsx",
    fixture: {
      id: `ios-otp-controlled-clear-${line}`,
      platform: "ios",
      status: "device-backed-partial",
      sourceCommit: receipt.sourceCommit,
      identity,
      verifier: `${directory}/verify.py`,
      deviceSteps,
      ...(line === 957 && { remaining: [] }),
    },
  }));
}

function otpInvalidFormEvidence(upstreamCommit) {
  const directory = "../device/otp-form-ios";
  const identity = `${directory}/observations.json`;
  const receipt = read(identity);
  const matched = receipt.matched.scenes.invalid;
  const fault = receipt.fault.scenes.invalid;
  const title = "keeps focus on the first invalid field when auto-submit is blocked";
  if (
    receipt.upstreamCommit !== upstreamCommit ||
    receipt.line !== 1579 ||
    receipt.title !== title ||
    matched.focus.join(",") !== "slot-1,email,email" ||
    fault.focus.join(",") !== "slot-1,slot-6,slot-6" ||
    ![matched, fault].every(
      (scene) =>
        scene.email.hint[1] === "Required" &&
        scene.email.axRequired &&
        scene.slotText.join("") === "123456" &&
        scene.submitCount === 0,
    ) ||
    receipt.matched.scenes.valid.submitCount !== 1
  ) {
    throw new Error(`Invalid OTP Form evidence in ${identity}`);
  }
  return {
    file: "src/otp-field/root/OTPFieldRoot.test.tsx",
    line: receipt.line,
    title: `<OTPField.Root /> › Form › prop: autoSubmit › ${title}`,
    rendererStatus: "dedicated-partial",
    nativeFile: "otp-form.native.test.tsx",
    fixture: {
      id: "ios-otp-form-first-invalid-1579",
      platform: "ios",
      status: "device-backed-partial",
      sourceCommit: receipt.sourceCommit,
      identity,
      verifier: `${directory}/verify.py`,
      deviceSteps: ["invalid"],
    },
  };
}

function numberFieldStepperEvidence(upstreamCommit) {
  const directory = "../device/number-field-stepper-ios/quick-touch";
  const identity = `${directory}/observations.json`;
  const receipt = read(identity);
  const deviceSteps = ["quick-increase", "quick-decrease"];
  const bothDirections = deviceSteps.every((name, index) => {
    const direction = index === 0 ? 1 : -1;
    const { initial, mounts, steps } = receipt.cases[name];
    return (
      initial === "0" &&
      mounts.length === 1 &&
      mounts[0] === 0 &&
      steps.length === 2 &&
      steps.every(({ display, callbacks, contact }, step) => {
        const value = direction * (step + 1);
        const commits = callbacks.filter(([event]) => event === "commit");
        const elapsed = contact.at(-1)[1] - contact[0][1];
        return (
          display === String(value) &&
          commits.length === 1 &&
          commits[0][1] === value &&
          elapsed > 0 &&
          elapsed < 50
        );
      })
    );
  });
  if (receipt.upstreamCommit !== upstreamCommit || !bothDirections) {
    throw new Error(`Invalid NumberField first or repeat tap evidence in ${identity}`);
  }
  return [
    {
      line: 356,
      title: "always steps on quick touch ($order, before TOUCH_TIMEOUT)",
      rendererStatus: "dedicated-partial",
      remaining: [
        "The iPhone run supplies one native dispatch sequence. The two literal browser pointer and compatibility mouse orders remain separate.",
      ],
    },
    {
      line: 389,
      title: "fires onValueCommitted once on first soft tap (touch)",
      rendererStatus: "dedicated",
      remaining: [],
    },
  ].map(({ line, title, rendererStatus, remaining }) => ({
    file: "src/number-field/root/useNumberFieldStepperButton.test.tsx",
    line,
    title: `useNumberFieldStepperButton › <$name /> › touch › ${title}`,
    rendererStatus,
    nativeFile: "number-field-hold.native.test.tsx",
    fixture: {
      id: `ios-number-field-stepper-quick-touch-${line}`,
      platform: "ios",
      status: "device-backed-partial",
      sourceCommit: receipt.sourceCommit,
      identity,
      verifier: `${directory}/verify.py`,
      deviceSteps,
      remaining,
    },
  }));
}

function drawerKeyboardEvidence(upstreamCommit) {
  const manifest = `${iosDrawerKeyboard}/cases.json`;
  const { upstreamCommit: pinnedCommit, cases } = read(manifest);
  const file = "src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx";
  const nativeFile = "drawer-keyboard.native.test.tsx";
  const geometryPath = `${iosDrawerKeyboard}/geometry-identity.json`;
  const iosPath = `${iosDrawerKeyboard}/identity.json`;
  const androidPath = `${androidDrawerKeyboard}/retained/candidate-docked`;
  const touchTargets = `${iosDrawerKeyboard}/touch-targets/observations.json`;
  const touchReceipt = read(touchTargets);
  const inlineBlur = `${iosDrawerKeyboard}/inline-blur/observations.json`;
  const inlineBlurReceipt = read(inlineBlur);
  const captureInfo = [
    {
      id: "inline-blur",
      identity: inlineBlur,
      verifier: `${iosDrawerKeyboard}/inline-blur/verify.py`,
      platform: "ios",
      record: inlineBlurReceipt,
      steps: Object.keys(inlineBlurReceipt.matched.scenes),
    },
    {
      id: "touch-targets",
      identity: touchTargets,
      verifier: `${iosDrawerKeyboard}/touch-targets/verify.py`,
      platform: "ios",
      record: touchReceipt,
      steps: Object.keys(touchReceipt.matched.scenes),
    },
    {
      id: "geometry",
      identity: geometryPath,
      verifier: `${iosDrawerKeyboard}/verify_geometry.py`,
      platform: "ios",
      record: read(geometryPath),
      steps: read(`${iosDrawerKeyboard}/geometry-steps.json`).map(({ step }) => step),
    },
    {
      id: "ios",
      identity: iosPath,
      verifier: `${iosDrawerKeyboard}/verify.py`,
      platform: "ios",
      record: read(iosPath).repaired,
      steps: readFileSync(
        join(__dirname, iosDrawerKeyboard, "repaired-observations.ndjson"),
        "utf8",
      )
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line).step),
    },
    {
      id: "android",
      identity: `${androidPath}/identity.json`,
      verifier: `${androidDrawerKeyboard}/check_receipts.py`,
      platform: "android-api-36",
      record: read(`${androidPath}/identity.json`),
      steps: Object.keys(read(`${androidPath}/steps.json`)),
    },
  ];
  const captures = new Map();
  for (const { id, record, steps, ...fixture } of captureInfo) {
    const sourceCommit = record.sourceCommit ?? record.source;
    if (
      pinnedCommit !== upstreamCommit ||
      (record.upstreamCommit ?? record.upstream?.commit) !== upstreamCommit ||
      !/^[0-9a-f]{40}$/.test(sourceCommit) ||
      !statSync(join(__dirname, fixture.verifier)).isFile() ||
      new Set(steps).size !== steps.length
    ) {
      throw new Error(`Invalid Drawer keyboard capture: ${fixture.identity}`);
    }
    captures.set(id, { ...fixture, sourceCommit, steps: new Set(steps) });
  }
  return cases.map(({ line, title, nativeTitle, capture, steps: deviceSteps }) => {
    const { steps, ...receipt } = captures.get(capture) ?? {};
    if (!steps || !deviceSteps.length || !deviceSteps.every((name) => steps.has(name))) {
      throw new Error(`Missing Drawer keyboard device step for ${file}:${line} › ${title}`);
    }
    return {
      file,
      line,
      title,
      rendererStatus: "dedicated-partial",
      nativeFile,
      nativeTitle,
      fixture: {
        id: `drawer-keyboard-${line}`,
        status: "device-backed-partial",
        ...receipt,
        manifest,
        deviceSteps,
      },
    };
  });
}

function attachDeviceEvidence(rows, upstreamCommit, drawerCases = readDrawerCases()) {
  const trials = new Set();
  const deviceCases = drawerCases.map((entry) => {
    const verifier = `${drawer}/${entry.verifier}`;
    const [trial] = entry.deviceSteps;
    if (
      entry.upstreamCommit !== upstreamCommit ||
      entry.rendererStatus !== "dedicated-partial" ||
      entry.nativeFile !== "drawer-text-selection.native.test.tsx" ||
      entry.status !== "device-backed-partial" ||
      entry.platform !== "android-api-36" ||
      trials.has(trial) ||
      !trial ||
      !statSync(join(__dirname, verifier)).isFile()
    ) {
      throw new Error(`Invalid or duplicate Drawer trial receipt for ${entry.id}`);
    }
    trials.add(trial);
    const sources = new Set();
    const [latest, ...priorReceipts] = [entry.receipt, ...(entry.priorReceipts ?? [])].map(
      (name) => {
        const receipt = `${drawer}/${name}`;
        const identityPath = `${receipt}/identity.json`;
        const identity = read(identityPath);
        const actions = read(`${receipt}/actions.json`);
        if (
          identity.upstreamCommit !== upstreamCommit ||
          !/^[0-9a-f]{40}$/.test(identity.sourceCommit) ||
          sources.has(identity.sourceCommit) ||
          !entry.deviceSteps.every((step) => Object.hasOwn(actions, step))
        ) {
          throw new Error(`Invalid or duplicate Drawer trial receipt for ${entry.id}: ${name}`);
        }
        sources.add(identity.sourceCommit);
        return { sourceCommit: identity.sourceCommit, identity: identityPath };
      },
    );
    let iosObservation;
    if (entry.iosObservation) {
      const identity = `../device/${entry.iosObservation}`;
      const observation = read(identity);
      const stock = observation.cases["drawer/stock-text"];
      if (
        observation.upstreamCommit !== upstreamCommit ||
        observation.sourceRows[entry.line] !== entry.title ||
        observation.device.model !== "iPhone 17e" ||
        stock["word-long-press"].after.views["stock-paragraph"].textInputs.length !== 0 ||
        stock.copy.clipboard !== "whole-paragraph"
      ) {
        throw new Error(`Invalid iOS Drawer text-selection observation for ${entry.id}`);
      }
      iosObservation = {
        platform: "ios-simulator",
        result: "whole-paragraph-copy",
        sourceCommit: observation.sourceCommit,
        identity,
      };
    }
    return {
      file: entry.file,
      line: entry.line,
      title: entry.title,
      rendererStatus: entry.rendererStatus,
      nativeFile: entry.nativeFile,
      nativeTitle: entry.title,
      fixture: {
        id: entry.id,
        platform: entry.platform,
        status: entry.status,
        ...latest,
        priorReceipts,
        manifest: drawerManifest,
        verifier,
        deviceSteps: entry.deviceSteps,
        remaining: entry.remaining,
        ...(iosObservation && { iosObservation }),
      },
    };
  });
  deviceCases.push(
    avatarEvidence(upstreamCommit),
    ...avatarTransitionEvidence(upstreamCommit),
    ...choiceIndicatorEvidence(upstreamCommit),
    ...comboboxCaretEvidence(upstreamCommit),
    ...comboboxPortalledPressEvidence(upstreamCommit),
    ...menubarPagePanEvidence(upstreamCommit),
    ...otpControlledClearEvidence(upstreamCommit),
    otpInvalidFormEvidence(upstreamCommit),
    ...numberFieldStepperEvidence(upstreamCommit),
    ...drawerKeyboardEvidence(upstreamCommit),
  );

  const ids = new Set();
  const matched = new Set();
  for (const {
    file,
    line,
    title,
    rendererStatus,
    nativeFile,
    nativeTitle = title,
    fixture,
  } of deviceCases) {
    const matches = rows.filter(
      (row) => row.file === file && row.line === line && row.title === title,
    );
    const [row] = matches;
    if (
      matches.length !== 1 ||
      row.status !== rendererStatus ||
      (row.coverageScope ?? "public") !== "public" ||
      (nativeFile && (row.nativeFile !== nativeFile || row.nativeTitle !== nativeTitle)) ||
      matched.has(row)
    ) {
      throw new Error(
        `Expected a unique ${rendererStatus} public source for device evidence: ${file}:${line} › ${title}`,
      );
    }
    if (!fixture.id || ids.has(fixture.id)) {
      throw new Error(`Missing or duplicate device receipt ID: ${fixture.id}`);
    }
    ids.add(fixture.id);
    matched.add(row);
    row.deviceFixture = { ...fixture, remaining: fixture.remaining ?? [row.remaining] };
  }
  const missing = rows.find(
    (row) =>
      (isUnportedPublic(row) || row.nativeFile === "drawer-text-selection.native.test.tsx") &&
      !matched.has(row),
  );
  if (missing) {
    throw new Error(
      `Missing device evidence for ${missing.file}:${missing.line} › ${missing.title}`,
    );
  }
}

module.exports = { attachDeviceEvidence, isUnportedPublic, readDrawerCases };
