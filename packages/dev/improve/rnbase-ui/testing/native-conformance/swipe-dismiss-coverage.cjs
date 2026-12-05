const file = "src/utils/useSwipeDismiss.test.tsx";
const suite = "useSwipeDismiss";
const fullTitle = (title) => `${suite} › ${title}`;
const stationary = "handles a stationary move at $trailingTime and release at $releaseTime";
const frameRates = "measures release velocity from the latest movement ($name)";
const laggingRender = "keeps the drag transform on a render that lags behind the swiping state";

const velocityTitles = [
  "provides swipe velocity on release",
  "provides release velocity from the latest swipe movement",
  stationary,
  frameRates,
  "keeps release velocity when moves arrive sparsely",
  "measures release velocity from the first move rather than the press",
  "decays release velocity while the pointer stays pinned",
  "does not report a previous gesture velocity for a release without movement",
  "clamps short swipe durations when computing velocity",
];

const phaseResiduals = {
  "does not start swiping within a scrollable element when ignoreScrollableAncestors is true":
    "A scrolled native ScrollView keeps the original 50-point downward gesture without a Drawer transform or dismissal. The web-only ignoreScrollableAncestors option and mouse delivery are outside this fixture.",
  "keeps gating on a scrollable descendant of the other axis when `body` scrolls the page":
    "The horizontal ScrollView inside a vertical ScrollView retains the original rightward swipe at offset 20. At offset zero the same native sample swipes the Drawer. The original outer scroller is HTML body, and OS ownership is outside this renderer.",
  "does not prevent touch scrolling during swipe interactions":
    "The original reverse and forward touch samples reach the mounted native parent unprevented before and after claiming. The renderer does not scroll a document or verify OS scroll arbitration.",
  "fires onProgress relative to the element size":
    "A 50-point native displacement over a measured 200-point popup produces 0.25 backdrop progress and a matching transform. The browser onProgress callback is not part of the native Drawer API.",
  "continues firing onProgress when swipe progress is clamped":
    "Both original reverse samples leave the active Drawer transform and observed progress at zero. The web hook emits a separate callback for each clamped sample. The native path publishes state.",
  "applies exponential damping for opposite-direction movement":
    "The exact reversed 50-point vector reaches the bundled damping function and native Toast renders minus the square root of 50. Native termination resets the transform without dismissing. Web div CSS variables and inline transition remain browser-specific.",
  "preserves inline transform and transition when resetting drag styles":
    "A native Drawer tap-release cycle preserves the consumer's scale transform and clears swiping. The platform has no inline CSS transition to save or restore.",
  "applies the drag transform imperatively while swiping":
    "The original 40-point move yields the native View transform during the gesture. The browser's imperative style write before a React commit and its CSS transition are outside native rendering.",
  "respects custom swipeThreshold":
    "The packed threshold helper used by native Toast accepts the original 20-point vector at a threshold of 10 and rejects it at 40. Toast itself uses a fixed distance and exposes no custom threshold option.",
  "snapshots swipeThreshold for the active gesture (strict: %s)":
    "Both strict-mode rows exercise the original change from threshold 50 to 10 and release at distance 20. The native Drawer uses its current measured layout when releasing, so it requests dismissal on the first gesture. The browser snapshots a caller-supplied threshold.",
  "fires onSwipingChange on start and end":
    "Native swiping state changes once in each direction for an attributed responder gesture. A stationary contact stays below native slop. The browser callback is fired on its pointer down/up cycle.",
  "cancels pointer swipe when the primary mouse button is released without pointerup":
    "Native responder termination clears the 12-point drag and ignores the original following 40-point sample. Stock native responders do not expose the web buttons:0 missing-pointerup signal.",
  "commits the swipe when the primary button is released past the threshold without pointerup":
    "A delivered native responder release at the original 100-point sample requests a swipe dismissal once and clears swiping. The web hook recovers from a lost pointerup via buttons:0.",
  "uses the final buttons:0 release move to decide dismissal when it crosses the threshold":
    "The original 35-to-100 displacement crosses a measured 40-point threshold only at responder release. The dismissal carries the final native sample. The browser uses a buttons:0 pointermove.",
  "resets swiping when touch ends over a scrollable descendant":
    "The original 20-point contact releases on the native scroll descendant and clears both swiping and its transform. Real OS retargeting over a ScrollView remains unverified.",
  "allows onRelease to override dismissal":
    "The public Drawer vetoes its one dismissal request for the original 20-point release and clears the gesture without closing. The web hook uses a return value from a release callback.",
  "ignores pointer interactions that were default prevented":
    "A native descendant's canceled touch-start event suppresses attribution of the original 50-point move. The browser original cancels pointerdown; native pointer-button delivery remains outside this fixture.",
};

