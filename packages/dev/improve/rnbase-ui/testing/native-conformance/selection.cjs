const nativeServer = require("#selection-native-server");
const { exactParameterTitles } = require("#upstream");

const lanes = [
  require("#selection-collections"),
  require("#selection-collection-controls"),
  require("#menu-transition-cases"),
  require("#selection-controls"),
  require("#selection-overlays"),
  require("#selection-preview-card"),
  require("#shared-selection"),
  require("#selection-utilities"),
  require("#selection-popup-utilities"),
  require("#selection-private-list"),
  require("#combobox-private-selection"),
  require("#selection-private-pointer"),
  require("#selection-focus-test-helpers"),
  require("#selection-screen-reader"),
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

const rangeLocaleCases = {
  "progress/root/ProgressRoot.test.tsx": [
    "<Progress.Root /> › server-side rendering › formats with en-US until hydrated, then with the runtime locale",
  ],
  "meter/root/MeterRoot.test.tsx": [
    "<Meter.Root /> › server-side rendering › formats with en-US until hydrated, then with the runtime locale",
  ],
  "progress/value/ProgressValue.test.tsx": [
    "<Progress.Value /> › server-side rendering › hydrates $name without a mismatch, then uses the runtime locale",
  ],
  "meter/value/MeterValue.test.tsx": [
    "<Meter.Value /> › server-side rendering › hydrates $name without a mismatch, then uses the runtime locale",
  ],
};

const rangeCases = {
  ...rangeLocaleCases,
  "meter/indicator/MeterIndicator.test.tsx": [
    "<Meter.Indicator /> › internal styles › sets positioning styles",
    "<Meter.Indicator /> › internal styles › sets zero width when value is 0",
  ],
};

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
  "separator/Separator.test.tsx": { exactParameterTitles },
  ...Object.fromEntries(
    Object.entries(rangeCases).map(([file, titles]) => [file, { except: titles }]),
  ),
  "progress/label/ProgressLabel.test.tsx": "all",
  "meter/label/MeterLabel.test.tsx": "all",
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

const buttonResiduals = {
  "prop: disabled › native button: uses the disabled attribute and is not focusable":
    "In a mounted Android Activity, Tab skips the disabled stock Button and Enter activates the next control once. The renderer covers disabled press and key suppression. The disabled HTML attribute remains browser coverage.",
  "prop: disabled › custom element: applies aria-disabled and is not focusable":
    "The custom native host exposes disabled accessibility. The Android replay verifies Tab skips the Button and tapping it produces no public press.",
  "prop: focusableWhenDisabled › native button: prevents interactions but remains focusable":
    "In a mounted Android Activity, Tab focuses the disabled stock Button. Space and Enter keep focus there with no activation, and Tab advances to the neighbor. The renderer also checks delivered presses. HTML attributes and installed delivery remain open.",
  "prop: focusableWhenDisabled › custom element: prevents interactions but remains focusable":
    "The Android device replay covers Tab entry and suppressed presses. In the mounted Activity the disabled custom host also holds focus through Enter and Space, then Tab advances. Exact HTML attributes remain browser coverage.",
  "prop: focusableWhenDisabled › keeps focus and suppresses interactions after becoming disabled":
    "In the mounted Android window, Tab focuses the public Button and a primary mouse click disables it. The disabled accessibility node keeps the same focus tag through another click, Enter and Space, with one activation overall. The Enter-to-disable route also passes. Android can blur briefly during the transition. Installed Fabric input and the literal HTML aria-disabled attribute remain open.",
  "prop: nativeButton › custom element: keyboard activation clicks carry modifier key state":
    "The Android replay verifies actual Button focus and Shift+Enter produces one click with nativeEvent.shiftKey true through capture, render, Button, and ancestor callbacks. The DOM MouseEvent accessor belongs to the browser.",
};

const buttonHardwareResiduals = {
  "prop: nativeButton › custom link element: Space activates the link without scrolling the page":
    "The renderer verifies Space cancellation, the Android release click command, and the native link action. The device replay exercises scrolling and native intent navigation. HTML fragment navigation belongs to the browser.",
  "prop: nativeButton › custom element: applies button semantics and dispatches real clicks from keyboard activation":
    "The renderer verifies focus eligibility, the native click commands, and the render and Button handlers on delivered clicks. The Android replay observes native capture and ancestor propagation. DOM element identity, tabindex markup, and DOM event propagation belong to the browser.",
};

const avatarCachedSourceTitle = "<Avatar.Image /> › shows the image immediately for a cached src";

const dedicatedCases = mergeCatalog("dedicatedCases", {
  ...Object.fromEntries(
    Object.entries(rangeCases).map(([file, titles]) => [
      file,
      { "range-locales-and-layout.native.test.tsx": titles },
    ]),
  ),
  "button/Button.test.tsx": {
    "button.native.test.tsx": [
      ...Object.keys(buttonResiduals).map((title) => `<Button /> › ${title}`),
      "<Button /> › prop: focusableWhenDisabled › native button: allows hover handlers while blocking activation",
    ],
    "button-hardware.native.test.tsx": Object.keys(buttonHardwareResiduals).map(
      (title) => `<Button /> › ${title}`,
    ),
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
    "avatar-ios-decoded-cache.native.test.tsx": [
      {
        line: 1133,
        title: avatarCachedSourceTitle,
        parameterTitles: () => [avatarCachedSourceTitle],
      },
    ],
    "avatar-server.native.test.tsx": [
      "<Avatar.Image /> › prop: keepMounted › renders the image in the server HTML and resolves cached images on hydration",
    ],
    "avatar.native.test.tsx": [
      "<Avatar.Image /> › passes native image props to the rendered image",
      "<Avatar.Image /> › shows the image when only srcSet is provided",
      "<Avatar.Image /> › passes responsive image props to the loading probe",
      "<Avatar.Image /> › prop: onLoadingStatusChange › fires when the image loads",
      "<Avatar.Image /> › prop: onLoadingStatusChange › fires when the image errors",
      "<Avatar.Image /> › prop: onLoadingStatusChange › fires for cached image errors without emitting idle",
      "<Avatar.Image /> › prop: keepMounted › resets the status when a rendered image changes source",
      "<Avatar.Image /> › prop: keepMounted › preserves loaded status when the render element changes",
      "<Avatar.Image /> › prop: keepMounted › keeps the status reported by an element that does not forward a ref",
      "<Avatar.Image /> › prop: keepMounted › mounts the image while loading without preloading it",
      "<Avatar.Image /> › prop: keepMounted › loads the image without a detached preload",
      "<Avatar.Image /> › prop: keepMounted › does not override source props in a render callback",
      {
        line: 797,
        title:
          "<Avatar.Image /> › prop: keepMounted › resets the status when the source changes to an unloaded one",
      },
      "<Avatar.Image /> › animations › triggers enter animation via data-starting-style when mounting",
      "<Avatar.Image /> › animations › applies data-ending-style before unmount",
      "<Avatar.Image /> › animations › does not apply the not-loaded state attributes without keepMounted",
      "<Avatar.Image /> › animations › does not apply data-ending-style with keepMounted",
    ],
  },
  "avatar/fallback/AvatarFallback.test.tsx": {
    "avatar.native.test.tsx": [
      "<Avatar.Fallback /> › should not render the children if the image loaded",
      "<Avatar.Fallback /> › should render the fallback if the image fails to load",
      "<Avatar.Fallback /> › shows the fallback when a loaded image is unmounted",
      {
        line: 204,
        title:
          "<Avatar.Fallback /> › keeps fallback mounted and image unmounted while the image is loading",
      },
      {
        line: 244,
        title:
          "<Avatar.Fallback /> › regression › keeps only one of image or fallback mounted when switching to image",
      },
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
    "media-query-server.native.test.tsx": [
      "useMediaQuery › uses ssrMatchMedia for the server snapshot",
      "useMediaQuery › uses the client matchMedia result as the server snapshot when noSsr is set",
    ],
  },
});

const familyCases = [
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
  "avatar-ios-decoded-cache.native.test.tsx": {
    "keeps the cache-only image exposed before its public load event": 1,
    "uses a stock loading probe with %s": 4,
    "exposes the fallback for a cold or failed request and ignores a replaced request's callbacks": 1,
    "restores the fallback when a claim is lost before the stock load arrives": 1,
    "restores the fallback if neither the miss event nor the stock load arrives": 1,
    "keeps unsupported request and layout shapes on the stock loading path": 4,
  },
  "avatar.native.test.tsx": {
    "<Avatar.Image /> › prop: keepMounted › allows a stock default source to draw while the request is loading": 1,
    "<Avatar.Image /> › animations › keeps a replacement request alive throughout the old image's exit": 1,
    "<Avatar.Image /> › animations › cleans up interrupted exits and ignores retired requests and completions": 1,
  },
  "button.native.test.tsx": {
    "native Button pointer delivery › delivers the original pointer event once when enabled": 1,
  },
  "button-hardware.native.test.tsx": {
    "<Button /> › lets %s veto the native click command": 2,
  },
  "field-server-autofocus.native.test.tsx": {
    "<Field.Control /> › syncs an editor already reported focused by TextInput when Field registers it": 1,
    "<Field.Control /> › keeps a disabled autofocus editor from publishing focused state": 1,
    "<Field.Control /> › focuses an ordinary editor after its label is pressed and clears on blur": 1,
    "<Field.Control /> › keeps the newer focus owner when a previous editor blurs or unmounts": 1,
  },
  "media-query.native.test.tsx": {
    "React Native media queries › updates %s when window dimensions change": 3,
    "React Native media queries › updates for changes in the native color scheme and unsubscribes": 1,
    "React Native media queries › keeps the newest reduced-motion setting when the initial read finishes late": 1,
  },
  "popup-close-barrier.native.test.tsx": {
    "native controlled popup close › reports both Escape requests while the first %s close waits": 2,
  },
  "use-render.native.test.tsx": {
    "native render callback props › composes the press in a custom wrapper with cancellation=%s": 2,
  },
});

const avatarResiduals = {
  "image/AvatarImage.test.tsx": {
    "prop: onLoadingStatusChange › fires for cached image errors without emitting idle":
      "A stock iOS Image cached an undecodable HTTP response. The cache-only Avatar on the same URI reported loading then error with no idle or new request. The browser synchronously checks complete and naturalWidth; Android cached-error delivery remains unverified.",
    "shows the image immediately for a cached src":
      "React Native 0.88.1 iOS Fabric presents an exact fixed-size decoded cache hit with its image label before load. The windowed XCTest observes Fabric transactions and sampled display frames. Intermediate display frames, external accessibility-service delivery, other iOS request shapes, Android raw-cache warming, and browser HTMLImageElement.complete remain outside this replay.",
    "prop: keepMounted › renders the image in the server HTML and resolves cached images on hydration":
      "The server dispatcher supplies the public image renderer with the original data URI and hidden accessibility state while JD is visible. A fresh Fabric renderer mount reveals the same host after its native load event. Synchronous decoded-cache resolution, same-tree browser hydration and first paint remain open.",
    "passes native image props to the rendered image":
      "Native Image takes density candidates via srcSet and request options via crossOrigin and referrerPolicy. It has no HTML sizes-based resource selection. The renderer checks props; a device is needed to verify the selected request and delivery.",
    "passes responsive image props to the loading probe":
      "Native uses the eventual Image host as its hidden loading probe. Its srcSet and fallback source are forwarded; Native Image has no HTML sizes-based resource selection.",
    "prop: keepMounted › loads the image without a detached preload":
      "The same Image handles load, becomes accessible, and clears the fallback without invoking Image.prefetch or Image.getSize. Physical device testing is needed to observe actual decode and native loader requests.",
    "prop: keepMounted › does not override source props in a render callback":
      "The source and srcSet survive the render prop spread and load on the same host. Native Image does not implement HTML sizes.",
    "prop: keepMounted › resets the status when the source changes to an unloaded one":
      "The renderer checks loading and error attributes and the request host's accessibility. The iOS Fabric replay replaces a visibly loaded image with a delayed new image and a distinct delayed HTTP 404. The browser's same-element complete check and initial cached status are outside the replay.",
    "animations › triggers enter animation via data-starting-style when mounting":
      "The load event reveals the same Image, and its starting state drives one React Native Animated opacity transition to completion. The HTML getAnimations inspection and actual device paint frames are outside the renderer.",
    "animations › applies data-ending-style before unmount":
      "The same Image retains its source and ending state until the caller's React Native Animated opacity transition completes. The upstream case runs outside jsdom and uses CSS keyframes. Actual native paint frames require an OS recording.",
    "animations › does not apply the not-loaded state attributes without keepMounted":
      "The renderer checks that the loading probe, loaded Image, and retained exit host have neither keepMounted-only attribute. Native uses its exit completion callback for the HTML CSS animation boundary.",
    "animations › does not apply data-ending-style with keepMounted":
      "The replacement Image has loading state and no exit phase. Source changes remount the native request host; this does not exercise browser same-element CSS animation behavior.",
  },
  "fallback/AvatarFallback.test.tsx": {
    "keeps fallback mounted and image unmounted while the image is loading":
      "The renderer retains the same fallback and mounts a hidden one-point Image probe. The iOS Fabric replay checks the fallback's accessibility and sampled pixels during a held network request. Literal DOM image absence remains browser coverage.",
    "regression › keeps only one of image or fallback mounted when switching to image":
      "The renderer checks removal of the fallback host on load. The iOS Fabric replay measures the switch with a fallback host configured for a two-second native exit, plus a deliberately retained exit control. CSS animation and display frames between samples remain open.",
  },
};

for (const [file, fixtures] of Object.entries(nativeServer.dedicatedCases)) {
  const existing = dedicatedCases[file] ?? {};
  for (const fixture of Object.keys(fixtures)) {
    if (Object.hasOwn(existing, fixture)) {
      throw new Error(`Duplicate native server fixture: ${file} › ${fixture}`);
    }
  }
  dedicatedCases[file] = { ...existing, ...fixtures };
}

module.exports = {
  behaviorCases,
  dedicatedCases,
  familyCases: [...familyCases, ...lanes.flatMap((lane) => lane.familyCases ?? [])],
  behaviorResiduals: [
    {
      file: "src/separator/Separator.test.tsx",
      title: '<Separator /> › prop: orientation › sets aria-orientation="$orientation"',
      remaining:
        "Checks both orientation values on the rendered native separator host. Platform accessibility exposure of separator orientation remains unverified.",
    },
    ...Object.entries(rangeLocaleCases).flatMap(([file, titles]) =>
      titles.map((title) => ({
        file: `src/${file}`,
        title,
        remaining:
          "The native server render uses en-US and a fresh native mount uses the runtime locale. The original also hydrates the same server tree.",
      })),
    ),
    ...Object.entries({ ...buttonResiduals, ...buttonHardwareResiduals }).map(
      ([title, remaining]) => ({
        file: "src/button/Button.test.tsx",
        title: `<Button /> › ${title}`,
        remaining,
      }),
    ),
    ...Object.entries(avatarResiduals).flatMap(([file, titles]) =>
      Object.entries(titles).map(([title, remaining]) => ({
        file: `src/avatar/${file}`,
        title: `<Avatar.${file.startsWith("image/") ? "Image" : "Fallback"} /> › ${title}`,
        remaining,
      })),
    ),
    ...nativeServer.behaviorResiduals,
    ...lanes.flatMap((lane) => lane.behaviorResiduals ?? []),
  ],
  behaviorGaps: [
    {
      file: "src/avatar/image/AvatarImage.test.tsx",
      title:
        "<Avatar.Image /> › prop: keepMounted › applies the source props after the ones configuring the request",
      status: "browser-only",
      reason:
        "The browser can start a request on its first src attribute write. Native Image receives the props together and resolves srcSet, src, source and request headers from that snapshot.",
    },
    ...[
      "<Avatar.Image /> › animations › does not replay the enter animation for a cached image on hydration",
      "<Avatar.Image /> › cached images › does not flash fallback for a cached image during SSR hydration",
    ].map((title) => ({
      file: "src/avatar/image/AvatarImage.test.tsx",
      title,
      status: "browser-only",
      reason:
        "The browser fixture checks responsive HTML image request configuration or cached HTML image hydration.",
    })),
    ...nativeServer.behaviorGaps,
    ...lanes.flatMap((lane) => lane.behaviorGaps ?? []),
  ],
  nativeContracts,
};
