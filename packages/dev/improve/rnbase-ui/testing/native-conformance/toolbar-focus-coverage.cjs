const transport = "Installed Fabric delivery and iOS hardware focus remain open.";
const tabs = "Browser tabindex remains outside the mounted replay.";
const disabled = "The intrinsic disabled and aria-disabled attributes remain browser coverage.";

const root = "<Toolbar.Root />";
const button = "<Toolbar.Button /> › rendering other Base UI components";
const input = "<Toolbar.Input />";
const group = `${button} › Toggle and ToggleGroup`;

const selectedEntry = `${input} › keyboard navigation › orientation: $orientation`;
const selectedEntryVariants = ["horizontal", "vertical"];
const selectedEntryEvidence = {
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: "toolbar-focus-window.native.test.tsx",
  receipt: "android-focus-scope/toolbar-input-selected-entry-observations.json",
};
const toolbarSelectedEntry = [
  {
    line: 140,
    title: selectedEntry,
    parameterTitles: () =>
      selectedEntryVariants.map((orientation) =>
        selectedEntry.replace("$orientation", orientation),
      ),
    platformEvidence: {
      ...selectedEntryEvidence,
      scenarios: selectedEntryVariants.map((orientation) => `selected-entry-${orientation}`),
      browserBoundary:
        "The native replay measures stock editor selection and caret collapse. Browser DOM selection and installed Android and iOS delivery remain outside this capture.",
    },
  },
  {
    line: 180,
    title: `${input} › disabled › does not trap keyboard focus when disabled`,
    platformEvidence: {
      ...selectedEntryEvidence,
      scenarios: ["selected-entry-disabled-tab"],
      browserBoundary:
        "The stock Android window delivers Tab and Shift+Tab to its mounted focus hosts. HTML disabled semantics and installed Android and iOS delivery remain outside this capture.",
    },
  },
];

const toolbarPointerCases = [
  {
    file: "src/toolbar/input/ToolbarInput.test.tsx",
    line: 43,
    title: `${input} › pointer interactions › does not steal focus while disabled and becomes pointer-focusable when enabled`,
    scenarios: [
      "pointer-disabled-editor",
      "pointer-ordinary-sibling",
      "pointer-readonly-editor",
      "pointer-accessibility-disabled-editor",
    ],
    remaining:
      "The Android window enters touch mode on primary down and clears button focus for both the disabled Toolbar editor and a stock TextInput sibling. Neither disabled editor takes focus. The same Toolbar editor receives focus and accepts text after enabling. Browser retention of button focus and installed delivery remain open.",
  },
  {
    file: "src/toolbar/input/ToolbarInput.test.tsx",
    line: 68,
    title: `${input} › pointer interactions › prevents click default actions while disabled`,
    scenarios: ["pointer-disabled-editor", "pointer-checkbox"],
    remaining:
      "The renderer covers the Toolbar editor's disabled press guard. The window also proves that the separate native Checkbox.Root rendered through Toolbar.Button stays unchecked while disabled and checks once when enabled. The HTML input[type=checkbox] default action remains browser-specific.",
  },
  {
    file: "src/toolbar/button/ToolbarButton.test.tsx",
    line: 164,
    title: "<Toolbar.Button /> › prop: disabled › allows hover handlers while blocking activation",
    scenarios: ["pointer-disabled-button"],
    remaining:
      "The Android window delivers a real mouse pointer move to the disabled and focusable button, blocks its press callback on release, and allows one press when the same button is enabled. HTML disabled and aria-disabled attributes, the literal mousemove handler, and installed delivery remain open.",
  },
].map(({ scenarios, ...entry }) => ({
  ...entry,
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "toolbar-focus-window.native.test.tsx",
    receipt: "android-focus-scope/toolbar-disabled-pointer-observations.json",
    scenarios,
  },
}));

