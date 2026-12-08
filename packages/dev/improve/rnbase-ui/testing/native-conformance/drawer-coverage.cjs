const { readDrawerCases } = require("#device-evidence");
const ts = require("typescript-js");
const { callName, findAll, testName } = require("#upstream");

const viewport = "drawer/viewport/DrawerViewport.test.tsx";
const swipeArea = "drawer/swipe-area/DrawerSwipeArea.test.tsx";
const provider = "drawer/provider/DrawerProvider.test.tsx";
const popup = "drawer/popup/DrawerPopup.test.tsx";
const root = "drawer/root/DrawerRoot.test.tsx";
const keyboardProvider = "drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx";
const nativeModules = "../../../../../../../npm/@rnbase-ui/react/dist/native";
const viewportTitles = [
  "keeps damped snap-point styles when a duplicate-coordinate pointermove arrives",
  "uses regular horizontal dismissal when snap points are configured",
  "does not dismiss from a fast swipe that was never attributed to the snap point axis",
  "navigates snap points from a drag that was never attributed to the swipe axis",
  "clears nested swipe state after an unattributed snap point gesture",
  "clears nested swipe state after an attributed drag settles on a snap point",
  "does not dismiss from an unattributed fast swipe with snapToSequentialPoints",
  "settles on the nearest snap point when an unattributed drag ends past the last snap point",
  "settles on the nearest snap point when an unattributed drag ends past the last snap point with snapToSequentialPoints",
  "keeps the resting snap point progress when a press never starts a swipe",
  "does not resolve snap points before the popup has a measurable height",
  "falls back to regular dismissal when all snap points are invalid",
  "ends swipe drag when the primary mouse button is released mid-gesture",
];
const swipeAreaTitles = [
  "does not open a horizontal drawer on a stationary pointer move",
  "ignores compatibility touch pointer gestures with real displacement",
  "follows a swipe area id change",
  "works before a generated swipe area id is available",
  "registers the swipe area once a generated id becomes available",
];
const providerTitles = [
  "ignores redundant registry updates without disturbing active state",
  "releases closed drawers once they are removed",
  "synchronizes and restores visual state on Drawer.Indent",
];
const scrollTitles = [
  "starts swipe-to-dismiss after a scrollable container reaches the dismiss edge",
  "dismisses from a top-edge scroll container with a touch swipe down",
  "dismisses from a bottom-edge scroll container with a touch swipe up",
  "dismisses from a left-edge horizontal scroll container with a touch swipe right",
  "dismisses from a right-edge horizontal scroll container with a touch swipe left",
  "allows horizontal swipe dismiss from a vertical scroll container",
  "does not prevent a sub-slop first touchmove over cross-axis scrollable content",
  "claims the gesture once the drawer axis passes the slop over cross-axis scrollable content",
  "keeps tracking the finger when a claimed drag returns inside the slop",
  "does not lock vertical swipe after minor cross-axis jitter in down drawers",
  "does not block vertical scrolling in right drawers when only vertical overflow exists",
  "does not block vertical scrolling in left drawers when only vertical overflow exists",
  "does not block horizontal scrolling in down drawers when only horizontal overflow exists",
  "does not block horizontal scrolling in up drawers when only horizontal overflow exists",
  "does not claim a stationary touch in overflowing content",
];

// Installed contact replays recorded in device/drawer-contacts/contacts.json.
const androidFabric = "android-fabric-api-36";
const bothFabric = "android-and-ios-fabric";
// SwipeArea rows replayed again after the port began measuring unretained popups.
const measured = "size-threshold.json";
const measuredLines = new Set([946, 1010, 1336, 1466, 1515, 1608]);
// Viewport rows replayed with a swipe ignore marker on plain Views.
const ignored = "swipe-ignore.json";
const ignoredLines = new Set([745]);
// Popup rows replayed after the nonmodal popup began taking its own default focus.
const focused = "popup-focus.json";
const nested = "nested-swipe.json";
const keyboardFocus = "keyboard-focus.json";
const candidates = "candidates.json";
const candidateLines = new Set([
  `${popup}:145`,
  `${popup}:238`,
  `${swipeArea}:1157`,
  `${keyboardProvider}:3932`,
]);
/** @type {[path: string, line: number, name: string, scenes: string[], platform: string][]} */
const installedContacts = [
  [
    swipeArea,
    946,
    "re-enables outside press dismissal after opening by swipe",
    ["reenables-outside-press"],
    bothFabric,
  ],
  [
    swipeArea,
    1010,
    "does not dismiss from the $pointerType/$input click synthesized by the swipe-open release",
    ["release-click-finger", "release-click-mouse", "release-click-stylus"],
    bothFabric,
  ],
  [swipeArea, 1336, "uses a size-based swipe threshold by default", ["size-threshold"], bothFabric],
  [
    swipeArea,
    1466,
    "opens on a quick flick whose only move is already released (buttons: 0)",
    ["released-flick-mouse", "released-flick-finger"],
    androidFabric,
  ],
  [
    swipeArea,
    1515,
    "commits a released-move quick flick exactly once when a real pointerup trails it",
    ["released-flick-once"],
    androidFabric,
  ],
  [
    swipeArea,
    1608,
    "does not open on an in-place press-release without movement",
    ["in-place-release"],
    androidFabric,
  ],
  [
    viewport,
    458,
    "uses the event target for non-keyboard touch scroll arbitration",
    ["event-target"],
    bothFabric,
  ],
  [
    viewport,
    689,
    "allows clicks on non-interactive elements without data-base-ui-swipe-ignore",
    ["tap-content"],
    bothFabric,
  ],
  [
    viewport,
    1056,
    "allows touch gestures on a portaled combobox popup without starting drawer swipe",
    ["portaled-combobox"],
    bothFabric,
  ],
  [
    viewport,
    1154,
    "still allows touch swipes from elements with legacy data-swipe-ignore",
    ["legacy-marker"],
    bothFabric,
  ],
  [
    viewport,
    1216,
    "does not start non-touch swipes from Drawer.Content",
    ["content-mouse"],
    androidFabric,
  ],
  [
    viewport,
    3231,
    "does not lock vertical swipe after minor cross-axis jitter in down drawers",
    ["cross-axis-jitter"],
    bothFabric,
  ],
  [
    viewport,
    3292,
    "does not hijack cross-axis gestures from mixed-axis scroll containers",
    ["mixed-axis"],
    bothFabric,
  ],
  [
    viewport,
    3660,
    "uses regular horizontal dismissal when snap points are configured",
    ["horizontal-snaps"],
    androidFabric,
  ],
  [
    viewport,
    3731,
    "does not dismiss from a fast swipe that was never attributed to the snap point axis",
    ["diagonal-flick"],
    androidFabric,
  ],
  [
    viewport,
    3822,
    "navigates snap points from a drag that was never attributed to the swipe axis",
    ["diagonal-drag"],
    androidFabric,
  ],
  [
    viewport,
    4073,
    "does not dismiss from an unattributed fast swipe with snapToSequentialPoints",
    ["diagonal-flick-sequential"],
    androidFabric,
  ],
  [
    viewport,
    4162,
    "does not start swipe dismissal when closing the snap point is canceled",
    ["canceled-snap"],
    androidFabric,
  ],
  [
    viewport,
    4264,
    "settles on the nearest snap point when an unattributed drag ends past the last snap point",
    ["past-last"],
    androidFabric,
  ],
  [
    viewport,
    4351,
    "settles on the nearest snap point when an unattributed drag ends past the last snap point with snapToSequentialPoints",
    ["past-last-sequential"],
    androidFabric,
  ],
  [
    viewport,
    4485,
    "does not resolve snap points before the popup has a measurable height",
    ["zero-height"],
    androidFabric,
  ],
  [
    viewport,
    4556,
    "falls back to regular dismissal when all snap points are invalid",
    ["invalid-snaps"],
    androidFabric,
  ],
  [
    viewport,
    745,
    "does not start touch swipes from elements with data-base-ui-swipe-ignore",
    ["ignore-bare", "ignore-layout-only"],
    bothFabric,
  ],
  [
    keyboardProvider,
    2988,
    "does not blur and re-focus for focus changes while the keyboard is closed",
    ["keyboard-transfer"],
    androidFabric,
  ],
  [
    keyboardProvider,
    3984,
    "does not focus a lift-point target outside the drawer",
    ["keyboard-outside"],
    androidFabric,
  ],
  [
    viewport,
    1446,
    "does not mark nested drawers as swiping until movement passes the threshold",
    ["nested-swipe"],
    bothFabric,
  ],
  [
    popup,
    97,
    "defaults initial focus to the popup element",
    ["focus-default", "focus-activate"],
    androidFabric,
  ],
  [
    popup,
    124,
    "leaves focus on the trigger when initial focus is disabled",
    ["focus-disabled"],
    androidFabric,
  ],
  [
    popup,
    145,
    "stops composite navigation keys from escaping the popup",
    ["focus-keys", "focus-keys-hosted"],
    androidFabric,
  ],
  [
    popup,
    238,
    "keeps the last measured popup height while nested content stretches it",
    ["nested-height-stretch"],
    androidFabric,
  ],
  [
    swipeArea,
    1157,
    "allows a later pointerless virtual click to dismiss when the release has no click",
    ["swipe-virtual-click"],
    androidFabric,
  ],
  [
    keyboardProvider,
    3932,
    "ignores a directly captured touch target while a closed drawer remains mounted",
    ["keyboard-closed"],
    androidFabric,
  ],
];

