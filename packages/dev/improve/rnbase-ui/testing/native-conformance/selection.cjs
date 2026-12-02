const lanes = [
  require("#selection-collections"),
  require("#selection-collection-controls"),
  require("#selection-controls"),
  require("#selection-overlays"),
  require("#selection-utilities"),
  require("#selection-popup-utilities"),
];

function mergeCatalog(name, core) {
  const merged = { ...core };
  for (const lane of lanes) {
    for (const [file, selection] of Object.entries(lane[name] ?? {})) {
      if (Object.hasOwn(merged, file)) throw new Error(`Duplicate ${name} registration: ${file}`);
      merged[file] = selection;
    }
  }
  return merged;
}

const behaviorCases = mergeCatalog("behaviorCases", {
  "merge-props/mergeProps.test.ts": "all",
  "direction-provider/DirectionProvider.test.tsx": "all",
  "avatar/image/AvatarImage.test.tsx": {
    portable: true,
    suites: ["<Avatar.Image /> › prop: keepMounted"],
    lowerBrowserGuards: true,
    omitSetup: ["beforeEach", "afterEach", "restoreImage"],
    omitDeclarations: ["mockImageLoading", "installImageMock"],
    except: [
      "<Avatar.Image /> › prop: keepMounted › resets the status when the source changes to an unloaded one",
    ],
  },
  "unstable-use-media-query/index.test.tsx": [
    "useMediaQuery › subscribes to the provided matchMedia and updates on change",
  ],
  "separator/Separator.test.tsx": ["<Separator /> › renders a div with the `separator` role"],
  "progress/root/ProgressRoot.test.tsx": {
    except: [
      "<Progress.Root /> › server-side rendering › formats with en-US until hydrated, then with the runtime locale",
    ],
  },
  "meter/root/MeterRoot.test.tsx": {
    except: [
      "<Meter.Root /> › server-side rendering › formats with en-US until hydrated, then with the runtime locale",
    ],
  },
  "progress/value/ProgressValue.test.tsx": {
    except: [
      "<Progress.Value /> › server-side rendering › hydrates $name without a mismatch, then uses the runtime locale",
    ],
  },
  "progress/label/ProgressLabel.test.tsx": "all",
  "meter/label/MeterLabel.test.tsx": "all",
  "meter/value/MeterValue.test.tsx": {
    except: [
      "<Meter.Value /> › server-side rendering › hydrates $name without a mismatch, then uses the runtime locale",
    ],
  },
  "meter/indicator/MeterIndicator.test.tsx": {
    except: [
      "<Meter.Indicator /> › internal styles › sets positioning styles",
      "<Meter.Indicator /> › internal styles › sets zero width when value is 0",
    ],
  },
  "toggle/Toggle.test.tsx": {
    portable: true,
    nativeClicks: true,
    nativeTabStops: true,
    include: [
      "<Toggle /> › pressed state › uncontrolled",
      "<Toggle /> › prop: onPressedChange › is called when the pressed state changes",
      "<Toggle /> › prop: onPressedChange › does not change the pressed state when the event is canceled",
      "<Toggle /> › prop: onPressedChange › canceling in a grouped Toggle prevents the group value from changing",
      "<Toggle /> › prop: disabled › disables the component",
    ],
  },
});

const dedicatedCases = mergeCatalog("dedicatedCases", {
  "button/Button.test.tsx": {
    "button.native.test.tsx": [
      "<Button /> › prop: focusableWhenDisabled › native button: allows hover handlers while blocking activation",
    ],
  },
  "progress/indicator/ProgressIndicator.test.tsx": {
    "progress-indicator.native.test.tsx": [
      "<Progress.Indicator /> › internal styles › determinate",
      "<Progress.Indicator /> › internal styles › sets zero width when value is 0",
      "<Progress.Indicator /> › internal styles › indeterminate",
    ],
  },
  "toggle/Toggle.test.tsx": {
    "toggle.native.test.tsx": ["<Toggle /> › pressed state › controlled"],
  },
  "avatar/image/AvatarImage.test.tsx": {
    "avatar.native.test.tsx": [
      "<Avatar.Image /> › shows the image when only srcSet is provided",
      "<Avatar.Image /> › prop: onLoadingStatusChange › fires when the image loads",
      "<Avatar.Image /> › prop: onLoadingStatusChange › fires when the image errors",
      "<Avatar.Image /> › prop: keepMounted › resets the status when a rendered image changes source",
      "<Avatar.Image /> › prop: keepMounted › preserves loaded status when the render element changes",
      "<Avatar.Image /> › prop: keepMounted › keeps the status reported by an element that does not forward a ref",
    ],
  },
  "avatar/fallback/AvatarFallback.test.tsx": {
    "avatar.native.test.tsx": [
      "<Avatar.Fallback /> › should not render the children if the image loaded",
      "<Avatar.Fallback /> › should render the fallback if the image fails to load",
      "<Avatar.Fallback /> › shows the fallback when a loaded image is unmounted",
      "<Avatar.Fallback /> › prop: delay › shows the fallback when the delay has elapsed",
      "<Avatar.Fallback /> › prop: delay › shows the fallback immediately when delay is 0",
      "<Avatar.Fallback /> › prop: delay › shows the fallback when delay changes to 0",
      "<Avatar.Fallback /> › prop: delay › keeps the fallback visible when delay changes from undefined to a number",
      "<Avatar.Fallback /> › prop: delay › keeps the fallback visible across a number -> undefined -> number delay change",
    ],
  },
  "unstable-use-media-query/index.test.tsx": {
    "media-query.native.test.tsx": [
      "useMediaQuery › returns defaultMatches when matchMedia is unavailable",
    ],
  },
});

