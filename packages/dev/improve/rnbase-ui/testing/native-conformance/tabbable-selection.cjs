const source = "utils/popups/focus/tabbable.test.ts";
const disabledRadio =
  "does not let a disabled radio anchor suppress its peer when checked=%s and direction=%s";

const native = {
  "keeps zero-size elements in the tab order":
    "The installed Android and iPhone registries include the zero-size Button. Android Tab and Shift+Tab skip it, while a one-point clipped Button receives focus in both directions. UIKit reports canBecomeFocused for the zero-size Button and omits it from the accessibility snapshot. See ../device/tabbable-visibility-android/observations.json.",
};

const installedCases = [
  {
    line: 10,
    title: "includes basic tabbable controls and excludes hidden inputs",
    scene: "basic",
    directory: "tabbable-visibility-android",
  },
  {
    line: 29,
    title: "excludes disabled controls from the tab order",
    scene: "disabled",
    directory: "tabbable-visibility-android",
  },
  {
    line: 112,
    title: "keeps aria-disabled elements in the tab order",
    scene: "aria",
    directory: "tabbable-aria-disabled-android",
  },
  {
    line: 133,
    title: "keeps descendants of display: contents ancestors in the tab order",
    scene: "contents",
    directory: "tabbable-visibility-android",
  },
  {
    line: 224,
    title: "excludes descendants of display: none ancestors from the tab order",
    scene: "hidden",
    directory: "tabbable-visibility-android",
  },
  {
    line: 307,
    title: "keeps visuallyHidden elements in the tab order",
    scene: "clipped",
    directory: "tabbable-visibility-android",
  },
  {
    line: 317,
    title: "keeps visuallyHiddenInput elements in the tab order",
    scene: "checkbox",
    directory: "tabbable-visibility-android",
  },

  { line: 328, title: "keeps only the checked radio in a named group", scene: "checked" },
  {
    line: 348,
    title: "keeps only the first radio when a named group has no checked item",
    scene: "unchecked",
  },
].map(({ line, title, scene, directory = "tabbable-radio-android" }) => ({
  line,
  title,
  platformEvidence: {
    platform: "android-fabric-api-36",
    status: "passed",
    scene,
    receipt: `../device/${directory}/observations.json`,
  },
}));

const adjacentCases = [
  { line: 405, title: "finds adjacent controls around a disabled anchor" },
  {
    line: 416,
    title: "does not choose a destination when the anchor is absent from the composed tree",
  },
  {
    line: 424,
    title: disabledRadio,
    parameterTitles: () =>
      [false, true].flatMap((checked) =>
        [1, -1].map((direction) =>
          disabledRadio.replace("%s", String(checked)).replace("%s", String(direction)),
        ),
      ),
  },
].map((entry) => ({
  ...entry,
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    scene: String(entry.line),
    receipt: "android-focus-scope/disabled-tab-anchor.md",
  },
}));

const verifiedCases = [...installedCases, ...adjacentCases];

const browser = {
  "includes embedded focusable elements in the tab order":
    "The iframe creates an HTML browsing context and its own keyboard focus boundary.",
  "includes slotted light DOM elements in the tab order":
    "Uses assigned nodes of a Shadow DOM slot.",
  "excludes unslotted light DOM elements from a shadow host tab order":
    "Compares shadow contents with unassigned light DOM children.",
  "keeps the summary tabbable but excludes closed details content":
    "Depends on the implicit focus behavior of HTML details and summary.",
  "keeps only the first summary tabbable and includes details without a summary":
    "Depends on first and absent summary handling in HTML details.",
  "excludes elements hidden with CSS visibility from the tab order":
    "Uses CSS visibility with a node still present in the DOM.",
  "keeps visible descendants of display: contents ancestors in the tab order in Chromium":
    "Chromium distinguishes a boxless element's own tab eligibility from that of its visible descendants.",
  "excludes descendants of hidden display: contents ancestors from the tab order":
    "Combines CSS visibility inheritance with display:contents.",
  "keeps descendants that override ancestor visibility in the tab order":
    "Uses CSS visibility inheritance and a descendant override.",
  "excludes display: contents candidates when checkVisibility reports them hidden":
    "Spies on the browser checkVisibility API for a CSS display:contents candidate.",
  "excludes display: contents candidates when checkVisibility is unavailable":
    "Uses the browser visibility fallback for a CSS display:contents candidate.",
  "excludes descendants of block content-visibility:hidden ancestors from the tab order":
    "Uses CSS content-visibility on a block ancestor.",
  "keeps descendants of display: contents content-visibility:hidden ancestors in the tab order":
    "Uses CSS content-visibility on a boxless ancestor.",
  "keeps descendants of inline content-visibility:hidden ancestors in the tab order":
    "Uses CSS content-visibility on an inline ancestor.",
  "keeps content-visibility:hidden candidates in the tab order":
    "Uses CSS content-visibility on the candidate itself.",
  "treats slotted elements inside inert shadow content as untabbable":
    "Uses inert on the shadow ancestor of a slotted light DOM control.",
  "finds adjacent controls around a non-tabbable anchor in a %s tree":
    "The two parameter rows traverse a shadow tree and a slot assignment around the anchor.",
};

function disposition(file, title) {
  if (file !== `src/${source}`) return undefined;
  if (Object.hasOwn(native, title) || verifiedCases.some((entry) => entry.title === title))
    return { coverageScope: "native-internal" };
  if (!Object.hasOwn(browser, title)) throw new Error(`Review the pinned tabbable case: ${title}`);
  return { status: "browser-only", reason: browser[title] };
}

module.exports = {
  dedicatedCases: {
    [source]: {
      "tabbable-registry.native.test.tsx": [...verifiedCases, ...Object.keys(native)],
    },
  },
  behaviorResiduals: Object.entries(native).map(([title, remaining]) => ({
    file: `src/${source}`,
    title,
    remaining,
  })),
  nativeContracts: {
    "tabbable-registry.native.test.tsx": {
      "recovers from a focused descendant hidden by a native render override": 1,
      "chooses visible initial focus after hiding and reopening a panel in Dialog": 1,
      "chooses visible initial focus after hiding and reopening a panel in Popover": 1,
    },
  },
  disposition,
};
