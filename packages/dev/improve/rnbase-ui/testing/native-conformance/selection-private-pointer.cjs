const portalPath = "utils/popups/portal/FloatingPortal.test.tsx";
const containerSuite = "$name container resolution › ";
const attachedTitle =
  "mounts directly inside a ref attached later in the commit (ancestor=$ancestor, strict=$strict)";
const queuedTitle =
  "cancels a queued container check when the container prop changes (clear=$clear)";
const portalCheckpointTitle =
  containerSuite +
  "keeps content connected when an indicator exit removes the container in the same checkpoint";
const portalCheckpointSuite = "private-floating-portal-checkpoint.native.test.tsx";
const portalNames = ["FloatingPortal", "FloatingPortalLite"];
const checkpointTitle = (name, target, fallback) =>
  `${name} indicator exit checkpoint › resolves a ${target} explicit ref with deliberate fallback=${fallback}`;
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
const clickPath = "utils/popups/interactions/useClick.test.tsx";
const clickTitles = [
  "useClick › opens and closes on repeated clicks",
  "useClick › keeps open on repeated clicks when toggle is false",
  "useClick › ignores mouse input when ignoreMouse is true",
  "useClick › delays touch opening when touchOpenDelay is set",
  "useClick › does not delay touch closing",
  "useClick › uses the configured reason",
  "useClick › stickIfOpen true keeps a hover-opened popup open on first click",
  "useClick › stickIfOpen false closes a hover-opened popup on first click",
];
const clickPhaseResiduals = [
  [
    122,
    "useClick › opens from the mousedown event path",
    "A primary Fabric mouse pointer-down opens before pointer-up and the trailing click. The separate browser mousedown and its animation-frame focus timing, and physical device delivery, remain outside this replay.",
  ],
  [
    132,
    "useClick › closes from the mousedown event path",
    "A primary Fabric mouse pointer-down closes before pointer-up, the matching Pressability release, and the trailing click. Browser mousedown and frame timing, and physical device delivery, remain outside this replay.",
  ],
  [
    142,
    "useClick › ignores the click event after mousedown when event is mousedown-only",
    "A primary Fabric mouse pointer-down opens and a matching or standalone mouse pointer click cannot toggle it. The browser's separate mousedown and MouseEvent compatibility clicks, and physical device delivery, remain outside this replay.",
  ],
  [
    184,
    "useClick › delays touch opening from the deferred mousedown event path",
    "A completed native Pressability touch waits 100 ms, a canceled touch makes no request, touch closing is immediate, and primary mouse down opens immediately with the same delay configured. The browser queues a mousedown callback before starting its timer. The browser frame and physical device delivery remain outside this replay.",
  ],
];
const clickPhaseTitles = clickPhaseResiduals.map(([, title]) => title);
const clickPhaseSuite = "private-click-phases.native.test.tsx";
const nativeContracts = {
  [portalCheckpointSuite]: Object.fromEntries(
    portalNames.flatMap((name) => [
      [checkpointTitle(name, "pending", false), 1],
      [checkpointTitle(name, "pending", true), 1],
      [checkpointTitle(name, "mounted", false), 1],
      [checkpointTitle(name, "mounted", true), 1],
      [checkpointTitle(name, "retiring", false), 1],
      [checkpointTitle(name, "retained", false), 1],
      [checkpointTitle(name, "late", false), 1],
      ...[false, true].map((strict) => [
        `${name} indicator exit checkpoint › waits, replaces, and falls back only when requested inside nested hosts (strict=${strict})`,
        1,
      ]),
    ]),
  ),
  [clickPhaseSuite]: {
    "retains legacy responder and keyboard activation while ignoring secondary mouse down": 1,
    "keeps the Select, Menu and Combobox trigger opening contacts owned by their public components": 1,
    "uses the down phase of a real mouse contact on a public Menu.SubmenuTrigger": 1,
    "uses mouse down on the mounted Combobox.Input and preserves Pressability touch": 1,
    "honors a canceled Combobox.Input request when its responder arrives before mouse down": 1,
  },
};

