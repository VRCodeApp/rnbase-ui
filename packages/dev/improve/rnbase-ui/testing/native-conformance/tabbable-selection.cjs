const source = "utils/popups/focus/tabbable.test.ts";
const disabledRadio =
  "does not let a disabled radio anchor suppress its peer when checked=%s and direction=%s";

const native = {
  "includes basic tabbable controls and excludes hidden inputs":
    "The mounted native registry includes Button and Input and excludes the Input explicitly hidden through native display style. The browser's input type=hidden and platform Tab traversal remain separate.",
  "excludes disabled controls from the tab order":
    "The packed popup registry excludes a disabled Button and registers the same host when enabled. System keyboard traversal remains device behavior.",
  "keeps aria-disabled elements in the tab order":
    "The public native host exposes disabled accessibility state and retains focusable=true. Popup focus selection excludes the disabled host. System keyboard traversal remains device behavior.",
  "keeps descendants of display: contents ancestors in the tab order":
    "A native display:contents wrapper contains an eligible Button through its nested dialog view. The browser checkVisibility value and physical native traversal remain separate.",
  "excludes descendants of display: none ancestors from the tab order":
    "The packed registry excludes the still-mounted Button under a hidden adapter ancestor. On iPhone Fabric both hidden Buttons had zero bounds and left the UIKit window and interactive accessibility snapshot. UIKit moved focus to the visible sibling and the Buttons returned on different UIViews with the same Fabric refs. The registry still included the hidden child of a stock View. The browser's DOM tab query and hardware traversal remain separate.",
  "keeps zero-size elements in the tab order":
    "On iPhone Fabric the stock Button measured 0 × 0 in Yoga and UIKit and stayed registered. UIKit still reported canBecomeFocused, while the accessibility snapshot omitted it. The browser's focusable zero-size div and a system Tab move to the Button remain unverified by this replay.",
  "keeps visuallyHidden elements in the tab order":
    "The packed native visuallyHidden Button remained the first registry candidate on iPhone Fabric. It measured 1 × 1 in Yoga and UIKit and reported canBecomeFocused. The raw and interactive accessibility snapshots omitted it. Browser CSS clipping and a system Tab move to the Button remain unverified.",
  "keeps visuallyHiddenInput elements in the tab order":
    "The stock Checkbox styled with the packed native visuallyHiddenInput export remains the first registered target ahead of the next button. Browser checkbox input semantics and system keyboard traversal remain separate.",
  "finds adjacent controls around a disabled anchor":
    "Native focus recovery requests the following host when the focused anchor becomes disabled and the preceding host when the following one is disabled. Explicit bidirectional browser tab-order queries remain separate.",
  "does not choose a destination when the anchor is absent from the composed tree":
    "The mounted sibling remains eligible and the packed reference lookup returns null for the detached native anchor. The browser's two directional queries and composed-tree traversal remain separate.",
  [disabledRadio]:
    "Both check states and both original layouts retain the radio peer and unrelated button in native registry order. Focus recovery requests the adjacent peer when the anchor becomes disabled. Browser queries in the opposite direction wrap to the unrelated button, which has no matching recovery action here.",
};

const radioCases = [
  { line: 328, title: "keeps only the checked radio in a named group", scene: "checked" },
  {
    line: 348,
    title: "keeps only the first radio when a named group has no checked item",
    scene: "unchecked",
  },
].map(({ line, title, scene }) => ({
  line,
  title,
  platformEvidence: {
    platform: "android-fabric-api-36",
    status: "passed",
    scene,
    receipt: "../device/tabbable-radio-android/observations.json",
  },
}));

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
  if (Object.hasOwn(native, title) || radioCases.some((entry) => entry.title === title))
    return { coverageScope: "native-internal" };
  if (!Object.hasOwn(browser, title)) throw new Error(`Review the pinned tabbable case: ${title}`);
  return { status: "browser-only", reason: browser[title] };
}

module.exports = {
  dedicatedCases: {
    [source]: {
      "tabbable-registry.native.test.tsx": [
        ...radioCases,
        ...Object.keys(native).map((title) =>
          title === disabledRadio
            ? {
                title,
                parameterTitles: () =>
                  [false, true].flatMap((checked) =>
                    [1, -1].map((direction) =>
                      title.replace("%s", String(checked)).replace("%s", String(direction)),
                    ),
                  ),
              }
            : title,
        ),
      ],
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
