// Rows an installed Android app replays with a failing control. See ../device/scroll-area-tab.
const installedScrollAreaTabRows = [
  ["src/scroll-area/root/ScrollAreaRoot.test.tsx", 561, ["late-content"]],
  ["src/scroll-area/viewport/ScrollAreaViewport.test.tsx", 23, ["tab-index"]],
].map(([file, line, scenes]) => ({
  file,
  line,
  platformEvidence: {
    platform: "androidFabric",
    status: "passed",
    receipt: "../device/scroll-area-tab/scroll-area-tab.json",
    scenes,
  },
}));

module.exports = { installedScrollAreaTabRows };
