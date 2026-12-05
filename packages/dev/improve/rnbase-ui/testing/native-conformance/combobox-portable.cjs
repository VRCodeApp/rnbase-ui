const iosChipRemove = {
  platform: "ios-fabric-27.2",
  status: "passed",
  nativeFile: "combobox-chip-remove-ios/App.jsx.template",
  receipt: "../device/combobox-chip-remove-ios/observations.json",
  sourceCommit: "1b608a0c75914d54ec8e171d3534fb6064fec097",
};

const comboboxPortableCases = {
  "autocomplete/root/AutocompleteRoot.test.tsx": [
    "<Autocomplete.Root /> › keyboard interactions › fills the input with the highlighted item on Space while the input is empty",
    "<Autocomplete.Root /> › drops a pending inline completion when readOnly is turned on",
    "<Autocomplete.Root /> › does not fill the input with the highlighted item when readOnly",
    "<Autocomplete.Root /> › input inside popup composition › commits a keyboard selection, restores trigger focus, and preserves it on reopen",
    "<Autocomplete.Root /> › input inside popup composition › preserves the typed value when the popup is dismissed with Escape",
    "<Autocomplete.Root /> › prop: autoHighlight › highlights the first item when opening via ArrowDown",
    "<Autocomplete.Root /> › prop: keepHighlight › keeps the current highlight when the pointer leaves the list",
    "<Autocomplete.Root /> › prop: keepHighlight › clears the highlight when the pointer leaves the list without keepHighlight",
    "<Autocomplete.Root /> › prop: keepHighlight › continues keyboard navigation from the kept highlight after pointer leave",
    '<Autocomplete.Root /> › prop: mode › mode="both": a completion queued after a pointer highlight does not replace an external controlled update',
  ],
  "combobox/chip-remove/ComboboxChipRemove.test.tsx": [
    "<Combobox.ChipRemove /> › interaction behavior › keeps a popup input focused when removing a chip rendered outside the popup",
    "<Combobox.ChipRemove /> › interaction behavior › should focus input after removing chip",
    "<Combobox.ChipRemove /> › interaction behavior › should keep the popup open while removing a chip",
    "<Combobox.ChipRemove /> › interaction behavior › removes a chip with Space but ignores unrelated keys",
    "<Combobox.ChipRemove /> › interaction behavior › keeps a different active item highlighted when removing a chip",
    "<Combobox.ChipRemove /> › interaction behavior › removes a filtered-out chip without clearing the visible highlight",
    "<Combobox.ChipRemove /> › interaction behavior › should handle keyboard activation",
  ],
  "combobox/chip/ComboboxChip.test.tsx": [
    "<Combobox.Chip /> › interaction behavior › should focus input on mouse down when enabled",
    "<Combobox.Chip /> › prop: disabled › should prevent deletion when disabled",
    "<Combobox.Chip /> › prop: disabled › should prevent mouse interactions when disabled",
    "<Combobox.Chip /> › prop: disabled › should prevent focus when disabled",
    "<Combobox.Chip /> › prop: readOnly › should prevent deletion when readOnly",
    "<Combobox.Chip /> › prop: readOnly › should prevent navigation when readOnly and also prevent deletion",
    "<Combobox.Chip /> › prop: readOnly › moves focus to the input when a chip is pressed while readOnly",
    "<Combobox.Chip /> › interaction behavior › should handle keyboard navigation when enabled",
    "<Combobox.Chip /> › interaction behavior › returns focus to the input for activation, vertical navigation, and text entry",
    "<Combobox.Chip /> › interaction behavior › leaves focus on a chip for modified printable keys",
    "<Combobox.Chip /> › interaction behavior › handles Delete as a chip removal key",
    "<Combobox.Chip /> › interaction behavior › mirrors chip keyboard navigation in RTL mode",
    "<Combobox.Chip /> › interaction behavior › should navigate through only rendered chips",
    "<Combobox.Chip /> › interaction behavior › should handle deletion when enabled",
  ],
  "combobox/chips/ComboboxChips.test.tsx": [
    "<Combobox.Chips /> › does not treat chip remove presses as chips-area presses",
    "<Combobox.Chips /> › does not focus or open when disabled by Field.Root",
    "<Combobox.Chips /> › focuses the input and opens when readOnly",
    "<Combobox.Chips /> › clears the highlighted chip when the popup opens",
  ],
  "combobox/clear/ComboboxClear.test.tsx": [
    "<Combobox.Clear /> › renders and clears the typed value in no-selection mode",
    "<Combobox.Clear /> › click clears selected value and focuses input",
    "<Combobox.Clear /> › does not dismiss a popup input when the clear button is rendered outside it",
    "<Combobox.Clear /> › clears selection without closing and restores popup input focus",
  ],
  "combobox/input-group/ComboboxInputGroup.test.tsx": [
    "<Combobox.InputGroup /> › focuses the input and opens when clicking input-group padding around chips",
    "<Combobox.InputGroup /> › does not handle chip presses a second time when chips are nested inside the input group",
    "<Combobox.InputGroup /> › focuses the input without opening when openOnInputClick is false",
    "<Combobox.InputGroup /> › does not focus or open when disabled by Field.Root",
    "<Combobox.InputGroup /> › focuses the input and opens when readOnly",
  ],
  "combobox/input/ComboboxInput.test.tsx": [
    "<Combobox.Input /> › rendering as a different element › renders as a <textarea> without an invalid `type` attribute and stays editable",
    "<Combobox.Input /> › rendering as a different element › applies combobox aria attributes to an inline <textarea> before it is interacted with",
    "<Combobox.Input /> › prop: readOnly › should render aria-readonly and readonly attributes when readOnly",
    "<Combobox.Input /> › prop: required › sets aria-required attribute when required",
    "<Combobox.Input /> › interaction behavior › should handle multiple selection with chips when readOnly",
    "<Combobox.Input /> › interaction behavior › should move focus to clear button when pressing Escape and popup is closed",
    "<Combobox.Input /> › interaction behavior › preserves caret position when controlled and inserting in the middle",
    "<Combobox.Input /> › interaction behavior › clears the chip highlight when focus returns to the input",
    "<Combobox.Input /> › interaction behavior › removes the last chip after clicking from a chip back to the input",
    "<Combobox.Input /> › interaction behavior › keeps focus on the input when navigating toward chips but none are rendered",
    "<Combobox.Input /> › interaction behavior › keeps the popup open after modified keyboard navigation",
    "<Combobox.Input /> › interaction behavior › toggles the highlighted item with Space in multiple mode while keeping the popup open",
    "<Combobox.Input /> › interaction behavior › types Space into a non-empty input with a highlighted item",
    "<Combobox.Input /> › interaction behavior › does not select an item for an IME keydown without a highlight",
    "<Combobox.Input /> › interaction behavior › does not restore an inline highlight after the highlighted slot is removed",
    "<Combobox.Input /> › interaction behavior › clears a closed multiple value on Escape and stops propagation",
    "<Combobox.Input /> › interaction behavior › lets Escape propagate when a closed multiple value is already empty",
    "<Combobox.Input /> › interaction behavior › lets Escape propagate from a closed inline combobox",
    "<Combobox.Input /> › data state attributes › sets data-popup-side to the current popup side",
  ],
  "combobox/popup/ComboboxPopup.test.tsx": [
    "<Combobox.Popup /> › focuses the popup instead of its input when opened by touch",
    "<Combobox.Popup /> › honors initialFocus={false}",
  ],
  "combobox/root/ComboboxRoot.test.tsx": [
    "<Combobox.Root /> › coverage edge cases › clears a multiple inline query on close",
    "<Combobox.Root /> › coverage edge cases › omits groups with no matching items",
    "<Combobox.Root /> › does not focus input when closing via trigger click (input inside popup)",
    "<Combobox.Root /> › IME composition › does not select the highlighted item with an Enter that commits IME text",
    "<Combobox.Root /> › calls onOpenChangeComplete after the closed popup resets the input",
    "<Combobox.Root /> › input inside popup composition › discards an uncommitted query on Escape and preserves the selection",
    "<Combobox.Root /> › does not aria-hide the input group when the input is outside the popup",
    "<Combobox.Root /> › selection behavior › single › fires onOpenChange once with reason item-press on mouse click",
    "<Combobox.Root /> › selection behavior › single › fires onOpenChange once with reason item-press on Enter selection",
    "<Combobox.Root /> › selection behavior › single › should reset input value to selected value when popup closes without selection",
    "<Combobox.Root /> › selection behavior › single › does not snap the highlight to a stale index while filtering an inline list (items prop)",
    "<Combobox.Root /> › selection behavior › single › highlights the first selected item on mount and keeps the highlight when toggling in a multiple inline list (items prop)",
    "<Combobox.Root /> › selection behavior › multiple › restores the highlight when clearing with the input outside the popup",
    "<Combobox.Root /> › selection behavior › multiple › anchors to the first selected item when opened with the keyboard",
    "<Combobox.Root /> › selection behavior › multiple › continues arrow navigation from the anchor rather than the top of the list",
    "<Combobox.Root /> › selection behavior › multiple › keeps the toggled item highlighted when selecting with the keyboard while filtering",
    '<Combobox.Root /> › keyboard interaction › clicking on "listbox" keeps the focus on the input',
    "<Combobox.Root /> › prop: readOnly › should render readOnly state on the input",
    "<Combobox.Root /> › prop: readOnly › should browse the items with the arrow keys when readOnly",
    "<Combobox.Root /> › prop: readOnly › should report arrow-key highlights as keyboard-driven when readOnly",
    "<Combobox.Root /> › prop: readOnly › should not commit a value with Enter on a highlighted item when readOnly",
    "<Combobox.Root /> › aria attributes › sets aria-controls to the dialog popup on trigger",
    "<Combobox.Root /> › aria attributes › points aria-controls at a custom popup id on the trigger",
    "<Combobox.Root /> › aria attributes › points aria-controls at a popup id supplied through the render prop",
    "<Combobox.Root /> › coverage edge cases › restores the first highlight after an always-highlighted query becomes empty",
    "<Combobox.Root /> › prop: autoHighlight › highlights the first matching item after typing (multiple mode)",
    '<Combobox.Root /> › prop: multiple › clears the input with the "input-clear" reason and the item click event on pointer selection',
    '<Combobox.Root /> › prop: multiple › clears the input with the "input-clear" reason and the originating keydown event on keyboard selection',
    "<Combobox.Root /> › prop: multiple › keeps the popup input focused through keyboard selection and restores the last selection",
    "<Combobox.Root /> › prop: multiple › still clears the kept filter text once the popup closes",
    "<Combobox.Root /> › prop: autoHighlight › keeps the first highlight when typing opens a kept-mounted list",
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › keeps a hovered item highlighted when individually rendered items arrive",
    "<Combobox.Root /> › prop: autoHighlight › highlights the first matching item after typing (single mode)",
    "<Combobox.Root /> › prop: autoHighlight › keeps the active item highlighted after clearing the last selected value",
    "<Combobox.Root /> › prop: autoHighlight › does not shift highlight to the previous selected item on Enter deselect",
    "<Combobox.Root /> › prop: autoHighlight › continues ArrowDown navigation from the Enter-selected item (multiple mode)",
    "<Combobox.Root /> › prop: autoHighlight › keeps highlight in sync after selecting then backspacing to a single match",
    "<Combobox.Root /> › prop: onItemHighlighted › fires on keyboard navigation",
    "<Combobox.Root /> › prop: onItemHighlighted › reports a pointer highlight after keyboard navigation",
    "<Combobox.Root /> › prop: onItemHighlighted › reports no keyboard reason when typing clears the highlight",
    "<Combobox.Root /> › highlight restoration when clearing the query › restores an array-valued single selection when the query is cleared",
    "<Combobox.Root /> › highlight restoration when clearing the query › returns the highlight to the selected item when the input is cleared",
    "<Combobox.Root /> › highlight restoration when clearing the query › returns the highlight to the selected item without the items prop",
    "<Combobox.Root /> › prop: open › controls the open state",
    "<Combobox.Root /> › prop: onOpenChange › fires when opening and closing",
    "<Combobox.Root /> › Field › Combobox.Label focuses trigger without opening when input is inside popup",
    "<Combobox.Root /> › Field › [data-dirty]",
    "<Combobox.Root /> › prop: isItemEqualToValue › does not call comparator with undefined when items load asynchronously after opening",
    "<Combobox.Root /> › prop: isItemEqualToValue › keeps showing items after selecting in controlled input-inside-popup async load flow",
    "<Combobox.Root /> › prop: highlightItemOnHover › highlights an item on mouse move by default",
    "<Combobox.Root /> › prop: loopFocus › loops focus from last to first item with ArrowDown by default",
    "<Combobox.Root /> › prop: loopFocus › loops focus from first to last item with ArrowUp by default",
    "<Combobox.Root /> › prop: loopFocus › does not loop focus from last to first with ArrowDown when loopFocus={false}",
    "<Combobox.Root /> › prop: loopFocus › does not loop focus from first to last with ArrowUp when loopFocus={false}",
    "<Combobox.Root /> › prop: grid › sets grid roles when grid is enabled and rows are used",
    "<Combobox.Root /> › prop: grid › arrow keys navigate across rows and columns in grid mode",
    "<Combobox.Root /> › prop: grid › does not re-report the highlight on keys the grid does not handle",
    "<Combobox.Root /> › prop: grid › moves the input caret on ArrowLeft when no item is highlighted in grid mode",
    "<Combobox.Root /> › prop: grid › moves the input caret on ArrowRight when no item is highlighted in grid mode",
    "<Combobox.Root /> › prop: grid › keeps grid navigation when autoHighlight surfaces an item before typing arrow keys",
    "<Combobox.Root /> › prop: grid › mirrors horizontal grid navigation in RTL mode",
    "<Combobox.Root /> › prop: grid › supports uneven rows navigation",
    "<Combobox.Root /> › prop: grid › supports uneven rows navigation within groups",
  ],
  "combobox/trigger/ComboboxTrigger.test.tsx": [
    "<Combobox.Trigger /> › prop: disabled › ignores native keydown events on a disabled non-native trigger",
    "<Combobox.Trigger /> › interaction behavior › should toggle popup when enabled",
    "<Combobox.Trigger /> › interaction behavior › closes a popup opened with an arrow key",
    "<Combobox.Trigger /> › validates the $name value when blurred",
    "<Combobox.Trigger /> › prop: readOnly › does not commit a value with typeahead on a closed trigger",
    "<Combobox.Trigger /> › prop: readOnly › opens on $name when readOnly",
    "<Combobox.Trigger /> › interaction behavior › opens popup when pressing ArrowDown or ArrowUp",
    "<Combobox.Trigger /> › aria attributes › sets aria-required attribute when required (input inside popup)",
    "<Combobox.Trigger /> › typeahead › selects item when typing after the popup has been opened and closed (items prop, strict: %s)",
    "<Combobox.Trigger /> › typeahead › selects item when typing on focused trigger (input inside popup)",
    "<Combobox.Trigger /> › typeahead › cycles to the next matching item when typing after open/close (no items prop, keepMounted %s)",
    "<Combobox.Trigger /> › typeahead › cycles from the selected item after reordering items while closed (no items prop)",
    "<Combobox.Trigger /> › typeahead › only matches mounted indexed item labels when typing on the focused trigger",
    "<Combobox.Trigger /> › data state attributes › sets data-popup-side to the current popup side",
    "<Combobox.Trigger /> › data state attributes › toggles data-list-empty when the filtered list is empty",
    "<Combobox.Trigger /> › data state attributes › has data-placeholder when no value is selected",
    "<Combobox.Trigger /> › data state attributes › does not have data-placeholder when value is selected",
    "<Combobox.Trigger /> › data state attributes › has data-placeholder when multiple mode has empty array",
    "<Combobox.Trigger /> › data state attributes › does not have data-placeholder when multiple mode has a default value",
  ],
};