const clientPointPath = "utils/popups/interactions/useClientPoint.test.tsx";
const clientPointCleanupTitle =
  "clears virtual references on unmount without retaining a stale DOM reference";
const clientPointTitles = [
  "updates position from trigger props",
  "uses trigger element when dom reference is missing",
  "renders at mouse event coords",
  "cleans up window listener when closing or disabling",
  clientPointCleanupTitle,
  "axis x",
  "axis y",
  "keeps the reference size on the untracked axis when tracking $axis",
  "removes window listener when cursor lands on floating element",
  "reattaches window listener after cursor returns from floating element to reference",
  "restores the DOM reference when opened by a non-mouse event",
];

const hoverTriggerPath = "utils/popups/interactions/useHoverTriggerInteraction.test.tsx";
const hoverTriggerTitles = [
  "useHoverTriggerInteraction › does not treat child target as inactive when handlers are on a wrapper",
  "useHoverTriggerInteraction › does not treat a synthetic child target as inactive when the native path differs",
  "useHoverTriggerInteraction › reopens immediately for same trigger in delegated wrapper mode during close transition",
  "useHoverTriggerInteraction › hover semantics › opens on mouseenter",
  "useHoverTriggerInteraction › hover semantics › closes on mouseleave",
  "useHoverTriggerInteraction › hover semantics › closes when the pointer moves onto the floating element without safePolygon",
  "useHoverTriggerInteraction › hover semantics › prop: delay › symmetric number",
  "useHoverTriggerInteraction › hover semantics › prop: delay › open",
  "useHoverTriggerInteraction › hover semantics › prop: delay › close",
  "useHoverTriggerInteraction › hover semantics › prop: delay › open with close 0",
  "useHoverTriggerInteraction › hover semantics › prop: delay › restMs + nullish open delay should respect restMs",
  "useHoverTriggerInteraction › hover semantics › restMs",
  "useHoverTriggerInteraction › hover semantics › restMs does not reset timer for minor mouse movement",
  "useHoverTriggerInteraction › hover semantics › reports the hover reason",
];

const hoverPopupPath = "utils/popups/interactions/useHoverPopupInteraction.test.tsx";
const hoverPopupTitles = [
  "useHoverPopupInteraction › keeps the popup open when the pointer leaves it for the floating element of a $childState descendant",
  "useHoverPopupInteraction › uses the node it renders in for a popup without its own node, and $name on leave",
];
const hoverPopupExisting = [
  "useHoverPopupInteraction › closes after the close delay when the pointer leaves the floating element",
  "useHoverPopupInteraction › keeps the popup open when the floating element is entered before closeDelay elapses",
];

const dedicatedCases = {
  [clickPath]: {
    "private-pointer-click.native.test.tsx": clickTitles,
    [clickPhaseSuite]: clickPhaseTitles,
  },
  [clientPointPath]: {
    "private-client-point.native.test.tsx": clientPointTitles.map((title) =>
      title === clientPointCleanupTitle
        ? {
            title,
            line: 300,
            platformEvidence: {
              platform: "android-jvm-api-35",
              status: "passed",
              nativeFile: "private-client-point-ownership-window.native.test.tsx",
              receipt: "android-focus-scope/client-point-ownership-observations.json",
              scene: "reinstalled",
            },
          }
        : title,
    ),
  },
  [hoverTriggerPath]: { "private-hover-trigger.native.test.tsx": hoverTriggerTitles },
  [hoverPopupPath]: {
    "utility-hover-popup.native.test.tsx": hoverPopupExisting,
    "private-hover-popup-nesting.native.test.tsx": hoverPopupTitles,
  },
  [portalPath]: {
    "private-floating-portal.native.test.tsx": portalTitles,
    [portalCheckpointSuite]: [
      {
        title: portalCheckpointTitle,
        line: 448,
        nativeTitle: checkpointTitle("$name", "$target", "$fallback"),
        parameterTitles: () => portalNames.map((name) => checkpointTitle(name, "transient", false)),
      },
    ],
  },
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
    "Checks replacement and explicit null with real PortalHost handles and an enclosing fallback. The native clear row holds mounting even though the fallback is available. This exercises native layout and ref subscriptions. The queued DOM check remains browser-specific.",
  ],
].map(([title, remaining]) => ({ file: `src/${portalPath}`, title, remaining }));
behaviorResiduals.push(
  {
    file: `src/${portalPath}`,
    line: 448,
    title: portalCheckpointTitle,
    remaining:
      "The native replay keeps the explicit ref. A real PortalHost attaches in the first request and disconnects during the initial resolution. The Checkbox indicator disconnects and the content connects to the nearest PortalHost. An empty ref that never attaches continues waiting. The replay uses Fabric layout commits and Animated completion. CSS Animation.finished, ReactDOM.flushSync, document fallback and browser or OS paint are separate observations.",
  },
  ...clickPhaseResiduals.map(([line, title, remaining]) => ({
    file: `src/${clickPath}`,
    line,
    title,
    remaining,
  })),
);

