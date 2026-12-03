const popupPath = "select/popup/SelectPopup.test.tsx";
const triggerPath = "select/trigger/SelectTrigger.test.tsx";
const alignmentFixture = "select-alignment.native.test.tsx";

const popupAlignment = [
  "aligns the selected item with the trigger inline start in ltr",
  "aligns the selected item with the trigger inline start in ltr when popup padding shifts the item text",
  "aligns the selected item with the trigger inline end in rtl",
  "aligns the popup with the trigger inline end in rtl when no selected item text is available",
  "keeps item text aligned with the trigger after reopening",
].map((title) => `<Select.Popup /> › ${title}`);
const triggerSides = [
  "sets data-popup-side to the current popup side",
  "sets data-popup-side to the resolved side when alignItemWithTrigger is active",
].map((title) => `<Select.Trigger /> › style hooks › ${title}`);

const dedicatedCases = {
  [popupPath]: { [alignmentFixture]: popupAlignment },
  [triggerPath]: { [alignmentFixture]: triggerSides },
};

const behaviorResiduals = [
  ...popupAlignment.map((title) => ({
    file: `src/${popupPath}`,
    title,
    remaining:
      "The public positioner uses delivered native reference measurements and the test computes the relative text or popup edges from the applied style. Device layout, browser CSS and actual pointer delivery remain unverified.",
  })),
  ...triggerSides.map((title, index) => ({
    file: `src/${triggerPath}`,
    title,
    remaining:
      index === 0
        ? "Checks side resolution with native measurements and clears it using the native outside-press backdrop. Browser document and physical outside-hit delivery remain unverified."
        : "Checks the fallback side and overlapping alignment against delivered native measurements. Native layout and physical mouse delivery remain unverified.",
  })),
];

module.exports = { dedicatedCases, behaviorResiduals };