const comboboxBrowserGaps = [
  {
    file: "src/combobox/chip/ComboboxChip.test.tsx",
    title:
      "<Combobox.Chip /> › prop: readOnly › should render aria-readonly attribute when readOnly",
    reason:
      "The DOM chip aria-readonly attribute has no React Native View accessibility-state equivalent.",
    status: "browser-only",
  },
  {
    file: "src/combobox/input/ComboboxInput.gecko.test.tsx",
    title: "<Combobox.Input /> in Gecko RTL › uses Gecko RTL caret positions for Home and End",
    reason:
      "The pinned Gecko case places Home at 5 and End at 0 for apple in an RTL provider. On Android API 36 both the public Combobox and a stock RTL TextInput placed Home at 0 and End at 5 for apple, and at 4 and 0 for תפוח. See testing/device/combobox-android-overflow/rtl-caret.json.",
    status: "browser-only",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title:
      "<Combobox.Root /> › coverage edge cases › falls back to the trigger after an external input unmounts",
    reason:
      "The test transfers focus from the HTML hidden form control after an external input unmounts.",
    status: "browser-only",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title:
      "<Combobox.Root /> › coverage edge cases › moves hidden-control focus to the trigger when the input is inside the popup",
    reason: "The test transfers focus from an HTML hidden form control to the popup's trigger.",
    status: "browser-only",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title:
      "<Combobox.Root /> › coverage edge cases › safely handles hidden-control focus without a visible control",
    reason: "The test focuses the HTML hidden form control without any visible control available.",
    status: "browser-only",
  },
  {
    file: "src/combobox/trigger/ComboboxTrigger.test.tsx",
    title:
      "<Combobox.Trigger /> › aria attributes › sets aria-readonly attribute when readOnly (input inside popup)",
    reason:
      "The DOM trigger aria-readonly attribute has no React Native View accessibility-state equivalent.",
    status: "browser-only",
  },
];