const toolbarOverlayKeyboard = [
  [
    597,
    "Dialog",
    "dialog-enabled",
    "The nonmodal Dialog opens once from Enter, focuses its portalled popup, and closes once on Escape. The same Toolbar trigger regains Window focus and the title is removed.",
  ],
  [
    794,
    "Popover",
    "popover-enabled",
    "The text-only Popover opens once from Enter and leaves Window focus on the trigger. Escape closes it once, removes its content, and retains the same trigger.",
  ],
].map(([line, component, scenario, result]) => ({
  file: "src/toolbar/button/ToolbarButton.test.tsx",
  line,
  title: [button, component, "handles interactions"].join(" › "),
  remaining: result + " " + transport,
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popover-toolbar-window.native.test.tsx",
    receipt: "android-focus-scope/toolbar-stock-reconciliation.json",
    scenarios: [scenario],
  },
}));

// The declaration line and title refer to the pinned upstream file.
const toolbarFocus = [
  [
    48,
    `${root} › keyboard navigation › $direction, orientation: $orientation`,
    "mixed-*",
    "Four LTR and RTL layouts enter the toolbar by Tab, traverse button, link, group items and editor, wrap, then use Tab and Shift+Tab to exit and re-enter.",
  ],
  [
    105,
    `${root} › keyboard navigation › does not wrap focus when loopFocus is false`,
    "no-wrap",
    "Physical Left and Right at the endpoints keep the same mounted focus and the press between them reaches the other button.",
  ],
  [
    167,
    `${root} › prop: focusableWhenDisabled › toolbar items can be focused when disabled by default`,
    "disabled-default",
    `Tab and both arrows visit each disabled stock control including the noneditable text host. ${disabled} ${tabs}`,
  ],
  [
    210,
    `${root} › prop: focusableWhenDisabled › toolbar items can individually disable focusableWhenDisabled`,
    "disabled-exclusion",
    `Both arrow directions skip the opted-out disabled group button while reaching the other disabled controls. ${disabled} ${tabs}`,
  ],
  [
    254,
    `${root} › prop: focusableWhenDisabled › moves the initial tab stop off a disabled, non-focusable first item`,
    "initial-disabled",
    `Native Tab starts on the second button and the forward loop skips the disabled first button. ${tabs}`,
  ],
  [
    280,
    `${root} › prop: focusableWhenDisabled › keeps an enabled item with focusableWhenDisabled={false} navigable`,
    "enabled-opt-out",
    `An enabled button with the opt-out receives focus between its enabled siblings. ${disabled}`,
  ],
  [
    302,
    `${root} › prop: focusableWhenDisabled › skips a disabled Toolbar.Input with focusableWhenDisabled={false}`,
    "disabled-editor-exclusion",
    "Forward navigation moves between buttons past the opted-out native editor.",
  ],
  ...[
    [403, "Menu", "menu-disabled"],
    [524, "Select", "select-disabled"],
    [635, "Dialog", "dialog-disabled"],
    [829, "Popover", "popover-disabled"],
  ].map(([line, component, fixture]) => [
    line,
    `${button} › ${component} › disabled state`,
    fixture,
    `Native Tab reaches the disabled trigger. Enter, Space, Up and Down leave the popup closed and produce zero click and open callbacks. ${disabled}`,
  ]),
  [
    881,
    `${group} › handles interactions`,
    "toggle-rendered",
    "Tab and Right reach each rendered Toggle. Enter, Space and Enter produce one pressed callback for the corresponding control.",
  ],
  [
    928,
    `${group} › disabled state`,
    "toggle-rendered-disabled",
    `Tab and Right reach the disabled rendered Toggles with no pressed callbacks from Enter or Space. ${disabled}`,
  ],
  [
    986,
    `${group} › navigates and selects direct ToggleGroup > Toggle children`,
    "toggle-exclusive",
    "Both Right presses move native focus. Enter on the third Toggle replaces the initial selection with that value.",
  ],
  [
    1028,
    `${group} › skips disabled direct ToggleGroup > Toggle children`,
    "toggle-disabled-child",
    `One Right press skips the disabled middle Toggle. ${tabs}`,
  ],
  [
    1057,
    `${group} › supports multiple selection for direct ToggleGroup > Toggle children`,
    "toggle-multiple",
    "Right focuses the second Toggle and Enter adds it to the existing selection.",
  ],
  [
    1087,
    `${group} › supports a controlled ToggleGroup value`,
    "toggle-controlled",
    "Tab and Enter on the first Toggle update the controlled selection with one value callback.",
  ],
  [
    1114,
    `${group} › disables direct ToggleGroup children when Toolbar.Group is disabled`,
    "toggle-disabled-group",
    `Right crosses the entire disabled nested group in one press. ${tabs}`,
  ],
  [
    1151,
    `${group} › skips a direct Toggle that becomes disabled at runtime`,
    "toggle-runtime-disabled",
    "After the middle Toggle becomes disabled on a committed update, the next Right press reaches the third Toggle.",
  ],
  [
    90,
    `${input} › keyboard navigation › respects caret and selection boundaries in horizontal %s toolbars`,
    "editor-ltr, editor-rtl",
    "The text host receives actual selection events. Ranged and Shift-modified keys keep focus there. A collapsed selection at either boundary yields to the toolbar.",
  ],
  [
    211,
    `${input} › disabled › does not block vertical roving focus when disabled`,
    "disabled-editor-vertical",
    "Up and Down visit and leave the disabled stock editor in both directions.",
  ],
  [
    257,
    `${input} › rendering NumberField › handles interactions`,
    "number-editable",
    `Native Tab bypasses the steppers. A hardware Up and Down produce one value callback each, 6 then 5, with focus on the editor. ${tabs}`,
  ],
  [
    286,
    `${input} › rendering NumberField › disabled state`,
    "number-disabled",
    `Native Tab lands on the disabled editor and Up and Down produce no value callbacks. ${tabs} ${disabled}`,
  ],
];