function installedReceipt(path, line) {
  if (candidateLines.has(`${path}:${line}`)) return candidates;
  if (path === popup) return focused;
  if (path === keyboardProvider) return keyboardFocus;
  if (path === viewport && line === 1446) return nested;
  if (path === swipeArea && measuredLines.has(line)) return measured;
  if (path === viewport && ignoredLines.has(line)) return ignored;
  return "contacts.json";
}

function registerInstalledContacts(behaviorCases, behaviorResiduals, dedicatedCases) {
  for (const [path, line, name, scenes, platform] of installedContacts) {
    const part = {
      [viewport]: "Viewport",
      [popup]: "Popup",
      [keyboardProvider]: "VirtualKeyboardProvider",
      [swipeArea]: "SwipeArea",
    }[path];
    const title = `<Drawer.${part} /> › ${name}`;
    const platformEvidence = {
      platform,
      status: "passed",
      receipt: `../device/drawer-contacts/${installedReceipt(path, line)}`,
      scene: scenes.join(", "),
    };
    for (let index = behaviorResiduals.length - 1; index >= 0; index -= 1) {
      const residual = behaviorResiduals[index];
      if (residual.file === `src/${path}` && residual.title === title) {
        behaviorResiduals.splice(index, 1);
      }
    }
    const entries = Object.values(dedicatedCases[path]).find((titles) => titles.includes(title));
    if (entries) {
      entries[entries.indexOf(title)] = { title, line, platformEvidence };
    } else {
      behaviorCases[path].platformEvidenceByLine = {
        ...behaviorCases[path].platformEvidenceByLine,
        [line]: platformEvidence,
      };
    }
  }
}

function replace(node, text) {
  return [node.getStart(), node.getEnd(), text];
}

function calls(node, name) {
  return findAll(
    node,
    (child) => ts.isCallExpression(child) && callName(child.expression) === name,
  );
}

function labeledRef(tag, title) {
  const attributes = tag.attributes.properties.filter(ts.isJsxAttribute);
  const ref = attributes.find((attribute) => attribute.name.getText() === "ref");
  if (!ref) return undefined;
  const height = calls(ref, "setHeight")[0]?.arguments[1]?.getText();
  if (height != null) return [ref, { height }];
  const measure = calls(ref, "Object.defineProperty")[0];
  if (!measure) throw new Error(`Review Drawer measurement setup in ${title}`);
  const properties = measure.arguments[2].properties;
  const value = properties
    .find((property) => property.name.getText() === "value")
    .initializer.getText();
  return [ref, { [measure.arguments[1].text === "offsetHeight" ? "height" : "width"]: value }];
}

function nativeViewportEdits(test) {
  const title = test.arguments[0].text;
  const edits = [];
  const layouts = new Map();
  for (const tag of findAll(test, ts.isJsxOpeningElement)) {
    if (!["Drawer.Viewport", "Drawer.Popup"].includes(tag.tagName.getText())) continue;
    const size = labeledRef(tag, title);
    if (size) {
      const testId = tag.attributes.properties.find(
        (prop) => ts.isJsxAttribute(prop) && prop.name.getText() === "data-testid",
      ).initializer.text;
      layouts.set(testId, size[1]);
      edits.push(replace(size[0], ""));
    }
    if (
      title === "keeps the resting snap point progress when a press never starts a swipe" &&
      tag.tagName.getText() === "Drawer.Popup"
    ) {
      const backdrop = findAll(test, ts.isJsxSelfClosingElement).find(
        (child) => child.tagName.getText() === "Drawer.Backdrop",
      );
      edits.push([
        backdrop.tagName.end,
        backdrop.tagName.end,
        " style={({ swipeProgress }) => ({ opacity: swipeProgress })}",
      ]);
    }
    if (
      tag.tagName.getText() === "Drawer.Popup" &&
      tag.attributes.getText().includes('data-testid="parent-popup"')
    ) {
      edits.push([
        tag.tagName.end,
        tag.tagName.end,
        " style={({ swipeProgress }) => ({ opacity: swipeProgress })}",
      ]);
    }
  }
  for (const node of findAll(test, ts.isExpressionStatement)) {
    const original = node.getText();
    if (/^document\.elementFromPoint = \(\) => (popup|content|childPopup);$/.test(original)) {
      const child = original.includes("childPopup");
      const target = child ? "childViewport" : "viewport";
      const host = child ? "childPopup" : "popup";
      // Choose the original contact host. Measure the popup and viewport separately.
      const origin = original.includes("content") ? "content" : host;
      const setup = [`await layoutDrawer(${origin}, ${target});`];
      const viewportSize = layouts.get(child ? "child-viewport" : "viewport");
      const popupSize = layouts.get(child ? "child-popup" : "popup");
      if (origin === "content") {
        setup.unshift(
          'const viewport = screen.getByTestId("viewport"); const popup = screen.getByTestId("popup");',
        );
      }
      if (viewportSize) setup.push(`await nativeLayout(${target}, 320, ${viewportSize.height});`);
      if (popupSize)
        setup.push(
          `await nativeLayout(${host}, ${popupSize.width ?? 320}, ${popupSize.height ?? 300});`,
        );
      if (title.startsWith("keeps damped")) {
        // At the open edge the 100px upward overshoot must damp to 10px.
        setup.push("await nativeLayout(popup, 320, 100);");
      }
      edits.push(replace(node, setup.join("\n")));
    }
    if (original.startsWith("expect(popup.style.transform).toBe('')")) {
      edits.push(
        replace(node, 'expect(nativeStyle(popup, "transform")).toEqual([{ translateY: -10 }]);'),
      );
    }
  }
  for (const call of findAll(test, ts.isCallExpression)) {
    const [field] = call.arguments;
    if (field?.text === "--drawer-swipe-movement-y") {
      edits.push(replace(call, "nativeDrawerTranslation(popup)"));
    } else if (field?.text === "--drawer-swipe-progress") {
      const host = call.expression.expression.expression.getText();
      edits.push(replace(call, `String(nativeStyle(${host}, "opacity"))`));
    }
    if (callName(call.expression) === "expect.toBe" && field?.text === "-10px") {
      edits.push(replace(field, "-10"));
    }
  }
  if (
    title === "uses regular horizontal dismissal when snap points are configured" ||
    title === "falls back to regular dismissal when all snap points are invalid"
  ) {
    for (const call of calls(test, "flushMicrotasks")) {
      edits.push(replace(call, "flushOverlayCloseFocus()"));
    }
    const source = test.getSourceFile();
    edits.push([
      source.end,
      source.end,
      '\nimport { flushOverlayCloseFocus } from "#overlay-fixture";\n',
    ]);
  }
  return edits;
}

function swipeAreaSourceEdits(source, test) {
  const edits = [];
  for (const call of calls(test, "dispatchTouchPointerEvent")) {
    const [target, event, fields] = call.arguments;
    const nativeName = event.text
      .replace(/^pointer/, "pointer-")
      .replace(/-(\w)/, (_, letter) => letter.toUpperCase());
    edits.push(
      replace(
        call,
        `await nativePointer(${target.getText()}, "${nativeName}", { ...${fields.getText()}, pointerType: "touch" })`,
      ),
    );
  }
  for (const call of calls(test, "expect.toBe")) {
    if (call.arguments[0]?.getText() === "swipeArea") {
      edits.push(replace(call.arguments[0], "nativePublicHost(swipeArea)"));
    }
  }
  for (const property of findAll(
    test,
    (node) =>
      ts.isPropertyAccessExpression(node) &&
      node.name.text === "id" &&
      node.expression.getText() === "swipeArea",
  )) {
    edits.push(replace(property, "nativePublicHost(swipeArea).props.nativeID"));
  }
  if (edits.some(([, , text]) => text.includes("nativePublicHost"))) {
    edits.push([
      source.end,
      source.end,
      '\nimport { nativePublicHost } from "#overlay-fixture";\n',
    ]);
  }
  return edits;
}

