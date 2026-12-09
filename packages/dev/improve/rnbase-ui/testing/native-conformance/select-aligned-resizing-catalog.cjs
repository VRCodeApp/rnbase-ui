const popup = "select/popup/SelectPopup.test.tsx";
const fixture = "select-aligned-resizing.native.test.tsx";
const title = (name) => `<Select.Popup /> › ${name}`;
const resize = (name) => title(`aligned popup scroll resizing › ${name}`);

const running = [
  [
    796,
    title(
      "keeps scrolling the aligned list at browser zoom after the popup fills the available height",
    ),
    "Native retains the authored 225.538-point height and an offset of 14. CSS zoom at 0.9 and the web height rounding to 226 remain browser-specific.",
  ],
  [
    881,
    title("treats short popups as top-positioned when maxScrollTop is off by 1px"),
    "Native delivers the measured 64-point content and 63-point viewport and keeps the selected item aligned with a top inset. The original CSS top-versus-bottom inset selection is browser-specific.",
  ],
  [
    991,
    title(
      "keeps alignItemWithTrigger active when the aligned height is fractionally below minHeight",
    ),
    "Native preserves item alignment for an authored 65-point minimum with a synthetic 63.96739196777344-point positioner. The native alignment fallback now drops alignment below min(content, 100), but does not read an authored min-height; the CSS min-height layout is browser-specific, and this fractional case is not shown on an installed app.",
  ],
  [
    1305,
    resize("anchors the popup to the viewport bottom when the selection sits near the list top"),
    "Native confirms physical bottom pinning with the same 720-point viewport and 200-point positioner. The browser's initial CSS bottom pin with a trigger at y=300 remains browser-specific.",
  ],
  [1320, resize("grows a bottom-anchored popup as the list is scrolled and re-pins it to the top")],
  [1344, resize("consumes a sub-pixel overscroll into the popup height")],
  [1366, resize("leaves the popup height alone when the list is already at the anchored edge")],
  [1389, resize("grows a top-anchored popup upward and keeps the list pinned to the bottom")],
  [1413, resize("stops growing a top-anchored popup once it fills the available height")],
  [
    1445,
    resize("pins a top-anchored popup that already fills the viewport to the end of the list"),
  ],
  [1481, resize("stops resizing once a max-height constrained popup is fully grown")],
  [1505, resize("treats a zero max-height as unconstrained rather than collapsing the popup")],
  [
    1529,
    resize("centers the transform origin when the positioner has no measurable height"),
    "With the original zero-height measurement, the native popup pivots at its center. The native positioner aligns its selected text at top 200. The original asserts the browser's bottom inset and CSS custom property.",
  ],
  [
    1548,
    resize("never applies a non-positive height when the viewport collapses below the margins"),
  ],
  [1631, resize("grows the popup when it is itself the scroll container")],
];

const browserOnly = [
  [
    237,
    title("keeps alignItemWithTrigger active at browser zoom"),
    "Document CSS zoom changes DOM box geometry and coordinate conversion. Native points and screen scale do not supply that input.",
  ],
  [
    1574,
    resize("ignores a pinch-zoomed visual viewport outside WebKit"),
    "The assertion concerns window.visualViewport.scale=1.5 and WebKit-specific popup placement.",
  ],
];

module.exports = {
  dedicatedCases: { [popup]: { [fixture]: running.map(([, name]) => name) } },
  nativeContracts: {
    [fixture]: {
      [resize("uses the selected text center within the measured popup for the animation origin")]:
        1,
      [resize("clamps the native popup animation origin at $expected percent")]: 2,
      [resize("preserves an authored popup animation origin")]: 1,
      [resize("leaves a non-edge aligned native viewport at its measured size")]: 1,
      // This strengthens upstream line 1594, already registered in the viewport fixture.
      [resize("grows only after the owning Select.List reports the drag offset")]: 1,
    },
  },
  behaviorGaps: browserOnly.map(([, name, reason]) => ({
    file: `src/${popup}`,
    title: name,
    status: "browser-only",
    reason,
  })),
  behaviorResiduals: running.flatMap(([, name, remaining]) =>
    remaining ? [{ file: `src/${popup}`, title: name, remaining }] : [],
  ),
};