const residualsByPath = {
  [clickPath]: [
    [
      "useClick › ignores mouse input when ignoreMouse is true",
      "Checks native mouse pointer-down plus a separate unlabeled press and confirms a touch press still opens. Physical mouse, pen and accessibility click payloads require device delivery.",
    ],
  ],
  [hoverTriggerPath]: [
    [
      "useHoverTriggerInteraction › does not treat a synthetic child target as inactive when the native path differs",
      "Delivers a native target tag that differs from the synthetic child and checks ownership remains with the registered active trigger. The browser composedPath is not part of the native event.",
    ],
    [
      "useHoverTriggerInteraction › reopens immediately for same trigger in delegated wrapper mode during close transition",
      "The native wrapper runs the registered trigger's reopenWhileEnding branch at the pinned 500 ms delay. Physical entry during the closing transition remains a device observation.",
    ],
    [
      "useHoverTriggerInteraction › hover semantics › closes on mouseleave",
      "Checks immediate leave through the native Tooltip trigger path. Generic native hover popups retain a separate transit grace period.",
    ],
    [
      "useHoverTriggerInteraction › hover semantics › closes when the pointer moves onto the floating element without safePolygon",
      "Checks native Tooltip leave toward the actual floating host with no safe polygon. Physical related-target delivery and hit testing require a device.",
    ],
    [
      "useHoverTriggerInteraction › hover semantics › reports the hover reason",
      "Checks both accepted reasons on the immediate native Tooltip entry and leave path. Generic native hover popups retain a separate transit grace period.",
    ],
    [
      "useHoverTriggerInteraction › hover semantics › restMs",
      "Replays the pinned 10 by 10 movement deltas through native page coordinates and checks the timer boundaries. Physical pointer-event sampling remains a device observation.",
    ],
    [
      "useHoverTriggerInteraction › hover semantics › restMs does not reset timer for minor mouse movement",
      "Replays the pinned one-point horizontal deltas in native coordinates and checks the timer boundary. Physical pointer-event sampling remains a device observation.",
    ],
  ],
  [hoverPopupPath]: [
    [
      "useHoverPopupInteraction › keeps the popup open when the pointer leaves it for the floating element of a $childState descendant",
      "Both variants use a real registered native descendant and a delivered related host. Platform delivery of relatedTarget for open and retained closed surfaces requires a device.",
    ],
  ],
  [clientPointPath]: [
    [
      "uses trigger element when dom reference is missing",
      "Checks the exact cursor coordinate and measured untracked native anchor axis via the registered host. React Native has no separate DOM reference slot.",
    ],
    [
      "renders at mouse event coords",
      "Stock Android mouse moves across separate native siblings update the sampled point inside the owning PortalHost while open. The same sibling keeps the last point while the positioner is absent on close. The original window/body dispatch, literal DOM coordinates and installed Fabric transport remain open.",
      169,
      "line-169",
    ],
    [
      "cleans up window listener when closing or disabling",
      "The matched Android window keeps the anchor stable across a close, follows again after reopen, restores the real anchor on disable, and leaves a later foreign virtual override intact through unmount. The original unregisters a DOM window listener.",
      242,
      ["line-169", "scope", "coexistence"],
    ],
    [
      "removes window listener when cursor lands on floating element",
      "A stock movement landing in the mounted native positioner pauses its anchor through the next sibling move. A competing popup on the same PortalHost continues following. Literal removal of the browser window listener remains open.",
      415,
      ["pause-and-resume", "coexistence"],
    ],
    [
      "reattaches window listener after cursor returns from floating element to reference",
      "After landing on the mounted positioner, a stock outside move keeps the last point. A return to the native reference resumes following, including the next same-host sibling move. Reattaching a browser window listener and installed transport remain open.",
      452,
      "pause-and-resume",
    ],
  ],
};
for (const [path, entries] of Object.entries(residualsByPath)) {
  behaviorResiduals.push(
    ...entries.map(([title, remaining, line, scenes]) => ({
      file: `src/${path}`,
      title,
      remaining,
      ...(line && {
        line,
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "private-client-point-siblings-window.native.test.tsx",
          receipt: "android-focus-scope/client-point-siblings.ndjson",
          scenes: Array.isArray(scenes) ? scenes : [scenes],
        },
      }),
    })),
  );
}