const toggleStateCases = toolbarFocus.filter(
  ([line, title]) => title.startsWith(group) && [881, 986, 1057, 1087, 1151].includes(line),
);

const directions = ["ltr", "rtl"];
const layouts = directions.flatMap((direction) =>
  ["horizontal", "vertical"].map((orientation) => ({ direction, orientation })),
);
const toolbarTraversalScenes = {
  root: {
    48: layouts.map(({ direction, orientation }) => `mixed-${direction}-${orientation}`),
    105: ["no-wrap"],
    302: ["disabled-editor-exclusion"],
  },
  input: {
    90: directions.map((direction) => `editor-${direction}`),
    211: ["disabled-editor-roving-vertical"],
  },
};
function toolbarTraversalCoverage(part) {
  const evidence = Object.entries(toolbarTraversalScenes[part]).map(([line, scenarios]) => [
    line,
    {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "toolbar-focus-window.native.test.tsx",
      receipt: "android-focus-scope/toolbar-focus.md",
      scenarios,
    },
  ]);
  return {
    platformEvidenceByLine: Object.fromEntries(evidence),
    exactParameterTitles(_node, title) {
      if (title === `${root} › keyboard navigation › $direction, orientation: $orientation`) {
        return layouts.map(({ direction, orientation }) =>
          title.replace("$direction", direction).replace("$orientation", orientation),
        );
      }
      if (
        title ===
        `${input} › keyboard navigation › respects caret and selection boundaries in horizontal %s toolbars`
      ) {
        return directions.map((direction) => title.replace("%s", direction));
      }
    },
  };
}

module.exports = {
  toolbarTraversalCoverage,
  toolbarTraversalScenes,
  toolbarFocus,
  toggleStateCases,
  toolbarOverlayKeyboard,
  toolbarPointerCases,
  toolbarSelectedEntry,
  toolbarFocusResiduals: Object.fromEntries(
    toolbarFocus.map(([, title, , result]) => [title, `${result} ${transport}`]),
  ),
};