const comboboxEditorResiduals = [
  {
    file: "src/combobox/input/ComboboxInput.test.tsx",
    title:
      "<Combobox.Input /> › prop: readOnly › should render aria-readonly and readonly attributes when readOnly",
  },
  {
    file: "src/combobox/input/ComboboxInput.test.tsx",
    title:
      "<Combobox.Input /> › interaction behavior › should handle multiple selection with chips when readOnly",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title: "<Combobox.Root /> › prop: readOnly › should render readOnly state on the input",
  },
].map((row) => ({
  ...row,
  remaining:
    "The native editor exposes editable=false. The separate DOM aria-readonly attribute has no stock TextInput equivalent.",
}));
comboboxEditorResiduals.push({
  file: "src/combobox/root/ComboboxRoot.test.tsx",
  title:
    "<Combobox.Root /> › selection behavior › single › highlights the first selected item on mount and keeps the highlight when toggling in a multiple inline list (items prop)",
  remaining:
    "The native renderer delivers mouse movement before the press and verifies the active option and deselection. Physical mouse delivery remains unverified.",
});
comboboxEditorResiduals.push(
  ...comboboxPortableCases["combobox/root/ComboboxRoot.test.tsx"]
    .filter((title) => title.includes(" › prop: grid › ") && !title.includes("sets grid roles"))
    .map((title) => ({
      file: "src/combobox/root/ComboboxRoot.test.tsx",
      title,
      remaining: title.includes("input caret")
        ? "The API 35 window dispatches both horizontal keys to the mounted editor and observes stock selection movement with no active descendant or highlight callback. See android-focus-scope/combobox-grid-window.md. Installed Fabric event transport, physical HID and iOS remain separate."
        : "The packed API 35 window replay verifies the exact key sequence, callback sequence, focused editor and active descendant IDs on the registered grid. See android-focus-scope/combobox-grid-window.md. Installed Fabric event transport, physical HID, iOS and browser DOM behavior remain separate.",
    })),
);
comboboxEditorResiduals.push(
  ...[
    "should browse the items with the arrow keys when readOnly",
    "should report arrow-key highlights as keyboard-driven when readOnly",
    "should not commit a value with Enter on a highlighted item when readOnly",
  ].map((title) => ({
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title: `<Combobox.Root /> › prop: readOnly › ${title}`,
    remaining:
      "A packed API 35 window exercises mouse opening, focus on the non-editable stock editor, and hardware keys in both React Native key profiles with the read-only capability. Installed Fabric transport, iOS, and an Android bridge without that capability remain open. See android-focus-scope/combobox-read-only-window.md.",
  })),
  {
    file: "src/autocomplete/root/AutocompleteRoot.test.tsx",
    line: 626,
    title:
      "<Autocomplete.Root /> › does not fill the input with the highlighted item when readOnly",
    remaining:
      "Stock Android API 35 focuses the noneditable ReactEditText without a pointer. Two Down presses open and highlight alpha while its native text remains empty. The editable control completes alpha. Literal DOM state, installed Fabric delivery, physical hardware and iOS remain separate.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "autocomplete-highlight-window.native.test.tsx",
      receipt: "android-focus-scope/autocomplete-highlight-window.md",
      scene: "626",
    },
  },
);
comboboxEditorResiduals.push(
  {
    file: "src/autocomplete/root/AutocompleteRoot.test.tsx",
    title:
      "<Autocomplete.Root /> › input inside popup composition › commits a keyboard selection, restores trigger focus, and preserves it on reopen",
    remaining:
      "The packed public control and mounted Android API 35 window verify typed al, the highlighted alpha option, one Enter selection, actual trigger focus, and reopening the focused editor with alpha. The retained and remounted portals pass with either key setting. Installed Fabric, physical keyboard and IME delivery, and iOS remain unverified.",
  },
  {
    file: "src/autocomplete/root/AutocompleteRoot.test.tsx",
    title:
      "<Autocomplete.Root /> › input inside popup composition › preserves the typed value when the popup is dismissed with Escape",
    remaining:
      "The mounted Android editor keeps the typed al through Escape, moves actual focus to the trigger, and reopens with al and only alpha and alpine visible. Both portal mount modes and Android key settings pass. Installed Fabric, physical keyboard and IME delivery, and iOS remain unverified.",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title:
      "<Combobox.Root /> › input inside popup composition › discards an uncommitted query on Escape and preserves the selection",
    remaining:
      "The mounted stock Android editor accepts ban and Escape returns focus to the same trigger with Apple still selected and no change callback. The reopened editor is blank and restores the full list in both key settings. Installed Fabric, physical keyboard and IME delivery, and iOS remain unverified.",
  },
  {
    file: "src/combobox/chip-remove/ComboboxChipRemove.test.tsx",
    line: 181,
    title:
      "<Combobox.ChipRemove /> › interaction behavior › should focus input after removing chip",
    remaining:
      "A stock remove tap focuses the original UIKit TextInput and requests an empty value once with no popup. The API 35 Window observes the same behavior. The original's DOM focus assertion retains its browser scope.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "combobox-chip-remove-window.native.test.tsx",
      receipt: "android-focus-scope/combobox-chip-remove-observations.json",
      scene: "181-touch",
      ios: { ...iosChipRemove, scene: "181" },
    },
  },
  {
    file: "src/combobox/chip-remove/ComboboxChipRemove.test.tsx",
    line: 202,
    title:
      "<Combobox.ChipRemove /> › interaction behavior › should keep the popup open while removing a chip",
    remaining:
      "Stock iPhone touch and Android API 35 removal each request one empty value. The same external editor remains focused and the same list stays open. The original browser listbox lookup retains its DOM scope.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "combobox-chip-remove-window.native.test.tsx",
      receipt: "android-focus-scope/combobox-chip-remove-observations.json",
      scene: "202-touch",
      ios: { ...iosChipRemove, scene: "202" },
    },
  },
  {
    file: "src/combobox/chip-remove/ComboboxChipRemove.test.tsx",
    line: 235,
    title:
      "<Combobox.ChipRemove /> › interaction behavior › keeps a popup input focused when removing a chip rendered outside the popup",
    remaining:
      "With actual focus established by an independent editor tap after the iPhone touch opener, external removal preserves that UIKit responder and the same popup and list. The value-derived chip unmounts and Apple loses native selection, then a separate option tap reselects it. A stock trigger touch leaves the popup editor unfocused at open and removal subsequently focuses it. The original mouse-open focus chronology and literal aria-selected remain browser assertions.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "combobox-chip-remove-window.native.test.tsx",
      receipt: "android-focus-scope/combobox-chip-remove-observations.json",
      scene: "235-touch",
      ios: { ...iosChipRemove, scene: "235-focused", controlScene: "235" },
    },
  },
  ...[
    [
      "combobox/root/ComboboxRoot.test.tsx",
      "<Combobox.Root /> › selection behavior › multiple › continues arrow navigation from the anchor rather than the top of the list",
    ],
    [
      "combobox/root/ComboboxRoot.test.tsx",
      "<Combobox.Root /> › prop: multiple › still clears the kept filter text once the popup closes",
    ],
  ].map(([file, title]) => ({
    file: `src/${file}`,
    title,
    remaining:
      "The renderer records focus requests and delivers native focus events. Platform focus and physical keyboard delivery still need device verification.",
  })),
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title:
      "<Combobox.Root /> › selection behavior › multiple › anchors to the first selected item when opened with the keyboard",
    remaining:
      "The renderer starts by focusing the native trigger ref and sends ArrowDown. Physical Tab traversal and keyboard delivery still need device verification.",
  },
);