function delayedDrawerIdFixture(source) {
  return [
    source.end,
    source.end,
    `
const mockDrawerIdState = { returnUndefined: false };
const useIdMockState = mockDrawerIdState;
jest.mock("@rnbase-ui/utils/useId", () => {
  const actual = jest.requireActual("@rnbase-ui/utils/useId");
  return {
    ...actual,
    useId(...args) {
      const id = actual.useId(...args);
      return mockDrawerIdState.returnUndefined ? undefined : id;
    },
  };
});
`,
  ];
}

function providerSourceEdits(source, test) {
  if (!testName(test).endsWith("synchronizes and restores visual state on Drawer.Indent"))
    return [];
  const indent = findAll(source, ts.isJsxSelfClosingElement).find(
    (node) =>
      node.tagName.getText() === "Drawer.Indent" &&
      node.attributes.getText().includes('data-testid="indent"'),
  );
  const edits = [
    [
      indent.tagName.end,
      indent.tagName.end,
      " style={({ swipeProgress, frontmostHeight }) => ({ opacity: swipeProgress, height: frontmostHeight || undefined })}",
    ],
  ];
  const removeIndent = calls(test, "setProps").find((call) =>
    call.getText().includes("showIndent: false"),
  );
  const cleanup = calls(test, "expect.toBe").filter((call) => call.getStart() > removeIndent.end);
  if (cleanup.length !== 2) throw new Error("Review the provider unmount assertions");
  edits.push(replace(cleanup[0], 'expect(screen.queryByTestId("indent")).toBeNull()'));
  edits.push(replace(cleanup[1].parent, ""));
  for (const call of findAll(test, ts.isCallExpression)) {
    if (call.getStart() > removeIndent.end) continue;
    const [field] = call.arguments;
    if (field?.text === "--drawer-swipe-progress") {
      edits.push(replace(call, 'String(nativeStyle(indent, "opacity"))'));
    } else if (field?.text === "--drawer-height") {
      edits.push(
        replace(
          call,
          '(nativeStyle(indent, "height") == null ? "" : nativeStyle(indent, "height") + "px")',
        ),
      );
    }
  }
  return edits;
}

