const file = "src/utils/useSwipeDismiss.test.tsx";
const suite = "useSwipeDismiss";
const fullTitle = (title) => `${suite} › ${title}`;
const stationary = "handles a stationary move at $trailingTime and release at $releaseTime";
const frameRates = "measures release velocity from the latest movement ($name)";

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

const variants = {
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

const residuals = {
  "provides swipe velocity on release":
    "The same delivered samples yield 50/300 px/ms in native Drawer, which times the full contact. The browser measures 50/200 from the first move and exposes separate X and Y fields.",
  "does not report a previous gesture velocity for a release without movement":
    "The first native release reports the original nonzero velocity. The second stationary contact stays below responder slop and emits no release, so it cannot report the previous gesture velocity. The web hook emits a second release with zero.",
};

const pointerSamples =
  "Runs the original positions, timestamp sequence and primary-axis velocity assertions through the packed native Drawer responder. Physical pointer delivery and the browser's separate velocity-axis fields are outside this fixture.";

const behaviorResiduals = velocityTitles.map((title) => ({
  file,
  title: fullTitle(title),
  remaining: residuals[title] ?? pointerSamples,
}));

function utilityDisposition(path, title) {
  if (path !== file) return undefined;
  if (!title.startsWith(`${suite} › `)) return undefined;
  const nativeTitle = title.slice(suite.length + 3);
  if (!velocityTitles.includes(nativeTitle)) {
    return undefined;
  }
  return {
    coverageScope: "native-internal",
    exactNativeTitles: true,
    nativeTitleVariants: (variants[nativeTitle] ?? [nativeTitle]).map(fullTitle),
  };
}

module.exports = {
  utilityDisposition,
  behaviorResiduals,
  dedicatedCases: {
    [file.replace(/^src\//, "")]: {
      "utility-swipe-dismiss.native.test.tsx": velocityTitles.map(fullTitle),
    },
  },
};
