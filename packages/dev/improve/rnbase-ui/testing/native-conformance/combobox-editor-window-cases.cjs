const restorationLines = [
  1876, 2055, 3124, 3319, 3338, 7668, 3475, 3501, 3537, 3579, 3603, 3626, 2440, 2738, 963, 1221,
  3738, 3784, 3840, 11031,
].filter((line) =>
  new RegExp(process.env.RNBASE_COMBOBOX_RESTORATION_FILTER ?? ".").test(String(line)),
);

const compositionCases = [
  [
    "combobox-input-974",
    "closes on an empty composition update when input clicks do not open the popup",
  ],
  ["combobox-input-1009", "clears the highlight on an empty composition update while staying open"],
  ["combobox-root-314", "retains the highlighted item for an Enter that commits marked text"],
  ["combobox-root-353", "retains the active option for a marked candidate arrow"],
  ["combobox-root-9734", "highlights the first matching item after IME composition"],
  ["nonempty-control", "publishes marked Japanese edits before finish on the same input path"],
];

const inlineSelectionScenes = [
  ["late-blur", 1925],
  ["late-hover", 2190],
  ["late-leave", 2233],
  ["late-blur-tab", "native"],
  ["late-initial", 1842],
  ["late-multiple", 2109],
  ["late-multiple-finger", "native"],
  ["late-multiple-optout", "native"],
  ["late-hover-delivery", "native"],
];

const selectionFilter = new RegExp(process.env.RNBASE_SELECTION_FILTER_CASES ?? ".");
const selectionFilterCases = [
  "select-158",
  "select-158-explicit-label",
  "select-158-native-label",
  "select-252",
  "select-252-inline",
  "combobox-435",
  "combobox-471",
  "combobox-471-plain",
  "combobox-471-bare-editor",
  "combobox-471-single-line",
].filter((id) => selectionFilter.test(id));

const popupEditorCases = [
  { id: "autocomplete-441", autocomplete: true, select: true },
  { id: "autocomplete-488", autocomplete: true, select: false },
  { id: "combobox-823", autocomplete: false, select: true },
  { id: "combobox-870", autocomplete: false, select: false },
  { id: "autocomplete-488-veto", autocomplete: true, select: false, veto: true },
];
const popupEditorFilter = new RegExp(process.env.RNBASE_POPUP_EDITOR_COMPOSITION_FILTER ?? ".");
const popupEditorVariants = popupEditorCases
  .flatMap((scenario) =>
    (scenario.autocomplete && !scenario.veto ? [false, true] : [false]).flatMap((keepMounted) =>
      [false, true].map((genericKeys) => ({
        ...scenario,
        keepMounted,
        genericKeys,
        name: [
          scenario.id,
          keepMounted ? "retained" : "remount",
          genericKeys ? "generic" : "default",
        ].join("-"),
      })),
    ),
  )
  .filter(({ name }) => popupEditorFilter.test(name));

const gridWindowTitles = {
  9794: "keeps gridcell typeahead active across Space in row mode without selecting",
  6946: "arrow keys navigate across rows and columns in grid mode",
  6995: "does not re-report the highlight on keys the grid does not handle",
  7113: "keeps grid navigation when autoHighlight surfaces an item before typing arrow keys",
  7144: "mirrors horizontal grid navigation in RTL mode",
  7189: "supports uneven rows navigation",
  7257: "supports uneven rows navigation within groups",
  "editor-no-highlight": "unclaimed horizontal keys and endpoints edit the stock selection",
  "editor-highlight": "shift selection and endpoints stay in an editor with an active cell",
  7039: "moves the input caret on ArrowLeft when no item is highlighted in grid mode",
  7076: "moves the input caret on ArrowRight when no item is highlighted in grid mode",
};

module.exports = {
  gridWindowTitles,
  popupEditorVariants,
  selectionFilterCases,
  restorationLines,
  compositionCases,
  inlineSelectionScenes,
};