const familyCases = [
  {
    file: "src/button/Button.test.tsx",
    title:
      "<Button /> › prop: nativeButton › custom element: keyboard activation clicks carry modifier key state",
    nativeFile: "button.native.test.tsx",
    nativeTitle:
      "Button on React Native › activates once per hardware key gesture with nativeButton=%s",
    remaining: "Device focus traversal through a custom host",
  },
  {
    file: "src/navigation-menu/root/NavigationMenuRoot.test.tsx",
    title:
      "<NavigationMenu.Root /> › prop: actionsRef › keeps the popup mounted until the unmount action completes closing",
    nativeFile: "collection-popups.native.test.tsx",
    nativeTitle:
      "native navigation menu › keeps the closing content mounted when a caller owns the exit transition",
    remaining: "Controlled value rerender and exactly one close completion callback",
  },
  {
    file: "src/navigation-menu/root/NavigationMenuRoot.test.tsx",
    title:
      "<NavigationMenu.Root /> › patient click threshold › stays open if hovered then clicked within the patient threshold",
    nativeFile: "collection-portals.native.test.tsx",
    nativeTitle:
      "hands mouse hover from a navigation trigger to its hosted viewport before delayed dismissal",
    remaining:
      "The trigger remains expanded in its native accessibility state before and after the press",
  },
  {
    file: "src/navigation-menu/root/NavigationMenuRoot.test.tsx",
    title: "<NavigationMenu.Root /> › interactions › returns focus to trigger when closing menu",
    nativeFile: "collection-portals.native.test.tsx",
    nativeTitle:
      "dismisses a nested hosted overlay first and returns focus to the navigation trigger",
    remaining: "Actual device focus traversal and restoration",
  },
  {
    file: "src/navigation-menu/root/NavigationMenuRoot.test.tsx",
    title:
      "<NavigationMenu.Root /> › nested popups › keeps the menu open when interacting with a nested dialog",
    nativeFile: "collection-portals.native.test.tsx",
    nativeTitle:
      "dismisses a nested hosted overlay first and returns focus to the navigation trigger",
    remaining: "Pointer routing through nested popups on device",
  },
  ...[
    "closes toast when swiping in the specified direction beyond threshold",
    "does not close toast when swiping in the specified direction below threshold",
    "does not close toast when swiping in a non-specified direction",
  ].map((title) => ({
    file: "src/toast/root/ToastRoot.test.tsx",
    title: `<Toast.Root /> › swipe behavior › ${title}`,
    nativeFile: "collection-portals.native.test.tsx",
    nativeTitle: "rejects an ineligible or short toast swipe and dismisses a qualifying one",
  })),
];

const nativeContracts = mergeCatalog("nativeContracts", {
  "popup-close-barrier.native.test.tsx": {
    "native controlled popup close › reports both Escape requests while the first %s close waits": 2,
  },
  "use-render.native.test.tsx": {
    "native render callback props › composes the press in a custom wrapper with cancellation=%s": 2,
  },
});

module.exports = {
  behaviorCases,
  dedicatedCases,
  familyCases: [...familyCases, ...lanes.flatMap((lane) => lane.familyCases ?? [])],
  behaviorResiduals: lanes.flatMap((lane) => lane.behaviorResiduals ?? []),
  behaviorGaps: [
    {
      file: "src/avatar/fallback/AvatarFallback.test.tsx",
      title:
        "<Avatar.Fallback /> › keeps fallback mounted and image unmounted while the image is loading",
      status: "unported-behavior",
      reason:
        "The native image stays mounted as a hidden one-pixel probe to receive the load event.",
    },
    {
      file: "src/avatar/image/AvatarImage.test.tsx",
      title:
        "<Avatar.Image /> › prop: onLoadingStatusChange › fires for cached image errors without emitting idle",
      status: "browser-only",
      reason: "The fixture relies on a synchronously complete HTML image with zero natural width.",
    },
    ...[
      "<Avatar.Image /> › passes responsive image props to the loading probe",
      "<Avatar.Image /> › prop: keepMounted › applies the source props after the ones configuring the request",
      "<Avatar.Image /> › prop: keepMounted › renders the image in the server HTML and resolves cached images on hydration",
      "<Avatar.Image /> › animations › does not replay the enter animation for a cached image on hydration",
      "<Avatar.Image /> › cached images › does not flash fallback for a cached image during SSR hydration",
    ].map((title) => ({
      file: "src/avatar/image/AvatarImage.test.tsx",
      title,
      status: "browser-only",
      reason:
        "The browser fixture checks responsive HTML image request configuration or cached HTML image hydration.",
    })),
    ...lanes.flatMap((lane) => lane.behaviorGaps ?? []),
  ],
  nativeContracts,
};
