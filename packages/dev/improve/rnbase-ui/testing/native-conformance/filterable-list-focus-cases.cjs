const originals = [
  [289, "returns focus to the input when a press focuses the list"],
  [303, "returns focus to the input when a touch press focuses the list after the touch ends"],
  [323, "keeps focus on the list when a screen reader moves it there from the input"],
  [335, "leaves focus on the list when the input did not have it"],
];
const families = ["Menu", "Select", "Scrollable Menu"];
const originalsByFamily = families.flatMap((family) => {
  const name = family === "Scrollable Menu" ? "Menu" : family;
  return originals.map(([line, title]) => ({
    id: `${family.replace(" ", "-").toLowerCase()}-${line}`,
    family,
    line,
    title: `src/${name.toLowerCase()}/filter-root/${name}FilterRoot.test.tsx › <${name}.FilterProvider><${name}.Root/></${name}.FilterProvider> › filterable popup conformance › list focus › ${title}`,
  }));
});
const listKeys = [
  [1428, "moves the highlight in place and points the list at it"],
  [1446, "selects the highlighted option with Enter"],
  [1455, "jumps to the first and last options with Home and End"],
  [1471, "selects the highlighted option with Space"],
  [1480, "moves a typed character into the input"],
  [1492, "moves a character typed on a focused option into the input"],
  [1504, "returns focus to the input when the highlight steps out past the first option"],
].map(([line, title]) => ({ id: "select-list-key-" + line, family: "Select", line, title }));
const cases = [
  ...originalsByFamily,
  ...listKeys,
  ...[
    ["germany", "keeps focus on the input after drag-to-select"],
    ["quick", "ignores a quick release with no travel on an option"],
    ["travel", "selects an unselected option after eight points of travel before the hold delay"],
    ["selected", "preserves an already selected option before the hold delay"],
    ["hover", "reports the hovered country with the pointer reason"],
    ["single", "selects once and closes a single-select popup"],
    ["outside", "dismisses once after release beyond the trigger and popup"],
    ...(process.env.RNBASE_FILTER_LIST_FOCUS_DRAG_COMPAT === "1"
      ? [["legacy-open", "an older mouse bridge opens on the completed click"]]
      : []),
    ["disabled", "skips a disabled option after a held mouse release"],
    ["click-veto", "honors cancellation on the released option"],
    ["open-veto", "does not retry a rejected opening on release"],
    ["finger", "waits for a finger tap to finish before opening"],
  ].map(([suffix, title]) => ({
    id: "select-filter-drag-" + suffix,
    family: "Select",
    line: suffix === "germany" ? 1259 : null,
    title,
  })),
  ...[
    [1169, "forward-modal", "moves focus past the modal popup on Tab"],
    [1169, "forward-nonmodal", "moves focus past the non-modal popup on Tab"],
    [null, "forward-control", "visits an independent editor inside the popup before leaving"],
    [null, "forward-clear", "visits Clear when the caller makes it a Tab stop"],
    [null, "forward-key-veto", "honors the filter editor canceling forward Tab"],
    [null, "back-key-veto", "honors the filter editor canceling reverse Tab"],
    [1196, "back", "returns focus to the trigger on Shift+Tab"],
    [1213, "veto", "keeps input focus when a caller cancels Shift+Tab"],
  ].map(([line, suffix, title]) => ({
    id: "select-filter-tab-" + suffix,
    family: "Select",
    line,
    title,
  })),
  ...[
    ["list-veto", "honors a caller canceling list navigation"],
    ["option-veto", "honors a caller canceling typing on an option"],
  ].map(([id, title]) => ({ id: "select-list-key-" + id, family: "Select", line: null, title })),
  ...["Menu", "Select"].flatMap((family) =>
    ["mouse", "touch", "pen"].map((tool) => ({
      family,
      id: family.toLowerCase() + "-open-" + tool,
      line: 80,
      title: "focuses the input only for a mouse open: " + tool,
    })),
  ),
  ...["Menu", "Select"].map((family) => ({
    family,
    id: family.toLowerCase() + "-open-veto",
    line: 80,
    title: "opens on the next mouse press after a caller veto",
  })),
  { id: "menu-expired", family: "Menu", line: null, title: "permits later unrelated list focus" },
  ...["Select", "Scrollable Menu"].map((family) => ({
    id: family === "Select" ? "select-scroll-request" : "menu-scroll-request",
    family,
    line: null,
    title: "reports the stock ScrollView request's default descendant focus",
  })),
];

const filter = new RegExp(process.env.RNBASE_FILTER_LIST_FOCUS_FILTER ?? ".");
module.exports = cases.filter(
  ({ id, line }) =>
    filter.test(id) &&
    (process.env.RNBASE_FILTER_LIST_FOCUS_DEFAULT_FLAGS !== "1" ||
      line === 80 ||
      id.startsWith("select-filter-drag-") ||
      id.startsWith("select-list-key-") ||
      id.startsWith("select-filter-tab-")),
);

const windowEvidence = {
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: "filterable-list-focus-window.native.test.tsx",
  receipt: "android-focus-scope/filterable-list-focus.md",
};
module.exports.selectFilterTabEvidence = Object.fromEntries(
  [1169, 1196, 1213].map((line) => [
    line,
    { ...windowEvidence, scenes: cases.filter((entry) => entry.line === line).map(({ id }) => id) },
  ]),
);
module.exports.selectListKeyRegistrations = listKeys.map(({ line, id, title }) => ({
  line,
  title: `<Select.FilterProvider><Select.Root/></Select.FilterProvider> › screen reader focus on the list › ${title}`,
  platformEvidence: { ...windowEvidence, scene: id },
}));