comboboxEditorResiduals.push(
  ...[
    {
      line: 1058,
      title:
        "<Combobox.Trigger /> › typeahead › cycles to the next matching item when typing after open/close (no items prop, keepMounted %s)",
      scene: "1058-false and 1058-true",
      observation:
        "Stock Android API 35 mouse and keyboard packets open the list, close it with Escape and return native focus to the same trigger. In both portal mount modes and RN key profiles, a selects and displays apricot once.",
    },
    {
      line: 1100,
      title:
        "<Combobox.Trigger /> › typeahead › cycles from the selected item after reordering items while closed (no items prop)",
      scene: "1100",
      observation:
        "A scripted reorder preserves the mounted trigger's focus after stock Android API 35 opening and Escape. The selected index moves from 0 to 1 and a wraps to apricot in both RN key profiles.",
    },
  ].map(({ line, title, scene, observation }) => ({
    file: "src/combobox/trigger/ComboboxTrigger.test.tsx",
    line,
    title,
    remaining: `${observation} Installed Fabric, physical input and iOS remain unverified.`,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "combobox-closed-trigger-window.native.test.tsx",
      receipt: "android-focus-scope/combobox-closed-trigger-observations.json",
      scene,
    },
  })),
);

module.exports = { comboboxPortableCases, comboboxBrowserGaps, comboboxEditorResiduals };