function registerDrawerCoverage(behaviorCases, behaviorResiduals, dedicatedCases, nativeContracts) {
  function register(path, part, titles, edited) {
    const previous = behaviorCases[path];
    const selection = Array.isArray(previous) ? { only: previous } : previous;
    const added = titles.map((title) => `<Drawer.${part} /> › ${title}`);
    behaviorCases[path] = {
      ...selection,
      lowerBrowserGuards: true,
      ...(selection.portable
        ? { include: [...(selection.include ?? []), ...added] }
        : { only: [...(selection.only ?? []), ...added] }),
      sourceEdits(source, filename, wanted) {
        const extra = [...wanted].filter((test) => added.includes(testName(test)));
        let edits = selection.sourceEdits?.(source, filename, wanted) ?? [];
        if (path === viewport) {
          // The original adapter handles pointer and responder conversion. These
          // cases supply explicit native dimensions and origins for its events.
          const origins = new Set(
            extra.flatMap((test) =>
              findAll(test, ts.isExpressionStatement)
                .filter((node) =>
                  /^document\.elementFromPoint = \(\) => (popup|content|childPopup);$/.test(
                    node.getText(),
                  ),
                )
                .map((node) => node.getStart()),
            ),
          );
          edits = edits
            .filter(([start]) => !origins.has(start))
            .map(([start, end, text]) => [
              start,
              end,
              // A native responder loses ownership through termination rather than mouse buttons.
              text.startsWith("await nativeDrawerPointer") && text.includes("buttons: 2")
                ? text.replace('"move"', '"cancel"')
                : text,
            ]);
          if (
            extra.length &&
            !edits.some(([, , text]) => text.includes("import { nativeLayout }"))
          ) {
            edits.push([
              source.end,
              source.end,
              '\nimport { nativeLayout } from "#overlay-fixture";\n',
            ]);
          }
          if (extra.some((test) => testName(test).includes("damped snap-point"))) {
            edits.push([
              source.end,
              source.end,
              '\nimport { nativeDrawerTranslation } from "#overlay-fixture";\n',
            ]);
          }
        }
        if (extra.some((test) => test.getText().includes("useIdMockState"))) {
          edits.push(delayedDrawerIdFixture(source));
        }
        const additions = extra.flatMap((test) => edited(source, test));
        const seen = new Set();
        return [...edits, ...additions].filter(([start, end, text]) => {
          const key = JSON.stringify([start, end, text]);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      },
    };
  }
  register(viewport, "Viewport", viewportTitles, (_source, test) => nativeViewportEdits(test));
  register(swipeArea, "SwipeArea", swipeAreaTitles, swipeAreaSourceEdits);
  register(provider, "Provider", providerTitles, providerSourceEdits);
  register(root, "Root", ["reports and unregisters $label before passive effects"], () => []);
  behaviorCases[swipeArea].omitDeclarations = behaviorCases[swipeArea].omitDeclarations.filter(
    (name) => name !== "StoreProbe",
  );
  behaviorCases[swipeArea].importReplacements = {
    ...behaviorCases[swipeArea].importReplacements,
    "../../dialog/root/DialogRootContext": `${nativeModules}/dialog/root/DialogRootContext.js`,
  };
  behaviorCases[provider].omitDeclarations = [];
  behaviorCases[provider].importReplacements = {
    ...behaviorCases[provider].importReplacements,
    "./DrawerProviderContext": `${nativeModules}/drawer/provider/DrawerProviderContext.js`,
  };

  const nestedViewportTitles = [
    "does not mark nested drawers as swiping until movement passes the threshold",
    "clears nested swiping when a nested drawer swipe is reversed before release",
    "does not start swipe dismissal when closing the snap point is canceled",
  ];
  const viewportInteractionResiduals = {
    "keeps damped snap-point styles when a duplicate-coordinate pointermove arrives":
      "A measured 100-point native popup retains its −10-point translation after duplicate and cross-axis-only samples. Inline DOM transform and CSS custom-property serialization, and physical mouse delivery, remain open.",
    "clears nested swipe state after an unattributed snap point gesture":
      "The original diagonal child gesture sets the native parent's nested swiping state and positive visual progress, then clears both on release. Browser custom-property serialization and physical diagonal contact remain open.",
    "clears nested swipe state after an attributed drag settles on a snap point":
      "The child settles without ending or dismiss state and clears the native parent's progress and nested swiping state. The earlier iPhone nested replay cleared progress on a short release without snap points. The attributed snap-point release and browser CSS serialization remain open.",
    "keeps the resting snap point progress when a press never starts a swipe":
      "At the measured 400-point viewport and 300-point popup, native Backdrop opacity stays at 1 across the stationary contact. Browser custom-property serialization and the exact mouse contact remain open.",
    "ends swipe drag when the primary mouse button is released mid-gesture":
      "Responder termination clears native swiping and rejects the following samples. The adapter explicitly translates the browser's secondary-only mouse move into termination. A delivered native mouse button transition is unverified.",
    "starts swipe-to-dismiss after a scrollable container reaches the dismiss edge":
      "A drag starts at offset 30, remains with the native scroller, and claims the Drawer on the next move after a delivered offset of zero. Browser touchmove dispatch results and a continuous physical scroll-to-Drawer handoff remain open.",
    "does not prevent a sub-slop first touchmove over cross-axis scrollable content":
      "The −3-point and −40-point vertical samples both reach the ScrollView consumer and leave the rightward Drawer untouched. Browser dispatch return values and a measured physical sub-slop sample remain open.",
    "claims the gesture once the drawer axis passes the slop over cross-axis scrollable content":
      "The 3-by-1 sample reaches the native scroller and leaves translation zero. The 12-by-1 sample moves the Drawer 12 points and marks the backdrop swiping. Browser dispatch return values and that exact physical two-step movement remain open.",
    "keeps tracking the finger when a claimed drag returns inside the slop":
      "A claimed native contact follows the full displacement from first touch, reaching 50 and returning to 3 points while still swiping. The web movement is relative to the first claimed move, 30 then a negative value, and its return move is canceled. A physical reversal on the native scroller remains open.",
    "does not block vertical scrolling in right drawers when only vertical overflow exists":
      "A 20-point upward pan on iPhone moves the stock vertical ScrollView 9.33 points without starting the rightward Drawer. The DOM touchmove dispatch return value remains browser-specific.",
    "does not block vertical scrolling in left drawers when only vertical overflow exists":
      "A 20-point upward pan on iPhone moves the stock vertical ScrollView 9.33 points without starting the leftward Drawer. The DOM touchmove dispatch return value remains browser-specific.",
    "does not block horizontal scrolling in down drawers when only horizontal overflow exists":
      "A 20-point leftward pan on iPhone moves the stock horizontal ScrollView 9.33 points without starting the downward Drawer. The DOM touchmove dispatch return value remains browser-specific.",
    "does not block horizontal scrolling in up drawers when only horizontal overflow exists":
      "A 20-point leftward pan on iPhone moves the stock horizontal ScrollView 9.33 points without starting the upward Drawer. The DOM touchmove dispatch return value remains browser-specific.",
    "does not claim a stationary touch in overflowing content":
      "A same-coordinate native move reaches the scroll consumer with no Drawer claim or dismissal. The browser checks dispatch return and defaultPrevented on a real DOM touchmove. Device delivery of a same-coordinate move remains open.",
    "does not mark nested drawers as swiping until movement passes the threshold":
      "An interactive native child stays below the threshold at 5 points, then marks the parent swiping with 0.1 progress at 20 points. Both viewport props omit the nested-dialog marker. The earlier 75-point iPhone swipe verifies positive nested progress after claim. A device check at both original steps remains open.",
    "clears nested swiping when a nested drawer swipe is reversed before release":
      "A reversed native child contact resets the parent's state and progress before release while the child remains swiping. The earlier iPhone receipt resets the parent after release. A physical reversal before release and browser custom-property serialization remain open.",
  };
  const reopenTitle = "clears kept-mounted swipe state before descendant layout effects on reopen";
  const androidRetryTitle =
    "alignment on Android › re-issues a canceled alignment scroll within a few frames";
  const alignmentTableTitle = "<Drawer.VirtualKeyboardProvider /> › alignment on Android › $name";
  const alignmentTables = [
    {
      line: 4663,
      nativeTitle:
        "<Drawer.VirtualKeyboardProvider /> › alignment on Android › measured focus: $name",
      remaining:
        "The seven renderer rows check field bounds and exact scroll commands. Docked Gboard measures stationary visible and revealed covered single-line fields. UIKit measures a covered 64-point multiline field, including internal overflow. Browser-only: scrollTop and the list of DOM scrollTo tops computed from mocked DOMRects.",
    },
    {
      line: 4764,
      nativeTitle:
        "<Drawer.VirtualKeyboardProvider /> › alignment on Android › resizing layout: $name",
      remaining:
        "The Android replay uses docked Gboard to fit the Drawer viewport to 577.90 points while the root remains 914.29, then resizes the native window after Back dismisses Gboard. UIKit separately measures host-only layout while the window stays fixed. Browser-only: scrollTop and the list of DOM scrollTo tops computed from mocked DOMRects.",
    },
    {
      line: 4810,
      nativeTitle:
        "<Drawer.VirtualKeyboardProvider /> › alignment on Android › rounds keyboard overlap ($name)",
      remaining:
        "Both supplied native overlaps check the actual spacer. Browser-only: inline paddingBottom strings.",
    },
  ];
  const keyboardSuite = "<Drawer.VirtualKeyboardProvider /> › ";
  const nativeWindowSuite = `${keyboardSuite}native window and keyboard layout › `;
  const chromeLayoutSuite = `${keyboardSuite}layout viewport resized for the keyboard (Chrome on iOS) › `;
  const keyboardWindowCases = [
    {
      line: 654,
      title: `${keyboardSuite}sets the keyboard inset CSS variable for a focused input without a scroll target`,
      nativeTitle: `${keyboardSuite}leaves a focused field without a scroll target to its native window`,
      remaining:
        "Direct TextInputs keep their native bounds as UIKit and Gboard open. The physical Done key blurs the last field. The renderer also supplies a 300-point IME frame and layout update without a provider refocus. Browser-only: the --drawer-keyboard-inset CSS custom property on the viewport and in the popup's computed style.",
    },
    {
      line: 2008,
      title: `${keyboardSuite}overrides the incoming field geometry when focus moves without a tap while the keyboard is open`,
      nativeTitle: `${keyboardSuite}preserves each direct field focus transfer with the keyboard already open`,
      remaining:
        "Physical UIKit and Gboard Next presses move native focus once per destination without a tap on that field. The renderer preserves caller opacity and transform. Browser-only: a translateY transform during the focus change, inline transform and opacity, and the HTMLElement.focus spy with preventScroll.",
    },
    {
      line: 3140,
      title: `${keyboardSuite}does not treat a small visual viewport reduction as the software keyboard`,
      nativeTitle: `${nativeWindowSuite}keeps the focused field stationary through a 50-point window reduction without an IME frame`,
      remaining:
        "A real 49.90-point Android window reduction with the IME hidden preserves focus and content size without a provider scroll command. A 50-point UIKit host-only reduction preserves native bounds and offset. Browser-only: the --drawer-keyboard-inset CSS custom property and inline paddingBottom and overflowAnchor.",
    },
    {
      line: 4304,
      title: `${chromeLayoutSuite}aligns the focused field once the layout viewport has shrunk to the visual viewport`,
      nativeTitle: `${nativeWindowSuite}reveals a field beyond a settled scroll body after its window catches up`,
      remaining:
        "The renderer uses the pinned 100–480-point host and reaches a field bottom of 472. UIKit reveals the covered field in the measured host and keeps it visible as the host later fits the keyboard. Browser-only: the 290 pixel field midpoint from DOM rects, the --drawer-keyboard-inset CSS custom property and inline paddingBottom.",
    },
    {
      line: 4349,
      title: `${chromeLayoutSuite}scrolls the focused field once the layout viewport reaches the visual viewport`,
      nativeTitle: `${nativeWindowSuite}uses the measured scroll body while the window catches up in steps`,
      remaining:
        "The renderer makes one command across the supplied 700, 600 and 500-point layouts. Real UIKit host steps remove slack as the measured bottom approaches the keyboard, with the field already visible. Browser-only: the order of DOM scrollTo calls computed from mocked DOMRects while window.innerHeight and VisualViewport are stubbed to disagree.",
    },
    {
      line: 4400,
      title: `${chromeLayoutSuite}waits for the layout viewport to grow to a shorter keyboard before scrolling`,
      nativeTitle: `${nativeWindowSuite}keeps the revealed field steady as a shorter keyboard and the window grow apart and meet`,
      remaining:
        "A physical switch from number pad to the shorter UIKit keyboard preserves focus and visibility as the stock host clamps its offset. The Chrome case holds its initial command stalled and waits for innerHeight to reach 100svh and VisualViewport before reissuing it. Browser-only: the order of DOM scrollTo calls computed from mocked DOMRects while window.innerHeight and VisualViewport are stubbed to disagree.",
    },
    {
      line: 4455,
      title: `${chromeLayoutSuite}does not treat a plain resize of both viewports as the software keyboard`,
      nativeTitle: `${nativeWindowSuite}keeps the focused field stationary through a 300-point window reduction without an IME frame`,
      remaining:
        "Android WindowManager measures a 300.19-point resize with the field still focused, Gboard hidden and content height unchanged. The provider issues zero commands while the stock host adjusts its offset. Browser-only: DOM scrollTo not being called, the --drawer-keyboard-inset CSS custom property and inline paddingBottom.",
    },
    {
      line: 4495,
      title: `${chromeLayoutSuite}clears the keyboard inset and slack once the layout viewport catches up with the visual viewport`,
      nativeTitle: `${nativeWindowSuite}removes 220 points of scroll slack when a later layout clears the same IME frame`,
      remaining:
        "The renderer removes 220 points of slack at the pinned bounds. With UIKit open, shrinking the nested host bottom from 710 to 516 removes all 194 points of measured slack, retaining 20-point caller padding, focus and offset. Browser-only: the --drawer-keyboard-inset CSS custom property and inline paddingBottom.",
    },
  ];
  const scrollOwnershipResiduals = {
    "starts a swipe away from the page scroll edge when the body is a scroll container":
      "A native background ScrollView reports overflow at offset zero while the portaled Drawer starts a reverse snap drag. Browser body overflow and device scroll routing remain open.",
    "prevents page scrolling for a non-overflowing touch scroll container":
      "The Android branch retains the reserved ScrollView when its content shrinks to fit during the touch and releases it at touch end. DOM default prevention, non-cancelable dispatch and Android scroll chaining remain open.",
    "keeps a claimed scroll-edge swipe moving through non-cancelable events":
      "The Android responder branch continues translating from the same-axis top edge across a late competing native scroll event, and restores the ScrollView on cancellation. Browser touch cancellation and parent-event propagation and physical Android interception remain open.",
    "yields the gesture when the browser commits to a native cross-axis scroll":
      "The native ScrollView's begin-drag event retains this contact even after a decisive Drawer-axis move. A fresh contact can still claim the Drawer. Browser non-cancelable dispatch and OS responder timing remain open.",
    "keeps driving a claimed drag through a non-cancelable touchmove":
      "An already-claimed native Drawer keeps moving with each sample across a late ScrollView begin-drag event. DOM default prevention and OS delivery of the competing event remain open.",
    "prevents touchmove when a scrollable ancestor wraps the popup at the top":
      "The Android responder branch leaves an ancestor ScrollView enabled away from the dismiss edge and reserves it at the top until cancellation. Browser default prevention and Android touch interception remain open.",
    "does not hijack cross-axis gestures from mixed-axis scroll containers": null,
    "leaves pinch-zoom touchmove to the browser":
      "The native Drawer declines two-contact movement and still accepts a later single-contact drag. The retained Fabric iPhone replay also kept both nested sheets open during a pinch. Browser zoom and Android delivery remain open.",
    "prevents touchmove when there is no scroll container":
      "An ordinary native popup surface grants and maintains a swipe when no ScrollView competes for the touch. The iPhone replay saw the same translation and release ownership on plain surfaces. DOM default prevention remains open.",
    "falls back to the viewport when a touch event has no element target":
      "A native viewport contact without a host target can still acquire the gesture and translate the popup. The browser composed-path fallback and device delivery of a targetless sample remain open.",
    "scrolls instead of swiping when a touch drag starts on an SVG inside scrolled content":
      "A real native descendant host bubbles the move into its ScrollView while the Drawer declines ownership. Browser SVG hit testing and native device scroll movement remain open.",
    "dismisses with a touch swipe down that starts on an SVG inside a top-edge scroll container":
      "A native descendant in a top-edge ScrollView bubbles into the Drawer and requests a swipe close. SVG hit testing and device responder delivery remain open.",
    "prevents touchmove at scroll top when swiping down on scrollable content":
      "The Android responder branch pauses the ScrollView while the Drawer claims the downward gesture and restores scrolling on release. DOM propagation cancellation and actual Android interception remain open.",
    "prevents touchmove at scroll bottom when swiping up on scrollable content":
      "The Android responder branch pauses the ScrollView during an upward edge drag and restores it on release. DOM default prevention and actual Android interception remain open.",
    "allows touchmove when scrolling down from scroll top":
      "Reversing from the top restores Android ScrollView ownership without canceling the consumer move. Actual Android scroll delivery remains open.",
    "does not start an opposite-direction swipe from scroll bottom for down drawers with snap points":
      "The vertical native scroller keeps a reverse drag at the far edge without starting a swipe or changing the snap point. Device scroll arbitration remains open.",
    "does not start an opposite-direction swipe from scroll right edge for right drawers":
      "The horizontal native scroller keeps a reverse drag at the far edge without starting a swipe or requesting a close. Device scroll arbitration remains open.",
  };
  const layoutTeardownResiduals = {
    "clears the backdrop data-swiping attribute when the drawer unmounts mid-swipe":
      "The native backdrop publishes swiping during a real renderer gesture, and its store clears when the complete Drawer unmounts. A detached DOM element's retained attributes are outside the native host.",
    "clears nested progress before descendant layout effects when the child closes":
      "A nested responder swipe updates the parent's public opacity and swipe state, and the renderer store clears before descendant passive cleanup. The Fabric iPhone confirmed positive nested progress and reset after release and child dismissal. Browser imperative style delivery remains open.",
    "clears provider and backdrop swipe state during layout teardown":
      "The provider store clears before passive cleanup of a swiping viewport and the retained native backdrop loses swipe state and height. Browser detached style handling and physical responder teardown remain open.",
  };
  const viewportResponderResiduals = {
    "starts touch swipes from interactive elements":
      "A drag starting on a Pressable claims the native responder after slop and does not activate the button. Native touch ownership on hardware and the browser's immediate touchstart state remain open.",
    "does not prevent native touch scrolling in portaled descendants":
      "A ScrollView in a separately portaled Popover receives its touch movement without starting a Drawer swipe. Device scroll movement and DOM portal event propagation remain open.",
    "allows touch gestures on a portaled combobox popup without starting drawer swipe": null,
  };
  const releasedFlickTitle =
    "opens on a quick flick whose only move is already released (buttons: 0)";
  const measuredSwipeTitle = "uses a size-based swipe threshold by default";
  const unmeasuredHeightTitle =
    "omits frontmost height when an opening drawer has no measured height";
  const detachedMoveTitle =
    "expands a collapsed sheet when the first move from a %s leaves the popup";
  const nestedPresenceTitle = "reports nested presence and frontmost height before passive effects";
  const keyboardResiduals = {
    "refocuses an already-focused keyboard input when the keyboard viewport is closed":
      "The native iOS event branch preserves focused ownership across hide and retap. A new keyboard frame moves the field once to eight points above the keyboard. Browser-only: touchend.defaultPrevented and the HTMLElement blur and focus spies, including preventScroll.",
    "preserves native taps that lift over a neighboring interactive element":
      "UIKit delivers release to the starting TextInput even though hit testing at the lift point finds the neighboring item. The starting editor takes stock UIKit focus in the Drawer and the plain control. The item only activates on a fresh tap. Browser-only: touchend.defaultPrevented and the HTMLElement.focus spy, and synthetic click events.",
    "does not focus a lift-point target outside the drawer":
      "Delivered touch-up remains on the inside TextInput after crossing the supplied native host boundary and requests no focus on either input. Independent native focus reveals a covered inside field but leaves an outside field to its own host. Actual OS hit testing and the browser's elementFromPoint lookup remain open.",
    "preserves native taps on a disabled labelled control":
      "The Android branch delivers the native label's touch end without requesting focus, edit, keyboard or scroll for its noneditable accessibility-linked field. Browser-only: touchend.defaultPrevented, the HTMLElement.focus spy and HTML label click events.",
    "focuses a keyboard input with data-base-ui-swipe-ignore without starting drawer swipe":
      "A marked native Drawer.Content yields the field's drag and preserves the tap. After the delivered TextInput focus, an already visible field stays visible without scrolling or entering swipe state. Browser-only: data-swiping, touchend.defaultPrevented and focus({preventScroll: true}).",
    "preserves a focus change from a label click handler":
      "A native Pressable label requests focus on its alternate field exactly once. Native alignment follows that field after delivered focus and never redirects to the original field. Browser-only: HTML label association and the HTMLElement.focus spy count.",
    "focuses an unfocused keyboard input on touchend without page scroll":
      "The supplied native release permits delivered focus, preserves scale and opacity, and does not reposition a visible field. The Android trace observed touch-end and focus at the same callback timestamp. Browser-only: data-swiping, touchend.defaultPrevented, focus({preventScroll}), the synthetic click coordinates and detail, and inline opacity, transform and transition.",
    "preserves native taps on disabled inputs":
      "UIKit routes the touch over the disabled single-line editor to its enclosing surface. It leaves first responder and the keyboard unchanged, while the editable control receives focus and opens the keyboard at the same point. Browser-only: touchend.defaultPrevented and the HTMLElement.focus spy, and synthetic click events.",
    "preserves native taps on disabled textareas":
      "The noneditable stock UIKit text view becomes first responder without an RN focus callback, keyboard, activation or Drawer alignment. The editable control opens the keyboard at the same point. Browser-only: touchend.defaultPrevented and the HTMLElement.focus spy, and synthetic click events.",
    "does not focus a keyboard input on touchend without touchstart":
      "An isolated native touch-end handler preserves default routing and issues no field focus or alignment. Browser-only: touchend.defaultPrevented and the HTMLElement.focus spy.",
    "does not focus a keyboard input after touchcancel":
      "A delivered native contact cancel followed by release does not focus or align the field. The Android trace also recorded a canceled drag without any focus. Browser-only: touchend.defaultPrevented and the HTMLElement.focus spy.",
    "preserves native taps on an already-focused keyboard input on Android when no keyboard is detected":
      "The Android renderer branch with no IME metrics keeps the same focused input across a native tap without requesting blur, refocus, or alignment. Browser-only: touchend.defaultPrevented and the HTMLElement blur and focus spies.",
    "refocuses a tapped input after focus moves from another input while the keyboard is closed":
      "A supplied native focus transfer keeps the second field focused while the keyboard is closed, then reveals it once a real-shaped keyboard frame is delivered. Browser-only: touchend.defaultPrevented and the order and preventScroll option of the HTMLElement.focus spy.",
    "does not steal a tap that lands on an interactive element near a keyboard input":
      "A neighboring native Pressable accepts the first press without focusing the field, scrolling it, or opening the keyboard. Browser-only: touchend.defaultPrevented and the HTMLElement.focus spy.",
    "preserves native taps on an already-focused keyboard input":
      "A real second touch on the same UIKit editor keeps focus and its frame without another focus or blur event. Android also records a retap with one total focus transition. Browser-only: touchend.defaultPrevented and the HTMLElement.focus spy.",
    "does not focus a keyboard input when the touch moves past the tap threshold":
      "A native drag touch is allowed without any focus command and a new delivered tap focus still aligns. On Android a 26-point native pan canceled the touch and scrolled without focusing, and the following tap acquired focus at release. Browser-only: touchend.defaultPrevented and the HTMLElement.focus spy for the web's 5 pixel movement threshold.",
    "compensates for keyboard overlap without adding extra spacing and centers the focused input":
      "UIKit covers 194 points of the nested host. With 20 points of caller padding, the provider adds exactly 194 points and the field lands eight points above the keyboard. The provider-disabled control remains covered. Browser-only: inline CSS strings for paddingBottom, scrollPaddingBottom and overflowAnchor, and the field centre computed from DOM rects.",
    "centers a field focused without a tap inside the scrollable body":
      "A physical Next key on both UIKit and Gboard transfers focus to a covered field without touching it. A native command reveals it in the measured ScrollView. Browser-only: the field centre equalling the visible centre, computed from DOM rects.",
    "captures an initially focused input without attempting an unnecessary page restore":
      "The provider reads the existing native keyboard frame and focused autoFocus host during mount, adds the measured slack, and sends no unnecessary scroll command. Browser-only: the --drawer-keyboard-inset CSS custom property.",
    "ignores a directly captured touch target while a closed drawer remains mounted":
      "The closed, retained viewport disables hit testing, drops the previous slack and issues no focus or alignment request when a retained field receives supplied touch samples. An installed tap on the retained field's former position also leaves it unfocused (device/drawer-contacts/keyboard-focus.json), but no broken archive tried made that tap focus it, so the observation does not discriminate. Browser-only: the data-closed attribute and a touch dispatched directly at a captured DOM target.",
    "activates an item on the first tap while the keyboard is open":
      "UIKit hits the same item at touch down and lift with the keyboard open. Both the direct and scrolled items activate once before the consumer blurs the editor. The scroller releases its slack after blur. Browser-only: the --drawer-keyboard-inset CSS custom property.",
    "clears keyboard state when a tapped input redirects focus away":
      "A delivered TextInput focus invokes the consumer's native focus transfer and the prior slack clears with the IME still reported open. Browser-only: the --drawer-keyboard-inset CSS custom property.",
    "clears keyboard state when a tapped input blurs itself":
      "A real tap with the software keyboard visible makes the stock UIKit editor first responder, then the caller requests blur from its focus callback. UIKit ends editing and Drawer preserves the caller padding without stale scroll slack. Browser-only: the --drawer-keyboard-inset CSS custom property and inline CSS strings for paddingBottom, scrollPaddingBottom and overflowAnchor.",
    "realigns a tapped field in the scrollable body when the keyboard is already open for a field outside it":
      "After focus moves from the footer to the body, native alignment reveals the field in the measured squeezed area. A later layout pass remeasures the expanded body and keeps the field visible without an IME frame change. Browser-only: scrollTop 430 and the textarea centre computed from DOM rects.",
    "defers the alignment scroll until the destination stops moving":
      "Native measurements change for several frames, then one visibility alignment command targets the settled geometry. Browser-only: scrollTop 280 and DOM scrollTo calls computed from mocked DOMRects.",
    "eventually aligns when geometry never settles":
      "The native ScrollView receives one alignment command after bounded measurement of continuously changing geometry. The only original assertion is one scroll call after 65 frames of mocked geometry that never settles. It reads no browser-only artifact. No installed run has produced geometry that never settles.",
    "does not blur and re-focus for focus changes while the keyboard is closed":
      "A direct native focus transfer makes one focus call on the destination and no blur or alignment request. Physical focus delivery remains open.",
    "alignment on Android › does not treat a rotation as the keyboard on Android":
      "Layout shrinks and widens in the Android event branch with no keyboard notification, and the focused field produces no alignment or spacer. The only original assertion is that no scroll call follows a width and height change with a focused field. It reads no browser-only artifact. No installed rotation has been run.",
    "adds keyboard scroll slack to a potential scroll ancestor for textareas":
      "In UIKit the short editor lives in a nested ScrollView whose 420-point content initially fits. Only that ancestor gains the 194-point tail and scrolls; its parent and sibling stay put. Browser-only: inline CSS paddingBottom on the scroller and the textarea.",
    "adds keyboard scroll slack to the scroll container, not an overflowing textarea":
      "UIKit measures 690 points of text inside a fixed 64-point editor. Its nested ScrollView reveals the editor, and a later swipe scrolls the text internally while every ScrollView and the editor bounds stay fixed. Browser-only: inline CSS paddingBottom on the scroller and the textarea.",
    "releases keyboard inset and scroll slack after focus leaves the field (pointerdown: %s)":
      "Both focus-transfer rows preserve slack and offset in the triggering event, then clear slack while the keyboard remains visible. Browser-only: the inline CSS paddingBottom string and the --drawer-keyboard-inset CSS custom property.",
    "does not restart a progressing or settled reduced-motion alignment scroll":
      "Native sends a nonanimated command and does not repeat it with progressing or settled measured offsets. Browser-only: one DOM scrollTo({top: 270, behavior: 'auto'}) call and scrollTop 270 from mocked DOMRects.",
    "re-issues the alignment scroll when a delayed realign pass finds it stalled":
      "Direct focus transfer reissues a nonanimated command when the measured scroller has not moved. Browser-only: repeated DOM scrollTo calls computed from mocked DOMRects.",
    "restores slack from a removed scroll container before adjusting a new one":
      "The old native scroller and its slack unmount before the new owner receives slack. Browser-only: inline paddingBottom and overflowAnchor strings.",
    [androidRetryTitle]:
      "The Android keyboard-event branch reissues one nonanimated command for a stationary scroller within four frames. Browser-only: the count and tops of DOM scrollTo calls computed from mocked DOMRects.",
  };
  const triggerFocusTitle = "leaves focus on the trigger when initial focus is disabled";
  const nestPopupResiduals = {
    "keeps a fixed height applied while a nested drawer closes":
      "At the first commit without the child, the native parent publishes its independent measured height and keeps the corresponding snap translation while the exit is retained. The browser inline height animation and OS layout delivery remain open.",
    "restores a fixed height before nested state when reopening a nested drawer":
      "The first native commit with a reopened child already uses the parent's measured snap translation. Browser inline style ordering and actual native layout remain open.",
    "keeps the last measured popup height while nested content stretches it":
      "Native checks the parent snap translation at layout, while its nested drawer stretches it, and after an independent resize. Actual Yoga layout delivery remains a device check.",
    "includes border size in frontmost height CSS variable for nested drawers":
      "The public native backdrop receives the border-inclusive measured child height. Actual Yoga layout and the browser's separate offsetHeight and scrollHeight are outside this renderer.",
    "clears parent nested drawer state when a nested drawer starts closing before unmount":
      "Native asserts the ending state, clears parent ownership and completes the caller-owned exit. The pinned CSS animation timing is browser-specific.",
    [triggerFocusTitle]: null,
  };
  const gestureTargetResiduals = {
    "allows clicks on non-interactive elements without data-base-ui-swipe-ignore": null,
    "does not start touch swipes from elements with data-base-ui-swipe-ignore": null,
    'data-base-ui-swipe-ignore axis values › ignores %s touch swipes from elements with the drawer axis value "%s"':
      "Both axis rows deliver native movement to the marked Content with no drawer transform or close, and the installed replay in device/drawer-contacts holds the drawer still under a drawer-axis marker on a plain View. The DOM touchmove cancellation flag remains browser-specific.",
    'data-base-ui-swipe-ignore axis values › hands cross-axis drags in %s drawers to elements with the value "%s"':
      "Both rows deliver the ambiguous and decisive cross-axis samples to Content. The drawer stays at its resting transform and issues no close. The DOM's two movement CSS variables and cancelability and physical ownership remain open.",
    "data-base-ui-swipe-ignore axis values › does not swipe or settle snap points while a %s cross-axis target handles the drag":
      "Both marked Content and a horizontal native ScrollView receive the two touch moves while the popup stays at the original snap. No snap or close is requested. Native scroll displacement is separately observed on Android for cross-axis ownership, while browser cancellation and the marked-target device case remain open.",
    'data-base-ui-swipe-ignore axis values › still swipes %s drawers from elements with the cross-axis value "%s"':
      "Both rows remain idle at the first sub-slop sample, move 40 and 100 points on the drawer axis, then request one swipe close, and the installed replay swipes from a plain View carrying the cross-axis value. The DOM touchmove cancellation flag remains browser-specific.",
    "data-base-ui-swipe-ignore axis values › keeps an ancestor that ignores all directions in effect over a nested axis value":
      "A marked outer native Content vetoes the child Content's cross-axis opt-out and leaves the drawer resting through release. The installed replay in device/drawer-contacts holds the drawer still under nested plain Views. The DOM touchmove cancellation flag remains browser-specific.",
    "still allows touch swipes from elements with legacy data-swipe-ignore": null,
    "treats pen interactions on Drawer.Content as non-touch swipes":
      "The renderer delivers a pen pointer-down and the original 10-point touch move to the same stock button. The move stays unprevented and the Drawer stays at rest. A fresh finger contact can drag. Physical stylus delivery, OS hit testing and browser event synthesis remain open.",
    "does not start non-touch swipes from Drawer.Content": null,
    "does not start a mouse drag swipe from an SVG inside scrollable content":
      "Native mouse pointerdown and pointermove reach a View inside a native ScrollView with no drawer motion or close. Browser SVG hit testing and physical mouse delivery remain open.",
    "ignores compatibility touch pointer gestures with real displacement":
      "All five supplied native compatibility pointer samples reach the target without starting a Drawer responder, moving the popup, or requesting dismissal. Browser compatibility synthesis and simultaneous physical native event delivery remain open.",
    "does not block touchmove on slider thumb range inputs":
      "A real packed Slider thumb receives the 20-point native cross-axis movement and the control commits 50 to 70 without a Drawer swipe or close. Browser range input default prevention and OS simultaneous native responder delivery remain open.",
    "does not start swiping when adjusting input selection handles":
      "A focused native single-line TextInput with an expanded selection receives movement while the drawer stays at rest. A collapsed selection permits the same drawer-axis contact to move the popup. The iPhone receipt separately records actual native handle movement. Browser point lookup and touchmove default prevention remain open.",
    "does not start swiping when adjusting textarea selection handles":
      "A focused native multiline TextInput with an expanded selection receives movement while the drawer stays at rest. A collapsed selection allows the same drawer-axis drag. The iPhone receipt exercises the same visible handle on the baseline and the repaired public package. Browser textarea hit testing and touchmove default prevention remain open.",
  };
  const viewportEntryResiduals = {
    "does not jump when touch starts outside the popup and then enters it":
      "Native responder negotiation starts at the measured popup entry with zero translation. Only subsequent in-drawer movement drives the popup. Browser document hit testing and contacts delivered to a different native host remain separate.",
    "dismisses when touch starts outside the popup, then continues swiping down inside it":
      "A contact delivered directly to the native Viewport crosses the measured popup bounds before its in-drawer flick requests one swipe dismissal. The iPhone replay independently verifies a measured crossing and the same dismissal reason. Browser document hit testing and default box-none Viewport background pass-through are distinct routes.",
  };
  const swipeInterruptionResiduals = {
    "keeps the drawer open when the release click follows a mid-gesture disable":
      "A controlled native open and disable interrupts the live responder, then its supplied release and initial-tree click leave the drawer open until a fresh native backdrop press. Browser eager open and body-retargeted click synthesis and physical input delivery remain open.",
    "re-enables outside press dismissal after opening by swipe": null,
    "does not dismiss from the $pointerType/$input click synthesized by the swipe-open release":
      null,
    "re-enables outside press dismissal after an interrupted swipe-open gesture":
      "Native responder termination clears the interrupted drag without an open request. A fresh native swipe opens the drawer and a separate native backdrop tap then closes it. The browser opens before interruption and uses mouse button state to interrupt.",
    "keeps the swipe-area movement on the popup when re-grabbed during close":
      "A retained native popup remains in its closing state as a fresh swipe claims the area, then the measured release opens that same popup and clears its ending state. Browser movement at the eager-open commit, CSS exit animation and physical native paint timing remain open.",
  };
  const swipePreviewResiduals = {
    "synchronizes overshoot styles across the popup, backdrop, and provider indent":
      "The native opening preview uses the square-root overshoot, shares measured height and progress across the backdrop and Indent, and clears visual state when movement returns to the origin or the release commits. CSS transition suppression and custom property serialization are browser-specific. The continuous return-to-origin route is exercised in the native renderer.",
    "opens from the rendered transform distance in either horizontal direction":
      "Each horizontal direction uses a native 60-point translation on a 100-point popup. The 40-point contact measures the opposite 20-point preview before release and requests one swipe open. Browser CSS matrix parsing and eager opening during mouse movement remain separate.",
  };
  const swipeOutsideActivationResiduals = {
    "allows a later click-only activation to dismiss after a swipe":
      "The packed native SwipeArea opens on responder release with no click, and renderer focus stays on the outside button. Enter is supplied to that focused host, then a separate delivered native click without pointer metadata dismisses the drawer with the original payload. Physical Enter-to-click delivery and browser keyboard activation remain open.",
    "allows a later pointerless virtual click to dismiss when the release has no click":
      "After a native touch swipe opens and its release delivers no click, a separate pointerless native click traverses PortalHost and dismisses with the original payload. The browser's virtual MouseEvent classification and physical pointerless accessibility activation remain open.",
  };
  const textSelectionCases = readDrawerCases();
  dedicatedCases[viewport] = {
    ...dedicatedCases[viewport],
    "drawer-text-selection.native.test.tsx": textSelectionCases.map(({ title }) => title),
    "drawer-scroll-gestures.native.test.tsx": [
      ...scrollTitles,
      ...Object.keys(scrollOwnershipResiduals),
    ].map((title) => `<Drawer.Viewport /> › ${title}`),
    "drawer-layout-teardown.native.test.tsx": Object.keys(layoutTeardownResiduals).map(
      (title) => `<Drawer.Viewport /> › ${title}`,
    ),
    "drawer-responder.native.test.tsx": Object.keys(viewportResponderResiduals).map(
      (title) => `<Drawer.Viewport /> › ${title}`,
    ),
    "drawer-gesture-targets.native.test.tsx": Object.keys(gestureTargetResiduals).map(
      (title) => `<Drawer.Viewport /> › ${title}`,
    ),
    "drawer-viewport-entry.native.test.tsx": Object.keys(viewportEntryResiduals).map(
      (title) => `<Drawer.Viewport /> › ${title}`,
    ),
    "drawer-snap-ownership.native.test.tsx": [`<Drawer.Viewport /> › ${detachedMoveTitle}`],
    "drawer-nested-ownership.native.test.tsx": [...nestedViewportTitles, reopenTitle].map(
      (title) => `<Drawer.Viewport /> › ${title}`,
    ),
  };
  dedicatedCases[popup] = {
    ...dedicatedCases[popup],
    "drawer-layout-teardown.native.test.tsx": [`<Drawer.Popup /> › ${nestedPresenceTitle}`],
    "drawer-nested-ownership.native.test.tsx": Object.keys(nestPopupResiduals).map(
      (title) => `<Drawer.Popup /> › ${title}`,
    ),
  };
  dedicatedCases[swipeArea]["drawer-responder.native.test.tsx"].push(
    `<Drawer.SwipeArea /> › ${releasedFlickTitle}`,
  );
  dedicatedCases[swipeArea]["drawer-swipe-size.native.test.tsx"] = [
    `<Drawer.SwipeArea /> › ${measuredSwipeTitle}`,
    `<Drawer.SwipeArea /> › ${unmeasuredHeightTitle}`,
  ];
  dedicatedCases[swipeArea]["drawer-swipe-interruption.native.test.tsx"] = Object.keys(
    swipeInterruptionResiduals,
  ).map((title) => `<Drawer.SwipeArea /> › ${title}`);
  dedicatedCases[swipeArea]["drawer-swipe-preview.native.test.tsx"] = Object.keys(
    swipePreviewResiduals,
  ).map((title) => `<Drawer.SwipeArea /> › ${title}`);
  dedicatedCases[swipeArea]["drawer-swipe-outside-activation.native.test.tsx"] = Object.keys(
    swipeOutsideActivationResiduals,
  ).map((title) => `<Drawer.SwipeArea /> › ${title}`);
  const keyboardFixture = "drawer-keyboard.native.test.tsx";
  dedicatedCases[keyboardProvider] = {
    ...dedicatedCases[keyboardProvider],
    [keyboardFixture]: [
      ...dedicatedCases[keyboardProvider][keyboardFixture],
      ...Object.keys(keyboardResiduals).map(
        (title) => `<Drawer.VirtualKeyboardProvider /> › ${title}`,
      ),
      ...alignmentTables.map(({ line, nativeTitle }) => ({
        line,
        title: alignmentTableTitle,
        nativeTitle,
      })),
      ...keyboardWindowCases.map(({ line, title, nativeTitle }) => ({ line, title, nativeTitle })),
    ],
  };
  nativeContracts["drawer-scroll-gestures.native.test.tsx"] = {
    "keeps an unattributed snap gesture with a cross-axis native ScrollView": 1,
    "honors ScrollView ownership on a release without an earlier move ($name)": 3,
    "does not let a decisive drawer release overtake a committed cross-axis scroll": 1,
    "<Drawer.Viewport /> › preserves the first scroll at an initial non-edge content offset": 1,
  };
  nativeContracts["drawer-gesture-targets.native.test.tsx"] = {
    "<Drawer.Viewport /> › does not capture an outside contact without measured popup bounds": 1,
    "<Drawer.Viewport /> › leaves an Android ScrollView available when its wrapping Content ignores drawer swipes": 1,
    "<Drawer.Viewport /> › does not reclaim a cross-axis marker after a decisive competing move": 1,
    "<Drawer.Viewport /> › withdraws a mouse or pen contact whose touch start preceded the pointer down": 1,
    "<Drawer.Viewport /> › honors a swipe ignore marker of $marker on a plain ancestor View": 4,
  };
  nativeContracts["drawer-viewport-entry.native.test.tsx"] = {
    "<Drawer.Viewport /> › dismisses after the measured iPhone crossing with a slow continuation": 1,
    "<Drawer.Viewport /> › keeps outside taps and incomplete or reversed crossing contacts out of dismissal": 1,
    "<Drawer.Viewport /> › leaves an outside control's drag and a neighboring ScrollView with their origin": 1,
    "<Drawer.Viewport /> › keeps viewport capture local to its own drawer": 1,
    "<Drawer.Viewport /> › keeps an expanded native selection and cancels a neighboring contact independently": 1,
    "<Drawer.Viewport /> › does not arm a prevented outside contact": 1,
  };
  nativeContracts[keyboardFixture] = {
    ...nativeContracts[keyboardFixture],
    [`${nativeWindowSuite}ignores a visible Android IME report with no docked occlusion`]: 1,
    [`${nativeWindowSuite}ignores a nonpositive Android IME frame already present at provider mount`]: 1,
    "<Drawer.VirtualKeyboardProvider /> › keeps a provisional iOS keyboard frame from scrolling the focused field": 1,
    "<Drawer.VirtualKeyboardProvider /> › reveals a newly focused field when the active native scroll drag ends": 1,
    "<Drawer.VirtualKeyboardProvider /> › recalculates host overlap after successive layouts while the keyboard stays open": 1,
    "<Drawer.VirtualKeyboardProvider /> › reveals a still-focused field when the keyboard reopens after manual scrolling": 1,
    "<Drawer.VirtualKeyboardProvider /> › defers alignment while a reopened keyboard overlaps an active native scroll drag": 1,
  };
  nativeContracts["drawer-snap-ownership.native.test.tsx"] = {
    "<Drawer.Viewport /> › discards a rejected swipe close when a controlled drawer reopens before recovery": 1,
  };
  nativeContracts["drawer-swipe-size.native.test.tsx"] = {
    "<Drawer.SwipeArea /> › uses measured width for a slow %s drawer opening": 2,
    "<Drawer.SwipeArea /> › uses the resized popup width through a canceled close and retained reopen": 1,
    "<Drawer.SwipeArea /> › measures an unretained vertical popup during the drag before deciding to open": 1,
    "<Drawer.SwipeArea /> › opens short of half the popup when the release is still moving": 1,
  };
  nativeContracts["drawer-swipe-preview.native.test.tsx"] = {
    "<Drawer.SwipeArea /> › clears the opening preview after a short release and after a canceled open request": 1,
  };
  nativeContracts["drawer-swipe-outside-activation.native.test.tsx"] = {
    "<Drawer.SwipeArea /> › ignores a canceled swipe release and an outside release from a previous open cycle": 1,
    "<Drawer.SwipeArea /> › ignores the trailing events of a canceled outside contact before a new activation": 1,
    "<Drawer.SwipeArea /> › retains outside mouse dismissal on pointer down after opening by swipe": 1,
    "an open modal Drawer viewport lets outside touches reach the backdrop": 1,
  };
  nativeContracts["drawer-nested-ownership.native.test.tsx"] = {
    ...nativeContracts["drawer-nested-ownership.native.test.tsx"],
    "<Drawer.Viewport /> › keeps the parent still until a measured child swipe dismisses the child": 1,
  };

  behaviorResiduals.push(
    ...textSelectionCases.map(({ file, line, title, remaining }) => ({
      file,
      line,
      title,
      remaining: remaining.join(" "),
    })),
    ...keyboardWindowCases.map(({ line, title, remaining }) => ({
      file: `src/${keyboardProvider}`,
      title,
      line,
      remaining,
    })),
    ...alignmentTables.map(({ line, remaining }) => ({
      file: `src/${keyboardProvider}`,
      title: alignmentTableTitle,
      line,
      remaining,
    })),
    ...Object.entries(viewportInteractionResiduals).map(([title, remaining]) => ({
      file: `src/${viewport}`,
      title: `<Drawer.Viewport /> › ${title}`,
      remaining,
    })),
    ...Object.entries(nestPopupResiduals).map(([title, remaining]) => ({
      file: `src/${popup}`,
      title: `<Drawer.Popup /> › ${title}`,
      remaining,
    })),
    {
      file: `src/${popup}`,
      title: `<Drawer.Popup /> › ${nestedPresenceTitle}`,
      remaining:
        "A retained child with delivered native layout publishes presence and a 100-point frontmost height before passive effects. The native parent shows one open child. Actual Yoga event delivery and browser CSS variables remain open.",
    },
    ...Object.entries(keyboardResiduals).map(([title, remaining]) => ({
      file: `src/${keyboardProvider}`,
      title: `<Drawer.VirtualKeyboardProvider /> › ${title}`,
      remaining,
    })),
    ...Object.entries({
      ...scrollOwnershipResiduals,
      ...layoutTeardownResiduals,
      ...viewportResponderResiduals,
      ...gestureTargetResiduals,
      ...viewportEntryResiduals,
    }).map(([title, remaining]) => ({
      file: `src/${viewport}`,
      title: `<Drawer.Viewport /> › ${title}`,
      remaining,
    })),
    ...Object.entries({
      ...swipeInterruptionResiduals,
      ...swipePreviewResiduals,
      ...swipeOutsideActivationResiduals,
    }).map(([title, remaining]) => ({
      file: `src/${swipeArea}`,
      title: `<Drawer.SwipeArea /> › ${title}`,
      remaining,
    })),
    {
      file: `src/${swipeArea}`,
      title: `<Drawer.SwipeArea /> › ${unmeasuredHeightTitle}`,
      remaining:
        "The active native opening contact and committed popup publish no frontmost height before height layout. A measured dismissal then supplies the actual 100-point height to both native surfaces. Browser opening-drag CSS and physical layout delivery remain open.",
    },
    {
      file: `src/${viewport}`,
      title: `<Drawer.Viewport /> › ${detachedMoveTitle}`,
      remaining:
        "All three original rows verify a drag stays with a native origin beyond its popup, requests expansion once and preserves the controlled point until accepted. SVG re-hit-testing, the DOM axis marker and physical contact delivery remain open.",
    },
    {
      file: `src/${viewport}`,
      title: `<Drawer.Viewport /> › ${reopenTitle}`,
      remaining:
        "A native responder swipe followed by controlled reopen clears dismiss state and translation on the same retained host before its first open layout effect. Browser imperative CSS mutation and device responder delivery remain open.",
    },
    {
      file: `src/${provider}`,
      title: "<Drawer.Provider /> › synchronizes and restores visual state on Drawer.Indent",
      remaining:
        "Native checks all mounted visual states and the host's removal. Inspecting inline style on the detached host is specific to the DOM.",
    },
  );
  registerInstalledContacts(behaviorCases, behaviorResiduals, dedicatedCases);
}

module.exports = { registerDrawerCoverage };