const alternateTitles = new Map([
  [
    hoverPopupTitles[0],
    ["open", "closed"].map((state) => hoverPopupTitles[0].replace("$childState", state)),
  ],
  [
    hoverPopupTitles[1],
    ["stays open", "closes"].map((name) => hoverPopupTitles[1].replace("$name", name)),
  ],
  ...clientPointTitles
    .filter((title) => title.includes("$axis"))
    .map((title) => [title, ["x", "y"].map((axis) => title.replace("$axis", axis))]),
]);

function portalTitleVariants(title) {
  const suites = portalNames;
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
  const path = file.replace(/^src\//, "");
  if (
    path === hoverTriggerPath &&
    title.endsWith("updates the handleClose options during render")
  ) {
    return {
      status: "browser-only",
      reason:
        "The original reads the render-time blockPointerEvents flag on the browser hover intent. The mounted native hook probe toggles the supplied option and keeps unrelated hit targets and clicks eligible. The public Menu replay verifies actual trigger handoff and the separate parent-menu suppression used during submenu travel. The browser intent field and document CSS restoration remain browser assertions. Installed Fabric delivery remains open.",
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        scope: "public-native-counterpart",
        nativeFile: "hover-trigger-block-window.native.test.tsx",
        scene: "probe",
        receipt: "android-focus-scope/hover-trigger-block-observations.json",
      },
    };
  }
  if (
    path === hoverTriggerPath &&
    title.endsWith("treats disabled child trigger as inactive in wrapper fallback mode")
  ) {
    return {
      status: "browser-only",
      reason:
        "The seeded-open browser test asserts one request and a retained tooltip after a bubbling mousemove using the data-trigger-disabled delegate fallback. Android hits the wrapper at the disabled sibling's coordinates. The Tooltip keeps the old owner until its genuine leave deadline and never requests the disabled sibling.",
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        scope: "public-native-counterpart",
        nativeFile: "hover-wrapper-ownership.native.test.tsx",
        scene: "disabled",
        receipt: "android-focus-scope/hover-wrapper-ownership-observations.json",
      },
    };
  }
  if (
    path !== portalPath &&
    Object.values(dedicatedCases[path] ?? {}).some((titles) => titles.includes(title))
  ) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: alternateTitles.get(title) ?? [title],
    };
  }
  if (file !== `src/${portalPath}`) return undefined;
  if (title === portalCheckpointTitle) return { coverageScope: "native-internal" };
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
  } else if (title.includes("fallback container when a ref stays empty")) {
    reason =
      "The DOM falls back to document.body or a containing portal when the explicit ref stays empty. The native contract waits for an explicit PortalHost ref and selects the nearest destination only when the container is omitted.";
  } else if (title.includes("tab order of non-modal portal content")) {
    reason =
      "These cases assert the DOM focus guard rewrites tabindex and data-tabindex from relatedTarget. Native portal focus capture delivers related-target events without rewriting host tab stop attributes.";
  }
  return reason ? { status: "browser-only", reason } : undefined;
}

module.exports = { behaviorResiduals, dedicatedCases, nativeContracts, privatePointerDisposition };