const browserOnly = {
  "starts a touch swipe when the page scroller is `body`":
    "The original explicitly measures and scrolls the top-level HTML body. React Native does not have an HTML document scroller.",
};

const variants = {
  "snapshots swipeThreshold for the active gesture (strict: %s)": [false, true].map(
    (strict) => `snapshots swipeThreshold for the active gesture (strict: ${strict})`,
  ),
  [stationary]: [
    "handles a stationary move at 1040 and release at 1048",
    "handles a stationary move at 1040 and release at 1113",
    "handles a stationary move at 1113 and release at 1121",
  ],
  [frameRates]: [
    "60 Hz input",
    "120 Hz input",
    "a slower final step",
    "a flick after a pause",
    "near-simultaneous samples",
  ].map((name) => frameRates.replace("$name", name)),
};

const velocityResiduals = {
  "provides swipe velocity on release":
    "The native drag measures 50/200 points per millisecond from the pre-slop move. The browser exposes separate X and Y fields.",
  "does not report a previous gesture velocity for a release without movement":
    "The first native release reports the original nonzero velocity. The second stationary contact stays below responder slop and emits no release, so it cannot report the previous gesture velocity. The web hook emits a second release with zero.",
};

const androidVelocity = {
  "provides release velocity from the latest swipe movement": {
    line: 1479,
    remaining:
      "The default Android responder delivers the original coordinates and times. The packed rightward Drawer reports 1.25 points/ms from the last move and dismisses using 70/124 points/ms overall. The browser separately asserts a zero Y velocity.",
  },
  [stationary]: {
    line: 1579,
    remaining:
      "The three Android streams retain 2.5 points/ms for the immediate release and expire it for both delayed releases. The public Drawer closes once for the immediate release and settles on its snap point for both holds. The browser separately asserts a zero X velocity.",
  },
  [frameRates]: { line: 1714 },
  "keeps release velocity when moves arrive sparsely": { line: 1849 },
  "measures release velocity from the first move rather than the press": { line: 1949 },
  "decays release velocity while the pointer stays pinned": { line: 2037 },
  "clamps short swipe durations when computing velocity": {
    line: 2254,
    remaining:
      "The packed rightward Drawer reports 30/50 points/ms from the original Android event times and closes. The 24- and 25-point controls straddle the 0.5 dismissal threshold. The browser separately asserts a zero Y velocity.",
  },
};

const remainingByTitle = {
  ...velocityResiduals,
  ...phaseResiduals,
  [laggingRender]:
    "After down at 0, a baseline move at 0 and a move to 40, the saved native DrawerViewport getter still returns translateY 0. The current getter and mounted Drawer.Popup View reach 40 and every Fabric commit through the suspended render's retry keeps 40. The web test reads a live pre-gesture getter, checks transition: none on both the element and returned style, and checks translate3d(0px, 40px, 0) on the returned style. Calling that getter models a lagging ReactDOM commit. Mouse delivery, imperative inline CSS and ReactDOM reconciliation are browser-specific. Screen paint is outside this renderer.",
};

const behaviorResiduals = [
  ...Object.entries(remainingByTitle).map(([title, remaining]) => ({
    file,
    title: fullTitle(title),
    remaining,
  })),
  ...Object.entries(androidVelocity).flatMap(([title, { line, remaining }]) =>
    remaining ? [{ file, line, title: fullTitle(title), remaining }] : [],
  ),
];

function utilityDisposition(path, title) {
  if (path !== file) return undefined;
  if (!title.startsWith(`${suite} › `)) return undefined;
  const nativeTitle = title.slice(suite.length + 3);
  if (Object.hasOwn(browserOnly, nativeTitle)) {
    return { status: "browser-only", reason: browserOnly[nativeTitle] };
  }
  const measuredOnAndroid = Object.hasOwn(androidVelocity, nativeTitle);
  if (!measuredOnAndroid && !Object.hasOwn(remainingByTitle, nativeTitle)) {
    return undefined;
  }
  return {
    coverageScope: "native-internal",
    exactNativeTitles: true,
    nativeTitleVariants: (variants[nativeTitle] ?? [nativeTitle]).map(fullTitle),
    ...(measuredOnAndroid && {
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "drawer-android-velocity.jest.tsx",
        receipt: "drawer-android-velocity-evidence.json",
      },
    }),
  };
}

module.exports = {
  utilityDisposition,
  behaviorResiduals,
  dedicatedCases: {
    [file.replace(/^src\//, "")]: {
      "utility-swipe-dismiss.native.test.tsx": velocityTitles.map(fullTitle),
      "utility-swipe-dismiss-phases.native.test.tsx": Object.keys(phaseResiduals).map(fullTitle),
      "utility-swipe-dismiss-render.native.test.tsx": [fullTitle(laggingRender)],
    },
  },
};
