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

installedScrollAreaTabRows.push(
  ...[
    ["src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx", 789, ["wheel-clamp-ltr"]],
    ["src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx", 825, ["wheel-clamp-vertical"]],
    ["src/scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx", 856, ["wheel-zero-delta"]],
  ].map(([file, line, scenes]) => ({
    file,
    line,
    platformEvidence: {
      platform: "androidFabric",
      status: "passed",
      receipt: "../device/scroll-area-tab/scroll-area-wheel.json",
      scenes,
    },
  })),
);

installedScrollAreaTabRows.push({
  file: "src/tabs/list/TabsList.test.tsx",
  line: 279,
  platformEvidence: {
    platform: "androidFabric",
    status: "passed",
    receipt: "../device/tabs/labelled-by.json",
    scenes: ["labelled-by"],
  },
});

module.exports = { installedScrollAreaTabRows };
