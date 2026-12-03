const portalPath = "utils/popups/portal/FloatingPortal.test.tsx";
const containerSuite = "$name container resolution › ";
const attachedTitle =
  "mounts directly inside a ref attached later in the commit (ancestor=$ancestor, strict=$strict)";
const queuedTitle =
  "cancels a queued container check when the container prop changes (clear=$clear)";
const portalTitles = [
  ...[
    "allows custom containers",
    "allows refs as containers",
    "allows containers to be initially null",
    "reattaches the portal when the container changes",
    "forwards HTML props to the portal element",
    "FloatingPortalLite forwards HTML props to the portal element",
  ].map((title) => `FloatingPortal › ${title}`),
  ...[
    attachedTitle,
    "mounts inside an ancestor ref before the next paint",
    "mounts children once in a connected container when a later update replaces its ref",
    "mounts deeply nested portals inside their ancestor refs",
    "batches sibling portals without adding commits for each container ref",
    queuedTitle,
  ].map((title) => containerSuite + title),
];
const dedicatedCases = {
  [portalPath]: { "private-floating-portal.native.test.tsx": portalTitles },
};

const behaviorResiduals = [
  [
    "FloatingPortal › forwards HTML props to the portal element",
    "Checks native testID, nativeID, style and the presentation wrapper in the actual PortalHost. The HTML class list and data-base-ui-portal attribute belong to the browser host.",
  ],
  [
    containerSuite + "mounts inside an ancestor ref before the next paint",
    "Checks that the content is under the actual ancestor destination when React finishes the mount update. The renderer does not show the next OS frame or a browser paint checkpoint.",
  ],
  [
    containerSuite + queuedTitle,
    "Checks both replacement and detachment with real PortalHost handles. The native clear row uses an unresolved explicit ref to hold mounting, since undefined selects the nearest destination. This exercises native layout and ref subscriptions without the browser's queued DOM check.",
  ],
].map(([title, remaining]) => ({ file: `src/${portalPath}`, title, remaining }));

function portalTitleVariants(title) {
  const suites = ["FloatingPortal", "FloatingPortalLite"];
  if (title === containerSuite + attachedTitle) {
    return suites.flatMap((suite) =>
      [true, false].flatMap((ancestor) =>
        [false, true].map((strict) =>
          title
            .replace("$name", suite)
            .replace("$ancestor", String(ancestor))
            .replace("$strict", String(strict)),
        ),
      ),
    );
  }
  if (title === containerSuite + queuedTitle) {
    return suites.flatMap((suite) =>
      [false, true].map((clear) => title.replace("$name", suite).replace("$clear", String(clear))),
    );
  }
  return title.startsWith(containerSuite)
    ? suites.map((suite) => title.replace("$name", suite))
    : [title];
}

function privatePointerDisposition(file, title) {
  if (file !== `src/${portalPath}`) return undefined;
  if (portalTitles.includes(title)) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: portalTitleVariants(title),
    };
  }
  let reason;
  if (title.includes("aria-owns relationship")) {
    reason =
      "The DOM focus guard's aria-owns links to the rendered portal ID. The native PortalHost uses scoped focus and accessibility ownership and emits no aria-owns guard.";
  } else if (title.includes("view transition")) {
    reason =
      "The browser-guarded rows check document.startViewTransition readiness with React ViewTransition. React Native provides no equivalent document transition.";
  } else if (title.includes("indicator exit removes")) {
    reason =
      "The browser-guarded case synchronizes the Checkbox indicator's CSS Animation finished promise with ReactDOM.flushSync. Neither DOM checkpoint exists in React Native.";
  } else if (title.includes("fallback container when a ref stays empty")) {
    reason =
      "The DOM falls back to document.body or a containing portal when the explicit ref stays empty. The native contract waits for an explicit PortalHost ref and selects the nearest destination only when the container is omitted.";
  } else if (title.includes("tab order of non-modal portal content")) {
    reason =
      "These cases assert the DOM focus guard rewrites tabindex and data-tabindex from relatedTarget. Native portal focus capture delivers related-target events without rewriting host tab stop attributes.";
  }
  return reason ? { status: "browser-only", reason } : undefined;
}

module.exports = { behaviorResiduals, dedicatedCases, privatePointerDisposition };
