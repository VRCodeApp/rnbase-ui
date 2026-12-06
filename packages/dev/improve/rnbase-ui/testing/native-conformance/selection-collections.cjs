const comboboxHeldRelease = require("#combobox-held-release-cases");
const { join } = require("node:path");
const { selectedNames } = require("#behavior-planning");
const { findAll, isTest, readSource, testName, upstreamReact } = require("#upstream");
const { collectionSourceEdits, collectionValueSourceEdits } = require("#collection-source");
const { collectionBrowserGaps, touchScrollLockTitles } = require("#collection-gaps");
const anchoredTouchScroll = require("#anchored-touch-scroll-catalog");
const { behaviorResiduals: privateComboboxResiduals } = require("#combobox-private-selection");
const { behaviorResiduals: menuTransitionResiduals } = require("#menu-transition-cases");
const menuFilterTail = require("#menu-filter-tail-catalog");
const menuTabRows = require("#menu-tab-cases");
const menuDialogWindowCases = require("#menu-dialog-window-cases");
const { comboboxPortableSource } = require("#combobox-portable-source");
const comboboxAutofill = require("#combobox-autofill-cases");
const comboboxDialogPattern = require("#combobox-dialog-pattern-observations");
const contextMenuPointer = require("#context-menu-pointer-observations");
const contextMenuRelease = require("#context-menu-release-observations");
const contextMenuTab = require("#context-menu-tab-observations");
const selectAutofill = require("#select-autofill-cases");
const selectTrailingSpace = require("#select-trailing-space-observations");
const { selectKeyboardSource } = require("#select-keyboard-source");
const { selectScrollSource, selectScrollTitleVariants } = require("#select-scroll-source");
const selectFollowup = require("#select-followup-catalog");
const selectAlignedResizing = require("#select-aligned-resizing-catalog");
const textPopupFieldObservations = require("#text-popup-field-observations");
const comboboxItemMouseFocus =
  "<Combobox.Item /> › prevents default on mousedown so pointer selection does not steal input focus";
const autocompleteServerForm = [
  [
    "server-renders only the inline input name for native FormData",
    "The native server prepares one inline editor and an empty form registry. The fresh native mount registers the edited value once. Counting named HTML inputs, browser FormData, and same-tree hydration remain browser-specific.",
  ],
  [
    "server-renders only the outside-popup input name for native FormData",
    "The native server prepares one editor outside the closed popup. The fresh native mount registers that editor and submits its value. HTML input names, browser FormData, and same-tree hydration remain browser-specific.",
  ],
  [
    "server-renders the default popup input value without a form name before hydration",
    "The native server renders the default text in the trigger and leaves the popup editor and form registration absent. A fresh native mount submits the default value while the popup is closed. Serialized HTML hidden inputs, browser FormData, and same-tree hydration remain browser-specific.",
  ],
].map(([title, remaining]) => ({
  file: "src/autocomplete/root/AutocompleteRoot.test.tsx",
  title: `<Autocomplete.Root /> › Form › ${title}`,
  remaining,
}));
const collectionFormCases = [
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title:
      "<Combobox.Root /> › selection behavior › multiple › should create multiple hidden inputs for form submission",
    remaining:
      "One native Form owner supplies all three selected values in order. The original checks that each value appears in a separate hidden HTML input.",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title: "<Combobox.Root /> › Field › should receive name prop from Field.Root",
    remaining:
      "The native Form registers the visible editor under the inherited Field.Root name and submits the selection. The original reads the name from a hidden HTML input.",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title:
      "<Combobox.Root /> › prop: required › keeps the hidden input required when no selection exists in multiple mode",
    remaining:
      "The native Form blocks submission for an empty required selection and clears the constraint when filled, optional, or disabled. The hidden input's required attribute and browser constraint validation remain browser-specific.",
  },
  {
    file: "src/select/root/SelectRoot.test.tsx",
    title:
      "<Select.Root /> › prop: multiple › keeps the hidden input required when no selection exists",
    remaining:
      "The trigger owns the native Form value. An empty required selection blocks submission and the constraint clears when filled, optional, or disabled. The hidden input's required attribute and browser constraint validation remain browser-specific.",
  },
];
const {
  comboboxPortableCases,
  comboboxBrowserGaps,
  comboboxEditorResiduals,
} = require("#combobox-portable");
const {
  menuKeyboardCases,
  menuHiddenNavigationCases,
  menuPointerHighlightCases,
  menuHoverTailCases,
  menuOutsideEscapeCases,
  menuRootHoverHandoffCases,
  menuRootAccessibilityCases,
  menuSubmenuAccessibilityCases,
  filterPlainTabBoundary,
  menuRetainedQueryCases,
  menuFilteredItemCases,
  menuDetachedCases,
  detachedControlled,
  detachedAcrossPopovers,
  menuSubmenuTriggerCases,
  menuPopupLabelCase,
  menuPopupToolbarCase,
  menuPopupFinalFocus,
  menuPopupBoundaryCases,
  filterPopupCloseKeyMatrix,
  menuFilterKeyboardCases,
  filterNativePointerCases,
  filterHoverOwnershipCases,
  filterPopupReturnsAfterTap,
  filterPopupReturnsFromPlain,
  filterSubmenuTriggerKeepsFocus,
  menuFilterSubmenuTriggerCases,
  menuScopingKeyboardCases,
  menuRetainedScopingCases,
  menuSubmenuKeyboardCases,
  mixedSubmenuClose,
  retainedExternalSubmenu,
  menuSubmenuPointerCases,
  menuItemKeyboardCases,
  itemPointerCancellation,
  menuCheckboxKeyboardCases,
  menuRadioKeyboardCases,
  menuTriggerKeyboardCases,
  triggerPointerCancellation,
  menuTriggerTimers,
  menuInitialHighlightCases,
  initialScreenReader,
  initialTouch,
  menuRovingCoverage,
  menuOpeningFocusCases,
  menuListKeyboardCases,
  menuPositionerCases,
  menuBackdropCases,
  menuTriggerlessCases,
  menubarKeyboardCases,
  menubarTabAfterDisabled,
  menubarTabCases,
  menubarTabFocus,
  contextMenuTabCases,
  menubarNestedPointerCases,
  menuNativeKeyboardCases,
  menuKeyboardEdits,
  menuStoreSourceEdits,
} = require("#menu-keyboard-source");

const selectScrollPath = "select/scroll-arrow/SelectScrollArrow.test.tsx";
const retainedComboboxDialogTitle =
  '<Combobox.Root /> › dialog pattern › clears the highlight when a keepMounted dialog closes (multiple=%s, query="%s")';

function withMenuKeyboard(options) {
  const base = collectionSourceEdits(options);
  return (...args) => {
    const collection = base(...args);
    const [setup, ...keyboard] = menuKeyboardEdits(...args);
    // Register the mock Android view manager before the collection fixture loads PortalHost.
    return setup ? [setup, ...collection, ...keyboard] : collection;
  };
}

const behaviorCases = {
  "menu/store/MenuStore.test.ts": { sourceEdits: menuStoreSourceEdits },
  "menu/utils/menuTreeEvents.test.ts": { sourceEdits: menuStoreSourceEdits },
  "select/store.test.tsx": selectFollowup.storeBehavior,
  "combobox/items/createItems.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    nativeTextFocus: true,
    textInputValueNames: ["input"],
    sourceEdits: collectionSourceEdits({ groupLabels: ["Design", "Engineering"] }),
  },
  "combobox/root/utils/useFilter.test.tsx": {
    portable: true,
    sourceEdits(source) {
      const statement = source.statements.find(
        (node) => node.moduleSpecifier?.text === "./useFilter",
      );
      return [
        [
          statement.getStart(source),
          statement.end,
          'import { Combobox } from "@rnbase-ui/react/combobox";\nconst useComboboxFilter = Combobox.useFilter;',
        ],
      ];
    },
  },
  "combobox/root/ComboboxRoot.test.tsx": {
    portable: true,
    exactParameterTitles(_node, title) {
      if (title !== retainedComboboxDialogTitle) return undefined;
      return [false, true].flatMap((multiple) =>
        ["", "Ba"].map((query) => title.replace("%s", String(multiple)).replace("%s", query)),
      );
    },
    preserveTypingFocus: true,
    nativeTextFocus: true,
    textInputValueNames: ["input"],
    omitSetup: [
      "popupConformanceTests",
      "popupListConformanceTests",
      "hiddenInputTypeTests",
      "clock.withFakeTimers",
      "ignoreActWarnings",
    ],
    omitDeclarations: ["SelectedIndexProbe", "ActiveIndexProbe", "ClearActiveIndexButton"],
    suites: [
      "<Combobox.Root /> › closing before the popup attaches",
      "<Combobox.Root /> › manual unmount lifecycle",
      "<Combobox.Root /> › selection behavior › single",
      "<Combobox.Root /> › selection behavior › multiple",
      "<Combobox.Root /> › prop: id",
      "<Combobox.Root /> › prop: itemToStringLabel",
      "<Combobox.Root /> › initial input value derivation",
      "<Combobox.Root /> › input value synchronization",
      "<Combobox.Root /> › prop: filter",
      "<Combobox.Root /> › prop: filteredItems",
      "<Combobox.Root /> › prop: limit",
      "<Combobox.Root /> › Field",
      "<Combobox.Root /> › Field › [data-filled]",
      "<Combobox.Root /> › prop: isItemEqualToValue",
    ],
    except: [
      "<Combobox.Root /> › selection behavior › single › should not auto-close during browser autofill",
    ],
    sourceEdits: collectionSourceEdits({
      valueTextHost: true,
      groupLabels: ["citrus", "berries"],
      orderedCombobox: true,
    }),
  },
  "combobox/collection/ComboboxCollection.test.tsx": { portable: true },
  "combobox/group-label/ComboboxGroupLabel.test.tsx": {
    portable: true,
    sourceEdits: collectionSourceEdits({ groupLabelHostText: "Label" }),
  },
  "combobox/empty/ComboboxEmpty.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    suites: ["<Combobox.Empty />"],
    omitSetup: ["clock.withFakeTimers"],
  },
  "combobox/item-indicator/ComboboxItemIndicator.test.tsx": { portable: true },
  "combobox/input/ComboboxInput.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    suites: ["<Combobox.Input /> › prop: disabled", "<Combobox.Input /> › prop: readOnly"],
  },
  "combobox/value/ComboboxValue.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    nativeTextFocus: true,
    sourceEdits: collectionSourceEdits({ valueTextHost: true }),
  },
  "context-menu/trigger/ContextMenuTrigger.test.tsx": {
    portable: true,
    omitSetup: ["beforeEach", "clock.withFakeTimers"],
    sourceEdits: collectionSourceEdits({
      contextButton: true,
      keyboardTarget: 'screen.getByRole("menu")',
    }),
    include: [
      "<ContextMenu.Trigger /> › should open menu on right click (context menu event)",
      "<ContextMenu.Trigger /> › adds open state attributes",
      "<ContextMenu.Trigger /> › should call onOpenChange when menu is opened via right click",
      "<ContextMenu.Trigger /> › prop: disabled › does not open on right-click when disabled",
    ],
  },
  "context-menu/root/ContextMenuRoot.test.tsx": {
    only: ["<ContextMenu.Root /> › interactions › does not open when disabled"],
    omitSetup: ["vi.mock", "beforeEach", "clock.withFakeTimers"],
    sourceEdits: collectionSourceEdits({ contextButton: true }),
  },
  "menubar/Menubar.test.tsx": {
    portable: true,
    nativeTextFocus: true,
    suites: ["<Menubar /> › disabled state", "<Menubar /> › when using $name › role"],
    omitSetup: ["beforeEach", "afterEach"],
    sourceEdits: collectionSourceEdits({
      fixtureRef: true,
      hostRoles: ["menubar"],
      keyboardTarget: (test) =>
        menuNativeKeyboardCases.has(testName(test)) ? undefined : "firstTrigger",
    }),
    include: [
      "<Menubar /> › when using $name › role › sets aria-orientation on the root element",
      "<Menubar /> › when using $name › role › opens a menu of a vertical $direction menubar with $openKey",
    ],
  },
  "menu/item/MenuItem.test.tsx": {
    omitSetup: ["clock.withFakeTimers"],
    only: [
      "<Menu.Item /> › calls the onClick handler when clicked",
      "<Menu.Item /> › does not close the menu when onClick prevents Base UI handler",
      "<Menu.Item /> › prop: closeOnClick › closes the menu when the item is clicked by default",
      "<Menu.Item /> › prop: closeOnClick › when `closeOnClick=false` does not close the menu when the item is clicked",
    ],
  },
  "autocomplete/root/AutocompleteRoot.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    nativeTextFocus: true,
    textInputValueNames: ["input"],
    sourceEdits: collectionSourceEdits({
      keyboardTarget: 'screen.getByRole("combobox")',
      valueTextHost: true,
    }),
    suites: [
      "<Autocomplete.Root /> › manual unmount lifecycle",
      "<Autocomplete.Root /> › prop: value",
      "<Autocomplete.Root /> › prop: mode",
      "<Autocomplete.Root /> › prop: filter",
      "<Autocomplete.Root /> › prop: autoHighlight",
      "<Autocomplete.Root /> › prop: autoHighlight › asynchronous items",
      "<Autocomplete.Root /> › object item stringification",
    ],
    include: [
      "<Autocomplete.Root /> › prop: autoHighlight › highlights the first item when typing and keeps it during filtering",
      "<Autocomplete.Root /> › prop: autoHighlight › links aria-activedescendant to the highlighted item after filtering",
      '<Autocomplete.Root /> › prop: autoHighlight › highlights the first item immediately when behavior is "always"',
    ],
  },
  "autocomplete/item/AutocompleteItem.test.tsx": {
    only: [
      "<Autocomplete.Item /> › prop: onClick › calls onClick when clicked with a pointer",
      "<Autocomplete.Item /> › prop: onClick › calls onClick when selected with Enter key (via root interaction)",
      "<Autocomplete.Item /> › does not expose data-selected when reopening after a value is chosen",
    ],
    sourceEdits: collectionSourceEdits({ keyboardTarget: "input" }),
  },
  "autocomplete/value/AutocompleteValue.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    sourceEdits: collectionSourceEdits({ valueTextHost: true }),
  },
  "select/value/SelectValue.test.tsx": {
    except: [
      "<Select.Value /> › prop: items (object format) › supports ReactNode labels in items object",
      "<Select.Value /> › prop: items (array format) › supports ReactNode labels in items array",
      "<Select.Value /> › prop: multiple › supports ReactNode labels for multiple selections",
      "<Select.Value /> › prop: itemToStringLabel › falls back to label/value properties when functions are not provided",
    ],
  },
  "select/item/SelectItem.test.tsx": {
    omitSetup: ["ignoreActWarnings"],
    only: [
      "<Select.Item /> › treats a null value as an empty selection in multiple mode",
      "<Select.Item /> › keeps the selection while grouped items are reordered and inserted",
      "<Select.Item /> › should select the item and close popup when clicked",
      "<Select.Item /> › should call onClick exactly once for a regular click",
    ],
  },
  "combobox/item/ComboboxItem.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    nativeTextFocus: true,
    except: [
      "<Combobox.Item /> › item re-renders on keystroke › does not re-render still-mounted items when filtering keeps the same membership",
    ],
  },
  "menu/checkbox-item/MenuCheckboxItem.test.tsx": {
    omitSetup: ["clock.withFakeTimers"],
    only: [
      "<Menu.CheckboxItem /> › state management › toggles the checked state when clicked",
      "<Menu.CheckboxItem /> › state management › calls `onCheckedChange` when the item is clicked",
      "<Menu.CheckboxItem /> › state management › does not toggle when `onCheckedChange` cancels the event",
      "<Menu.CheckboxItem /> › prop: closeOnClick › when `closeOnClick=true`, closes the menu when the item is clicked",
      "<Menu.CheckboxItem /> › prop: closeOnClick › does not close the menu when the item is clicked by default",
    ],
  },
  "menu/filter-root/MenuFilterGroup.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    sourceEdits: collectionSourceEdits({ searchbox: true }),
  },
  "menu/radio-item/MenuRadioItem.test.tsx": {
    portable: true,
    omitSetup: ["clock.withFakeTimers"],
    suites: ["<Menu.RadioItem /> › state management", "<Menu.RadioItem /> › prop: closeOnClick"],
  },
  "menu/group-label/MenuGroupLabel.test.tsx": {
    portable: true,
    omitSetup: ["afterEach"],
    sourceEdits: collectionSourceEdits({ groupLabelHostText: "Test group" }),
  },
  "menu/filter-root/MenuFilterRoot.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    nativeTextFocus: true,
    omitSetup: ["vi.mock", "beforeEach", "filterablePopupConformanceTests"],
    suites: [
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › input value change reasons",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › canceling changes",
    ],
    include: [
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › automatically highlights the first match after the user types",
      '<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › always highlights the first item when autoHighlight is "always"',
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › clears the automatic highlight when a typed query is cleared",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › clears a navigated highlight when Clear is pressed",
    ],
    sourceEdits: withMenuKeyboard({
      searchbox: true,
      hiddenClear: true,
      fixtureRef: true,
      nativeHover: (test) => !filterNativePointerCases.includes(testName(test)),
      hostRoles: ["status"],
      visibleGroupLabels: ["Empty section"],
      measuredCases: [
        "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › prop: keepMounted › resets the query and highlight across a close and reopen",
      ],
      keyboardTarget: (test) => {
        const name = testName(test);
        if (menuNativeKeyboardCases.has(name)) return undefined;
        return additionalCollectionCases["menu/filter-root/MenuFilterRoot.test.tsx"].includes(name)
          ? searchKeyboardTarget
          : "input";
      },
    }),
    nativeClicks: true,
  },
  "menu/root/MenuRoot.test.tsx": {
    portable: true,
    omitSetup: ["beforeEach", "afterEach", "popupConformanceTests", "popupListConformanceTests"],
    sourceEdits: collectionSourceEdits({ fixtureRef: true }),
    suites: [
      "<Menu.Root /> › closing before the popup attaches",
      "<Menu.Root /> › prop: disabled",
      "<Menu.Root /> › when using $name › nested menus",
      "<Menu.Root /> › when using $name › controlled open interactions",
    ],
    except: [
      "<Menu.Root /> › when using $name › controlled open interactions › keeps the trigger that reopens the menu before its exit animation completes",
    ],
  },
  "select/root/SelectRoot.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    nativeTextFocus: true,
    sourceEdits: collectionSourceEdits({ nativeTimers: true }),
    omitSetup: [
      "popupConformanceTests",
      "popupListConformanceTests",
      "hiddenInputTypeTests",
      "clock.withFakeTimers",
      "ignoreActWarnings",
    ],
    suites: [
      "<Select.Root /> › manual unmount lifecycle",
      "<Select.Root /> › prop: defaultValue",
      "<Select.Root /> › prop: value",
      "<Select.Root /> › prop: itemToStringLabel",
      "<Select.Root /> › prop: onValueChange",
      "<Select.Root /> › prop: id",
      "<Select.Root /> › prop: readOnly",
      "<Select.Root /> › with Field.Root parent",
      "<Select.Root /> › Field",
      "<Select.Root /> › Field › [data-filled]",
      "<Select.Root /> › prop: multiple",
      "<Select.Root /> › prop: isItemEqualToValue",
    ],
    include: [
      "<Select.Root /> › removes [data-dirty] in multiple mode after returning to the initial value",
      "<Select.Root /> › compares object values with isItemEqualToValue when clearing [data-dirty] in multiple mode",
      "<Select.Root /> › keeps [data-dirty] in multiple mode when the same values return in a different order",
      "<Select.Root /> › does not commit item selection when root is %s and forced open",
      "<Select.Root /> › does not force-mount the popup on a programmatic value change",
      "<Select.Root /> › dynamic items › falls back to null when both selected and initial default are removed (controlled)",
    ],
    except: [
      "<Select.Root /> › manual unmount lifecycle › keeps the opt-out when a controlled close is applied in a transition",
      "<Select.Root /> › manual unmount lifecycle › still unmounts on a later close after `unmount` and a reopen in one batch",
      "<Select.Root /> › prop: multiple › keeps the active index on a deselected item in multiple mode",
    ],
  },
  "select/filter-root/SelectFilterParts.test.tsx": { portable: true },
  [selectScrollPath]: {
    sourceEdits: selectScrollSource,
    exactParameterTitles: selectScrollTitleVariants,
  },
  "select/group-label/SelectGroupLabel.test.tsx": {
    portable: true,
    sourceEdits: collectionSourceEdits({ groupLabelHostText: "Fruits" }),
    except: [
      "<Select.GroupLabel /> › updates explicit and generated ids independently of ref churn",
    ],
  },
  "select/trigger/SelectTrigger.test.tsx": {
    portable: true,
    suites: ["<Select.Trigger /> › disabled state", "<Select.Trigger /> › placeholder state"],
  },
  "select/filter-root/SelectFilterRoot.test.tsx": {
    portable: true,
    preserveTypingFocus: true,
    nativeTextFocus: true,
    omitSetup: ["beforeEach", "filterablePopupConformanceTests"],
    suites: [
      "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › semantics",
      "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › prop: readOnly and disabled",
      "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › disabled options",
    ],
    sourceEdits: collectionSourceEdits({
      searchbox: true,
      hiddenClear: true,
      selectFilterFocus: true,
    }),
    except: [
      "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › semantics › leaves a plain select nested inside the popup unfiltered",
      "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › disabled options › does not select or close on a click",
    ],
  },
};

const inputKeyboardTarget = `screen.getByRole("combobox")`;
const searchKeyboardTarget = `screen.getByRole("searchbox")`;
const rejectedComboboxTypedOpen =
  "<Combobox.Root /> › prop: autoHighlight › asynchronous items › discards the request when a rejected typed open is followed by opening with %s";
const selectDynamicItemCases = [
  "<Select.Root /> › dynamic items › resets the value when the selected item is replaced and the item count is unchanged",
  "<Select.Root /> › dynamic items › resets the value when every item is replaced and the item count is unchanged",
  "<Select.Root /> › dynamic items › keeps the value when the items are only reordered",
  "<Select.Root /> › dynamic items › resets to default when the selected item is removed from the list",
  "<Select.Root /> › dynamic items › resets via onValueChange and does not break in controlled mode when the selected item is removed",
  "<Select.Root /> › dynamic items › falls back to null when both selected and initial default are removed (uncontrolled)",
];
const selectDefaultOpenCases = [
  "<Select.Root /> › prop: defaultOpen › should open the select by default",
  "<Select.Root /> › prop: defaultOpen › should select an item and close when clicked while opened by default",
];
const selectAutomaticUnmount =
  "<Select.Root /> › manual unmount lifecycle › automatically unmounts with an actions ref and completes closing once";
const selectClosedTypeaheadCases = [
  "skips disabled items and commits the next match via typeahead on a closed trigger",
  "commits typeahead on a closed trigger when items are provided",
  "commits nothing when the only typeahead match is disabled (closed trigger)",
  "does not let a disabled double-letter item block rapid cycling among enabled matches",
  "starts from the first match after value reset (closed)",
  "does not jump matches after a closed-state value reset",
].map((title) => `<Select.Root /> › typeahead › ${title}`);
const selectFilterListPath = "select/filter-root/SelectFilterRoot.test.tsx";
const {
  selectListKeyRegistrations,
  selectFilterTabEvidence,
} = require("#filterable-list-focus-cases");
const generatedListKeys = selectListKeyRegistrations.filter(
  ({ line }) => line !== 1480 && line !== 1492,
);
const collectionCaseOptions = {
  "menu/filter-root/MenuFilterParts.test.tsx": {
    sourceEdits(source, path, wanted) {
      const screen = source.statements.find(
        (node) => node.moduleSpecifier?.text === "@testing-library/react",
      ).moduleSpecifier;
      return [
        [screen.getStart(source), screen.end, '"@testing-library/react-native"'],
        ...collectionSourceEdits({ hiddenClear: true })(source, path, wanted),
      ];
    },
  },
  "autocomplete/root/AutocompleteRoot.test.tsx": {
    omitSetup: ["beforeEach", "clock.withFakeTimers"],
    sourceEdits: collectionSourceEdits({ nativeTimers: true, nativeHover: true }),
  },
  "combobox/chip-remove/ComboboxChipRemove.test.tsx": {
    sourceEdits: collectionSourceEdits({ nativeHover: true }),
  },
  "combobox/clear/ComboboxClear.test.tsx": {
    sourceEdits: collectionSourceEdits({ nativeHover: true }),
  },
  "combobox/group/ComboboxGroup.test.tsx": {
    sourceEdits: collectionSourceEdits({
      visibleGroupLabels: ["Fruits", "Vegetables"],
      hostRoles: ["group"],
      measuredCases: ["<Combobox.Group /> › should render group with label"],
    }),
  },
  "combobox/input/ComboboxInput.test.tsx": {
    sourceEdits: collectionSourceEdits({ keyboardTarget: inputKeyboardTarget }),
  },
  "combobox/item/ComboboxItem.test.tsx": {
    sourceEdits: collectionSourceEdits({
      keyboardTarget: inputKeyboardTarget,
      nativeHover: true,
      customItemText: true,
    }),
  },
  "combobox/items/createItems.test.tsx": {
    sourceEdits: collectionSourceEdits({
      keyboardTarget(test) {
        switch (test.arguments[0].text) {
          case "keeps separately fetched selected metadata outside paginated search results":
          case "uses derived labels for closed trigger typeahead":
            return null;
          default:
            return inputKeyboardTarget;
        }
      },
      comboboxItems: true,
    }),
  },
  "combobox/list/ComboboxList.test.tsx": {
    sourceEdits: collectionSourceEdits({
      keyboardTarget: inputKeyboardTarget,
      comboboxListKeyEvents: true,
      hostRoles: ["grid"],
    }),
  },
  "combobox/popup/ComboboxPopup.test.tsx": {
    omitSetup: ["clock.withFakeTimers"],
    sourceEdits: collectionSourceEdits({ hostRoles: ["presentation", "dialog"] }),
  },
  "combobox/root/ComboboxRoot.test.tsx": {
    sourceEdits: collectionSourceEdits({
      keyboardTarget: inputKeyboardTarget,
      keyboardTextCases: [rejectedComboboxTypedOpen],
      nativeTimers: true,
      nativeHover: true,
      hostRoles: ["grid", "row", "rowgroup", "presentation"],
      comboboxCandidateOrder: true,
    }),
  },
  "combobox/status/ComboboxStatus.test.tsx": { omitSetup: ["clock.withFakeTimers"] },
  "menu/checkbox-item/MenuCheckboxItem.test.tsx": {
    omitSetup: ["clock.withFakeTimers"],
    sourceEdits: withMenuKeyboard({}),
  },
  "menu/radio-item/MenuRadioItem.test.tsx": {
    omitSetup: ["clock.withFakeTimers"],
    sourceEdits: withMenuKeyboard({}),
  },
  "menu/filter-root/MenuFilterRoot.scoping.test.tsx": {
    omitSetup: ["beforeEach", "afterEach"],
    sourceEdits: withMenuKeyboard({
      fixtureRef: true,
      searchbox: true,
      keyboardTarget: (test) =>
        menuNativeKeyboardCases.has(testName(test)) ? undefined : searchKeyboardTarget,
    }),
  },
  "menu/filter-root/useMenuFilterItem.test.tsx": {
    omitSetup: ["beforeEach", "afterEach"],
    sourceEdits: withMenuKeyboard({ searchbox: true }),
  },
  "menu/filter-root/useMenuFilterSubmenuTrigger.test.tsx": {
    omitSetup: ["beforeEach"],
    sourceEdits: withMenuKeyboard({ searchbox: true }),
  },
  "menu/group/MenuGroup.test.tsx": {
    sourceEdits: collectionSourceEdits({ hostRoles: ["group"] }),
  },
  "menu/list/MenuList.test.tsx": {
    omitSetup: ["beforeEach", "afterEach"],
    sourceEdits: withMenuKeyboard({ fixtureRef: true, searchbox: true }),
  },
  "menu/filter-root/MenuFilterRoot.initialHighlight.test.tsx": {
    omitSetup: ["beforeEach"],
    omitDeclarations: ["pressLikeIOSVoiceOver"],
    sourceEdits: withMenuKeyboard({ searchbox: true, nativeHover: true }),
  },
  "menu/filter-root/MenuFilterPopup.test.tsx": {
    sourceEdits: withMenuKeyboard({ searchbox: true }),
  },
  "menu/portal/MenuPortal.test.tsx": {
    sourceEdits: collectionSourceEdits({ nativePortalContainers: ["container"] }),
  },
  "menu/backdrop/MenuBackdrop.test.tsx": { sourceEdits: menuKeyboardEdits },
  "menu/popup/MenuPopup.test.tsx": {
    omitSetup: ["popupFocusPropsTests"],
    sourceEdits: withMenuKeyboard({}),
  },
  "menu/positioner/MenuPositioner.test.tsx": {
    omitSetup: ["beforeEach", "afterEach", "vi.mock", "positionerConformanceTests"],
    omitDeclarations: ["useAnchorPositioningSpy"],
    sourceEdits: withMenuKeyboard({ nativeBrowserFixture: true }),
  },
  "menu/filter-submenu-root/MenuFilterSubmenuRoot.test.tsx": {
    omitSetup: ["beforeEach", "vi.mock"],
    sourceEdits: withMenuKeyboard({
      searchbox: true,
      keyboardTarget: (test) =>
        testName(test).endsWith("closes when the close key arrives while the trigger holds focus")
          ? "trigger"
          : undefined,
    }),
  },
  "menu/filter-submenu-root/MenuFilterSubmenuRoot.pointerFocus.test.tsx": {
    omitSetup: ["beforeEach"],
    sourceEdits: withMenuKeyboard({ searchbox: true }),
  },
  "menu/submenu-trigger/MenuSubmenuTrigger.screenReaderPress.test.tsx": {
    omitDeclarations: ["fireScreenReaderMouseDown", "waitForFrames"],
    sourceEdits: withMenuKeyboard({ searchbox: true }),
  },
  "menu/item/MenuItem.test.tsx": {
    sourceEdits: withMenuKeyboard({ hostRoles: ["textbox"] }),
  },
  "menu/trigger/MenuTrigger.test.tsx": {
    nativeClicks: true,
    omitSetup: ["clock.withFakeTimers"],
    sourceEdits: withMenuKeyboard({}),
  },
  "menu/root/MenuRoot.test.tsx": {
    omitSetup: ["clock.withFakeTimers"],
    sourceEdits: withMenuKeyboard({ nativeBackdropSiblings: true }),
  },
  "menu/root/MenuRoot.triggerless.test.tsx": {
    omitSetup: ["beforeEach"],
    sourceEdits: withMenuKeyboard({}),
  },
  "menu/root/MenuRoot.detached-triggers.test.tsx": {
    omitSetup: ["beforeEach", "afterEach"],
    sourceEdits: withMenuKeyboard({}),
  },
  "menu/submenu-trigger/MenuSubmenuTrigger.test.tsx": {
    omitSetup: ["beforeEach", "afterEach"],
    sourceEdits: withMenuKeyboard({ nativeHover: true }),
  },
  "menubar/Menubar.test.tsx": {
    sourceEdits: withMenuKeyboard({
      nativeBrowserFixture: true,
      nativeBrowserPress: (test) => !menubarNestedPointerCases.includes(testName(test)),
      nativeHover: (test) => !menubarNestedPointerCases.includes(testName(test)),
      searchbox: true,
    }),
  },
  "context-menu/root/ContextMenuRoot.test.tsx": {
    sourceEdits: menuKeyboardEdits,
  },
  "select/group/SelectGroup.test.tsx": {
    sourceEdits: collectionSourceEdits({
      visibleGroupLabels: ["Fruits", "Vegetables"],
      hostRoles: ["group"],
      measuredCases: ["<Select.Group /> › should render group with label"],
    }),
  },
  "select/group-label/SelectGroupLabel.test.tsx": {
    sourceEdits: collectionSourceEdits({ identityRefAssertions: true }),
  },
  "select/popup/SelectPopup.test.tsx": { omitSetup: ["popupFocusPropsTests"] },
  "select/item/SelectItem.test.tsx": {
    omitSetup: ["clock.withFakeTimers"],
    sourceEdits: collectionSourceEdits({ nativeTimers: true }),
  },
  "select/root/SelectRoot.test.tsx": {
    sourceEdits: collectionSourceEdits({
      nativeBackdropSiblings: true,
      nativeHover: true,
      hostRoles: ["presentation"],
      measuredCases: [...selectDynamicItemCases, ...selectDefaultOpenCases],
      nativeTriggerFocusCases: selectClosedTypeaheadCases,
      keyboardTarget(test) {
        const title = testName(test);
        if (title === selectAutomaticUnmount) return 'queryNativeRole("getByRole", "list")';
        return selectClosedTypeaheadCases.includes(title) ? "trigger" : null;
      },
    }),
  },
};

function registerCollectionCases(path, titles, options = {}) {
  const base = behaviorCases[path];
  const source = readSource(join(upstreamReact, "src", path));
  const baseTitles = base ? selectedNames(findAll(source, isTest), base, source) : [];
  const {
    sourceEdits,
    isolateEarlierCaseEdits = false,
    omitSetup = [],
    omitDeclarations = [],
    ...overrides
  } = options;
  behaviorCases[path] = {
    ...base,
    only: [...new Set([...baseTitles, ...titles])],
    except: base?.except?.filter((title) => !titles.includes(title)),
    omitSetup: [...new Set([...(base?.omitSetup ?? []), ...omitSetup])],
    omitDeclarations: [...new Set([...(base?.omitDeclarations ?? []), ...omitDeclarations])],
    preserveTypingFocus: true,
    nativeTextFocus: true,
    lowerBrowserGuards: true,
    nativeTabStops: true,
    nativeKeyPress: true,
    textInputValueNames: base?.textInputValueNames ?? ["input", "filterInput", "filter"],
    ...overrides,
    sourceEdits(upstream, filename, wanted) {
      const newCases = new Set([...wanted].filter((node) => !baseTitles.includes(testName(node))));
      return [
        ...(base?.sourceEdits?.(
          upstream,
          filename,
          isolateEarlierCaseEdits
            ? new Set([...wanted].filter((node) => !newCases.has(node)))
            : wanted,
        ) ?? []),
        ...(sourceEdits?.(upstream, filename, newCases) ?? []),
      ];
    },
  };
}

const additionalCollectionCases = {
  "menu/portal/MenuPortal.test.tsx": [
    "<Menu.Portal /> › prop: container › keeps a closed menu inside an ancestor ref when opening",
  ],
  "select/group-label/SelectGroupLabel.test.tsx": [
    "<Select.GroupLabel /> › updates explicit and generated ids independently of ref churn",
  ],
  "autocomplete/root/AutocompleteRoot.test.tsx": [
    "<Autocomplete.Root /> › manual unmount lifecycle › automatically unmounts with an actions ref and completes closing once",
    "<Autocomplete.Root /> › manual unmount lifecycle › still unmounts on a later close after `unmount` was called while open",
    '<Autocomplete.Root /> › exposes aria-autocomplete="none" when readOnly',
    "<Autocomplete.Root /> › does not expose data-placeholder on Trigger or InputGroup",
    "<Autocomplete.Root /> › prop: autoHighlight › does not highlight first/last item when pressing ArrowDown/ArrowUp initially",
    "<Autocomplete.Root /> › prop: autoHighlight › retains highlight when clearing the query with autoHighlight enabled",
    "<Autocomplete.Root /> › prop: autoHighlight › asynchronous items › highlights a candidate arriving after typing",
    "<Autocomplete.Root /> › prop: autoHighlight › asynchronous items › highlights asynchronous results while an inline input stays focused",
    "<Autocomplete.Root /> › prop: autoHighlight › asynchronous items › discards the request when the clear button clears the query",
    "<Autocomplete.Root /> › prop: autoHighlight › asynchronous items › discards the request when closing with keepMounted=%s",
    "<Autocomplete.Root /> › prop: autoHighlight › asynchronous items › discards the request when a controlled popup closes",
    '<Autocomplete.Root /> › prop: mode › mode="list" (default): no inline overlay, consumer handles filtering',
    '<Autocomplete.Root /> › prop: mode › mode="both": inline overlay + autocomplete handles filtering',
    '<Autocomplete.Root /> › prop: mode › mode="both": hovering items should not change the inline overlay (preserve temporary value)',
    '<Autocomplete.Root /> › prop: mode › mode="both": external controlled updates replace the temporary inline value',
    '<Autocomplete.Root /> › prop: mode › mode="inline": static items with inline overlay',
    '<Autocomplete.Root /> › prop: mode › mode="none": static items without inline overlay',
    '<Autocomplete.Root /> › prop: filter › mode="both": keeps filtering against the typed query during inline completion',
    "<Autocomplete.Root /> › Form › clears external errors on change",
    "<Autocomplete.Root /> › object item stringification › uses itemToStringValue when object lacks label",
    "<Autocomplete.Root /> › Field › sets `required` on the visible input",
    "<Autocomplete.Root /> › Field › [data-touched]",
    "<Autocomplete.Root /> › Field › [data-dirty]",
    "<Autocomplete.Root /> › Field › [data-filled] › adds [data-filled] attribute when input has content",
    "<Autocomplete.Root /> › Field › [data-filled] › adds [data-filled] attribute when already filled with defaultValue",
    "<Autocomplete.Root /> › Field › [data-focused]",
    "<Autocomplete.Root /> › Field › [data-invalid]",
    "<Autocomplete.Root /> › Field › [data-valid]",
    "<Autocomplete.Root /> › Field › prop: validate",
    "<Autocomplete.Root /> › Field › prop: validationMode=onChange",
    "<Autocomplete.Root /> › Field › prop: validationMode=onBlur",
    "<Autocomplete.Root /> › Field › Field.Label",
    "<Autocomplete.Root /> › Field › Field.Description",
  ],
  "combobox/chip-remove/ComboboxChipRemove.test.tsx": [
    "<Combobox.ChipRemove /> › throws a descriptive error when rendered outside <Combobox.Chip>",
    "<Combobox.ChipRemove /> › prop: disabled › should render disabled attribute when disabled",
    "<Combobox.ChipRemove /> › prop: disabled › should not remove chip when disabled",
    "<Combobox.ChipRemove /> › prop: readOnly › should not remove chip when readOnly",
    "<Combobox.ChipRemove /> › interaction behavior › should remove chip on click when enabled",
    "<Combobox.ChipRemove /> › interaction behavior › should prevent event propagation",
    "<Combobox.ChipRemove /> › interaction behavior › records pointer-origin removal when clearing the highlighted item",
    "<Combobox.ChipRemove /> › interaction behavior › should have proper tab index",
  ],
  "combobox/chip/ComboboxChip.test.tsx": [
    "<Combobox.Chip /> › prop: disabled › should render aria-disabled attribute when disabled",
    "<Combobox.Chip /> › interaction behavior › does not dismiss the popup when clicking a chip (outsidePress is blocked)",
  ],
  "combobox/chips/ComboboxChips.test.tsx": [
    '<Combobox.Chips /> › does not set role="toolbar" when there are no chips',
    '<Combobox.Chips /> › sets role="toolbar" when there is at least one chip',
  ],
  "combobox/clear/ComboboxClear.test.tsx": [
    "<Combobox.Clear /> › renders in single mode when a value is selected",
    "<Combobox.Clear /> › does not render without a value by default",
    "<Combobox.Clear /> › renders and clears chips in multiple mode",
    "<Combobox.Clear /> › clears after pointer interaction marks keyboard navigation inactive",
    "<Combobox.Clear /> › does not dismiss the popup on click (outsidePress is blocked)",
    "<Combobox.Clear /> › is disabled when root disabled and does nothing on click",
    "<Combobox.Clear /> › when root is readOnly it does nothing on click",
  ],
  "combobox/group/ComboboxGroup.test.tsx": [
    "<Combobox.Group /> › should render group with label",
    "<Combobox.Group /> › should associate label with group",
  ],
  "combobox/input-group/ComboboxInputGroup.test.tsx": [
    "<Combobox.InputGroup /> › should not dismiss the popup when clicking inside the input group",
    "<Combobox.InputGroup /> › has role prop",
  ],
  "combobox/input/ComboboxInput.test.tsx": [
    "<Combobox.Input /> › onOpenChange reason › fires with reason input-press when Input is clicked",
    "<Combobox.Input /> › interaction behavior › clears selected value when input text is cleared (single selection)",
    "<Combobox.Input /> › interaction behavior › should open popup on typing when enabled",
    "<Combobox.Input /> › interaction behavior › should handle multiple selection with chips when disabled",
    "<Combobox.Input /> › interaction behavior › ignores Space in an empty input without a highlighted item",
    "<Combobox.Input /> › interaction behavior › removes the last rendered chip when pressing Backspace in an empty input",
    "<Combobox.Input /> › interaction behavior › removes the last selected value when no chips are rendered",
    "<Combobox.Input /> › data state attributes › toggles data-list-empty when the filtered list is empty",
  ],
  "combobox/item-indicator/ComboboxItemIndicator.test.tsx": [
    "<Combobox.ItemIndicator /> › mounts only while selected when keepMounted is false",
  ],
  "combobox/item/ComboboxItem.test.tsx": [
    "<Combobox.Item /> › item re-renders on keystroke › does not re-render still-mounted items when filtering keeps the same membership",
    "<Combobox.Item /> › prop: onClick › calls onClick when selected with Enter key (via root interaction)",
    "<Combobox.Item /> › Enter selects highlighted item",
    "<Combobox.Item /> › virtualized without explicit index › selects the highlighted filtered item with the keyboard after filtering",
    "<Combobox.Item /> › virtualized without explicit index › does not register an item missing from the filtered values",
    "<Combobox.Item /> › virtualized with explicit index › selects the highlighted filtered item with the keyboard after filtering",
  ],
  "combobox/items/createItems.test.tsx": [
    "Combobox.createItems › integration › supports rich API-loaded items with primitive ID values end to end",
    "Combobox.createItems › integration › keeps separately fetched selected metadata outside paginated search results",
    "Combobox.createItems › integration › uses derived labels for closed trigger typeahead",
    "Combobox.createItems › integration › highlights an initially selected derived value on mount when inline",
    "Combobox.createItems › integration › selects the derived value with the keyboard",
    "Combobox.createItems › integration › resolves externally virtualized item indexes and callbacks in the derived value domain",
  ],
  "combobox/label/ComboboxLabel.test.tsx": [
    "<Combobox.Label /> › warns without relying on React.captureOwnerStack when labeling an external input",
    "<Combobox.Label /> › does not run the development warning in production",
    "<Combobox.Label /> › prop: render › does not reference a missing id when the render element removes it",
  ],
  "combobox/list/ComboboxList.test.tsx": [
    "<Combobox.List /> › sets role=listbox and aria-multiselectable in multiple mode",
    "<Combobox.List /> › does not set aria-readonly on the listbox by default",
    "<Combobox.List /> › does not set aria-readonly on the grid when the root is readOnly",
    "<Combobox.List /> › does not prevent Enter when no item is highlighted",
    "<Combobox.List /> › selects the highlighted item with Enter",
    "<Combobox.List /> › ignores Enter when interaction is disabled: %o",
  ],
  "combobox/popup/ComboboxPopup.test.tsx": [
    "<Combobox.Popup /> › exposes open state via data attributes mapping",
    "<Combobox.Popup /> › sets role to presentation when input renders outside the popup",
    "<Combobox.Popup /> › sets role to dialog when input renders inside the popup",
    "<Combobox.Popup /> › data-instant › is absent when a mouse press on an item closes the popup",
  ],
  "combobox/positioner/ComboboxPositioner.test.tsx": [
    "<Combobox.Positioner /> › keeps the popup on the preferred side when its capped height fits below tall content",
  ],
  "combobox/root/ComboboxRoot.test.tsx": [
    "<Combobox.Root /> › exposes the orientation attribute rendered by Separator",
    "<Combobox.Root /> › manual unmount lifecycle › automatically unmounts with an actions ref and completes closing once",
    "<Combobox.Root /> › manual unmount lifecycle › still unmounts on a later close after `unmount` was called while open",
    "<Combobox.Root /> › input inside popup composition › keeps filtering responsive when the selection close is canceled",
    "<Combobox.Root /> › does not dismiss when pressing content inside a nested popover",
    "<Combobox.Root /> › does not cause infinite re-renders when items becomes undefined",
    "<Combobox.Root /> › does not render the start dismiss button while closed",
    "<Combobox.Root /> › selection behavior › single › does not transfer a stale highlight when clearing an inline list without a selection (items prop)",
    "<Combobox.Root /> › selection behavior › single › does not highlight a non-selected item when an initial input value pre-filters the inline list (items prop)",
    "<Combobox.Root /> › selection behavior › single › emits the selected item index to onItemHighlighted on mount when inline and virtualized (items prop)",
    "<Combobox.Root /> › selection behavior › single › restores the selected item with the input outside the popup",
    "<Combobox.Root /> › selection behavior › single › re-highlights the selection on reopen when the value object is recreated with equal contents (no items prop)",
    "<Combobox.Root /> › selection behavior › multiple › anchors the highlight to the first selected item with individually rendered items",
    "<Combobox.Root /> › selection behavior › multiple › anchors to the first selected item in rendered order across groups",
    "<Combobox.Root /> › keyboard interaction › focuses first item on ArrowDown and last item on ArrowUp",
    "<Combobox.Root /> › keyboard interaction › opens, navigates with ArrowDown, and Enter selects",
    "<Combobox.Root /> › keyboard interaction › Enter selects with manual indices provided to items",
    "<Combobox.Root /> › keyboard interaction › Escape closes the popup without committing when nothing highlighted",
    "<Combobox.Root /> › keyboard interaction › keeps input value on Enter when inline and no item is highlighted",
    "<Combobox.Root /> › aria attributes › sets all aria attributes on the input when closed",
    "<Combobox.Root /> › aria attributes › sets all aria attributes on the input when open",
    "<Combobox.Root /> › aria attributes › sets aria-expanded on the input when rendered inline and open",
    "<Combobox.Root /> › aria attributes › sets the popup type on the input when rendered inline as a grid",
    "<Combobox.Root /> › aria attributes › keeps the input expanded when rendered inline without the `open` prop",
    "<Combobox.Root /> › aria attributes › sets correct attributes on the item when highlighted",
    "<Combobox.Root /> › prop: disabled › should render disabled state on all interactive components",
    "<Combobox.Root /> › prop: disabled › should not open popup when disabled",
    "<Combobox.Root /> › prop: disabled › should prevent keyboard interactions when disabled",
    "<Combobox.Root /> › prop: required › does not mark the hidden input as required when selection exists in multiple mode",
    '<Combobox.Root /> › prop: readOnly › should expose aria-autocomplete="none" when readOnly',
    "<Combobox.Root /> › prop: readOnly › should not change the input value when typing while readOnly",
    "<Combobox.Root /> › prop: readOnly › should prevent value changes when readOnly with items",
    "<Combobox.Root /> › reopening during the close animation › unfreezes filtering when a controlled open ignores the close request (multiple, input outside popup)",
    "<Combobox.Root /> › does not render aria-orientation on the listbox role",
    "<Combobox.Root /> › prop: grid › does not render aria-orientation on the grid role",
    "<Combobox.Root /> › prop: grid › renders groups with the rowgroup role",
    '<Combobox.Root /> › prop: multiple › "single" selects and closes, then reopens with selection focused',
    '<Combobox.Root /> › prop: multiple › "single" keeps the popup open when selection is canceled',
    '<Combobox.Root /> › prop: multiple › "multiple" clears uncontrolled input after select when filtering',
    '<Combobox.Root /> › prop: multiple › keeps the filter text when the "item-press" close is canceled (input outside popup)',
    "<Combobox.Root /> › prop: multiple › marks the close-path clear as an item press only when an item press closed the popup (input outside popup)",
    "<Combobox.Root /> › prop: multiple › keeps the filter text when the selection clear is canceled (input inside popup)",
    "<Combobox.Root /> › prop: multiple › keeps the filter text in an inline list when the selection clear is canceled",
    "<Combobox.Root /> › prop: multiple › does not close popup when filtering with input inside popup in multiple mode",
    '<Combobox.Root /> › prop: multiple › "multiple" clears typed input on close when no selection made',
    "<Combobox.Root /> › prop: multiple › does not clear popup input after canceled multiple value changes",
    '<Combobox.Root /> › prop: multiple › "single" clears typed input on close when no selection made (input outside popup)',
    "<Combobox.Root /> › prop: openOnInputClick › keeps the popup open on a second input click by default",
    "<Combobox.Root /> › prop: openOnInputClick › does not open on input click when false, but opens on typing",
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › highlights a candidate arriving after typing with %s",
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › waits for a controlled popup to open",
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › discards the request when a rejected typed open is followed by a controlled open",
    rejectedComboboxTypedOpen,
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › highlights the first result when typing filters out individually rendered items",
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › discards the request when an ignored typed open is followed by another open",
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › discards the request when the controlled input is cleared",
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › does not reset keyboard navigation when candidates change",
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › discards the request when autoHighlight is disabled",
    "<Combobox.Root /> › prop: autoHighlight › does not auto-highlight on initial open when no selection",
    "<Combobox.Root /> › prop: autoHighlight › shows the selected item as selected on initial open (no active highlight)",
    "<Combobox.Root /> › prop: autoHighlight › highlights the first matching item for a static list without the items prop",
    "<Combobox.Root /> › prop: autoHighlight › does not run follow-up state changes after canceled input value changes",
    "<Combobox.Root /> › prop: autoHighlight › retains highlight when query is cleared back to empty",
    "<Combobox.Root /> › prop: autoHighlight › retains highlight when clearing the query with input-change behavior",
    "<Combobox.Root /> › prop: autoHighlight › clears highlight after removing the highlighted chip while filtering (multiple mode)",
    "<Combobox.Root /> › prop: autoHighlight › navigates on first ArrowDown after editing selection to a new matching query",
    "<Combobox.Root /> › prop: autoHighlight › updates highlighted callback with newly filtered first item",
    "<Combobox.Root /> › prop: autoHighlight › fires a single clearing highlight on Enter selection",
    "<Combobox.Root /> › highlight restoration when clearing the query › does not highlight anything when there is no selected item",
    "<Combobox.Root /> › prop: open › keeps filtering responsive after selection when inline and open is controlled",
    "<Combobox.Root /> › prop: open › releases filtering when a controlled popup ignores a close request",
    "<Combobox.Root /> › dialog pattern › multiple › clears input after filtering, removes filter and highlight",
    "<Combobox.Root /> › dialog pattern › multiple › still filters after selecting an item",
    "<Combobox.Root /> › dialog pattern › multiple › retains highlight on selected item when not filtering",
    "<Combobox.Root /> › Form › clears external errors on change",
    "<Combobox.Root /> › Field › does not apply validation ARIA attributes to input inside popup",
    "<Combobox.Root /> › Field › [data-filled] › adds [data-filled] attribute when filled",
    "<Combobox.Root /> › Field › [data-focused] without a blur event › is removed when the focused input becomes disabled",
    "<Combobox.Root /> › Field › [data-focused] without a blur event › is removed when the focused input unmounts",
    "<Combobox.Root /> › Field › [data-focused] without a blur event › is removed when the focused trigger becomes disabled",
    "<Combobox.Root /> › Field › [data-focused] without a blur event › is removed when the focused trigger unmounts",
    "<Combobox.Root /> › Field › prop: validationMode=onChange",
    "<Combobox.Root /> › Field › prop: validationMode=onBlur",
    "<Combobox.Root /> › Field › Field.Description",
    "<Combobox.Root /> › prop: highlightItemOnHover › does not highlight items from mouse movement when disabled",
    "<Combobox.Root /> › coverage edge cases › allows an attempted open to be canceled",
    "<Combobox.Root /> › coverage edge cases › handles closing after a changed query is cleared",
    "<Combobox.Root /> › coverage edge cases › normalizes a controlled null value when selecting in multiple mode",
    "<Combobox.Root /> › coverage edge cases › exposes an unmount action that is ignored while open",
    "<Combobox.Root /> › coverage edge cases › does not request form submission when no form owns the autocomplete",
  ],
  "combobox/status/ComboboxStatus.test.tsx": ["<Combobox.Status /> › renders only when open"],
  "combobox/trigger/ComboboxTrigger.test.tsx": [
    "<Combobox.Trigger /> › sets tabIndex to -1 when not used as the main anchor",
    "<Combobox.Trigger /> › prop: disabled › should render aria-disabled attribute when disabled",
    "<Combobox.Trigger /> › prop: disabled › should inherit disabled state from ComboboxRoot",
    "<Combobox.Trigger /> › prop: disabled › should inherit disabled state from Field.Root",
    "<Combobox.Trigger /> › prop: disabled › should not open popup when disabled",
    "<Combobox.Trigger /> › prop: disabled › should prioritize local disabled over root disabled",
    "<Combobox.Trigger /> › prop: readOnly › applies the data-readonly style hook only when readOnly",
    "<Combobox.Trigger /> › prop: readOnly › should not toggle when readOnly=false (control)",
    "<Combobox.Trigger /> › interaction behavior › should call onOpenChange when toggling",
    "<Combobox.Trigger /> › interaction behavior › fires with reason trigger-press when Trigger is clicked",
    "<Combobox.Trigger /> › aria attributes › does not set aria-required attribute when the input is outside the popup",
  ],
  "menu/backdrop/MenuBackdrop.test.tsx": [
    ...menuBackdropCases,
    "<Menu.Backdrop /> › does not start an entry phase when initially open (controlled=%s)",
  ],
  "menu/checkbox-item-indicator/MenuCheckboxItemIndicator.test.tsx": [
    "<Menu.CheckboxItemIndicator /> › throws when rendered outside Menu.CheckboxItem",
  ],
  "menu/checkbox-item/MenuCheckboxItem.test.tsx": [
    ...menuCheckboxKeyboardCases,
    "<Menu.CheckboxItem /> › state management › adds the state and ARIA attributes when checked=$checked",
  ],
  "menu/filter-root/MenuFilterParts.test.tsx": [
    "Menu filter parts conformance › throws when Trigger is rendered without a root or handle",
    "Menu filter parts conformance › throws when <Menu.%s> is rendered without a filter provider",
    "Menu filter parts conformance › excludes Clear from the tab order and accessibility tree",
  ],
  "menu/filter-root/MenuFilterRoot.initialHighlight.test.tsx": menuInitialHighlightCases,
  "menu/filter-root/MenuFilterPopup.test.tsx": [filterPopupCloseKeyMatrix],
  "menu/filter-root/MenuFilterRoot.scoping.test.tsx": [
    ...menuScopingKeyboardCases,
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › supports a controlled query",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › prop: onItemHighlighted › keeps the highlight when an item the query filters out is appended",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › makes the menu filterable",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › leaves a plain menu untouched",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › throws when a filter part is rendered in a plain menu",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › throws when a filter part is rendered in a plain submenu of a filterable menu",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filters a submenu of a plain menu",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › development warnings › warns when a filterable menu opens without an input",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › development warnings › does not warn for a filterable menu with an input and a detached trigger",
  ],
  "menu/filter-root/MenuFilterRoot.test.tsx": [
    ...menuFilterKeyboardCases,
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › keeps a group with no registered items visible while filtering",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › restores the first item when an always-highlighted query is cleared",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › prop: keepMounted › resets the query and highlight across a close and reopen",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › updates the active descendant when filtering replaces a custom-id item",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › keeps a highlight when typing does not change the trimmed query with autoHighlight=%s",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › does not allow arrow navigation to escape when autoHighlight is %s",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › always highlights the first item when mounted inside an opened dialog",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › clears the highlight when no items match",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › continues keyboard navigation from the automatic highlight and activates it",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › supports a controlled query",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › supports persistent always highlighting inside a filterable submenu",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › keeps Home and End as caret keys while the input is empty",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › hides a group, label included, when the query filters out all of its items",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › uses an updated custom filter function",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › filters a non-filterable submenu trigger from a filterable parent",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › releases the highlight when the query is cleared",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › calls onOpenChangeComplete when the menu opens and closes",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › renders the trigger as often as a plain menu on mount",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › uses the id from a custom trigger render element for popup labelling",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › renders Empty when no items are registered at all",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › re-filters an item whose rendered text changes while it is hidden",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › prefers the label prop over rendered text for matching",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › removes Empty once the query matches again",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › prop: filter › applies a custom filter to item text",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › prop: filter › keeps every item visible when filtering is turned off with null",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › never mounts the Empty children while items match",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › accessible names › does not point the popup or list at a trigger that never rendered",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › accessible names › labels the list with the trigger when no label is given",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › accessible names › omits aria-controls when the list renders with an explicitly empty id",
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › accessible names › omits the list label when the trigger renders with an explicitly empty id",
  ],
  "menu/filter-root/useMenuFilterItem.test.tsx": [
    ...menuFilteredItemCases,
    "filtered Menu items › item text resolution › matches the new children of an item that changed while it was filtered out",
    "filtered Menu items › item text resolution › matches the updated text of an item rendered through its render element",
    "filtered Menu items › item text resolution › matches a render element whose text changed while the item was filtered out",
  ],
  "menu/filter-root/useMenuFilterSubmenuTrigger.test.tsx": menuFilterSubmenuTriggerCases,
  "menu/filter-submenu-root/MenuFilterSubmenuRoot.test.tsx": [
    ...menuSubmenuKeyboardCases,
    "<Menu.FilterProvider><Menu.SubmenuRoot/></Menu.FilterProvider> › prop: value › keeps the uncontrolled query when the change is canceled",
    "<Menu.FilterProvider><Menu.SubmenuRoot/></Menu.FilterProvider> › prop: value › resets the controlled query when an item press closes the whole menu",
    "<Menu.FilterProvider><Menu.SubmenuRoot/></Menu.FilterProvider> › inside a plain parent menu › closes when the close key arrives while the trigger holds focus",
    "<Menu.FilterProvider><Menu.SubmenuRoot/></Menu.FilterProvider> › prop: value › renders the controlled query and reports changes",
  ],
  "menu/filter-submenu-root/MenuFilterSubmenuRoot.pointerFocus.test.tsx": menuSubmenuPointerCases,
  "menu/submenu-trigger/MenuSubmenuTrigger.screenReaderPress.test.tsx":
    menuSubmenuAccessibilityCases,
  "menu/group/MenuGroup.test.tsx": ["<Menu.Group /> › renders a div with the `group` role"],
  "menu/item/MenuItem.test.tsx": [
    ...menuItemKeyboardCases,
    itemPointerCancellation,
    "<Menu.Item /> › throws when rendered outside Menu.Root",
  ],
  "menu/list/MenuList.test.tsx": [
    ...menuListKeyboardCases,
    "<Menu.List /> in a plain menu › takes the menu role and label from the popup",
    "<Menu.List /> in a plain menu › updates the trigger when the open list changes its id",
    "<Menu.List /> in a plain menu › renders the orientation on the list",
    "<Menu.List /> in a plain menu › does not point an inactive trigger at the list",
    "<Menu.List /> in a plain menu › does not re-render an inactive trigger when the list mounts",
  ],
  "menu/popup/MenuPopup.test.tsx": [
    menuPopupLabelCase,
    menuPopupToolbarCase,
    menuPopupFinalFocus,
    ...menuPopupBoundaryCases,
    "<Menu.Popup /> › throws when rendered outside Menu.Positioner",
    "<Menu.Popup /> › uses an aria-label instead of the trigger label",
  ],
  "menu/positioner/MenuPositioner.test.tsx": [
    ...menuPositionerCases,
    "<Menu.Positioner /> › throws when rendered outside Menu.Portal",
    "<Menu.Positioner /> › prop: anchor › should accept a non-memoized function as an anchor",
    "<Menu.Positioner /> › Menubar parent › uses bottom as the default side when the menubar is horizontal",
    "<Menu.Positioner /> › Menubar parent › uses inline-end as the default side when the menubar is vertical",
  ],
  "menu/radio-group/MenuRadioGroup.test.tsx": [
    "<Menu.RadioGroup /> › renders a div with the `group` role",
  ],
  "menu/radio-item-indicator/MenuRadioItemIndicator.test.tsx": [
    "<Menu.RadioItemIndicator /> › throws when rendered outside Menu.RadioItem",
  ],
  "menu/radio-item/MenuRadioItem.test.tsx": [
    ...menuRadioKeyboardCases,
    "<Menu.RadioItem /> › throws when rendered outside Menu.RadioGroup",
  ],
  "menu/root/MenuRoot.test.tsx": [
    ...menuKeyboardCases,
    "<Menu.Root /> › warns that nested menus ignore the modal prop",
    "<Menu.Root /> › does not emit the nested modal warning in production",
    "<Menu.Root /> › when using $name › sets aria-orientation on a horizontal popup",
    "<Menu.Root /> › when using $name › does not render aria-orientation on a vertical popup",
    "<Menu.Root /> › when using $name › prop: modal › should render an internal backdrop when `true`",
    "<Menu.Root /> › when using $name › prop: modal › should not render an internal backdrop when `false`",
    "<Menu.Root /> › when using $name › BaseUIChangeEventDetails › unmounts on a later normal close after a preventUnmountOnClose cycle and reopen",
  ],
  "menu/root/MenuRoot.triggerless.test.tsx": menuTriggerlessCases,
  "context-menu/root/ContextMenuRoot.test.tsx": contextMenuTabCases,
  "menu/root/MenuRoot.detached-triggers.test.tsx": menuDetachedCases,
  "menu/submenu-trigger/MenuSubmenuTrigger.test.tsx": [
    ...menuSubmenuTriggerCases,
    "<Menu.SubmenuTrigger /> › throws when rendered outside Menu.SubmenuRoot",
    "<Menu.SubmenuTrigger /> › throws when Menu.SubmenuRoot is rendered outside a menu",
    "<Menu.SubmenuTrigger /> › prop: disabled › should render with disabled attributes when disabled prop is set",
    "<Menu.SubmenuTrigger /> › prop: disabled › does not open on hover when disabled",
  ],
  "menu/trigger/MenuTrigger.test.tsx": [
    ...menuTriggerKeyboardCases,
    triggerPointerCancellation,
    ...menuTriggerTimers,
    "<Menu.Trigger /> › prop: disabled › should render a disabled button",
    "<Menu.Trigger /> › style hooks › should have the data-popup-open and data-pressed attributes when open",
    "<Menu.Trigger /> › throws without Menu.Root or a handle",
    "<Menu.Trigger /> › prop: disabled › should not open the menu when clicked",
    "<Menu.Trigger /> › has a role prop inside a Popover when not a native button",
  ],
  "menubar/Menubar.test.tsx": [
    ...menubarKeyboardCases,
    "<Menubar /> › when using $name › click interactions › should open the menu after clicking on its trigger and close it when clicking again",
    "<Menubar /> › when using $name › hover behavior › should not open submenus on hover when no submenu is already open",
    "<Menubar /> › when using $name › hover behavior › should open submenus on hover when another submenu is already open",
    "<Menubar /> › when using $name › correctly opens new menu on hover after clicking on its trigger and entering from hover (#2222)",
  ],
  [selectFilterListPath]: [
    ...generatedListKeys.map(({ title }) => title),
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › focus › closes and returns focus to the trigger on Shift+Tab from the input",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › focus › keeps focus on the input when the Shift+Tab close is canceled",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › typing on the closed trigger › selects the matching item without opening, like a plain select",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › typing on the closed trigger › selects an item the query kept after closing does not match",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › typing on the closed trigger › opens with an empty query afterwards",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › semantics › renders a combobox trigger that opens a dialog with a searchbox and a listbox",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › semantics › leaves a plain select nested inside the popup unfiltered",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › does not restore a toggled highlight once a controlled query that ignored the clear empties",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › semantics › marks the trigger, not the listbox, as required",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › semantics › marks the list multiselectable in multiple mode",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › filtering › filters the options and shows the empty state",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › filtering › matches items on their label",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › filtering › hides a group whose options are all filtered out",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › filtering › uses a custom filter function",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › value retention › keeps the selected label while the selected option is filtered out",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › value retention › keeps every selected value while selected options are filtered out in multiple mode",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › closing › closes only the select when Escape is pressed in the input inside a dialog",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › multiple selection › clears the query after an item press and reports it as an item press",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › multiple selection › keeps the query when the item press clear is canceled",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › multiple selection › highlights an option deselected from the middle of the value once the query clears",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › multiple selection › keeps a whitespace-only query when an option is pressed",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › multiple selection › keeps the toggled item highlighted after the query clears",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › multiple selection › keeps a toggled null item highlighted after the query clears",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › multiple selection › does not restore the toggled item when the query clears again",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › multiple selection › keeps a deselected item highlighted after the query clears",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › keyboard › highlights the $position option when $key opens the popup",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › keyboard › highlights the first visible option when opened with the keyboard",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › keyboard › highlights the selected option when opened with the keyboard",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › keyboard › highlights the selected option when opened with a pointer",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › keyboard › navigates from the first visible option after typing when a value is selected",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › keyboard › returns to the input from the first option on ArrowUp",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › keyboard › selects the highlighted option with Enter, closes, and returns focus to the trigger",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › keyboard › closes on Escape and returns focus to the trigger",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › prop: autoHighlight › highlights the first match after typing and keeps the input out of the loop",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › prop: autoHighlight › reports the highlighted value and index with the reason for each change",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › prop: autoHighlight › reports only the selected option on a keyboard reopen after typing",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › prop: autoHighlight › reports the first match once the filtered options settle",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › prop: autoHighlight › reports the option that filtering moves into the highlighted index",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › prop: autoHighlight › always highlights the first visible option with 'always'",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › prop: readOnly and disabled › does not commit a highlighted option with Enter while read-only",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › focus › keeps focus on the input when an option is pressed in multiple mode",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › disabled options › does not select or close on a click",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › disabled options › does not select or close on Enter while highlighted",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › disabled options › filters a disabled option like any other",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › query lifecycle › clears the query when the popup closes",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › semantics › ignores alignItemWithTrigger",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › query lifecycle › keeps a controlled query across a close",
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › forms › works inside a Field with the label naming the dialog and the list",
  ],
  "select/group/SelectGroup.test.tsx": [
    "<Select.Group /> › should render group with label",
    "<Select.Group /> › should associate label with group",
  ],
  "select/item-indicator/SelectItemIndicator.test.tsx": [
    "<Select.ItemIndicator /> › settles out of its transition state after the item is deselected",
    "<Select.ItemIndicator /> › mounts only while selected when keepMounted is false",
    "<Select.ItemIndicator /> › preserves the kept-mounted element across selection changes",
  ],
  "select/item-text/SelectItemText.test.tsx": [
    "<Select.ItemText /> › throws a descriptive error when rendered outside <Select.Item>",
  ],
  "select/item/SelectItem.test.tsx": [
    "<Select.Item /> › inherits the disabled state from the root",
    "<Select.Item /> › quick selection › calls onClick once for a click made after the opening delay",
    "<Select.Item /> › style hooks › should apply data-selected attribute when item is selected",
  ],
  "select/label/SelectLabel.test.tsx": [
    "<Select.Label /> › prop: render › does not reference a missing id when the render element removes it",
  ],
  "select/popup/SelectPopup.test.tsx": [
    "<Select.Popup /> › has aria attributes when no Select.List is present",
    "<Select.Popup /> › throws a descriptive error when rendered outside <Select.Positioner>",
  ],
  "select/root/SelectRoot.test.tsx": [
    selectAutomaticUnmount,
    "<Select.Root /> › manual unmount lifecycle › keeps the opt-out when a controlled close is applied in a transition",
    "<Select.Root /> › manual unmount lifecycle › still unmounts on a later close after `unmount` and a reopen in one batch",
    "<Select.Root /> › prop: value › uses the current multiple setting when options and value change together",
    ...selectDefaultOpenCases,
    ...selectClosedTypeaheadCases,
    "<Select.Root /> › Field › Field.Description",
    "<Select.Root /> › closing before the popup attaches › finishes closing when a layout effect closes it right after a press opens it",
    "<Select.Root /> › exposes the orientation attribute rendered by Separator",
    "<Select.Root /> › does not invoke isItemEqualToValue with the value array in multiple mode when empty",
    "<Select.Root /> › prop: modal › should render an internal backdrop when `true`",
    "<Select.Root /> › prop: modal › should not render an internal backdrop when `false`",
    "<Select.Root /> › resets selected index when value is set to null without a null item",
    "<Select.Root /> › Form › clears external errors on change",
    "<Select.Root /> › Field › [data-focused] without a blur event › is removed when the focused trigger becomes disabled",
    "<Select.Root /> › Field › [data-focused] without a blur event › is removed when the focused trigger unmounts",
    ...selectDynamicItemCases,
    "<Select.Root /> › prop: highlightItemOnHover › does not highlight items from mouse movement when disabled",
    "<Select.Root /> › closing › reports a close after the parent declined an open without canceling it",
    "<Select.Root /> › closing › does not report a close after the parent canceled an open",
  ],
  "select/trigger/SelectTrigger.test.tsx": [
    "<Select.Trigger /> › style hooks › should have the data-popup-open and data-pressed attributes when open",
    "<Select.Trigger /> › prop: required › sets aria-required attribute when required",
    "<Select.Trigger /> › throws a descriptive error when rendered outside <Select.Root>",
    "<Select.Trigger /> › disabled state › is removed from the tab order when disabled and not rendered as a button",
  ],
};

for (const [path, titles] of Object.entries(additionalCollectionCases)) {
  const configuration = collectionCaseOptions[path] ?? {};
  registerCollectionCases(path, titles, configuration);
}

for (const [path, titles] of Object.entries(comboboxPortableCases)) {
  registerCollectionCases(path, titles, {
    isolateEarlierCaseEdits: true,
    sourceEdits: comboboxPortableSource(path),
  });
}

const selectReopenSelectedItem =
  "<Select.Item /> › should focus the selected item upon opening the popup";
const selectLabelMatch =
  "<Select.Root /> › typeahead › matches an item by its label when the rendered text differs";
const selectSearchSpace =
  "<Select.Root /> › typeahead › does not trigger selection when Space is pressed during text navigation";
const selectControlledRemoval =
  "<Select.Root /> › prop: value › keeps a new controlled value and focus in $name mode when the previous item is removed in the same update";
const selectMultipleFocus = {
  "<Select.Root /> › prop: multiple › continues arrow navigation from the anchor rather than the top of the list":
    {
      line: 6488,
      scene: "root-6488",
      remaining:
        "A measured primary mouse click opens the packed Select with native focus on B among selected B and C. ArrowDown and ArrowUp move the attached focus and public highlight from B to C and back without changing selection. Literal HTML data-highlighted, installed Fabric transport, physical key delivery and iOS traversal remain open.",
    },
  "<Select.Root /> › prop: multiple › keeps the highlight on an item deselected with the keyboard":
    {
      line: 6529,
      scene: "root-6529",
      remaining:
        "A measured primary mouse click opens the packed Select with native focus on B. Enter release deselects B once, retains C and leaves B focused and highlighted on the same attached host. Literal HTML aria-selected and data-highlighted, installed Fabric transport, physical key delivery and iOS traversal remain open.",
    },
};
const selectHighlightReason =
  "<Select.Root /> › prop: onItemHighlighted › reports a typeahead match as a keyboard highlight";
const selectGroupNavigation =
  "<Select.Root /> › groups › navigates across groups without stopping on labels or separators";
const selectDynamicNavigation =
  "<Select.Root /> › dynamic items › skips null items when navigating";
const measuredSelectFocus = new Set([
  selectDynamicNavigation,
  selectReopenSelectedItem,
  selectTrailingSpace.upstream.title,
  selectLabelMatch,
  selectSearchSpace,
  selectHighlightReason,
  selectGroupNavigation,
]);
const selectKeyboardCases = {
  "select/root/SelectRoot.test.tsx": [
    selectDynamicNavigation,
    "<Select.Root /> › manual unmount lifecycle › still unmounts on a later close after `unmount` was called while open",
    selectControlledRemoval,
    "<Select.Root /> › prop: readOnly › opens the popup with $name",
    "<Select.Root /> › prop: readOnly › does not commit a value with Enter on a highlighted item",
    "<Select.Root /> › prop: readOnly › does not commit a value with typeahead on a closed trigger",
    "<Select.Root /> › prop: readOnly › moves the highlight with typeahead while the popup is open",
    "<Select.Root /> › dynamic items › unselects the selected item if removed",
    selectLabelMatch,
    "<Select.Root /> › typeahead › starts a new search after focus leaves the select",
    selectSearchSpace,
    "<Select.Root /> › typeahead › skips disabled items when highlighting via typeahead on an open popup",
    "<Select.Root /> › prop: multiple › re-elects the anchor when the anchor item value changes in place",
    "<Select.Root /> › prop: multiple › moves the anchor to the next selected item when the anchor item leaves the list",
    "<Select.Root /> › prop: multiple › re-anchors backwards when a new isItemEqualToValue identity re-runs every item",
    ...Object.keys(selectMultipleFocus),
    selectHighlightReason,
    "<Select.Root /> › prop: highlightItemOnHover › highlights an item on mouse move by default",
    selectGroupNavigation,
    "<Select.Root /> › trigger render cost › does not re-render the trigger while navigating the list",
  ],
  "select/item/SelectItem.test.tsx": [
    "<Select.Item /> › should select item when Enter key is pressed",
    "<Select.Item /> › should select an unhighlighted item with the mouse",
    "<Select.Item /> › should highlight a hovered item and commit it with a mouse click",
    selectReopenSelectedItem,
    selectTrailingSpace.upstream.title,
    "<Select.Item /> › style hooks › should apply data-highlighted attribute when item is highlighted",
  ],
};

for (const [path, titles] of Object.entries(selectKeyboardCases)) {
  registerCollectionCases(path, titles, {
    isolateEarlierCaseEdits: true,
    sourceEdits: selectKeyboardSource,
  });
}

const selectRootKeyboardCases = behaviorCases["select/root/SelectRoot.test.tsx"];
selectRootKeyboardCases.platformEvidenceByLine = {
  ...selectRootKeyboardCases.platformEvidenceByLine,
  4768: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "select-focus-window.native.test.tsx",
    scene: "root-4768",
    receipt: "android-focus-scope/select-focus.md",
  },
};

const selectItemCases = behaviorCases["select/item/SelectItem.test.tsx"];
selectItemCases.platformEvidenceByLine = {
  ...selectItemCases.platformEvidenceByLine,
  [selectTrailingSpace.upstream.line]: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popup-list-scroll-window.native.test.tsx",
    receipt: "android-focus-scope/select-trailing-space-observations.json",
    scene: selectTrailingSpace.scene,
  },
};

for (const [path, titles] of Object.entries({
  "autocomplete/value/AutocompleteValue.test.tsx": [
    "<Autocomplete.Value /> › prop: children › renders complex ReactNode children",
  ],
  "combobox/value/ComboboxValue.test.tsx": [
    "<Combobox.Value /> › prop: children › renders complex ReactNode children",
    "<Combobox.Value /> › items array format › supports ReactNode labels in items array",
    "<Combobox.Value /> › multiple selection › supports ReactNode labels for multiple selections",
  ],
  "select/value/SelectValue.test.tsx": [
    "<Select.Value /> › prop: items (object format) › supports ReactNode labels in items object",
    "<Select.Value /> › prop: items (array format) › supports ReactNode labels in items array",
    "<Select.Value /> › prop: multiple › supports ReactNode labels for multiple selections",
  ],
})) {
  registerCollectionCases(path, titles, { sourceEdits: collectionValueSourceEdits });
}

const selectPopupInstantPath = "select/popup/SelectPopup.test.tsx";
const selectPopupInstantCases = [
  {
    name: 'is "dismiss" when Escape closes the popup',
    line: 1824,
    observation:
      'Escape release closes the focused popup and the first closed render reports "dismiss".',
  },
  {
    name: 'is "click" on the popup and the positioner when a keyboard press on the trigger opens the popup',
    control: true,
  },
  {
    name: 'is "click" when a keyboard press on an item closes the popup',
    line: 1848,
    observation:
      'ArrowDown focuses the original option. Stock Enter release selects it once and the first closed render reports "click".',
  },
  {
    name: "is absent when a mouse press on an item closes the popup",
    line: 1864,
    observation:
      "A primary mouse release hits the original option and selects it once. The first closed render reports no instant type.",
  },
  {
    name: "is removed when a controlled `open` reopens the popup after a dismissal",
    line: 1904,
    observation:
      'An accepted Escape close hides the popup and reports "dismiss". An external primary mouse click reopens it with focus and clears the instant type on the first open render.',
  },
  'controlled `open` prop › stays "dismiss" when the parent accepts an Escape close',
  "controlled `open` prop › is removed when the prop closes a popup that a keyboard press opened",
  "controlled `open` prop › is removed when the prop reopens the popup during a dismissal",
].map((test) => {
  const { name, ...evidence } = typeof test === "string" ? { name: test } : test;
  return { title: `<Select.Popup /> › data-instant › ${name}`, ...evidence };
});

const comboboxPopupInstantCases = [
  'is "dismiss" when Escape closes the popup',
  'stays "dismiss" on the popup while the exit animation runs',
  'is "click" on the popup and the positioner when a keyboard press on the trigger opens the popup',
  'is "click" when Enter selects the highlighted item',
  "is removed when a controlled `open` reopens the popup after a dismissal",
  'controlled `open` prop › stays "dismiss" when the parent accepts an Escape close',
  "controlled `open` prop › is removed when the prop closes a popup that a keyboard press opened",
  "controlled `open` prop › is removed when the prop reopens the popup during a dismissal",
].map((title) => `<Combobox.Popup /> › data-instant › ${title}`);

const comboboxPopupFinalFocusTitle =
  "<Combobox.Popup /> › returns focus to an explicitly provided element when the popup closes";
const comboboxPopupItemModalityTitle =
  "<Combobox.Popup /> › passes the close type of an item press to a finalFocus function";
const comboboxPopupInstantWindow = "combobox-popup-instant-window.native.test.tsx";
const comboboxPopupInstantWindowCases = {
  122: comboboxPopupItemModalityTitle,
  166: comboboxPopupFinalFocusTitle,
  "item-finger": "a finger selection reports touch to the final focus callback",
  "veto-return": "canceling Escape keeps the explicit final focus target unfocused",
  ...Object.fromEntries(
    [231, 245, 298, 311, 341, 444, 456, 469].map((line, index) => [
      line,
      comboboxPopupInstantCases[index],
    ]),
  ),
  326: "<Combobox.Popup /> › data-instant › is absent when a mouse press on an item closes the popup",
  space: "Combobox trigger Space opens once with a keyboard instant on both hosts",
  composing: "A composing Escape preserves the popup before an independent Escape dismisses it",
};

const comboboxRetainedFilterCases = [
  'clears the pending filter with the "input-clear" reason when reopening interrupts the close animation',
  "releases the frozen query when reopening during the close animation with the input outside the popup",
  "keeps filtered popup content stable when input changes during the close animation",
  "clears the deferred popup input when reopening during close animation",
  "does not emit another clear when controlled input is already empty on interrupted close",
].map((title) => `<Combobox.Root /> › prop: multiple › ${title}`);

const comboboxFilteredExitTitle =
  "<Combobox.Root /> › prop: multiple › keeps filtered popup content stable while closing with input inside popup";
const comboboxFilteredExitResidual = {
  file: "src/combobox/root/ComboboxRoot.test.tsx",
  line: 8065,
  title: comboboxFilteredExitTitle,
  remaining:
    "The renderer checks the empty result during a 10-second React Native Animated exit, then releases the popup on completion and checks the reopened list. CSS keyframes on the DOM selector, discovery and forced completion through popup.getAnimations() and Animation.finish(), and physical input and painted frames remain unverified.",
};

const inlineFocusExitTitle =
  "<Combobox.Root /> › selection behavior › single › does not restore the initial highlight after focus leaves an inline input (items prop)";
const inlineSelectionEvidence = (scene) => ({
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: "popup-list-scroll-window.native.test.tsx",
  receipt: "android-focus-scope/popup-list-scroll.md",
  scene: `combobox-${scene}`,
});
const comboboxInlineRegistrationCases = [
  "does not apply the initial highlight when a selection resolves after blur (items prop)",
  "does not replace a pointer highlight when the initial selection resolves after mount (items prop)",
  "does not restore the initial highlight after pointer navigation is cleared (items prop)",
].map((title) => `<Combobox.Root /> › selection behavior › single › ${title}`);

const deferredComboboxCloseTitle =
  "<Combobox.Root /> › prop: open › keeps filtered content stable when a controlled close is deferred";
const comboboxRootRegistrationCases = [
  "selection behavior › single › clears selectedIndex when the value is cleared externally while closed (no items prop)",
  "selection behavior › single › clears selectedIndex when the value is set to an unmatched value while closed (no items prop)",
  "selection behavior › single › does not highlight the previous item after the value changes while open (no items prop)",
  "prop: limit › keeps the selected index unset when the selected item is outside the rendered limit",
].map((title) => `<Combobox.Root /> › ${title}`);

const inactiveNonNativeChipTitle =
  "<Combobox.ChipRemove /> › interaction behavior › ignores click and keyboard activation on a non-native button: %o";
const conditionalChipEditorTitle =
  "<Combobox.Chip /> › interaction behavior › focuses a conditional input when reopening from a chip with %s";
const valueDerivedChipFocusTitle =
  "<Combobox.Chip /> › interaction behavior › focuses the next chip after removing a chip rendered from the value";
const readOnlyRemovalFocusTitle =
  "<Combobox.ChipRemove /> › prop: readOnly › should be focusable but not functional when readOnly";
const controlledQueryRestoreTitle =
  "<Combobox.Root /> › selection behavior › single › waits for a controlled query clear to commit before restoring the selection (items prop)";
const chipEditorTabTitle =
  "<Combobox.Input /> › interaction behavior › focuses the last chip with ArrowLeft after tabbing from a chip back to the input";
const disabledChipNavigationTitle =
  "<Combobox.Chip /> › prop: disabled › should prevent keyboard navigation when disabled";
const chipRemoveWindowEvidence = (scene) => ({
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: "combobox-chip-remove-window.native.test.tsx",
  receipt: "android-focus-scope/combobox-chip-focus.md",
  scene,
});
const chipFocusWindow = "combobox-chip-focus-window.native.test.tsx";
const chipFocusEvidence = (scene) => ({
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: chipFocusWindow,
  receipt: "android-focus-scope/combobox-chip-focus.md",
  scene,
});

const comboboxInputTabCases = [
  [667, "removes the last chip after leaving a chip and tabbing back to the input"],
  [1073, "removes the last chip after tabbing from a chip back to the input"],
  [1178, "closes the popup when tabbing out"],
].map(([line, title]) => ({
  line,
  title: `<Combobox.Input /> › interaction behavior › ${title}`,
  platformEvidence: chipFocusEvidence(`input-${line}`),
}));

const comboboxEscapeCases = [
  [4192, "bubbles Escape key when rendered inline without Positioner/Popup"],
  [4253, "bubbles Escape key when list is empty and popup hidden with CSS"],
  [4293, "does not bubble Escape key when Empty component is present"],
].map(([line, title]) => ({
  line,
  title: `<Combobox.Root /> › keyboard interaction › ${title}`,
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "text-popup-field-window.native.test.tsx",
    receipt: "android-focus-scope/text-popup-field.md",
    scene: `escape-${line}`,
  },
}));

const comboboxEditorBoundaryCases = {
  "combobox/input/ComboboxInput.test.tsx": {
    "<Combobox.Input /> › prop: readOnly › should open popup when readOnly":
      "The readonly native editor opens the list on press. The list's browser aria-readonly attribute has no native equivalent.",
    [chipEditorTabTitle]:
      "The packed API 35 window focuses the last chip from the empty editor, physically dispatches Tab back into the same editor, and then focuses the last chip again with ArrowLeft in both key profiles. The older editor bridge still requires generic key events. Installed Fabric, iOS, and DOM focus traversal remain separate.",
  },
  "combobox/root/ComboboxRoot.test.tsx": {
    "<Combobox.Root /> › prop: readOnly › should not submit the form with Enter on a highlighted item when readOnly":
      "The renderer checks Form submission. The packed API 35 window verifies that Enter reaches the scope attached to the focused editor without submitting and that a subsequent mouse press submits through the Form button. The HTML implicit submit algorithm, installed Fabric transport, and iOS remain open.",
    "<Combobox.Root /> › selection behavior › multiple › should handle readOnly state with chips":
      "The renderer verifies the native non-editable input and inert removal control. The DOM chip aria-readonly attribute has no stock Native View equivalent.",
  },
};

const comboboxInterruptedSelectionCases = [
  "input inside popup composition › selects with the keyboard, restores focus, and resets the query on reopen",
  "input inside popup composition › clears a single-select query and restores the selection when reopening during the close animation",
  "input inside popup composition › preserves a typed query when input reopens single-select during the close animation",
  "reopening during the close animation › shows every item when a controlled reopen interrupts a canceled mirrored-selection clear",
  "reopening during the close animation › opens blank when the input only mirrors the selection (single, input inside popup)",
  "reopening during the close animation › keeps an input value set in the same batch as a controlled reopen (input inside popup)",
  "reopening during the close animation › shows every item when selection reopens the popup",
].map((title) => `<Combobox.Root /> › ${title}`);

const comboboxAnchorWindow = "combobox-anchor-window.native.test.tsx";
const comboboxAnchorCases = [
  [139, "uses the input when input group is absent"],
  [172, "uses the input group when present"],
].map(([line, title]) => ({
  line,
  title: `<Combobox.Positioner /> › default anchor › ${title}`,
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: comboboxAnchorWindow,
    receipt: "android-focus-scope/shared-popup-geometry.md",
    scene: String(line),
  },
}));
const comboboxTriggerAnchorCases = {
  "combobox/trigger/ComboboxTrigger.test.tsx": {
    "<Combobox.Trigger /> › interaction behavior › keeps focus on the input after a screen reader press":
      "The renderer invokes the native accessibility activation handler and observes the editor focus command. VoiceOver and TalkBack delivery remain unverified.",
    "<Combobox.Trigger /> › prop: readOnly › opens the popup when readOnly":
      "The native trigger opens the list and item press cannot commit. The browser list's aria-readonly attribute has no native accessibility-state equivalent.",
    "<Combobox.Trigger /> › aria attributes › does not set aria-readonly attribute when the input is outside the popup":
      "The native trigger keeps the button role and the separate editor is non-editable. The browser uses aria-readonly on the editor.",
    "<Combobox.Trigger /> › aria attributes › sets all aria attributes on the input when closed":
      "The renderer verifies the trigger's native focusability, expanded state, popup role hint, and absent control target. Physical tab traversal remains unverified.",
    "<Combobox.Trigger /> › aria attributes › sets all aria attributes on the trigger when open":
      "The renderer verifies the trigger's native focusability, expanded state, popup role hint, and generated dialog target. Physical tab traversal remains unverified.",
  },
  "combobox/root/ComboboxRoot.test.tsx": {
    "<Combobox.Root /> › prop: readOnly › should open the popup from the input and the trigger when readOnly":
      "The renderer asserts the non-editable TextInput and exact open and close reasons. Native list aria-readonly and physical Escape delivery remain unverified.",
  },
};

const comboboxTriggerMultilineTitle =
  "<Combobox.Trigger /> › interaction behavior › does not open on ArrowDown/ArrowUp when reference is a textarea";
const comboboxTriggerDragCases = {
  "<Combobox.Trigger /> › drag selection › does not double-commit when a non-primary touch lands on another item":
    "Replays distinct primary and secondary touch IDs after a held mouse open and observes a single Pressability selection. Actual multi-touch and browser compatibility-event delivery remain unverified.",
  "<Combobox.Trigger /> › drag selection › commits a later drag-select onto an item whose earlier pointerdown never released":
    "Replays Escape after an unmatched item pointerdown and verifies a later release selects the same retained option host. Physical Escape and pointer routing remain unverified.",
};

const menuPopupEntryFile = "menu/popup/MenuPopupEnterTransition.test.tsx";
const menuModalFocus = [
  "<Menu.Popup /> › does not move focus behind a modal dialog to $name when an item hides the menu trigger",
  "<Menu.Popup /> › keeps focus on an input that autofocuses when the trigger is hidden as the menu closes",
];
const menuMountedFocus = {
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: "menu-focus-ownership-window.native.test.tsx",
  receipt: "android-focus-scope/menu-focus-ownership.md",
};
const menuMountedFocusEvidence = (scene) => ({ ...menuMountedFocus, scene });
const menuNestedDialogFocus = menuDialogWindowCases
  .filter(({ line }) => line !== 1506)
  .map(({ line, title, remaining }) => ({
    line,
    title: `<Menu.Root /> › when using $name › nested popups › ${title}`,
    remaining,
  }));
const menuTimedHover = [
  "reopens on hover after an impatient click closes via item press",
  "treats hover-opened menus as modal after a click",
].map(
  (title) => `<Menu.Root /> › when using $name › prop: openOnHover › modal behavior › ${title}`,
);
const menuHoverRequests = [
  "commits a hover open after the hover event has been dispatched",
  "reopens immediately when re-hovering the trigger during its close transition",
  "leaves focus outside the menu when a keepMounted submenu reopens on hover",
].map((title) => `<Menu.Root /> › open change requests › ${title}`);
const menuHoverGap =
  "<Menu.Root /> › hover opening › stays open while the pointer crosses the gap from the trigger to the popup";
function menuHoverWindowEvidence(scene) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popup-final-focus-window.native.test.tsx",
    receipt: "android-focus-scope/popup-final-focus.md",
    scene,
  };
}
const menuHoverHighlightDisabled =
  "<Menu.Root /> › prop: highlightItemOnHover › does not highlight submenu triggers from mouse enter when disabled";
const menuAlertFocus =
  "<Menu.Root /> › opening › returns focus to the trigger from an alert dialog opened by an item after a screen reader press";
const menuScreenReaderMouse =
  "<Menu.Root /> › opening › moves focus to the first item after a screen reader $name";
const menuScreenReaderMouseFixture = "menu-zero-button-opening.native.test.tsx";
const menuPopupEntryCases = [
  "plays the enter transition for a submenu that is open when its parent opens",
  "plays the enter transition for a controlled-open submenu when its parent opens",
  "does not play the enter transition for a menu that is open on the first render",
  "does not play the enter transition for a submenu inside a menu that is open on the first render",
  "does not play the enter transition for a submenu when the parent popup is kept mounted",
  "plays the enter transition for a submenu opened by the user",
  "plays the enter transition for a submenu whose parent opened instantly",
  "marks an initially open submenu as instant when its parent opened instantly",
  "marks a submenu that mounts with `open` set as instant when its parent opened instantly",
  "clears the inherited instant type after the initial open",
  "clears the inherited instant type when a controlled close interrupts the entry",
  "clears the inherited instant type when the popup is not initially rendered",
  "does not mark a closed submenu as instant when it is later opened programmatically",
].map((title) => "Menu enter transition › " + title);

const menuIndicatorEntries = ["Checkbox", "Radio"].map((kind, index) => ({
  file: `menu/${kind.toLowerCase()}-item-indicator/Menu${kind}ItemIndicator.test.tsx`,
  suite: `<Menu.${kind}ItemIndicator />`,
  lines: index === 0 ? [43, 96, 155] : [41, 101, 165],
}));
const menuIndicatorExitCases = [
  "should remove the indicator when there is no exit animation defined",
  "should remove the indicator when the animation finishes",
  "keeps the indicator mounted to play its exit animation when unchecked without keepMounted",
];
const menuIndicatorInterruption =
  "cancels an interrupted indicator exit and ignores its obsolete completion";
const comboboxRestorationIndexEvidence = (
  line,
  receipt = "android-focus-scope/combobox-restoration-index-observations.json",
) => ({
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: "combobox-restoration-index-window.native.test.tsx",
  receipt,
  scene: `root-${line}`,
});

const comboboxMultipleRestorationCases = {
  "combobox/root/ComboboxRoot.test.tsx": {
    "<Combobox.Root /> › selection behavior › multiple › opens with an empty input and highlights the first selected item (input inside popup)": 3124,
    "<Combobox.Root /> › selection behavior › multiple › restores the anchor rather than the toggled item when deselecting while filtering": 3475,
    "<Combobox.Root /> › selection behavior › multiple › restores the highlight to the first selected item when clearing (input inside popup)": 3501,
    "<Combobox.Root /> › selection behavior › multiple › keeps the popup open and highlights the newly selected item after clearing its query": 3537,
    "<Combobox.Root /> › selection behavior › multiple › keeps the toggled item highlighted when deselecting a selected item": 3579,
    "<Combobox.Root /> › selection behavior › multiple › clears the highlight when filtering deselects the only selected item": 3603,
    "<Combobox.Root /> › selection behavior › multiple › clears a closing query and restores the first selected item on reopen": 3626,
    "<Combobox.Root /> › selection behavior › single › does not navigate kept-mounted items while controlled closed": 2440,
    "<Combobox.Root /> › selection behavior › single › consumes a query-clear restore when the selected item is absent": 2738,
  },
};

const comboboxChipsMouseCases = [
  [
    96,
    "<Combobox.Chips /> › lets onMouseDown prevent the built-in focus and open behavior",
    "A primary mouse down reaches the public Chips onPointerDown, which vetoes once. The mounted Android editor stays unfocused and the list stays closed through hold and release. The caller still receives one release click. Installed Fabric, physical mouse delivery, iOS and the DOM mousedown event remain unverified.",
  ],
  [
    134,
    "<Combobox.Chips /> › lets nested chip onMouseDown prevent the built-in focus and open behavior",
    "The same stock Android down event bubbles from Chip to Chips with the child's veto already set. Hold, release and a separate pointer cancellation leave focus outside and the popup closed. Installed Fabric, physical mouse delivery, iOS and the DOM mousedown event remain unverified.",
  ],
];
const comboboxPointerBoundaryCases = {
  "combobox/chips/ComboboxChips.test.tsx": {
    "<Combobox.Chips /> › lets nested chip onContextMenu call preventBaseUIHandler":
      "The mounted native host handler makes the callback event preventable. Physical context-menu delivery remains unverified.",
  },
  "combobox/root/ComboboxRoot.test.tsx": {
    "<Combobox.Root /> › dismisses the popup when clicking a plain wrapper around the input": null,
    "<Combobox.Root /> › does not dismiss when pressing portalled content inside the popup but outside the list":
      null,
    "<Combobox.Root /> › does not navigate the list with arrow keys from portalled controls inside the popup":
      "Stock Android ArrowDown reaches a focused control in a separate native PortalHost slot and leaves the subscribed activeIndex null. The same key reaches the editor and sets index 0. The original ReactDOM portal into document.body and physical key delivery remain outside the exchange.",
    "<Combobox.Root /> › prop: onItemHighlighted › passes native mouse and pointer events for pointer highlights":
      "The renderer checks the original native payload by identity for pointer move and leave. Browser MouseEvent and PointerEvent classes and physical delivery remain unverified.",
    "<Combobox.Root /> › prop: onItemHighlighted › reports no keyboard reason when the clear button clears the highlight":
      "The renderer checks the exact native press event type and none reason. The browser click event class and physical delivery remain unverified.",
  },
  "combobox/input/ComboboxInput.test.tsx": {
    "<Combobox.Input /> › interaction behavior › treats a null selectionStart as the beginning of a custom input":
      "The native numeric TextInput has no selection notification before ArrowLeft. The renderer observes focus moving to the chip. DOM selectionStart and physical key or focus delivery remain unverified.",
  },
};

const comboboxRetainedWindowCases = [
  {
    title:
      "<Combobox.Root /> › selection behavior › multiple › resets selectedIndex when clearing all selections while open",
    line: 3738,
  },
  {
    title:
      "<Combobox.Root /> › selection behavior › multiple › re-syncs selectedIndex after an external controlled update when closing",
    line: 3784,
  },
  {
    title:
      "<Combobox.Root /> › selection behavior › multiple › clears selectedIndex when all values are removed externally while closed (no items prop)",
    line: 3840,
    remaining:
      "Android Escape closes the list and the external clear removes the selected index. The reopened Banana option has no native highlight. The literal HTML data-highlighted attribute remains browser-specific.",
  },
  {
    title:
      "<Combobox.Root /> › prop: onOpenChange › ignores a request to open an open popup before anything is notified",
    line: 11031,
  },
];

const comboboxRootRetainedStateCases = {
  "combobox/root/ComboboxRoot.test.tsx": {
    "<Combobox.Root /> › selection behavior › single › registers selectedIndex before opening with a keepMounted portal (no items prop)":
      null,
    "<Combobox.Root /> › selection behavior › multiple › moves the anchor when the anchor item value changes":
      null,
    "<Combobox.Root /> › selection behavior › multiple › moves the anchor to the next selected item when the anchor item leaves the list":
      null,
    "<Combobox.Root /> › prop: defaultOpen › mounts the popup on the first render": null,
    "<Combobox.Root /> › coverage edge cases › normalizes a controlled null value while closed in multiple mode":
      null,
    "<Combobox.Root /> › coverage edge cases › does not seed an initial highlight for an unmatched inline value":
      null,
    "<Combobox.Root /> › coverage edge cases › seeds the initial highlight for a matched inline value":
      null,
  },
};

const menuPositionerFile = "menu/positioner/MenuPositioner.test.tsx";
const menuPositionerPlacementCases = [
  "enables lazy flipping for a filter menu",
  "collision avoidance › uses the dropdown default for a context menu",
  "collision avoidance › uses the dropdown default for a menubar menu",
  "collision avoidance › uses the popup default for a submenu",
  "collision avoidance › uses the collisionAvoidance prop over the default",
  "leaves lazy flipping off for a plain menu",
  "layout viewport › uses the layout viewport for a root context menu",
  "layout viewport › disables cross-axis shifting when side collision avoidance is flip",
  "layout viewport › preserves explicit context-menu placement and offsets",
  "layout viewport › uses the visual viewport for a context menu submenu",
];
const menuPositionerNodeCases = [
  "nodeOpenChange across popup families › fires while the positioner is mounted for a menu nested in a popover",
  "nodeOpenChange across popup families › fires while the positioner is mounted for a menu with a popover nested in it",
];

const contextMenuRootFile = "context-menu/root/ContextMenuRoot.test.tsx";
const contextMenuSecondarySuite = "<ContextMenu.Root /> › interactions";
const contextMenuSecondaryCases = {
  "closes nested submenus when releasing the context menu pointer over an item":
    "The mounted Android API 35 window dispatches secondary down to the trigger, moves through the submenu trigger, and releases on the measured item in the separate submenu portal. With the pinned macOS policy, both public popups close with item-press and the same release payload. Browser contextmenu, DOM click synthesis and installed OS delivery remain open.",
  "does not activate a submenu trigger when releasing the context menu pointer over it":
    "The mounted Android API 35 window routes the moved secondary release to the measured submenu trigger with openOnHover disabled. The submenu stays closed without a callback under both policies. DOM body dispatch and installed OS delivery remain open.",
  "ignores mouseup directly under the cursor when the context menu spawns there":
    "Android API 35 measures the zero-alignOffset popup and retargets the stationary release beneath the opening point to the newly mounted item. The popup stays open with one root callback under both policies. DOM mouseup and installed OS delivery remain open.",
  "ignores mouseup directly under the cursor when alignOffset is negative":
    "Android API 35 measures the five-point shift and retargets the stationary release to the item in the negatively aligned popup. The popup stays open with one root callback under both policies. DOM mouseup and installed OS delivery remain open.",
  "allows mouseup after leaving the initial cursor point":
    "The mounted Android API 35 window releases on the measured item four points from the opening coordinate on both axes. The pinned macOS policy activates once and closes with item-press and the original payload. The stock Android non-Mac policy keeps the popup open. DOM body routing, browser click synthesis and installed OS delivery remain open.",
};

const submenuTriggerPath = "menu/submenu-trigger/MenuSubmenuTrigger.test.tsx";
const submenuScreenReaderPath =
  "menu/submenu-trigger/MenuSubmenuTrigger.screenReaderPress.test.tsx";
const submenuScreenReaderCases = {
  "toggles the submenu on repeated screen reader activation with the default `openOnHover`":
    "The renderer dispatches the installed Android accessibility action and checks open, close and reopen. TalkBack and VoiceOver activation delivery are device behavior.",
  "does not close the submenu on the trailing click of a screen reader press with `openOnHover={false}`":
    "One registered Android action opens once. React Native Pressability ignores a trailing pointer-typed click. The browser's virtual mousedown and click pair uses a different event sequence.",
  "opens on a screen reader press without waiting a frame":
    "The submenu mounts from the registered native accessibility action before the test advances a frame. Device screen-reader cursor synchronization is outside this renderer run.",
  "reports the trigger, not a pressed descendant, as the opener":
    "The trigger's registered native action receives a composed event with the descendant as its target. The renderer checks the public callback's trigger host. Native accessibility actions are dispatched to the registered view.",
  "ignores an ordinary mouse press with the default `openOnHover`":
    "A small mouse pointer with an active button followed by native press release leaves the submenu closed. OS pointer and responder delivery are outside this renderer run.",
  "opens a filterable submenu from a filterable parent and focuses its input":
    "The renderer drives the installed accessibility action and records the child TextInput focus request and observed focus. Screen-reader cursor routing requires a device.",
  "keeps focus in a kept-mounted filterable submenu opened by a screen reader press":
    "The renderer observes the child TextInput retaining focus across queued frames after the accessibility action. Screen-reader cursor routing requires a device.",
};
const submenuTriggerRemainingCases = {
  "keeps a hover-opened submenu open when pressing %s":
    "The Enter and Space rows use native hover and the hardware-key fixture. Both preserve the popup and start with focus on the trigger. OS key delivery remains a device check.",
  "keeps a submenu open on direct trigger focus but closes it on guard return":
    "The renderer preserves the submenu on direct trigger focus and closes it through the native directional key handler. It records return focus and continuation to the next parent item. The DOM focus guard route is browser-specific.",
  "sets tabIndex to 0 on the submenu trigger after opening the submenu with a keydown event":
    "After the open key, the rendered trigger retains its native focusable flag. The original checks HTML tabIndex serialization.",
  "prop: disabled › should warn when a disabled element is detected via render prop with JSX element":
    "The exact diagnostic is checked on a rendered React Native Pressable. The browser case supplies an HTML button.",
  "prop: disabled › warns without an owner stack when React cannot provide one":
    "The exact diagnostic without an owner stack is checked on a rendered React Native Pressable. The browser case supplies an HTML button.",
  "prop: disabled › does not inspect rendered disabled elements in production":
    "The native Pressable render emits no production warning, matching the original console assertion. The browser case supplies an HTML button.",
};
const submenuTriggerSuite = "<Menu.SubmenuTrigger />";
const submenuScreenReaderSuite = `${submenuTriggerSuite} with a screen reader press`;
const submenuVoiceOverPath = "menu/submenu-trigger/MenuSubmenuTrigger.voiceOver.test.tsx";
const submenuVoiceOverSuite = `${submenuTriggerSuite} with VoiceOver`;
const submenuVoiceOverCases = {
  ...Object.fromEntries(
    ["ArrowRight", "Enter"].map((key) => [
      `omits the expanded state when the submenu is opened with ${key}`,
      "The iOS renderer checks the collapsed and omitted accessibility states and the focus requests on the trigger and first item. Device key transport, UIKit focus and VoiceOver announcements remain unverified. The browser also exposes aria-haspopup.",
    ]),
  ),
  "keeps the expanded state when the submenu is opened with a pointer":
    "The native Pressability touch sequence opens both menus and the same submenu trigger exposes expanded. Browser mouse dispatch, physical pointers and VoiceOver announcements remain unverified.",
};
const submenuNativeFixture = "menu-submenu-trigger.native.test.tsx";
const submenuFixtureTitles = Object.keys(submenuScreenReaderCases).map(
  (title) => `${submenuScreenReaderSuite} › ${title}`,
);
const menuNativePartFile = "menu-native-parts.native.test.tsx";
const menuNativeParts = {
  "menu/item/MenuItem.test.tsx": [
    {
      title:
        "<Menu.Item /> › native press focuses a $name item before mouseup and click without hover focus",
      nativeTitle:
        "<Menu.Item /> › primary mouse pointer down requests focus on a $name item before release and click",
      remaining:
        "Both upstream rows use native mouse pointer and Pressability events, and observe the item focus command before pointer up and click. Device mouse dispatch, actual host focus at both phases and DOM activeElement are outside the renderer.",
    },
  ],
  "menu/link-item/MenuLinkItem.test.tsx": [
    {
      title:
        "<Menu.LinkItem /> › rendering links › react-router <Link> activates with Enter and Space",
      nativeTitle:
        "<Menu.LinkItem /> › rendering links › a custom native link host requests navigation with Enter and Space",
      remaining:
        "A custom Pressable host requests the same four path transitions through mocked native Linking using absolute URLs. React Router's MemoryRouter, browser page rendering and OS hardware key or URL delivery remain unverified.",
    },
    {
      title:
        "<Menu.LinkItem /> › rendering links › does not navigate when Space is pressed during an active typeahead session",
      remaining:
        "The exact Item T sequence moves the renderer-observed focus and highlight to Item Two. Space makes no Linking request, with Enter as a positive control. Live hardware delivery and browser history mutation remain outside the fixture.",
    },
  ],
  "menu/portal/MenuPortal.test.tsx": [
    {
      title:
        "<Menu.Portal /> › prop: container › mounts and focuses an initially open menu inside an ancestor ref (controlled=$controlled, keepMounted=$keepMounted)",
      remaining:
        "All three upstream rows mount without StrictMode. The renderer observes PortalHost placement and the popup focus request after simulated measurement. DOM ancestry and physical initial focus are outside the fixture.",
    },
  ],
  "menu/trigger/MenuTrigger.test.tsx": [
    {
      title: "<Menu.Trigger /> › removes the hover mouseup listener when unmounted before mouseup",
      nativeTitle:
        "<Menu.Trigger /> › removes pending native hover work when the open trigger unmounts",
      remaining:
        "An open native hover trigger is unmounted with its pointer-leave close timer pending. No late close request is delivered. Native hover has no document mouseup listener whose identity can be checked.",
    },
    {
      title:
        "<Menu.Trigger /> › impatient clicks with `openOnHover=true` › should keep the menu open when re-hovered and clicked within the patient threshold",
      remaining:
        "The fixture replays the 100 ms open delay, patient threshold, leave, reentry, pointer move and press with native host callbacks. Actual mouse movement and OS press delivery are outside the renderer.",
    },
    {
      title: "<Menu.Trigger /> › does not have role prop inside a Popover",
      nativeTitle: "<Menu.Trigger /> › uses the default native button semantics inside a Popover",
      remaining:
        "The native trigger inside Popover retains button semantics and toggles its expanded state. The presence or absence of a literal HTML role attribute and what a device screen reader announces are outside the renderer.",
    },
  ],
};

const comboboxDialogRetentionTitles = [
  retainedComboboxDialogTitle,
  "<Combobox.Root /> › dialog pattern › clears the highlight when an inline list in an unbound dialog unmounts",
];

const comboboxEmptyCompositionCases = [
  [
    974,
    "<Combobox.Input /> › interaction behavior › closes on an empty composition update when input clicks do not open the popup",
    "The mounted stock Android editor replaces marked x with empty text before finish. The public Combobox clears the query and selection and requests one input-clear close using the same edit. The list is gone in the next Android commit and duplicate empty edits and finishes produce no additional callbacks. Installed Fabric, keyboard IME, iOS, and browser composition event delivery remain unverified.",
  ],
  [
    1009,
    "<Combobox.Input /> › interaction behavior › clears the highlight on an empty composition update while staying open",
    "An Android window ArrowDown highlights the mounted apple option. The stock editor replaces marked x with empty text before finish. The public Combobox clears the query, selection, and active option with the same edit while the mounted list and apple remain visible. Duplicate empty edits and finishes produce no additional callbacks. Installed Fabric, keyboard IME, iOS, and browser composition event delivery remain unverified.",
  ],
];
function compositionKeyEvidence(line) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "combobox-empty-composition-window.native.test.tsx",
    receipt: "android-focus-scope/combobox-empty-composition.md",
    scene: `combobox-root-${line}`,
  };
}

const comboboxEditorMountCases = {
  "combobox/chip/ComboboxChip.test.tsx": {
    [disabledChipNavigationTitle]:
      "The Android Window observes the same disabled Apple chip before and after ArrowRight from its public ref. The node stays disabled and the click is excluded. Installed keyboard delivery and iOS chip ref focus remain unverified.",
  },
};

const gridTypeaheadTitle =
  "<Combobox.Root /> › prop: autoHighlight › keeps gridcell typeahead active across Space in row mode without selecting";
function gridKeyEvidence(line) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "combobox-grid-window.native.test.tsx",
    receipt: "android-focus-scope/combobox-grid-window.md",
    scene: String(line),
  };
}
const comboboxSelectionOwnershipCases = {
  "<Combobox.Root /> › prop: multiple › keeps the active item when the post-selection input clear is canceled":
    "The renderer observes each committed active-descendant prop and verifies the option stays selected and highlighted with its original native press event. Browser attribute mutation records and physical delivery remain unverified.",
  "<Combobox.Root /> › prop: multiple › keeps the filter text when a drag-select release commits the selection":
    "The renderer delivers a held trigger gesture. In both Android API 35 pointer profiles, one held gesture from trigger to highlighted Apple commits one item-press. Canceling the item-owned input clear leaves app in the same focused editor. The default-open DOM mouseup, literal DOM attributes, and installed mouse delivery remain outside this replay.",
  [gridTypeaheadTitle]:
    "The mounted Android editor accepts a trailing space, keeps the same highlighted gridcell and commits no value. The literal HTML highlight attribute and browser active-descendant reflection remain unverified.",
  "<Combobox.Root /> › prop: autoHighlight › clears active highlight when removing the highlighted chip item":
    "The renderer verifies the exact option relationship, native press payload and re-focused editor after removing the highlighted item. Physical keyboard, pointer and focus delivery remain unverified.",
};

const comboboxChipRemovePropagationTitle =
  "<Combobox.ChipRemove /> › interaction behavior › allows click and keyboard events to propagate when requested";
const comboboxPasteInputTitle = "<Combobox.Root /> › opens on paste input events";
const comboboxProgrammaticInputTitle =
  "<Combobox.Root /> › does not open on programmatic input events";
const comboboxModalFocusTitle =
  "<Combobox.Root /> › wraps modal focus from popup controls back to the input";
const comboboxExternalEditorVisibilityTitle =
  "<Combobox.Root /> › hides the trigger when popup is open with input outside the popup";

const comboboxFieldBoundaryCases = {
  "<Combobox.Root /> › Form › submits when input renders a field-aware input":
    "The public native Form submits the selected country through the field-aware editor and Combobox registration. The original HTML name attribute on the visible field-aware editor has no native host equivalent.",
  "<Combobox.Root /> › Form › submits when input inside popup renders a field-aware input":
    "The popup editor has no name and the public native Form submits the selected country after its editor unmounts. Native Form registration replaces the original hidden named HTML input.",
  "<Combobox.Root /> › coverage edge cases › does not request form submission when requestSubmit is unavailable":
    "Selecting autocomplete completes with the same item event in a host with no requestSubmit method. An unrelated native Form stays idle and a registered native Form receives the selected payload. The original HTML form method mutation remains browser-specific.",
};

const comboboxRootResidualCases = {
  "combobox-dismiss-topology.native.test.tsx": {
    "<Combobox.Root /> › renders internal dismiss buttons before the input and after the popup":
      "Native host order, default tab exclusion, modal accessibility isolation and the closing press payload are asserted. Browser sibling and inert semantics and physical assistive activation remain unverified.",
    "<Combobox.Root /> › renders an internal dismiss button for the input-outside-popup pattern":
      "Native host order, the single end dismiss control and its exact closing press payload are asserted. Browser sibling relationships and physical assistive activation remain unverified.",
  },
  "combobox-reopen-composite.native.test.tsx": {
    "<Combobox.Root /> › prop: autoHighlight › asynchronous items › discards the request when a controlled close is interrupted":
      "The renderer retains the mounted host through an interrupted Escape close using preventUnmountOnClose, supplies late options and verifies the preserved query without a highlight on reopen. CSS exit animation and physical key delivery remain unverified.",
  },
};

const chipAreaFocusTitle =
  "<Combobox.Chips /> › focuses the input when clicking anywhere in the Chips area";
const chipContainerEvidence = (scene) => ({
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: "combobox-chips-mouse-window.native.test.tsx",
  receipt: "android-focus-scope/combobox-chips-mouse.md",
  scene,
});
const multilineEditorAccessibilityTitle =
  "<Combobox.Input /> › rendering as a different element › applies combobox aria attributes to a <textarea> only while the popup is open";

const comboboxNativeCaretCases = {
  "<Combobox.Input /> › interaction behavior › pressing Home moves caret to start":
    "The renderer preserves the stock editor default and focus. On Android API 36, the editor Home key moves both OS selection endpoints to zero after typing banana. The HTML selection and other native keyboard routes remain separate.",
  "<Combobox.Input /> › interaction behavior › pressing End moves caret to end":
    "The renderer preserves the stock editor default and focus. On Android API 36, the editor End key preserves both OS endpoints at 5 after typing apple and restores them to 5 from an interior caret position. The HTML selection and other native keyboard routes remain separate.",
  "<Combobox.Input /> › interaction behavior › scrolls to the start and end when pressing Home/End on overflowing input":
    "The renderer replays the exact text and key sequence while preserving the editor default and focus. On Android API 36, the stock editor moves the OS selection and horizontal viewport to both edges. HTML scrollWidth, clientWidth and scrollLeft remain browser assertions.",
};

const comboboxLiveRegionCases = {
  "combobox/empty/ComboboxEmpty.test.tsx": {
    "<Combobox.Empty /> › a11y › updates the live region immediately when the empty content appears after mount":
      "The existing native status host receives the new text without advancing renderer timers and issues one queued iOS announcement request. Retained Android TalkBack selected one Cobalt glacier vacant utterance from the default host after the items were removed. Audible output remains unverified.",
    "<Combobox.Empty /> › a11y › preserves a custom render prop on the visible element":
      "The custom native Text is the exact visible status host and issues a queued iOS announcement request. Retained Android TalkBack selected one Velvet canyon empty utterance from the custom Text. The browser paragraph and its transient word joiner remain browser assertions.",
  },
  "combobox/status/ComboboxStatus.test.tsx": {
    "<Combobox.Status /> › a11y › updates content immediately after the live region has mounted":
      "The existing native status host receives the new text without advancing renderer timers and issues one queued iOS announcement request. Retained Android TalkBack selected one Copper harbor searching utterance after the default host received text. Audible output remains unverified.",
    "<Combobox.Status /> › a11y › preserves a custom render prop on the visible element":
      "The custom native Text is the exact visible status host and issues a queued iOS announcement request. Retained Android TalkBack selected one Silver meadow ready utterance from the custom Text. The browser paragraph and its transient word joiner remain browser assertions.",
  },
};

const comboboxNativeLabelCases = {
  "combobox/label/ComboboxLabel.test.tsx": {
    "<Combobox.Label /> › prop: render › labels the trigger with the id of the render element":
      "The custom native Text ID is the exact trigger accessibilityLabelledBy target and the trigger presents the Fruit name. Physical assistive technology delivery remains unverified.",
  },
  "combobox/root/ComboboxRoot.test.tsx": {
    "<Combobox.Root /> › does not aria-hide a label pointing to the input when the input is outside the popup":
      "The native Field.Label stays visible and linked to the same focused TextInput when the list opens. The original bare HTML label and aria-hidden assertion on the unrelated outside button remain browser-specific.",
  },
};

const menuDetachedHoverCloseFile = "menu/root/MenuRoot.detached-triggers.test.tsx";
const menuDetachedHoverCloseCases = [
  "does not apply the trigger-change instant to a hover close after switching triggers",
  "does not restore the trigger-change instant when a controlled close commits late",
  "does not restore the trigger-change instant after a hover close has started",
].map((title) => `<MenuRoot /> › multiple detached triggers › ${title}`);
const menuDetachedHoverCloseResiduals = menuDetachedHoverCloseCases.map((title) => ({
  file: `src/${menuDetachedHoverCloseFile}`,
  title,
  remaining:
    "The renderer dispatches a mouse-pointer handoff between measured native triggers. A fixture bridge exposes the real React Native translation promise to the shipped switch hook, and public close retention holds the opacity exit. Browser discovery of CSS top, left, transform, and opacity transitions, CSS data-instant suppression, physical mouse delivery, and painted frames remain unverified.",
}));

const menuExitReopen =
  "<Menu.Root /> › when using $name › controlled open interactions › keeps the trigger that reopens the menu before its exit animation completes";
const filterDuringExit =
  "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › keeps submenu filtering updated during the exit transition";
const menuExitFixture = "menu-retained-exit.native.test.tsx";
const menuKeyboardItemClose =
  "<Menu.Root /> › when using $name › keyboard navigation › closes with a `detail === 0` click event on keyboard item activation";
const nativeMenuKeyboardItemClose = (mode) =>
  `<Menu.Root /> › when using ${mode} › keyboard navigation › closes after the focused item receives Enter`;

const menuTabFixture = "menu-tab-focus.native.test.tsx";
const menuTabOriginals = Object.values(
  Object.groupBy(menuTabRows, ({ file, line }) => `${file}:${line}`),
);
const menuTabLimits = {
  ignored:
    "In both mounted API 35 key profiles, primary mouse opening focuses the popup. Shift+Tab issues one ignored close and moves focus to the expanded trigger. ArrowDown focuses the item and Escape closes the Menu and restores the same native trigger. Installed Fabric delivery remains unverified.",
  canceled:
    "In both mounted API 35 key profiles, default opening focuses the popup. Shift+Tab issues one canceled close and retains the same popup View and expanded trigger through key release. Installed Fabric delivery remains unverified.",
  "nested-contained":
    "Both contained and detached rows mouse-hover their submenu trigger in a stock Android API 35 Window and focus Item 4.1. Shift+Tab closes only the child and returns input focus to the same submenu trigger before release. The parent remains open through release in both key modes. Cancellation preserves the focused item, and a caller-directed move to a sibling editor keeps that editor focused. The retained APK predates this repair. Installed Fabric delivery and browser DOM focus remain open.",
  "dialog-contained": menuDialogWindowCases.find(({ line }) => line === 1506).remaining,
  "forward-contained":
    "Both mounted nonmodal rows deliver forward Tab from Item 1, close once with focus-out, and focus the next stock TextInput through release and popup unmount. Companion controls preserve caller focus and vetoes. The retained APK predates the bridge, so installed Android transport and browser coverage remain open.",
  "reverse-contained":
    "Both mounted modal rows deliver the native backward Tab from a focused item and verify focus returns to the active trigger after exactly one close. The retained APK still focused the open popup. Physical delivery and dismissal with the new bridge remain unverified.",
  kept: "The mounted detached menu opens with Enter and focuses the highlighted native item. The Menu bridge's first forward Tab moves to the next editor. The subsequent imperative close leaves the retained row unfocusable and the editor focused. The retained APK missed the first-Tab destination. Physical delivery and the original browser tabindex and data-open serialization remain residual.",
  "trigger-modal":
    "Both API 35 key profiles give the popup Window focus after a primary mouse click. The same trigger regains focus while its native accessibility node offers Collapse. Shift+Tab focuses Before and dismisses once in both modal variants. The earlier installed APK focused the item and its snapshot omitted expanded state. Browser DOM assertions and current installed Fabric delivery remain open.",
};

const menuHeldPointerFixture = "menu-held-pointer.native.test.tsx";
const menuHeldPointerRoot = "menu/root/MenuRoot.test.tsx";
const menuHeldPointerRootSuite = "<Menu.Root /> › when using $name › mouse interaction";
const menuHeldPointerCases = [
  ...[
    [
      "triggers a menu item and closes the menu on click, drag, release",
      "Both trigger modes open on primary pointer down. Release on the second item after 200 ms calls it once and closes once with item-press and the original native payload. Mouse modality is native metadata. DOM synthetic click detail and physical retargeting remain unverified.",
    ],
    [
      "continues arrow navigation from a checkbox item selected by drag release",
      "The original renders a contained trigger in both enclosing rows. After the first item receives a renderer focus request, held release checks and focuses the checkbox and the menu remains open. A delivered Android key requests focus on the third item. Physical focus and key delivery remain unverified.",
    ],
    [
      "focuses a disabled item on drag release without activating it",
      "The original renders a contained trigger in both enclosing rows. With hover highlighting off, the renderer observes a first-item focus request and then a disabled-row focus request on release, without an activation or close. Physical focus transfer and OS hit testing remain unverified.",
    ],
    [
      "closes the menu on click, drag outside, release",
      "Both trigger modes close with cancel-open when the opening contact is released over the measured modal backdrop region. The renderer supplies the release recipient. OS drag routing and hit testing remain unverified.",
    ],
  ].map(([name, remaining]) => {
    const title = `${menuHeldPointerRootSuite} › ${name}`;
    return {
      file: menuHeldPointerRoot,
      title,
      variants: ["contained triggers", "detached triggers"].map((mode) =>
        title.replace("$name", mode),
      ),
      remaining,
    };
  }),
  {
    file: menuHeldPointerRoot,
    line: 3423,
    title:
      "<Menu.Root /> › opening a dialog from an item › keeps the dialog open after a press-drag-release activation",
    remaining:
      "A stock Android API 35 Window emits a compatibility touch release on the trigger, pointer-up on the measured item, and a pointer-backed click on their common ancestor. The item activates once, the kept-mounted menu becomes hidden, and the mounted Dialog stays open through the trailing click. A new contact at the same point hits its backdrop and dismisses once. Blink's literal isTrusted Document click, DOM connection and installed-device delivery remain open.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "menu-held-dialog-window.native.test.tsx",
      receipt: "android-focus-scope/menu-held-dialog-observations.json",
      scene: "3423",
    },
  },
  {
    file: "menu/popup/MenuPopup.test.tsx",
    title:
      "<Menu.Popup /> › prop: finalFocus › receives the mouse interaction type after a drag-release item selection",
    remaining:
      "The native close callback and finalFocus receive mouse modality from the released item. Physical mouse delivery and OS focus return remain unverified.",
  },
  {
    file: "menu/root/MenuRoot.detached-triggers.test.tsx",
    title:
      "<MenuRoot /> › nested menus › with $mode triggers › selects nested items with click, drag, release",
    variants: ["contained", "detached"].map(
      (mode) =>
        `<MenuRoot /> › nested menus › with ${mode} triggers › selects nested items with click, drag, release`,
    ),
    remaining:
      "Both contained and detached opening contacts survive hover-open of a measured submenu and activate its item once. The two popups close and the other trigger can reopen the menu. OS retargeting between portal hosts remains unverified.",
  },
];

const scopedSubmenuPointerCases = {
  "<Menu.Root /> › when using $name › prop: openOnHover › does not clear body pointer-events styles when closing a scoped submenu":
    "Both trigger modes preserve the consumer's native pointerEvents=none boundary through child close. The portal places the menu outside that native subtree. The replay enters the child before moving to the eligible sibling. The original mutates document.body CSS and injects a move that bypasses browser hit testing.",
  "<Menu.Root /> › when using $name › prop: openOnHover › scopes submenu safePolygon pointer events to the parent menu with keepMounted portal":
    "The measured host model routes excluded parent and stock sibling points to the existing modal backdrop, and retains eligibility on the opening trigger and portaled child. Landing or child close restores sibling eligibility. Re-entry reuses the retained host and reestablishes the scope. CSS inheritance, DOM inline styles, safe-polygon trajectory, and physical OS hit testing remain outside this replay.",
};

const menuFilterFallbackPath = "menu/filter-root/MenuFilterRoot.react17.test.tsx";
const menuFilterFallbackCases = [
  "omits partial ids during SSR and wires relationships after hydration",
  "registers a submenu trigger after fallback ids resolve",
].map(
  (name) =>
    `<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> with the React 17 id fallback › ${name}`,
);

const hoverTriggerBounds =
  "<Menu.Trigger /> › keeps a hover-opened menu open when mouseup lands outside the trigger DOM but within its bounds";

const clearMotionFile = "combobox/clear/ComboboxClear.test.tsx";
const clearMotionTitles = [
  "<Combobox.Clear /> › animations › triggers enter animation via data-starting-style when becoming visible",
  "<Combobox.Clear /> › animations › triggers exit animation via data-ending-style before unmount",
];

const menuWebKitPath = "menu/filter-root/MenuFilterRoot.webkit.test.tsx";
const menuFilterSelectionResiduals = [
  {
    title: "marks only the highlighted item while its input is focused in WebKit",
    remaining:
      "The focused stock editor identifies the highlighted native item. The selected trait moves between two items, clears on blur and returns on focus.",
  },
  {
    title: "keeps selection state for an auto-focused input in Strict Mode",
    remaining:
      "The stock editor retains its autofocus prop under Strict Mode and the item becomes selected after delivery of focus and ArrowDown. UIKit autofocus timing across Strict Mode ref attachments remains unmeasured.",
  },
  {
    title: "keeps selection state when a focused input is replaced",
    remaining:
      "After replacing the focused editor with an autofocus editor, the replacement points to the selected item. OS timing when the two editor refs change remains open.",
  },
  {
    title: "keeps selection in sync when a focused input is replaced without autofocus",
    remaining:
      "The replacement editor with automatic focus disabled has selection consistent with native input focus. Delivering focus again selects the existing highlighted item.",
  },
  {
    title: "clears selection when the focused input unmounts while the menu stays open",
    remaining:
      "Removing the focused input clears selection on the same mounted item while the popup remains open.",
  },
  {
    title:
      "does not restore selection after a focused input unmounts and the menu reopens on hover",
    remaining:
      "After controlled closure and a delivered mouse hover, the new input lacks focus and the highlighted item has no selected trait. Device mouse delivery remains open.",
  },
  {
    title: "marks highlighted links and submenu triggers while their input is focused in WebKit",
    remaining:
      "The selected trait follows the highlighted link and both searchable and ordinary submenu triggers, with the editor pointing to the corresponding native ID.",
  },
  {
    title: "marks items inside an opened submenu while its input is focused",
    remaining:
      "Opening the submenu and delivering the child editor focus moves virtual selection out of the parent. ArrowUp clears the child item selection and ArrowDown restores it.",
  },
].map(({ title, remaining }) => ({
  file: `src/${menuWebKitPath}`,
  title: `<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> (WebKit) › ${title}`,
  remaining: `${remaining} WebKit DOM attributes and VoiceOver announcements remain separate.`,
}));

const menuAccessibilityResiduals = [
  {
    title: "preserves checked state on checkbox and radio items in WebKit",
    remaining:
      "Both stock items remain checked through two delivered ArrowDown keys while the focused input points at each highlighted host. The iOS replay also verifies that the selected trait moves independently of checked and clears on blur. The WebKit aria-selected marker and screen-reader announcements remain outside the native replay.",
  },
  {
    title: "leaves plain menu items alone, which navigate with real focus",
    remaining:
      "The plain native menu item omits accessibilityState.selected on opening and after navigation requests focus on that same host. The original DOM attribute, OS focus delivery and screen-reader output remain separate.",
  },
].map(({ title, remaining }) => ({
  file: `src/${menuWebKitPath}`,
  title: `<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> (WebKit) › ${title}`,
  remaining,
}));

const dedicatedCases = {
  [menuWebKitPath]: {
    "menu-item-accessibility.native.test.tsx": menuAccessibilityResiduals.map(({ title }) => title),
    "menu-filter-ios-selection.native.test.tsx": menuFilterSelectionResiduals.map(
      ({ title }) => title,
    ),
  },
  [clearMotionFile]: { "combobox-clear-motion.native.test.tsx": clearMotionTitles },
  [menuFilterFallbackPath]: {
    "menu-filter-fallback-ids.native.test.tsx": menuFilterFallbackCases,
  },
  "combobox/empty/ComboboxEmpty.test.tsx": {
    "combobox-live-regions.native.test.tsx": Object.keys(
      comboboxLiveRegionCases["combobox/empty/ComboboxEmpty.test.tsx"],
    ),
  },
  "combobox/status/ComboboxStatus.iOS.test.tsx": {
    "combobox-live-regions.native.test.tsx": [
      "<Combobox.Status /> iOS › skips the initial text mutation",
    ],
  },
  "combobox/status/ComboboxStatus.test.tsx": {
    "combobox-live-regions.native.test.tsx": Object.keys(
      comboboxLiveRegionCases["combobox/status/ComboboxStatus.test.tsx"],
    ),
  },
  "combobox/label/ComboboxLabel.test.tsx": {
    "combobox-native-labels.native.test.tsx": Object.keys(
      comboboxNativeLabelCases["combobox/label/ComboboxLabel.test.tsx"],
    ),
  },
  "combobox/input-group/ComboboxInputGroup.test.tsx": {
    "combobox-pointer-boundaries.native.test.tsx": [
      {
        title:
          "<Combobox.InputGroup /> › does not focus the input when pressing content in a nested React portal",
        line: 80,
        platformEvidence: chipContainerEvidence("input-group-80"),
      },
    ],
  },
  "menu/popup/MenuPopup.test.tsx": {
    "menu-modal-focus.native.test.tsx": [
      menuModalFocus[0],
      {
        line: 248,
        title: menuModalFocus[1],
        platformEvidence: menuMountedFocusEvidence("autofocus"),
      },
    ],
  },
  "menu/root/MenuRoot.test.tsx": {
    "menu-opening-focus-window.native.test.tsx": [
      ...menuOpeningFocusCases.map((title) => ({
        title,
        parameterTitles: () =>
          ["contained triggers", "detached triggers"].map((name) => title.replace("$name", name)),
      })),
      {
        line: 608,
        title: menuKeyboardItemClose,
        nativeTitle: nativeMenuKeyboardItemClose("$name"),
        parameterTitles: () =>
          ["contained triggers", "detached triggers"].map(nativeMenuKeyboardItemClose),
      },
    ],
    [menuExitFixture]: [
      {
        title: menuExitReopen,
        parameterTitles: () =>
          ["contained triggers", "detached triggers"].map((mode) =>
            menuExitReopen.replace("$name", mode),
          ),
      },
    ],
    "menu-submenu-pointer-boundary.native.test.tsx": Object.keys(scopedSubmenuPointerCases).map(
      (title) => ({
        title,
        parameterTitles: () =>
          ["contained triggers", "detached triggers"].map((name) => title.replace("$name", name)),
      }),
    ),
    "menu-alert-focus.native.test.tsx": [menuAlertFocus],
    [menuScreenReaderMouseFixture]: [
      {
        title: menuScreenReaderMouse,
        parameterTitles: () =>
          ["a zero-size press", "Chrome's 1x1 pressureless press"].map((name) =>
            menuScreenReaderMouse.replace("$name", name),
          ),
      },
    ],
    "menu-nested-dialog-focus.native.test.tsx": menuNestedDialogFocus,
    "menu-hover-lifecycle.native.test.tsx": [...menuTimedHover, ...menuHoverRequests],
    "menu-hover-gap.native.test.tsx": [menuHoverGap],
    "menu-hover-highlight.native.test.tsx": [
      {
        title: menuHoverHighlightDisabled,
        line: 3607,
        platformEvidence: menuHoverWindowEvidence("menu-hover-submenu-disabled"),
      },
    ],
  },
  [menuDetachedHoverCloseFile]: {
    "menu-detached-hover-close.native.test.tsx": menuDetachedHoverCloseCases,
  },
  [submenuVoiceOverPath]: {
    "menu-submenu-voiceover.native.test.tsx": Object.keys(submenuVoiceOverCases).map(
      (title) => `${submenuVoiceOverSuite} › ${title}`,
    ),
  },
  [submenuTriggerPath]: {
    [submenuNativeFixture]: Object.keys(submenuTriggerRemainingCases).map(
      (title) => `${submenuTriggerSuite} › ${title}`,
    ),
  },
  [submenuScreenReaderPath]: {
    [submenuNativeFixture]: submenuFixtureTitles.filter(
      (title) => !menuSubmenuAccessibilityCases.includes(title),
    ),
  },
  [menuPopupEntryFile]: { "menu-popup-entry.native.test.tsx": menuPopupEntryCases },
  ...Object.fromEntries(
    menuIndicatorEntries.map(({ file, suite, lines }) => [
      file,
      {
        "menu-indicator-exit.native.test.tsx": menuIndicatorExitCases.map((title, index) => ({
          line: lines[index],
          title: `${suite} › ${title}`,
        })),
      },
    ]),
  ),
  "combobox/chips/ComboboxChips.test.tsx": {
    "combobox-pointer-boundaries.native.test.tsx": [
      { title: chipAreaFocusTitle, line: 42, platformEvidence: chipContainerEvidence("chips-42") },
      {
        title:
          "<Combobox.Chips /> › does not focus the input when pressing content in a nested React portal",
        line: 68,
        platformEvidence: chipContainerEvidence("chips-68"),
      },
      {
        title:
          "<Combobox.Chips /> › opens and focuses an input rendered inside the popup when the chips area is pressed",
        line: 276,
        platformEvidence: chipContainerEvidence("chips-276"),
      },
      ...Object.keys(comboboxPointerBoundaryCases["combobox/chips/ComboboxChips.test.tsx"]),
      ...comboboxChipsMouseCases.map(([, title]) => title),
    ],
  },
  "combobox/input/ComboboxInput.test.tsx": {
    "combobox-multiline.native.test.tsx": [multilineEditorAccessibilityTitle],
    "combobox-native-caret.native.test.tsx": Object.keys(comboboxNativeCaretCases),
    "combobox-editor-mounts.native.test.tsx": comboboxEmptyCompositionCases.map(
      ([, title]) => title,
    ),
    "combobox-pointer-boundaries.native.test.tsx": Object.keys(
      comboboxPointerBoundaryCases["combobox/input/ComboboxInput.test.tsx"],
    ),
    "combobox-editor-boundaries.native.test.tsx": [
      ...Object.keys(comboboxEditorBoundaryCases["combobox/input/ComboboxInput.test.tsx"]),
      ...comboboxInputTabCases,
    ],
  },
  "combobox/chip-remove/ComboboxChipRemove.test.tsx": {
    "combobox-chip-activation.native.test.tsx": [
      {
        line: 337,
        title: inactiveNonNativeChipTitle,
        platformEvidence: {
          ...chipRemoveWindowEvidence("custom-button-disabled"),
          scenes: ["custom-button-disabled", "custom-button-readonly"],
        },
      },
      {
        line: 124,
        title: readOnlyRemovalFocusTitle,
        platformEvidence: chipRemoveWindowEvidence("124-enter"),
      },
      {
        line: 307,
        title: comboboxChipRemovePropagationTitle,
        platformEvidence: chipRemoveWindowEvidence("propagation-allow"),
      },
    ],
  },
  "combobox/positioner/ComboboxPositioner.test.tsx": {
    "combobox-trigger-anchor.native.test.tsx": comboboxAnchorCases,
  },
  "combobox/trigger/ComboboxTrigger.test.tsx": {
    "combobox-pointer-boundaries.native.test.tsx": [
      {
        line: 202,
        title:
          "<Combobox.Trigger /> › does not select when closed typeahead matches a sparse label without a value",
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "combobox-closed-trigger-window.native.test.tsx",
          receipt: "android-focus-scope/combobox-closed-trigger.md",
          scene: "202-sparse",
        },
      },
    ],
    "combobox-trigger-anchor.native.test.tsx": Object.keys(
      comboboxTriggerAnchorCases["combobox/trigger/ComboboxTrigger.test.tsx"],
    ),
    "combobox-trigger-editor.native.test.tsx": [comboboxTriggerMultilineTitle],
    "combobox-trigger-drag.native.test.tsx": [
      ...Object.keys(comboboxTriggerDragCases),
      ...comboboxHeldRelease.dragCases.map(({ line, title }) => ({
        line,
        title,
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "combobox-held-release-window.native.test.tsx",
          receipt: "android-focus-scope/combobox-held-release.md",
          scene: `combobox-trigger-${line}`,
        },
      })),
    ],
    "combobox-trigger-outside-release.native.test.tsx": comboboxHeldRelease.boundaryCases.map(
      ({ line, id, title }) => ({
        line,
        title,
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "combobox-held-release-window.native.test.tsx",
          receipt: "android-focus-scope/combobox-held-release.md",
          scene: `combobox-trigger-boundary-${id}`,
        },
      }),
    ),
  },
  "combobox/popup/ComboboxPopup.test.tsx": {
    "combobox-popup-lifecycle.native.test.tsx": [
      ...comboboxPopupInstantCases,
      ...[122, 166].map((line) => ({
        line,
        title: comboboxPopupInstantWindowCases[line],
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: comboboxPopupInstantWindow,
          receipt: "android-focus-scope/combobox-popup-instant.md",
          scene: String(line),
        },
      })),
    ],
  },
  [selectPopupInstantPath]: {
    "select-popup-lifecycle.native.test.tsx": selectPopupInstantCases.map(({ title }) => title),
  },
  "combobox/chip/ComboboxChip.test.tsx": {
    "combobox-editor-mounts.native.test.tsx": Object.keys(
      comboboxEditorMountCases["combobox/chip/ComboboxChip.test.tsx"],
    ),
    "combobox-chip-activation.native.test.tsx": [
      conditionalChipEditorTitle,
      valueDerivedChipFocusTitle,
    ],
    "combobox-chip-focus.native.test.tsx": [
      "<Combobox.Chip /> › interaction behavior › closes the popup when a chip receives focus",
    ],
  },
  "menu/filter-root/MenuFilterRoot.scoping.test.tsx": {
    "menu-filter.native.test.tsx": [
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filters items by text and shows the empty state",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › navigates the list from the input with aria-activedescendant",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › does not extend to a plain submenu inside the filterable menu",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › prop: onItemHighlighted › reports the auto-highlighted item as a programmatic change",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › announces a dialog from a detached trigger attached to a filterable root",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › prop: onItemHighlighted › reports keyboard highlights while the input keeps focus",
    ],
  },
  "menu/filter-root/MenuFilterRoot.test.tsx": {
    [menuExitFixture]: [filterDuringExit],
    "menu-filter.native.test.tsx": [
      '<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › preserves a pointer highlight when autoHighlight is "always"',
      '<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › prop: autoHighlight › keeps the highlight when an item\'s text changes with autoHighlight="always"',
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › prop: autoHighlight › clears a pointer highlight on pointer leave by default",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › highlights the first item while keeping input focus when opened with the keyboard",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › consumer props › lets a consumer key handler on the input opt out of list navigation and activation",
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › leaving the menu › closes on Escape even with a query typed",
      {
        line: 5816,
        title:
          "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › leaving the menu › keeps input focus when a Shift+Tab close is canceled",
        platformEvidence: menuFilterTail.returnEvidence(5816),
      },
    ],
    "collection-menu.native.test.tsx": [
      "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › opens a virtually focused submenu with the keyboard",
    ],
  },
  "menu/trigger/MenuTrigger.test.tsx": {
    "menu-hover-release.native.test.tsx": [hoverTriggerBounds],
    "collection-menu.native.test.tsx": [
      "<Menu.Trigger /> › style hooks › keeps the data-popup-open attribute and handle.isOpen when a controlled close is vetoed",
    ],
  },
  [menuPositionerFile]: {
    "menu-positioner-node-events.native.test.tsx": menuPositionerNodeCases.map(
      (title) => `<Menu.Positioner /> › ${title}`,
    ),
    "menu-positioner-geometry.native.test.tsx": [
      ...menuPositionerPlacementCases.map((title) => `<Menu.Positioner /> › ${title}`),
      "<Menu.Positioner /> › prop: anchor › should be placed near the specified element when a ref is passed",
      "<Menu.Positioner /> › prop: anchor › should be placed near the specified element when an element is passed",
      "<Menu.Positioner /> › prop: anchor › should be placed near the specified element when a function returning an element is passed",
      "<Menu.Positioner /> › prop: anchor › should be placed at the specified position",
      "<Menu.Positioner /> › prop: anchor › should react to the anchor changing from a ref to undefined and back",
    ],
  },
  "context-menu/trigger/ContextMenuTrigger.test.tsx": {
    "context-menu-gestures.native.test.tsx": [
      "<ContextMenu.Trigger /> › does not cancel opening menu on mouseup after mousedown outside before 500ms",
      "<ContextMenu.Trigger /> › cancels opening menu on mouseup after mousedown outside after 500ms",
      "<ContextMenu.Trigger /> › aborts the pending document mouseup listener when the trigger unmounts",
      "<ContextMenu.Trigger /> › keeps the menu open when the context-menu gesture ends inside its positioner",
      "<ContextMenu.Trigger /> › keeps the root menu open when the context-menu gesture ends in a portaled submenu",
    ],
    "collection-menu.native.test.tsx": [
      "<ContextMenu.Trigger /> › long press › should open menu on long press on touchscreen devices",
      "<ContextMenu.Trigger /> › long press › does not open on long press when disabled",
      "<ContextMenu.Trigger /> › long press › should cancel long press when touch moves beyond threshold",
      "<ContextMenu.Trigger /> › long press › keeps a pending long press when touch movement stays within the threshold",
      "<ContextMenu.Trigger /> › long press › cancels a pending long press when the touch ends",
      "<ContextMenu.Trigger /> › long press › cancels a pending long press when the gesture becomes multi-touch",
      "<ContextMenu.Trigger /> › long press › delays outside-press dismissal after opening from a long press",
      "<ContextMenu.Trigger /> › should handle nested context menus correctly",
    ],
  },
  "context-menu/root/ContextMenuRoot.non-mac.test.tsx": {
    "context-menu-gestures.native.test.tsx": [
      "<ContextMenu.Root /> (non-Mac) › interactions › ignores context menu mouseup on non-Mac platforms",
    ],
  },
  [contextMenuRootFile]: {
    "context-menu-secondary-release.native.test.tsx": Object.keys(contextMenuSecondaryCases).map(
      (title) => `${contextMenuSecondarySuite} › ${title}`,
    ),
    "context-menu-gestures.native.test.tsx": [
      "<ContextMenu.Root /> › prop: collisionAvoidance › flips to the opposite side when side: flip is set and there is no space",
    ],
  },
  "combobox/items/createItems.test.tsx": {
    ...comboboxAutofill.dedicated("combobox/items/createItems.test.tsx"),
    "combobox-virtualized.native.test.tsx": [
      "Combobox.createItems › integration › resolves $label as a primitive selection",
    ],
    "collection-form.native.test.tsx": [
      "Combobox.createItems › integration › serializes derived values in multiple mode",
      "Combobox.createItems › integration › serializes a derived value in single mode",
      "Combobox.createItems › integration › serializes the derived value with itemToStringValue",
    ],
  },
  "combobox/root/ComboboxRoot.test.tsx": {
    ...comboboxAutofill.dedicated("combobox/root/ComboboxRoot.test.tsx"),
    "combobox-dialog-async-focus.native.test.tsx": [
      "<Combobox.Root /> › dialog pattern › does not let pending dialog initial focus steal focus from an async-enabled combobox",
    ],
    "combobox-dialog-single.native.test.tsx": comboboxDialogPattern.declarations
      .filter(({ mode }) => mode === "single")
      .map(({ title }) => title),
    "combobox-dismiss-topology.native.test.tsx": Object.keys(
      comboboxRootResidualCases["combobox-dismiss-topology.native.test.tsx"],
    ),
    "combobox-reopen-composite.native.test.tsx": [
      ...Object.keys(comboboxRootResidualCases["combobox-reopen-composite.native.test.tsx"]),
      {
        title:
          "<Combobox.Root /> › within Composite › should navigate between combobox and composite items",
        line: 14526,
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "toolbar-focus-window.native.test.tsx",
          receipt: "android-focus-scope/composite-editor-origin.md",
          scene: "combobox-14526",
        },
      },
    ],
    "combobox-native-text-origin.native.test.tsx": [
      {
        title: comboboxPasteInputTitle,
        nativeTitle:
          "distinguishes a committed native text notification from a controlled editor update",
      },
    ],
    "combobox-programmatic-host-input.native.test.tsx": [comboboxProgrammaticInputTitle],
    "combobox-modal-keyboard.native.test.tsx": [comboboxModalFocusTitle],
    "combobox-external-editor-a11y.native.test.tsx": [comboboxExternalEditorVisibilityTitle],
    "combobox-native-labels.native.test.tsx": Object.keys(
      comboboxNativeLabelCases["combobox/root/ComboboxRoot.test.tsx"],
    ),
    "combobox-field-boundaries.native.test.tsx": [
      ...Object.keys(comboboxFieldBoundaryCases),
      ...textPopupFieldObservations.cases
        .filter(
          ({ rendererFixture }) => rendererFixture === "combobox-field-boundaries.native.test.tsx",
        )
        .map(({ title }) => title),
    ],
    "combobox-selection-ownership.native.test.tsx": Object.keys(comboboxSelectionOwnershipCases),
    "combobox-editor-mounts.native.test.tsx": [
      {
        title:
          "<Combobox.Root /> › IME composition › does not move the highlight with arrow keys that pick an IME candidate",
        line: 353,
        platformEvidence: compositionKeyEvidence(353),
      },
      {
        title:
          "<Combobox.Root /> › prop: autoHighlight › highlights the first matching item after IME composition",
        line: 9734,
        platformEvidence: compositionKeyEvidence(9734),
      },
    ],
    "combobox-dialog-retention.native.test.tsx": comboboxDialogRetentionTitles,
    "combobox-root-retained-state.native.test.tsx": [
      ...Object.keys(comboboxRootRetainedStateCases["combobox/root/ComboboxRoot.test.tsx"]),
      ...comboboxRetainedWindowCases.map(({ title, line }) => ({
        title,
        line,
        platformEvidence: comboboxRestorationIndexEvidence(
          line,
          "android-focus-scope/combobox-restoration-index.md",
        ),
      })),
    ],
    "combobox-pointer-boundaries.native.test.tsx": Object.keys(
      comboboxPointerBoundaryCases["combobox/root/ComboboxRoot.test.tsx"],
    ),
    "combobox-multiple-restoration.native.test.tsx": Object.entries(
      comboboxMultipleRestorationCases["combobox/root/ComboboxRoot.test.tsx"],
    ).map(([title, line]) => ({
      title,
      line,
      platformEvidence: comboboxRestorationIndexEvidence(line),
    })),
    "combobox-editor-boundaries.native.test.tsx": [
      ...Object.keys(comboboxEditorBoundaryCases["combobox/root/ComboboxRoot.test.tsx"]),
      ...comboboxEscapeCases,
    ],
    "combobox-interrupted-selection.native.test.tsx": comboboxInterruptedSelectionCases,
    "combobox-trigger-anchor.native.test.tsx": Object.keys(
      comboboxTriggerAnchorCases["combobox/root/ComboboxRoot.test.tsx"],
    ),
    "combobox-root-registration.native.test.tsx": [
      ...comboboxRootRegistrationCases,
      deferredComboboxCloseTitle,
      {
        title: controlledQueryRestoreTitle,
        line: 2055,
        platformEvidence: comboboxRestorationIndexEvidence(
          2055,
          "android-focus-scope/combobox-restoration-index.md",
        ),
      },
    ],
    "combobox-retained-filter.native.test.tsx": comboboxRetainedFilterCases,
    "combobox-touch-scroll-lock.native.test.tsx": touchScrollLockTitles.Combobox,
    "combobox-filtered-exit.native.test.tsx": [
      {
        line: comboboxFilteredExitResidual.line,
        title: comboboxFilteredExitTitle,
        parameterTitles: () => [comboboxFilteredExitTitle],
      },
    ],
    "combobox-virtualized.native.test.tsx": [
      "<Combobox.Root /> › selection behavior › single › restores the selected item through an externally virtualized list",
      "<Combobox.Root /> › reopening during the close animation › keeps filtering when typing reopens the popup (input outside popup)",
      "<Combobox.Root /> › reopening during the close animation › does not re-emit a clear when closing again without typing (multiple, input outside popup)",
      "<Combobox.Root /> › reopening during the close animation › keeps the typed filter when items change afterwards (input outside popup)",
      "<Combobox.Root /> › reopening during the close animation › keeps a keystroke typed into an empty input when items refresh synchronously",
      "<Combobox.Root /> › reopening during the close animation › releases the frozen query when controlled open reopens the popup",
    ],
    "collection-viewport.native.test.tsx": [
      inlineFocusExitTitle,
      ...comboboxInlineRegistrationCases,
      "<Combobox.Root /> › selection behavior › single › highlights and scrolls the selected item into view on first open (no items prop)",
      {
        title:
          "<Combobox.Root /> › selection behavior › single › highlights and scrolls the selected item into view on mount when inline (items prop)",
        line: 1842,
        platformEvidence: inlineSelectionEvidence("late-initial"),
      },
      "<Combobox.Root /> › selection behavior › single › restores the highlight and scroll to the selected item when the query is cleared",
      "<Combobox.Root /> › selection behavior › single › restores the selected direct item after its registration index changes",
      "<Combobox.Root /> › selection behavior › single › scrolls to programmatic highlights after the filtered list changes",
      "<Combobox.Root /> › selection behavior › multiple › anchors the highlight to the first selected item in rendered order regardless of value order",
      "<Combobox.Root /> › selection behavior › multiple › scrolls the first selected item into view when clearing (input inside popup)",
      "<Combobox.Root /> › scroll reset on input value change › resets the list scroll position to the top when the query changes",
      "<Combobox.Root /> › scroll reset on input value change › keeps the auto-highlighted first item in view after the query changes",
      "<Combobox.Root /> › scroll reset on input value change › resets the scroll container when filtering reorders retained items",
      "<Combobox.Root /> › scroll reset on input value change › resets manually filtered children without deferring the reset until hover",
      "<Combobox.Root /> › scroll reset on input value change › resets the scroll position of a scrollable wrapper around the list",
      "<Combobox.Root /> › scroll reset on input value change › skips clipping ancestors when finding the scroll container",
      "<Combobox.Root /> › scroll reset on input value change › resets only the nearest scrollable wrapper when composed in a scrollable dialog",
      "<Combobox.Root /> › scroll reset on input value change › does not reset a surrounding dialog",
    ],
    "collection-form.native.test.tsx": [
      ...collectionFormCases
        .filter(({ file }) => file === "src/combobox/root/ComboboxRoot.test.tsx")
        .map(({ title }) => title),
      "<Combobox.Root /> › prop: itemToStringValue › uses itemToStringValue for form submission",
      "<Combobox.Root /> › prop: itemToStringValue › uses itemToStringValue for multiple selection form submission",
      "<Combobox.Root /> › Form › submits stringified value to onFormSubmit when itemToStringValue is provided",
      "<Combobox.Root /> › Form › submits to an external form when `form` is provided",
      "<Combobox.Root /> › Form › submits multiple values to an external form when `form` is provided",
      "<Combobox.Root /> › Form › triggers native HTML validation on submit",
      "<Combobox.Root /> › Form › serialization for object values › serializes {value,label} objects using their value field",
      "<Combobox.Root /> › Form › serialization for object values › serializes multiple {value,label} objects into multiple hidden inputs",
      "<Combobox.Root /> › Form › serialization for object values › falls back to itemToStringValue when object lacks value",
      "<Combobox.Root /> › Form › submits on Enter when no item is highlighted (does not prevent)",
      "<Combobox.Root /> › Form › prevents submit on Enter when an item is highlighted",
      "<Combobox.Root /> › selection behavior › multiple › does not submit multiple values when disabled",
    ],
  },
  "combobox/item/ComboboxItem.test.tsx": {
    "combobox-item-mouse-focus.native.test.tsx": [comboboxItemMouseFocus],
    "combobox-item-links.native.test.tsx": [
      "<Combobox.Item /> › link handling › clicking a link inside an item does not select or close (anchor with href)",
      "<Combobox.Item /> › link handling › clicking an anchor without href behaves like normal item (selects and closes)",
    ],
    "combobox-virtualized.native.test.tsx": [
      "<Combobox.Item /> › keeps the input focused after selecting an item with touch",
      "<Combobox.Item /> › virtualized without explicit index › registers a rendered window at its filtered indexes",
      "<Combobox.Item /> › prop: index › updates the highlight on hover in a non-virtualized list",
    ],
  },
  [selectAutofill.file]: {
    ...selectAutofill.dedicated,
    "collection-form.native.test.tsx": [
      ...collectionFormCases
        .filter(({ file }) => file === "src/select/root/SelectRoot.test.tsx")
        .map(({ title }) => title),
      "<Select.Root /> › prop: itemToStringValue › uses itemToStringValue for form submission",
      "<Select.Root /> › prop: itemToStringValue › uses itemToStringValue for multiple selection form submission",
      "<Select.Root /> › Form › submits stringified value to onFormSubmit when itemToStringValue is provided",
      "<Select.Root /> › Form › submits to an external form when `form` is provided",
      "<Select.Root /> › Form › submits multiple values to an external form when `form` is provided",
      "<Select.Root /> › Form › triggers native HTML validation on submit",
      "<Select.Root /> › prop: multiple › should serialize multiple values correctly for form submission",
      "<Select.Root /> › prop: multiple › does not submit multiple values when disabled",
    ],
  },
  "select/item/SelectItem.test.tsx": {
    "select.native.test.tsx": ["<Select.Item /> › should not select disabled item"],
  },
  "select/value/SelectValue.test.tsx": {
    "collection-form.native.test.tsx": [
      "<Select.Value /> › prop: itemToStringLabel › falls back to label/value properties when functions are not provided",
    ],
  },
  "autocomplete/root/AutocompleteRoot.test.tsx": {
    ...comboboxAutofill.dedicated("autocomplete/root/AutocompleteRoot.test.tsx"),
    "autocomplete-form-ownership.native.test.tsx": [
      "<Autocomplete.Root /> › prop: submitOnItemClick › submits the form of the input when only the input is inside the form",
      "<Autocomplete.Root /> › prop: submitOnItemClick › submits its own form when an unscoped control in another form owns the validation ref",
      "<Autocomplete.Root /> › prop: submitOnItemClick › focusing the listbox should keep the input focused and maintain functionality",
      "<Autocomplete.Root /> › Form › pressing Enter in the List when it has focus submits the owning form",
      "<Autocomplete.Root /> › Field › prop: validationMode=onSubmit",
    ],
    "autocomplete-server-form.native.test.tsx": autocompleteServerForm.map(({ title }) => title),
    "autocomplete-interactions.native.test.tsx": [
      "<Autocomplete.Root /> › keyboard interactions › closes popup on Tab after selecting with Enter and typing again",
      "<Autocomplete.Root /> › opens the list with the arrow keys but does not commit on item press when readOnly",
      "<Autocomplete.Root /> › should pass autoComplete to the visible input",
      "<Autocomplete.Root /> › prop: onItemHighlighted › passes native mouse and pointer events for pointer highlights",
      "<Autocomplete.Root /> › prop: autoHighlight › does not highlight on open via click or when pressing arrow keys initially",
      '<Autocomplete.Root /> › prop: autoHighlight › keeps the latest pointer highlight on outside blur when behavior is "always"',
      "<Autocomplete.Root /> › prop: autoHighlight › asynchronous items › handles asynchronous results after an inline input blurs with autoHighlight=%s",
    ],
    "autocomplete-viewport.native.test.tsx": [
      "<Autocomplete.Root /> › scroll reset on input value change › resets the list scroll position to the top when typing",
      '<Autocomplete.Root /> › scroll reset on input value change › mode="both": inline navigation does not reset the scroll to the top',
    ],
    "collection-form.native.test.tsx": [
      "<Autocomplete.Root /> › Form › submits the typed input value when wrapped in Field.Root",
      "<Autocomplete.Root /> › Form › submits the typed input value when name is provided on Autocomplete.Root",
      "<Autocomplete.Root /> › Form › submits the popup input value through native FormData when rendering a field-aware input",
      "<Autocomplete.Root /> › Form › submits the inline input value through native FormData",
      "<Autocomplete.Root /> › Form › submits a default popup input value through native FormData before the popup opens",
      "<Autocomplete.Root /> › Form › submits to an external form when `form` is provided",
      "<Autocomplete.Root /> › Form › triggers native validation when required and empty",
      "<Autocomplete.Root /> › Form › submits the input value directly (not selection value)",
      "<Autocomplete.Root /> › Form › Enter submits when no item is highlighted",
      "<Autocomplete.Root /> › Form › pressing Enter in the Input submits the owning form when no item is highlighted",
      "<Autocomplete.Root /> › prop: submitOnItemClick › when true, clicking with pointer submits an associated external form when `form` is provided",

      "<Autocomplete.Root /> › prop: submitOnItemClick › prevents submit on Enter when an item is highlighted by default (false)",
      "<Autocomplete.Root /> › prop: submitOnItemClick › when true, clicking with pointer submits the owning form",
      "<Autocomplete.Root /> › prop: submitOnItemClick › when true, pressing Enter in the Input submits the owning form when an item is highlighted",
    ],
    "autocomplete.native.test.tsx": [
      "<Autocomplete.Root /> › exposes the orientation attribute rendered by Separator",
      '<Autocomplete.Root /> › prop: value › delivers a burst of controlled input without exceeding the update depth (mode="$mode")',
    ],
  },
};

for (const [path, fixtures] of [
  ...Object.entries(selectFollowup.dedicatedCases),
  ...Object.entries(selectAlignedResizing.dedicatedCases),
  ...Object.entries(menuFilterTail.dedicatedCases),
]) {
  dedicatedCases[path] = { ...dedicatedCases[path], ...fixtures };
}

for (const [file, cases] of Object.entries(menuNativeParts)) {
  dedicatedCases[file] = {
    ...dedicatedCases[file],
    [menuNativePartFile]: cases.map(({ title, nativeTitle }) => ({ title, nativeTitle })),
  };
}

for (const rows of menuTabOriginals) {
  const [{ file, title, status, rendererFixture = menuTabFixture }] = rows;
  if (status !== "dedicated-partial") continue;
  const fixtures = dedicatedCases[file.slice(4)];
  (fixtures[rendererFixture] ??= []).push({
    title,
    parameterTitles: () =>
      rows.map(({ parameter }) => title.replace(/\$name|%s/g, String(parameter))),
  });
}

for (const { file, title, variants } of menuHeldPointerCases) {
  const fixtures = (dedicatedCases[file] ??= {});
  (fixtures[menuHeldPointerFixture] ??= []).push({
    title,
    parameterTitles: () => variants ?? [title],
  });
}

const {
  submenuTabCases,
  submenuTabTitle,
  ordinaryReleaseCases,
} = require("#menu-focus-window-cases");
const nativeContracts = {
  ...(process.env.RNBASE_COMBOBOX_GRID_EXCHANGE && {
    "combobox-grid-window.native.test.tsx": Object.fromEntries(
      Object.entries(require("#combobox-editor-window-cases").gridWindowTitles)
        .filter(([id]) => new RegExp(process.env.RNBASE_COMBOBOX_GRID_FILTER ?? ".").test(id))
        .map(([id, title]) => [`${id} ${title}`, 1]),
    ),
  }),
  ...(process.env.RNBASE_ORDINARY_MENU_RELEASE_EXCHANGE && {
    "ordinary-menu-release-window.native.test.tsx": Object.fromEntries(
      ordinaryReleaseCases.map(({ title }) => [title, 1]),
    ),
  }),
  ...(process.env.RNBASE_POPUP_EDITOR_COMPOSITION_EXCHANGE && {
    "popup-editor-composition-window.native.test.tsx": Object.fromEntries(
      require("#combobox-editor-window-cases").popupEditorVariants.map(({ name }) => [
        `Android popup editor ${name}`,
        1,
      ]),
    ),
  }),
  ...(process.env.RNBASE_MENU_SUBMENU_TAB_EXCHANGE && {
    "menu-submenu-tab-window.native.test.tsx": Object.fromEntries(
      submenuTabCases.map(({ id }) => [`${id} ${submenuTabTitle}`, 1]),
    ),
  }),
  ...(process.env.RNBASE_SELECTION_FILTER_EXCHANGE && {
    "selection-filter-window.native.test.tsx": Object.fromEntries(
      require("#combobox-editor-window-cases").selectionFilterCases.map((id) => [
        `Android selection semantics ${id}`,
        1,
      ]),
    ),
  }),
  ...(process.env.RNBASE_POPUP_SCROLL_EXCHANGE && {
    "popup-list-scroll-window.native.test.tsx": Object.fromEntries(
      [
        ...require("#combobox-editor-window-cases").inlineSelectionScenes.map(([name, line]) => ({
          id: `combobox-${name}`,
          line,
        })),
        ...["combobox", "menu", "select"].flatMap((family) =>
          require("#popup-list-tab-cases").cases.map(({ name, line }) => ({
            id: `${family}-${name}`,
            line,
          })),
        ),
      ]
        .filter(({ id }) => new RegExp(process.env.RNBASE_POPUP_SCROLL_FILTER ?? ".").test(id))
        .map(({ id, line }) => [`Android popup list — ${id} (upstream ${line})`, 1]),
    ),
  }),
  ...(process.env.RNBASE_TEXT_POPUP_FIELD_EXCHANGE && {
    "text-popup-field-window.native.test.tsx": Object.fromEntries(
      require("#text-popup-field-window-cases")
        .filter(([id]) => new RegExp(process.env.RNBASE_TEXT_POPUP_FIELD_FILTER ?? ".").test(id))
        .map(([id, title]) => [`${id} ${title}`, 1]),
    ),
  }),
  ...(process.env.RNBASE_COMBOBOX_CHIP_REMOVE_EXCHANGE && {
    "combobox-chip-remove-window.native.test.tsx": Object.fromEntries(
      require("#combobox-chip-remove-cases").map(({ name }) => [name, 1]),
    ),
  }),
  ...(process.env.RNBASE_COMBOBOX_ANCHOR_EXCHANGE && {
    [comboboxAnchorWindow]: Object.fromEntries(
      ["139", "172", "139-reversed", "172-reversed"]
        .filter((id) => new RegExp(process.env.RNBASE_COMBOBOX_ANCHOR_FILTER ?? ".").test(id))
        .map((id) => [`${id} selects the mounted anchor width`, 1]),
    ),
  }),
  ...(process.env.RNBASE_COMBOBOX_RESTORATION_EXCHANGE && {
    "combobox-restoration-index-window.native.test.tsx": Object.fromEntries(
      require("#combobox-editor-window-cases").restorationLines.map((line) => [
        `ComboboxRoot ${line} observes the live indexes and stock Android input`,
        1,
      ]),
    ),
  }),
  ...(process.env.RNBASE_EMPTY_COMPOSITION_EXCHANGE && {
    "combobox-empty-composition-window.native.test.tsx": Object.fromEntries(
      require("#combobox-editor-window-cases").compositionCases.map(([id, title]) => [
        `${id} ${title}`,
        1,
      ]),
    ),
  }),
  ...(process.env.RNBASE_COMBOBOX_POPUP_INSTANT_EXCHANGE && {
    [comboboxPopupInstantWindow]: Object.fromEntries(
      ["linked", "generic"].flatMap((profile) =>
        Object.entries(comboboxPopupInstantWindowCases)
          .filter(([id]) =>
            new RegExp(process.env.RNBASE_COMBOBOX_POPUP_INSTANT_FILTER ?? ".").test(
              `${profile}-${id}`,
            ),
          )
          .map(([, title]) => [`${profile} › ${title}`, 1]),
      ),
    ),
  }),
  ...(process.env.RNBASE_COMBOBOX_CLOSED_TRIGGER_EXCHANGE && {
    "combobox-closed-trigger-window.native.test.tsx": Object.fromEntries(
      [
        "202-sparse",
        "202-registered",
        "1058-false",
        "1058-true",
        "early-escape",
        "early-mouse-escape",
        "early-veto",
        "1100",
        "reorder-three-matches",
        "read-only",
        "outside",
      ]
        .filter((id) =>
          new RegExp(process.env.RNBASE_COMBOBOX_CLOSED_TRIGGER_FILTER ?? ".").test(id),
        )
        .map((id) => [id, 1]),
    ),
  }),
  ...(process.env.RNBASE_COMBOBOX_CHIP_FOCUS_EXCHANGE && {
    [chipFocusWindow]: Object.fromEntries(
      [
        [
          "disabled-reenable",
          "restores traversal when a ref-focused disabled chip becomes enabled",
        ],
        ["disabled-child", "preserves child hit testing inside a ref-focused disabled chip"],
        [
          "disabled-child-box-only",
          "preserves box-only hit exclusion on a ref-focused disabled chip",
        ],
        [
          "disabled-ref-release",
          "keeps a ref-focused disabled chip out of mouse and Tab navigation",
        ],
        ["36", "should prevent keyboard navigation when disabled"],
        ["61", "should prevent deletion when disabled"],
        ["92", "should prevent mouse interactions when disabled"],
        ["110", "should prevent focus when disabled"],
        ["140", "should prevent deletion when readOnly"],
        ["171", "should prevent navigation when readOnly and also prevent deletion"],
        ["198", "moves focus to the input when a chip is pressed while readOnly"],
        ["243", "closes the popup when a chip receives focus"],
        ["arrow", "ArrowLeft moves from the open editor to the last chip and closes the popup"],
        ["cancel", "a canceled focus-out leaves the popup open and the chip focused"],
        ["custom", "a TextInput-rendered chip keeps its native public focus method"],
        ["215", "does not dismiss the popup when clicking a chip (outsidePress is blocked)"],
        ["276", "should handle keyboard navigation when enabled"],
        ["318", "returns focus to the input for activation, vertical navigation, and text entry"],
        ...["ArrowDown", "ArrowUp"].map((key) => [
          `365-${key}`,
          `focuses a conditional input when reopening from a chip with ${key}`,
        ]),
        ["405", "leaves focus on a chip for modified printable keys"],
        ["veto-chip-editor", "allows the chip to veto editor focus transfer"],
        ["450", "focuses the next chip after removing a chip rendered from the value"],
        ["tab", "Tab reaches the ordinary outside control without stopping on a chip"],
        ["chips-306", "clears the highlighted chip when the popup opens"],
        ...comboboxInputTabCases.map(({ line, title }) => [
          `input-${line}`,
          title.split(" › ").at(-1),
        ]),
        ["backspace-text", "deletes query text before removing a chip with Backspace"],
        ["backspace-veto", "allows the editor to veto Backspace chip removal"],
        ["backspace-modifier", "keeps modified Backspace with the editor"],
        ["backspace-readonly", "retains the last chip on Backspace in a read-only editor"],
        ["input-611", "clears the chip highlight when focus returns to the input"],
        [
          "input-1114",
          "focuses the last chip with ArrowLeft after tabbing from a chip back to the input",
        ],
        ["chip-476", "mirrors chip keyboard navigation in RTL mode"],
        ["caret", "keeps native caret movement and transfers only at the collapsed boundary"],
        ["modifier", "leaves Shift and Control arrows with the editor"],
        ["veto-editor", "honors the editor caller veto on the boundary key"],
        ["read-only", "keeps a read-only editor focused on a horizontal arrow"],
        ["marked", "keeps a marked-text arrow with the editor"],
        ["standalone", "does not capture the arrow without a Chips editor context"],
        ["custom-editor", "preserves generic arrow handling for a custom editor render"],
        ["legacy-editor", "preserves the arrow routes when the editor capability is absent"],
        [
          "legacy-default",
          "keeps the stock chip nonfocusable without the native chip registration capability",
        ],
      ]
        .filter(([id]) => new RegExp(process.env.RNBASE_COMBOBOX_CHIP_FOCUS_FILTER ?? ".").test(id))
        .filter(([id]) =>
          process.env.RNBASE_COMBOBOX_CHIP_FOCUS_LEGACY_EDITOR_SCOPE === "1"
            ? id === "legacy-editor"
            : process.env.RNBASE_COMBOBOX_CHIP_FOCUS_LEGACY_BRIDGE === "1"
              ? ["legacy-default", "custom", "215", "tab"].includes(id)
              : id !== "legacy-default" && id !== "legacy-editor",
        )
        .map(([, title]) => [title, 1]),
    ),
  }),
  ...(process.env.RNBASE_COMBOBOX_READ_ONLY_EXCHANGE && {
    "combobox-read-only-window.native.test.tsx": Object.fromEntries(
      (process.env.RNBASE_COMBOBOX_READ_ONLY_LEGACY === "1"
        ? [
            ["enabled", "edits and commits a keyboard selection in the stock enabled editor"],
            ["legacy", "preserves the stock non-editable editor without the read-only capability"],
          ]
        : [
            ["5547", "should browse the items with the arrow keys when readOnly"],
            ["5692", "should report arrow-key highlights as keyboard-driven when readOnly"],
            ["5725", "should not commit a value with Enter on a highlighted item when readOnly"],
            ["5653", "blocks Form submit from a highlighted read-only editor"],
            ["enabled", "edits and commits a keyboard selection in the stock enabled editor"],
            ["unlock", "restores stock editing on the same focused host after removing readOnly"],
          ]
      )
        .filter(([id]) => new RegExp(process.env.RNBASE_COMBOBOX_READ_ONLY_FILTER ?? ".").test(id))
        .map(([, title]) => [title, 1]),
    ),
  }),
  ...(process.env.RNBASE_AUTOCOMPLETE_HIGHLIGHT_EXCHANGE && {
    "autocomplete-highlight-window.native.test.tsx": Object.fromEntries(
      [
        ["596", "opens the read-only list from the clicked editor and rejects a stock item press"],
        ["596-editable", "commits a stock item press from the editable list"],
        ["792", "preserves mounted hover and leave event identity in pointer highlights"],
        ["1124", "keeps the latest hovered inline item through a stock outside focus transfer"],
        ["626", "keeps a keyboard highlight out of the read-only editor"],
        ["626-editable", "fills the editable editor using the same two ArrowDown presses"],
        ["910", "highlights only after the focused editor receives an arrow"],
        ["910-mouse", "highlights on the first arrow after a real editor click"],
        ["1244-true", "discards pending input-change highlighting after native blur"],
        ["1244-always", "highlights late results with always after native blur"],
        ["1218-focused", "applies pending input-change highlighting while focus stays"],
      ]
        .filter(([id]) =>
          new RegExp(process.env.RNBASE_AUTOCOMPLETE_HIGHLIGHT_FILTER ?? ".").test(id),
        )
        .map(([id, title]) => [id + " " + title, 1]),
    ),
  }),
  "autocomplete-form-ownership.native.test.tsx": {
    "<Autocomplete.Root /> › Form › submits the highlighted item when the List directly receives Enter": 1,
  },
  "menu-filter-ios-selection.native.test.tsx": {
    "keeps checked traits as the focused iOS editor moves selection between choice items": 1,
    "exposes the editor and results as separate iOS accessibility elements by default": 1,
  },
  "combobox-clear-motion.native.test.tsx": {
    "<Combobox.Clear /> › animations › detaches the ordinary clear button after its exit finishes": 1,
  },
  "menu-hover-release.native.test.tsx": {
    "<Menu.Trigger /> › closes once beyond the hover trigger tolerance with the same native mouse release": 1,
    "<Menu.Trigger /> › keeps the five-point mouse tolerance on an independently targeted host": 1,
    "<Menu.Trigger /> › consumes an owned popup release without canceling its hover opening": 1,
    "<Menu.Trigger /> › ignores a stale measurement after the same trigger reopens": 1,
    "<Menu.Trigger /> › honors a canceled outside release without repeating its close request": 1,
  },
  ...comboboxAutofill.nativeContracts,
  ...selectAutofill.nativeContracts,
  "menu-tab-boundary.native.test.tsx": {
    "<Menu.Root /> › updates Android key bindings when a mounted item's group changes display": 1,
    "retains the focused item when the Menu owner cancels the hardware Tab close": 1,
    "leaves the editor selected by the consumer during a hardware Tab dismissal focused": 1,
  },
  [menuScreenReaderMouseFixture]: {
    "native Menu pointer activation › keeps a pressureless primary mouse contact on the held opening route": 1,
    "native Menu pointer activation › keeps a pressured 1x1 mouse contact on the pointer route": 1,
    "native Menu pointer activation › preserves %s modality with no depressed button": 2,
    "native Menu pointer activation › honors a pointer handler veto before the native press arrives": 1,
    "native Menu pointer activation › clears a cancelled mouse contact before a separate pointerless responder press": 1,
  },
  "combobox-modal-keyboard.native.test.tsx": {
    "does not trap a nonmodal popup or a popup with an external editor": 1,
  },
  "combobox-touch-scroll-lock.native.test.tsx": {
    "leaves a wide nonmodal Combobox editor free to pan": 1,
  },
  "combobox-filtered-exit.native.test.tsx": {
    "<Combobox.Root /> › prop: multiple › retains a nonempty filtered list until a completed native exit is released": 1,
    "<Combobox.Root /> › prop: multiple › completes the native close without waiting for an unretained exit": 1,
  },
  "combobox-item-links.native.test.tsx": {
    "<Combobox.Item /> › link handling › keeps option activation for an anchor with only a document fragment": 1,
    "<Combobox.Item /> › link handling › activates the highlighted render callback anchor with the editor's Enter event": 1,
    "<Combobox.Item /> › link handling › delegates the option's %s to the same anchor default once": 2,
    "<Combobox.Item /> › link handling › honors %s on a controlled link's press and keeps the same option host": 2,
    "<Combobox.Item /> › link handling › ignores presses when disabled by the %s": 2,
    "<Combobox.Item /> › link handling › does not activate a link entered during a held trigger drag": 1,
  },
  [menuTabFixture]: {
    "<Menu.Root /> › keeps the trigger expanded when stock traversal focuses the popup without requesting a close": 1,
    "uses the accepted host rather than always sending focus to the preceding button": 1,
    "observes a committed nested Dialog close after otherwise identical focus setup": 1,
  },
  [menuHeldPointerFixture]: {
    "native Menu held primary pointer › ignores an early cross-host release and its click, then allows a new item press": 1,
    "native Menu held primary pointer › keeps an opening contact armed when another pointer is released": 1,
    "native Menu held primary pointer › disarms the opening contact after pointer cancellation": 1,
    "native Menu held primary pointer › does not cancel a stationary opening contact released on a backdrop region": 1,
    "native Menu held primary pointer › keeps the menu open on the opening trigger click and closes on a separate click": 1,
  },
  "autocomplete-server-form.native.test.tsx": {
    "selects the enclosing native server form and keeps a standalone editor out of it": 1,
  },
  "combobox-live-regions.native.test.tsx": {
    "suppresses an underlay status when a sibling modal opens on the same commit": 1,
    "keeps an earlier portal's nested status silent under a later modal": 1,
    "queues iOS announcements only from exposed PortalHost content": 1,
    "announces the current iOS status when a kept-mounted Combobox popup becomes visible": 1,
    "lets the Android host announce status changes from a stable live region": 1,
    "gives the Android empty host a description only while its text is shown": 1,
    "preserves the Android custom host and a caller's explicit region label": 1,
  },
  "combobox-trigger-outside-release.native.test.tsx": Object.fromEntries(
    [
      "keeps the five-point edge and consumes only the opening pointer",
      "consumes a release inside the popup without canceling the opening",
      "limits outside release cancellation to the popup editor configuration",
      "preserves a veto after a release on a separate host",
      "leaves an independently opened popup alone after the opening press was vetoed",
      "discards an outside measurement if its trigger unmounts",
    ].map((name) => [`<Combobox.Trigger /> › cancel-open › ${name}`, 1]),
  ),
  "combobox-trigger-drag.native.test.tsx": {
    "<Combobox.Trigger /> › drag selection › honors controlled open and value vetoes on a native drag": 1,
  },
  "combobox-field-boundaries.native.test.tsx": {
    "waits for native popup focus movement when blur omits the related target": 1,
    "keeps the popup open when its focus moves to the registered editor": 1,
    "keeps the Field untouched when the popup focus-out close is canceled": 1,
  },
  ...menuFilterTail.nativeContracts,
  // The generated upstream tests own these mappings. Keep the separate native responder replays.
  [submenuNativeFixture]: Object.fromEntries(
    submenuFixtureTitles
      .filter((title) => menuSubmenuAccessibilityCases.includes(title))
      .map((title) => [title, 1]),
  ),
  [menuNativePartFile]: {
    "opens a default native link once and respects a custom link's activation veto": 1,
  },
  "menubar-nested-pointer.native.test.tsx": Object.fromEntries(
    ["mouse", "touch", "keyboard"].map((modality) => [
      `honors closeOnClick on a Menubar submenu item activated by ${modality}`,
      1,
    ]),
  ),
  "menu-indicator-exit.native.test.tsx": {
    ...Object.fromEntries(
      menuIndicatorEntries.map(({ suite }) => [`${suite} › ${menuIndicatorInterruption}`, 1]),
    ),
    "leaves iOS popup rows individually accessible unless the caller groups the popup": 1,
  },
  "combobox-dialog-retention.native.test.tsx": {
    "directs native touch initial focus to the Dialog popup": 1,
  },
  "combobox-chip-activation.native.test.tsx": {
    "does not carry a canceled chip focus request into an external reopen": 1,
    "keeps focus on a canceled removal and follows committed removals to the editor": 1,
  },
  "select-held-mouse.native.test.tsx": {
    "<Select.Item /> › quick selection › honors an item click veto on the held native mouse release": 1,
    "<Select.Trigger /> › cancels a far release delivered directly to the trigger": 1,
  },
  "select-mouse-transport.native.test.tsx": Object.fromEntries(
    [
      "replays placeholder on quick release",
      "replays aligned value on quick release",
      "replays click callback on held drag",
      "replays non-instant close on held drag",
      "replays click veto on held drag",
      "replays disabled option on held drag",
      "replays accumulated movement across options",
      "replays small movement before the delay",
      "replays small movement after the delay",
      "replays selection without hover highlighting",
      "replays highlighting enabled on the same option crossing",
      "replays slow input dispatched in the same JS turn",
      "replays quick input dispatched late in JS",
      "preserves the measured trigger tolerance for slip",
      "preserves the measured trigger tolerance for outside",
      "applies the stock ScrollView command and stops on pointer leave (pending measurement: %s)",
    ].map((title) => [`Select Android mouse transport › ${title}`, title.includes("%s") ? 2 : 1]),
  ),
  ...selectFollowup.nativeContracts,
  ...selectAlignedResizing.nativeContracts,
  "select-alignment.native.test.tsx": {
    "<Select.Root /> › scroll locking › interaction type tracking (openMethod) › opens with a touch press after an unfinished mouse press": 1,
  },
  "select-focus-routing.native.test.tsx": {
    "<Select.Popup /> › keeps text and navigation keys with an embedded native editor": 1,
  },
  "select-viewport.native.test.tsx": {
    "<Select.Root /> › dynamic items › resets a retained non-modal viewport after replacing its selected option": 1,
  },
  "select-popup-lifecycle.native.test.tsx": {
    "commits one value request and one close request from an externally opened controlled Select": 1,
  },
  "context-menu-secondary-release.native.test.tsx": {
    "native ContextMenu secondary release › measures the virtual anchor for $input": 2,
    "native ContextMenu secondary release › keeps the opening contact armed when another pointer is released": 1,
    "native ContextMenu secondary release › disarms the opening contact after it ends $ending": 3,
    "native ContextMenu secondary release › lets the public pointer-up handler veto item activation": 1,
    "native ContextMenu secondary release › honors closeOnClick and does not activate twice on a repeated release": 1,
    "native ContextMenu secondary release › does not activate an ordinary Menu item on a secondary release": 1,
  },
  "context-menu-gestures.native.test.tsx": {
    "<ContextMenu.Trigger /> › preserves the opening deadline when the same press also emits contextmenu": 1,
    "<ContextMenu.Trigger /> › observes only the opening pointer and forgets canceled contacts": 1,
    "native ContextMenu focus › requests popup focus $focusCalls times after $gesture": 2,
  },
  "menu-filter.native.test.tsx": {
    "native Android Menu activation › reports the original default View click when an enabled item closes the menu": 1,
  },
  "combobox-dismissal.native.test.tsx": {
    "native Combobox dismissal › requests a trigger close before the retained exit completes (%s open)": 2,
    "native Combobox dismissal › keeps the touched popup open when the external clear control is pressed (%s value)": 4,
  },
  "select-filter-keyboard.native.test.tsx": {
    "native Select filter keyboard events › routes one Enter through the public input handler and selects with the original native event": 1,
    "native Select filter keyboard events › normalizes readonly navigation keys and respects the public Escape cancellation": 1,
    "native Select filter keyboard events › links the popup and list when opened by a custom native trigger": 1,
    "native Select filter keyboard events › routes a fully frozen native keyDown event": 1,
    "native Select filter keyboard events › routes a fully frozen native keyPress event": 1,
    "native Select filter keyboard events › routes a fully frozen native submitEditing event": 1,
  },
  "combobox-virtualized.native.test.tsx": {
    "native external Combobox window › requests an unmounted filtered index from the external scroller": 1,
  },
  "collection-viewport.native.test.tsx": {
    "native collection viewport › preserves the editor query when the mounted popup input ref is rebound": 1,
    "native collection viewport › waits for a controlled filter to commit and preserves the offset when it is canceled": 1,
    "native collection viewport › scrolls a long Menu List to the keyboard-focused item": 1,
  },
  "autocomplete.native.test.tsx": {
    "<Autocomplete.Root /> › autohighlights suggestions and uses the native keyboard submit event to select": 1,
    "<Autocomplete.Root /> › lets callbacks cancel native changes and keeps a controlled query on rerender": 1,
    "<Autocomplete.Root /> › submits the committed suggestion to the named native form": 1,
  },
  "combobox-keyboard.native.test.tsx": {
    "native Fabric keyboard events › skips a hidden grid cell and restores its eligibility when the rendered style changes": 1,
    "native Fabric keyboard events › selects the highlighted Combobox option with Enter": 1,
    "native Fabric keyboard events › submits the form when Enter has no highlighted suggestion": 1,
    "native Fabric keyboard events › honors native default prevention before adapting Enter": 1,
    "native Fabric keyboard events › honors Base UI prevention in the adapted key handler": 1,
    "native Fabric keyboard events › honors default prevention in the adapted key handler before submitting": 1,
    "native Fabric keyboard events › preserves modifiers and passes through non-character keys": 1,
    "native Fabric keyboard events › skips disabled suggestions when navigating and commits the enabled highlight": 1,
    "native Fabric keyboard events › preserves the open popup when Escape is canceled": 1,
    "native Fabric keyboard events › handles a trigger blur without a native related target": 1,
    "native Fabric keyboard events › handles ArrowDown on the trigger and Delete on a chip": 1,
    "native Fabric keyboard events › submits the Autocomplete suggestion committed through Enter": 1,
  },
  "combobox.native.test.tsx": {
    "<Combobox.Root /> on React Native › exposes the open input's dismiss control as an accessible native button": 1,
    "<Combobox.Root /> on React Native › filters a grouped collection in a PortalHost and commits a projected value": 1,
    "<Combobox.Root /> on React Native › retains the controlled value and open state for canceled presses": 1,
    "<Combobox.Root /> on React Native › keeps multiple selections in chips and handles both removal gestures": 1,
    "<Combobox.Root /> on React Native › places an opened popup at its measured native anchor and dismisses it from Backdrop": 1,
    "<Combobox.Root /> on React Native › gives the popup a keyboard focus opportunity when the trigger opens with an arrow key": 1,
  },
};

const menuExitResiduals = [
  {
    file: "src/menu/root/MenuRoot.test.tsx",
    title: menuExitReopen,
    remaining:
      "A controlled native Menu receives the public close action, finishes its Animated opacity exit after the second trigger's reopen request, and retains that trigger when the open prop commits. The browser drives closure directly through the prop and waits on getAnimations().",
  },
  {
    file: "src/menu/filter-root/MenuFilterRoot.test.tsx",
    title: filterDuringExit,
    remaining:
      "The native submenu holds the query and reconciles new items during an Animated opacity exit, then resets on reopening. The browser starts its CSS keyframes from an external prop change and inspects computed visibility.",
  },
  ...menuRetainedQueryCases.map((title) => ({
    file: "src/menu/filter-root/MenuFilterRoot.test.tsx",
    title,
    remaining:
      "The native renderer holds the ending subtree with preventUnmountOnClose and observes its retained hosts through reopening or imperative unmount. Browser CSS keyframes are a separate assertion.",
  })),
];

const behaviorGaps = [
  ...collectionBrowserGaps().filter(
    ({ file, title }) =>
      ![
        ...menuAccessibilityResiduals,
        ...menuFilterSelectionResiduals,
        ...menuExitResiduals,
        ...menuDetachedHoverCloseResiduals,
        ...menuTransitionResiduals,
        ...menuFilterTail.behaviorResiduals,
        ...autocompleteServerForm,
        ...collectionFormCases,
        ...privateComboboxResiduals,
        ...comboboxAutofill.residuals,
        comboboxFilteredExitResidual,
        ...selectAutofill.residuals,
        ...selectFollowup.behaviorResiduals,
      ].some((row) => row.file === file && row.title === title),
  ),
  ...comboboxBrowserGaps,
  ...selectAlignedResizing.behaviorGaps,
  {
    file: "src/select/root/SelectRoot.test.tsx",
    title: "<Select.Root /> › redirects focus to the trigger when the hidden input is focused",
    status: "browser-only",
    reason:
      "The original focuses a hidden HTML input, as browser validation can do. Native registers the visible trigger as the field control and Form validation requests focus directly from that host.",
  },
  {
    file: `src/${submenuTriggerPath}`,
    title: `${submenuTriggerSuite} › closes a submenu when its focus guard is in a shadow-root portal`,
    status: "browser-only",
    reason:
      "Requires a DOM ShadowRoot portal and its focus guard, shadow-root activeElement, and focusout relatedTarget retargeting.",
  },
  ...menuTabOriginals.flatMap(([{ id, file, title, status }]) =>
    status === "unported-behavior" ? [{ file, title, status, reason: menuTabLimits[id] }] : [],
  ),
];

const behaviorResiduals = [
  "keeps filtering when typing reopens the popup (input outside popup)",
  "does not re-emit a clear when closing again without typing (multiple, input outside popup)",
  "keeps the typed filter when items change afterwards (input outside popup)",
  "keeps a keystroke typed into an empty input when items refresh synchronously",
  "releases the frozen query when controlled open reopens the popup",
].map((title) => ({
  file: "src/combobox/root/ComboboxRoot.test.tsx",
  title: `<Combobox.Root /> › reopening during the close animation › ${title}`,
  remaining:
    "The browser holds the closing phase with CSS keyframes. Native holds it with the public preventUnmountOnClose event detail and asserts the ending state before reopening.",
}));
behaviorResiduals.push(
  ...menuAccessibilityResiduals,
  ...menuFilterSelectionResiduals,
  ...touchScrollLockTitles.Combobox.map((title) => ({
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title,
    remaining:
      "After a stock trigger touch, ReactFabric delivers a contact to the external editor. The owning page responder blocks a 380-point modal and permits a 240-point modal. The iPhone replay measured zero and 93.67 points of scrolling. Browser document lock state and Android behavior remain open.",
  })),
);

behaviorResiduals.push(
  ...clearMotionTitles.map((title) => ({
    file: `src/${clearMotionFile}`,
    title,
    remaining:
      "The native clear button completes a caller-supplied React Native opacity animation. The browser discovers its CSS transition and dispatches transitionend. Device paint remains unverified.",
  })),
  ...menuFilterFallbackCases.map((title) => ({
    file: `src/${menuFilterFallbackPath}`,
    title,
    remaining:
      "The React server dispatcher renders the packed native menu with the fallback ID hook, followed by a fresh native mount. Browser hydration of the same tree, physical input and OS accessibility relationship delivery remain open.",
  })),
);

behaviorResiduals.push({
  file: "src/menu/trigger/MenuTrigger.test.tsx",
  title: hoverTriggerBounds,
  remaining:
    "A separate stock host receives the mouse release inside the measured trigger rectangle. The public portal preserves the hover opening and consumes that release. Browser body dispatch, pseudo-element bounds and physical native retargeting remain open.",
});
behaviorResiduals.push(
  ...autocompleteServerForm,
  ...comboboxAutofill.residuals,
  ...selectAutofill.residuals,
);
behaviorResiduals.push({
  file: "src/combobox/item/ComboboxItem.test.tsx",
  line: 251,
  title: comboboxItemMouseFocus,
  remaining:
    "The mounted Android Window keeps the editor focused through a held primary mouse down and cancellation. A fresh press selects the second option and retains editor focus. A stock TextInput takes focus on release. The original DOM MouseEvent.defaultPrevented assertion and installed input delivery remain open.",
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "combobox-item-mouse-focus.native.test.tsx",
    receipt: "android-focus-scope/combobox-item-mouse-focus-observations.json",
    scene: "251",
  },
});
behaviorResiduals.push({
  file: "src/combobox/item/ComboboxItem.test.tsx",
  title:
    "<Combobox.Item /> › link handling › clicking a link inside an item does not select or close (anchor with href)",
  remaining:
    "On Android API 36 at f851f0c4, tapping the item or pressing Enter in the editor opened its loopback URL once. Returning to the app left the popup open, the editor empty and the option unselected. The original relative URL requires browser document resolution. iOS URL delivery remains unverified.",
});
for (const [file, cases] of Object.entries(menuNativeParts)) {
  behaviorResiduals.push(
    ...cases.map(({ title, remaining }) => ({ file: `src/${file}`, title, remaining })),
  );
}
behaviorResiduals.push({
  file: "src/menu/list/MenuList.test.tsx",
  title: "<Menu.List /> › clears the highlight when focus returns to the input from an item",
  remaining:
    "The native focus fixture delivers blur and focus capture on the item and input without relatedTarget, then checks active-descendant and highlight removal. Screen-reader focus transfer and the committed physical highlight remain unverified.",
});
behaviorResiduals.push(...comboboxEditorResiduals);
behaviorResiduals.push(...collectionFormCases);
behaviorResiduals.push(...selectFollowup.behaviorResiduals);
behaviorResiduals.push(...selectAlignedResizing.behaviorResiduals);
behaviorResiduals.push(...menuExitResiduals);
behaviorResiduals.push(...menuFilterTail.behaviorResiduals);
behaviorResiduals.push(
  ...Object.entries(scopedSubmenuPointerCases).map(([title, remaining]) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    title,
    remaining,
  })),
);

behaviorResiduals.push(
  ...menuHeldPointerCases.map(({ file, line, title, remaining, platformEvidence }) => ({
    file: `src/${file}`,
    title,
    remaining,
    ...(line == null ? {} : { line, platformEvidence }),
  })),
);

behaviorResiduals.push({
  file: "src/menu/filter-root/useMenuFilterSubmenuTrigger.test.tsx",
  title: filterSubmenuTriggerKeepsFocus,
  remaining:
    "The renderer verifies the native trigger is not focusable and checks the input handoff. Browser tabindex and physical Tab traversal have separate platform behavior.",
});
behaviorResiduals.push(
  ...menuRootAccessibilityCases.map((title) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    title,
    remaining:
      "The renderer delivers Android's registered accessibility activate action to a public native host. Browser-synthesized pointer and click delivery, and physical assistive-technology activation, remain separate assertions.",
  })),
  {
    file: "src/menu/root/MenuRoot.test.tsx",
    title: menuScreenReaderMouse,
    remaining:
      "Both original mouse contact geometries run with buttons zero through the public native trigger before a Pressability activation. The renderer checks the original activation payload, one trigger-press request, and first-item focus. Chrome and screen-reader mouse synthesis, compatibility click detail and physical focus remain unverified.",
  },
);
behaviorResiduals.push(
  {
    file: "src/menu/filter-root/MenuFilterRoot.test.tsx",
    title: filterPlainTabBoundary,
    remaining:
      "Native focusable props and accessibility expanded state are covered. DOM tabindex and physical Tab traversal remain separate assertions.",
  },
  {
    file: "src/menu/filter-root/MenuFilterParts.test.tsx",
    title:
      "Menu filter parts conformance › excludes Clear from the tab order and accessibility tree",
    remaining:
      "The renderer checks native focus eligibility, accessibility-hidden state and role exclusion. DOM tabindex and physical Tab traversal remain separate assertions.",
  },
);
behaviorResiduals.push(
  ...menuRetainedScopingCases.map((title) => ({
    file: "src/menu/filter-root/MenuFilterRoot.scoping.test.tsx",
    title,
    remaining:
      "The native renderer holds the ending state with the public preventUnmountOnClose event detail and checks focus before release. Browser CSS opacity timing remains a separate assertion.",
  })),
);

behaviorResiduals.push(
  {
    file: "src/menu/filter-root/MenuFilterRoot.initialHighlight.test.tsx",
    title: initialScreenReader,
    remaining:
      "The native renderer routes Android accessibility activation to the submenu and checks TextInput focus. The original simulates an iOS browser VoiceOver touch sequence, and physical assistive-technology focus delivery remains separate.",
  },
  {
    file: "src/menu/filter-root/MenuFilterRoot.initialHighlight.test.tsx",
    title: initialTouch,
    remaining:
      "The native renderer verifies the editor focus observer across touch pointer contact and movement. Browser-generated compatibility mouse events and native delivery on a device remain separate checks.",
  },
);
behaviorResiduals.push({
  file: "src/menu/root/MenuRoot.detached-triggers.test.tsx",
  title: detachedControlled,
  remaining:
    "The native renderer verifies controlled open and trigger IDs from the public change details and reads the active trigger ID in the live native StoreInspector. The browser inspector's separately positioned portal window, drag, and resizing are browser-specific.",
});
behaviorResiduals.push({
  file: "src/menu/root/MenuRoot.detached-triggers.test.tsx",
  title: detachedAcrossPopovers,
  remaining:
    "The renderer tests subtree navigation and closure after changing the owning Popover. Physical keyboard delivery and focus in the portaled native subtree still need device evidence.",
});
behaviorResiduals.push(...menuDetachedHoverCloseResiduals);
behaviorResiduals.push({
  file: "src/menu/filter-submenu-root/MenuFilterSubmenuRoot.test.tsx",
  title: mixedSubmenuClose,
  remaining:
    "All filterable and plain parent/submenu combinations run through the native keyboard handlers. Physical key delivery across portals remains a device check.",
});
behaviorResiduals.push(
  ...[filterPopupReturnsAfterTap, filterPopupReturnsFromPlain].map((title) => ({
    file: "src/menu/filter-root/MenuFilterRoot.test.tsx",
    title,
    remaining:
      "The renderer verifies the parent input handoff from the focused submenu on actual native pointer-over handlers. Device delivery across pointer modalities and browser compatibility mouse events remain separate.",
  })),
);
behaviorResiduals.push(
  ...filterHoverOwnershipCases.map((title, index) => {
    const line = [4384, 4395, 4407][index];
    return {
      file: "src/menu/filter-root/MenuFilterRoot.test.tsx",
      line,
      title,
      remaining:
        "The API 35 Window crosses the four-point gap into the filtered submenu. Moving onto a parent row closes it, and reopening after an edit starts with an empty query. Stock Android with RN pointer dispatch disabled receives the mouse movement without opening the submenu. Installed pointer delivery remains unmeasured.",
      platformEvidence: {
        ...menuFilterTail.returnEvidence(line),
        pointerDispatch: "enabled",
        controlScene: "ownership-stock-hover",
      },
    };
  }),
);
behaviorResiduals.push(
  ...menuPointerHighlightCases.map((title) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    title,
    remaining:
      "The native renderer tests highlight eligibility and exact native pointer payload identity. Browser MouseEvent and PointerEvent classes and OS pointer delivery remain separate checks.",
  })),
);
behaviorResiduals.push(
  ...menuHoverTailCases.map((title, index) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    title,
    remaining:
      index === 2
        ? "The renderer retains the exit through preventUnmountOnClose, delivers pointer leave to the ending popup, and verifies Escape restores the trigger. Browser CSS transitions and physical pointer delivery remain separate."
        : "The renderer verifies submenu closure and ownership with native pointer and Escape delivery. Physical hover geometry and hardware key delivery remain device checks.",
  })),
);
behaviorResiduals.push(
  ...menuHiddenNavigationCases.map((title) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    title,
    remaining:
      "The renderer observes native display:none, native focus eligibility and the item selected by each key. The browser's tabindex serialization and physical focus traversal are separate checks.",
  })),
);
behaviorResiduals.push(
  ...[
    [
      menuTimedHover[0],
      "The renderer proves mouse movement can reopen the menu without another native enter event, preserving both delay bounds and the item press. Browser compatibility mouse events and physical pointer input remain separate.",
    ],
    [
      menuTimedHover[1],
      "The renderer observes the native internal modal backdrop before and after a click below the patient-click threshold. Physical modality and browser sibling layout remain separate.",
    ],
    [
      menuHoverRequests[0],
      "The renderer observes the callback after the native pointer handler in the same dispatch and awaits React's subsequent commit. Browser listener ordering remains separate.",
    ],
    [
      menuHoverRequests[1],
      "The renderer retains the native ending state and verifies re-entry opens within 200 ms even with a 500 ms entry delay. Browser keyframe timing and physical hover remain separate.",
    ],
    [
      menuHoverRequests[2],
      "The renderer opens and closes the mounted submenu with native touch presses before reopening by mouse hover without taking outside focus. Browser mousedown sequencing and physical focus remain separate.",
    ],
  ].map(([title, remaining]) => ({ file: "src/menu/root/MenuRoot.test.tsx", title, remaining })),
);
behaviorResiduals.push(
  ...menuRootHoverHandoffCases.map((title) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    title,
    remaining:
      "Native pointer boundaries and timers run on the rendered menu and submenu. Physical pointer travel and browser mouseout and safe-polygon behavior remain separate checks.",
  })),
);

behaviorResiduals.push({
  file: "src/menu/root/MenuRoot.test.tsx",
  title: menuHoverGap,
  remaining:
    "The renderer measures the positioned native gap, delivers each outside movement and the popup entry, and verifies the menu survives the close timer. Physical pointer travel speed and browser safe-polygon behavior remain separate checks.",
});
const comboboxRootBehavior = behaviorCases["combobox/root/ComboboxRoot.test.tsx"];
comboboxRootBehavior.platformEvidenceByLine = {
  ...comboboxRootBehavior.platformEvidenceByLine,
  314: compositionKeyEvidence(314),
  2109: inlineSelectionEvidence("late-multiple"),
  ...Object.fromEntries(
    [6946, 6995, 7039, 7076, 7113, 7144, 7189, 7257].map((line) => [line, gridKeyEvidence(line)]),
  ),
  ...Object.fromEntries(
    [3319, 3338, 7668].map((line) => [
      line,
      comboboxRestorationIndexEvidence(line, "android-focus-scope/combobox-restoration-index.md"),
    ]),
  ),
};
const chipRemoveBehavior = behaviorCases["combobox/chip-remove/ComboboxChipRemove.test.tsx"];
chipRemoveBehavior.platformEvidenceByLine = {
  ...chipRemoveBehavior.platformEvidenceByLine,
  283: chipRemoveWindowEvidence("propagation-stop"),
  369: chipRemoveWindowEvidence("369-space"),
};
const chipBehavior = behaviorCases["combobox/chip/ComboboxChip.test.tsx"];
chipBehavior.platformEvidenceByLine = {
  ...chipBehavior.platformEvidenceByLine,
  61: chipFocusEvidence("61"),
  92: chipFocusEvidence("92"),
  110: chipFocusEvidence("110"),
  140: chipFocusEvidence("140"),
  171: chipFocusEvidence("171"),
  198: chipFocusEvidence("198"),
  405: chipFocusEvidence("405"),
  588: chipContainerEvidence("chip-588"),
};

const menuRootBehavior = behaviorCases["menu/root/MenuRoot.test.tsx"];
menuRootBehavior.platformEvidenceByLine = {
  ...menuRootBehavior.platformEvidenceByLine,
  3584: menuHoverWindowEvidence("menu-hover-disabled"),
};
behaviorResiduals.push({
  file: "src/menu/root/MenuRoot.test.tsx",
  line: 3555,
  title: "<Menu.Root /> › prop: highlightItemOnHover › highlights an item on mouse move by default",
  remaining:
    "The mounted Android Window focuses the hovered item and the public callback identifies it with a pointer reason and label. React Native's default pointer dispatcher delivers no mouse-move event to Fabric.",
  platformEvidence: menuHoverWindowEvidence("menu-hover-default"),
});
behaviorResiduals.push({
  file: "src/menu/root/MenuRoot.test.tsx",
  title: menuAlertFocus,
  remaining:
    "The native renderer delivers Android accessibility activation, verifies initial focus on the dialog control, and verifies restoration to the menu trigger. Physical screen-reader navigation and browser virtual-pointer synthesis remain separate.",
});
behaviorResiduals.push(
  ...menuOutsideEscapeCases.map((title, index) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    title,
    remaining:
      index === 2
        ? "Android Back reaches the submenu first. This replay enables closeParentOnEsc to verify the root actually cancels the propagated request while the submenu closes. Physical Escape and browser dispatch remain separate."
        : "The renderer invokes the registered native Android Back handler with focus outside the menus and verifies the submenu dismissal. Physical Escape and browser document focus remain separate.",
  })),
);
behaviorResiduals.push({
  file: "src/menu/filter-submenu-root/MenuFilterSubmenuRoot.test.tsx",
  title: retainedExternalSubmenu,
  remaining:
    "The native renderer holds the ending submenu through preventUnmountOnClose, checks externally filtered rows and the query, and releases through the public unmount action. Browser CSS keyframes and animation completion remain separate.",
});
const menuFilterBehavior = behaviorCases["menu/filter-root/MenuFilterRoot.test.tsx"];
menuFilterBehavior.platformEvidenceByLine = {
  ...menuFilterBehavior.platformEvidenceByLine,
  1416: menuFilterTail.returnEvidence(1416),
  6123: menuFilterTail.returnEvidence(6123),
  ...Object.fromEntries(
    [2791, 2826].map((line) => [
      line,
      {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "menu-filter-composition-window.native.test.tsx",
        receipt: "android-focus-scope/menu-filter-composition.md",
        scenes: [`${line}-default`, `${line}-generic`],
      },
    ]),
  ),
};
behaviorResiduals.push({
  file: "src/menu/popup/MenuPopup.test.tsx",
  title: menuPopupToolbarCase,
  remaining:
    "The native renderer checks both keys through a real Toolbar and a local PortalHost. Physical function-key delivery and browser portal propagation remain separate checks.",
});
behaviorResiduals.push(
  {
    file: "src/menu/popup/MenuPopup.test.tsx",
    line: 200,
    title: menuModalFocus[0],
    remaining:
      "The mounted Android Window keeps focus off the external Dialog trigger after the Menu hides Template, including when the trigger is in a polite live region. The modal accessibility underlay hides the live region's subtree. Exposure and announcements to assistive technology remain partial.",
    platformEvidence: { ...menuMountedFocus, scenes: ["hidden-trigger", "hidden-trigger-live"] },
  },
  ...menuNestedDialogFocus.map(({ line, title, remaining }) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    line,
    title,
    remaining,
  })),
);
const menuPopupBehavior = behaviorCases["menu/popup/MenuPopup.test.tsx"];
menuPopupBehavior.platformEvidenceByLine = {
  ...menuPopupBehavior.platformEvidenceByLine,
  106: menuMountedFocusEvidence("boundary-button"),
  136: menuMountedFocusEvidence("boundary-first"),
  168: menuMountedFocusEvidence("boundary-last"),
};
behaviorResiduals.push(
  ...menuPopupBoundaryCases.slice(1).map((title) => ({
    file: "src/menu/popup/MenuPopup.test.tsx",
    title,
    remaining:
      "The mounted Android Window preserves the item's public highlighted state while the custom link owns focus. Two arrow presses focus the boundary item and then Two. The HTML data-highlighted attribute and browser hyperlink focus remain browser assertions.",
  })),
);
behaviorResiduals.push(
  ...menuOpeningFocusCases.map((title) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    title,
    remaining:
      "Both trigger arrangements verify the sole highlight and the mounted Android focus destination through key release. Android lists all four enabled rows as focusable. The original exclusive DOM tabindex assertion and installed Fabric keyboard delivery remain open.",
  })),
  {
    file: "src/menu/root/MenuRoot.test.tsx",
    title: menuKeyboardItemClose,
    remaining:
      "In both trigger arrangements an Android Activity focuses Item 1, then emits a single stock View click on Enter release. The packed Menu closes once with item-press and the same native event the item received. Android supplies no MouseEvent.detail. Browser click counting and installed Fabric event delivery remain open.",
  },
  ...menuRovingCoverage.map(([line, title, observed]) => ({
    file: "src/menu/root/MenuRoot.test.tsx",
    line,
    title,
    remaining: `Both trigger arrangements run in the packed Android window replay. ${observed} Android Shift+Tab and Tab move between the preceding control and the closed trigger before Enter reopens the Menu. The original HTML tabindex attribute remains a browser assertion, and installed Android and iOS keyboard delivery remain unverified.`,
  })),
);
const menubarTabWindowEvidence = {
  platform: "android-jvm-api-35",
  status: "passed",
  nativeFile: "menubar-tab-window.native.test.tsx",
  receipt: "android-focus-scope/menubar-tab-entry.md",
};
const menubarTabEvidence = new Map([
  [
    menubarTabFocus,
    {
      line: 398,
      remaining:
        "In both API 35 key profiles, Tab from a focused Window with no focused View reaches File without opening a menu. Stock Enter release opens File and its first item keeps native focus in the contained, detached, and multiple-contained layouts. The packed exchange also checks Shift+Tab and reentry with a preceding View. Installed Fabric key delivery and other platforms remain unmeasured.",
      platformEvidence: {
        ...menubarTabWindowEvidence,
        variants: [
          ["398-contained", "contained triggers"],
          ["398-detached", "detached triggers"],
          ["398-multiple", "multiple contained triggers"],
        ].map(([scene, name]) => ({ scene, title: menubarTabFocus.replace("$name", name) })),
      },
    },
  ],
  [
    menubarTabAfterDisabled,
    {
      line: 1298,
      remaining:
        "In both API 35 key profiles, Tab skips disabled File and gives actual Window focus to Edit. An adjacent round trip skips File again in reverse after Edit returns from the following View. The native enabled state and Fabric trigger props are measured. Literal HTML disabled and tabindex attributes and installed key delivery remain open.",
      platformEvidence: { ...menubarTabWindowEvidence, scene: "disabled-first" },
    },
  ],
]);
behaviorResiduals.push(
  ...menubarTabCases.map((title) => ({
    file: "src/menubar/Menubar.test.tsx",
    title,
    ...(menubarTabEvidence.get(title) ?? {
      remaining:
        "The renderer selects the first focusable native trigger and verifies the resulting focus and menu state. Physical Tab traversal and its OS accessibility settings still need device evidence.",
    }),
  })),
);
behaviorResiduals.push(
  ...contextMenuTab.declarations.map(({ line, title, scene }) => ({
    file: contextMenuTab.upstreamFile,
    line,
    title,
    remaining:
      "The mounted API 35 window focuses the popup after the secondary mouse press, preserves popup focus through both Tab phases, and restores the same Surface View when the popup closes. The packed renderer and mounted window exchange leaves installed Fabric input and event delivery unverified.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "context-menu-tab-window.native.test.tsx",
      receipt: "android-focus-scope/context-menu-tab-repair-observations.json",
      scene,
    },
  })),
);
behaviorResiduals.push({
  file: "src/menu/trigger/MenuTrigger.test.tsx",
  title:
    "<Menu.Trigger /> › keyboard navigation › opens the menu when pressing $key on a $buttonType button",
  remaining:
    "The renderer verifies the supplied native render override and all six keyboard rows. React Native adapts the interactive Text override to a pressable View, so the original BUTTON versus SPAN tag assertion is browser-specific.",
});
behaviorResiduals.push(
  ...menuTabOriginals.flatMap(([{ id, file, line, title, status }]) =>
    status === "dedicated-partial"
      ? [
          {
            file,
            line,
            title,
            remaining: menuTabLimits[id],
            ...((id === "ignored" || id === "canceled") && {
              platformEvidence: menuMountedFocusEvidence(id),
            }),
            ...(id === "trigger-modal" && {
              platformEvidence: {
                ...menuMountedFocus,
                variants: [
                  { scene: "trigger-modal", title: title.replace("%s", "true") },
                  { scene: "trigger-nonmodal", title: title.replace("%s", "false") },
                ],
              },
            }),
          },
        ]
      : [],
  ),
);
behaviorResiduals.push(
  ...comboboxEmptyCompositionCases.map(([line, title, remaining]) => ({
    file: "src/combobox/input/ComboboxInput.test.tsx",
    line,
    title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "combobox-empty-composition-window.native.test.tsx",
      receipt: "android-focus-scope/combobox-empty-composition.md",
      scene: `combobox-input-${line}`,
    },
  })),
  ...Object.entries(comboboxEditorMountCases).flatMap(([file, cases]) =>
    Object.entries(cases).map(([title, remaining]) => ({
      file: `src/${file}`,
      title,
      remaining,
      ...(title === disabledChipNavigationTitle && {
        line: 36,
        platformEvidence: chipFocusEvidence("36"),
      }),
    })),
  ),
);
behaviorResiduals.push({
  file: "src/combobox/root/ComboboxRoot.test.tsx",
  title: retainedComboboxDialogTitle,
  remaining:
    "A hosted Android Dialog preserves the same stock editor across selection, Escape and two Done closures in all four original variants. The standalone React Native Modal recreates the editor host between opens. Native window transport for that presentation and the browser exit animation remain unverified.",
});
behaviorResiduals.push(
  ...comboboxRetainedWindowCases.flatMap(({ title, line, remaining }) =>
    remaining ? [{ file: "src/combobox/root/ComboboxRoot.test.tsx", title, line, remaining }] : [],
  ),
  ...Object.entries(comboboxRootRetainedStateCases).flatMap(([file, cases]) =>
    Object.entries(cases).flatMap(([title, remaining]) =>
      remaining ? [{ file: `src/${file}`, title, remaining }] : [],
    ),
  ),
);
behaviorResiduals.push(
  ...comboboxChipsMouseCases.map(([line, title, remaining]) => ({
    file: "src/combobox/chips/ComboboxChips.test.tsx",
    line,
    title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "combobox-chips-mouse-window.native.test.tsx",
      receipt: "android-focus-scope/combobox-chips-mouse.md",
      scene: `chips-${line}`,
    },
  })),
  ...Object.entries(comboboxPointerBoundaryCases).flatMap(([file, cases]) =>
    Object.entries(cases)
      .filter(([, remaining]) => remaining !== null)
      .map(([title, remaining]) => ({
        file: `src/${file}`,
        title,
        remaining,
        ...(title.includes("arrow keys from portalled controls") && {
          line: 1221,
          platformEvidence: comboboxRestorationIndexEvidence(1221),
        }),
      })),
  ),
);
behaviorResiduals.push(
  ...comboboxInterruptedSelectionCases.map((title) => ({
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title,
    ...(title.includes("restores the selection") && {
      line: 963,
      platformEvidence: comboboxRestorationIndexEvidence(963),
    }),
    remaining: title.includes("restores focus")
      ? "The mounted Android window delivers typed ban, ArrowDown and Enter, restores focus to the trigger labeled Banana, and reopens with the focused blank editor and Banana selected and highlighted. Both key settings pass. Installed Fabric, physical keyboard and IME delivery, and iOS remain unverified."
      : title.includes("restores the selection")
        ? "Stock Android text, Escape and a trigger click reopen the same retained popup and editor. The live selectedIndex returns to 1 and the editor points to Banana's mounted ID. The native fixture requests retention through preventUnmountOnClose; the original CSS animation duration and physical delivery remain outside the exchange."
        : "The public preventUnmountOnClose event detail retains the native ending phase. Browser animation timing and physical gesture delivery remain unverified.",
  })),
);
behaviorResiduals.push(
  {
    file: "src/combobox/input/ComboboxInput.test.tsx",
    ...comboboxInputTabCases[0],
    remaining:
      "Clicking the stock Android outside Pressable clears Window focus. Tab visits the outside button and Chips group before reaching the editor. The editor then handles Backspace once and reports Apple and Banana. The original requires focus on the clicked outside button and a single Tab into the editor.",
  },
  ...Object.entries(comboboxEditorBoundaryCases).flatMap(([file, cases]) =>
    Object.entries(cases).map(([title, remaining]) => ({
      file: `src/${file}`,
      title,
      remaining,
      ...(title === chipEditorTabTitle && {
        line: 1114,
        platformEvidence: chipFocusEvidence("input-1114"),
      }),
    })),
  ),
);
behaviorResiduals.push({
  file: "src/combobox/chip/ComboboxChip.test.tsx",
  line: 450,
  title: valueDerivedChipFocusTitle,
  remaining:
    "The packed API 35 Window replay dispatches Forward Delete to the focused Banana chip, verifies the removal callback, and observes the surviving Cherry host take native focus. On retained iOS 27.2 Fabric, the stock Banana chip cannot take first responder. An editor-backed Banana can take first responder, but physical-style Forward Delete leaves the selection and Cherry's focus unchanged.",
});
behaviorResiduals.push({
  file: "src/combobox/chip/ComboboxChip.test.tsx",
  line: 365,
  title: conditionalChipEditorTitle,
  remaining:
    "Both Android keyboard profiles close the controlled popup when the original chip receives focus. ArrowDown and ArrowUp reopen it and focus the newly mounted stock editor. The retained iPhone stock chip cannot take first responder in the related navigation case. Installed input for this arrangement remains unmeasured.",
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: chipFocusWindow,
    receipt: "android-focus-scope/combobox-chip-focus.md",
    scenes: ["365-ArrowDown", "365-ArrowUp"],
  },
});
behaviorResiduals.push({
  file: "src/combobox/root/ComboboxRoot.test.tsx",
  title: deferredComboboxCloseTitle,
  remaining:
    "The native close event retains the ending phase while the parent defers the controlled update. Browser animation timing remains unverified.",
});
behaviorResiduals.push(
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title: inlineFocusExitTitle,
    platformEvidence: comboboxRestorationIndexEvidence(
      1876,
      "android-focus-scope/combobox-restoration-index.md",
    ),
    remaining:
      "In both mounted Android key profiles, Tab moves focus to the value-changing button and clears the highlight before its click. A primary mouse click alone reaches the button but leaves focus in the editor and the old option highlighted. The upstream click-induced blur remains open.",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title: comboboxPasteInputTitle,
    remaining:
      "The renderer verifies the committed native text and resulting open callback. The separate iOS replay verifies the system Paste action on the focused stock TextInput while the list is closed. The browser inputType classifier remains browser-specific.",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title: comboboxProgrammaticInputTitle,
    remaining:
      "The renderer verifies command delivery to the mounted TextInput. The iOS replay verifies the displayed replacement without a change event or list opening, followed by a genuine typed edit that opens the list on the same host. The synthetic DOM change and browser inputType classification remain browser-specific.",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title: comboboxModalFocusTitle,
    remaining:
      "The mounted Android bridge registers the shipped Tab trap around the editor and extra control in their original order. Options and accessibility dismiss controls stay out of the keyboard sequence. Physical keyboard and first-responder delivery remain unverified.",
  },
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title: comboboxExternalEditorVisibilityTitle,
    remaining:
      "On the retained iPhone the same UIKit trigger left AX while open and returned after each close. The external editor held first responder through filtering and selection. The covered trigger center lost the native hit, its uncovered edge could close the list, and Outside remained exposed and actionable. The one-module control restored open trigger AX exposure with the same touch route. HTML inert remains browser-specific.",
  },
  ...Object.entries(comboboxSelectionOwnershipCases).map(([title, remaining]) => ({
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title,
    remaining,
    ...(title === gridTypeaheadTitle && { line: 9794, platformEvidence: gridKeyEvidence(9794) }),
  })),
  ...Object.entries(comboboxFieldBoundaryCases).map(([title, remaining]) => ({
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title,
    remaining,
  })),
  ...textPopupFieldObservations.cases.map(({ file, title, line, remaining }) => ({
    file,
    title,
    line,
    remaining,
  })),
  ...Object.values(comboboxRootResidualCases).flatMap((cases) =>
    Object.entries(cases).map(([title, remaining]) => ({
      file: "src/combobox/root/ComboboxRoot.test.tsx",
      title,
      remaining,
    })),
  ),
  ...comboboxDialogPattern.declarations.map(({ title, line, remaining }) => {
    const scene = String(line);
    if (!comboboxDialogPattern.observations[scene]?.actions.length) {
      throw new Error(`Missing Android Combobox dialog pattern observations at line ${line}`);
    }
    return {
      file: comboboxDialogPattern.upstream.file,
      line,
      title,
      remaining,
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "combobox-dialog-pattern-window.native.test.tsx",
        receipt: "android-focus-scope/combobox-dialog-pattern-observations.json",
        scene,
      },
    };
  }),
  ...Object.entries(comboboxNativeCaretCases).map(([title, remaining]) => ({
    file: "src/combobox/input/ComboboxInput.test.tsx",
    title,
    remaining,
  })),
  {
    file: "src/combobox/input/ComboboxInput.test.tsx",
    title: multilineEditorAccessibilityTitle,
    remaining:
      "The same stock multiline TextInput withholds the combobox role and relationships while closed, then publishes the expanded state and live list ID on open. The HTML textarea tag and physical assistive technology delivery remain unverified.",
  },
  ...[comboboxLiveRegionCases, comboboxNativeLabelCases].flatMap((group) =>
    Object.entries(group).flatMap(([file, cases]) =>
      Object.entries(cases).map(([title, remaining]) => ({
        file: `src/${file}`,
        title,
        remaining,
      })),
    ),
  ),
);
behaviorResiduals.push(
  ...Object.entries(comboboxTriggerAnchorCases).flatMap(([file, cases]) =>
    Object.entries(cases).map(([title, remaining]) => ({ file: `src/${file}`, title, remaining })),
  ),
  {
    file: "src/combobox/trigger/ComboboxTrigger.test.tsx",
    title: comboboxTriggerMultilineTitle,
    remaining:
      "The Android window sends both arrow phases to the focused multiline ReactEditText without opening the list. A bare multiline editor reports the same selection checkpoints, and ArrowDown opens from a real trigger and a single-line editor. The original button and bare textarea scene also sends real keys with no list mounted. Installed Fabric, iOS and literal HTML textarea behavior remain separate. See android-focus-scope/selection-filter-window.md.",
  },
  ...comboboxHeldRelease.dragCases
    .filter(({ hover }) => hover)
    .map(({ line, title }) => ({
      file: "src/combobox/trigger/ComboboxTrigger.test.tsx",
      line,
      title,
      remaining:
        "The mounted API 35 Window verifies the highlighted Beta option, focus and one selection on release in both pointer profiles. The original also reads the literal DOM data-highlighted attribute.",
    })),
  ...Object.entries(comboboxTriggerDragCases).map(([title, remaining]) => ({
    file: "src/combobox/trigger/ComboboxTrigger.test.tsx",
    title,
    remaining,
  })),
);
behaviorResiduals.push(
  {
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    line: 1925,
    title: comboboxInlineRegistrationCases[0],
    platformEvidence: inlineSelectionEvidence("late-blur"),
    remaining:
      "The outside mouse press reaches its button while the Android editor keeps focus. A real Tab blurs the editor. Both routes resolve banana with no active descendant, highlight or scroll command, and the stock ScrollView holds offset 12. Click-induced blur remains open.",
  },
  ...[
    [2190, comboboxInlineRegistrationCases[1], "late-hover"],
    [2233, comboboxInlineRegistrationCases[2], "late-leave"],
  ].map(([line, title, scene]) => ({
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    line,
    title,
    platformEvidence: inlineSelectionEvidence(scene),
    remaining:
      "With Android pointer dispatch enabled, a Window mouse move reaches apple. The editor tracks the highlighted row by its mounted native ID. Resolving banana preserves the prior hover or leave state, issues no scroll command and keeps the measured offset at 12. With pointer dispatch disabled the Window hit reaches apple but no idle move reaches Fabric.",
  })),
);
behaviorResiduals.push(
  ...comboboxRetainedFilterCases.map((title) => ({
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title,
    remaining:
      "The public preventUnmountOnClose detail holds the native ending phase. CSS animation timing and physical focus and keyboard delivery remain unverified.",
  })),
  comboboxFilteredExitResidual,
);
const comboboxPopupInstantObservations = {
  231: "Stock editor mouse input opens the popup; Escape unmounts it after a first closed state of dismiss.",
  245: "The same native hosts stay shown with dismiss during a caller-owned Animated exit, then detach on completion.",
  298: "Stock Enter on the focused outside trigger opens once with click on both native parts.",
  311: "ArrowDown highlights Apple; stock editor Enter selects it once and unmounts the popup after a first closed state of click.",
  341: "Escape unmounts the popup; an external stock mouse press reopens it on new hosts with the instant state cleared.",
  444: "The accepting controlled parent keeps dismiss on the same hosts during the Animated exit.",
  456: "A direct controlled prop close clears the opening click at the first ending render. A kept-mounted native host is then hidden.",
  469: "Direct controlled reopening mid-exit clears dismiss, cancels Animated, and retains the same shown native hosts.",
};
behaviorResiduals.push(
  ...Object.entries(comboboxPopupInstantObservations).map(([line, observation]) => ({
    file: "src/combobox/popup/ComboboxPopup.test.tsx",
    line: Number(line),
    title: comboboxPopupInstantWindowCases[line],
    remaining: `${observation} The API 35 exchange covers both key profiles. Literal DOM data attributes${["245", "444", "456", "469"].includes(line) ? " and CSS-owned exit timing" : ""}, installed Fabric delivery, and iOS remain outside the run.`,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: comboboxPopupInstantWindow,
      receipt: "android-focus-scope/combobox-popup-instant.md",
      scene: line,
    },
  })),
);
behaviorResiduals.push(
  ...[
    [
      "keyboard interactions › closes popup on Tab after selecting with Enter and typing again",
      "The packed public Autocomplete and a mounted Android API 35 Activity confirm mouse focus, stock editor entry, Enter selecting alpha, clearing and retyping, and Tab closing the reopened list while focusing the next stock host with both Android key settings. Installed Fabric transport, a physical keyboard and IME, and iOS remain unverified.",
    ],
    [
      "should pass autoComplete to the visible input",
      "The native tree has one named TextInput with the requested native email autoComplete setting. The browser checks its generic on setting and a separate hidden input.",
    ],
  ].map(([title, remaining]) => ({
    file: "src/autocomplete/root/AutocompleteRoot.test.tsx",
    title: `<Autocomplete.Root /> › ${title}`,
    remaining,
  })),
);
behaviorResiduals.push(
  ...[
    {
      line: 596,
      title: "opens the list with the arrow keys but does not commit on item press when readOnly",
      remaining:
        "A stock API 35 mouse press focuses the noneditable editor, one Down opens the list, and a measured beta activation leaves the editor empty without a value request in both profiles. Literal listbox aria-readonly, installed Fabric delivery, physical input and iOS remain separate.",
      scene: "596",
    },
    {
      line: 792,
      title:
        "prop: onItemHighlighted › passes native mouse and pointer events for pointer highlights",
      remaining:
        "Stock API 35 mouse hover and leave emit on the same Apple View. The public highlight callback retains the exact ReactFabric nativeEvent from each corresponding pointer handler. The pointer-disabled profile emits neither callback. The original DOM MouseEvent and PointerEvent instances, installed event delivery and iOS remain separate.",
      scene: "792",
    },
    {
      line: 1124,
      title:
        'prop: autoHighlight › keeps the latest pointer highlight on outside blur when behavior is "always"',
      remaining:
        "Stock API 35 hover activates banana. A measured outside press and accepted stock sibling focus deliver actual editor blur, retaining banana in the inline list and editor state description. The browser relatedTarget and DOM active-descendant relationship, installed event transport and physical input remain separate.",
      scene: "1124",
    },
    {
      line: 910,
      title:
        "prop: autoHighlight › does not highlight on open via click or when pressing arrow keys initially",
      remaining:
        "The native adapter invokes the first isolated press handler to preserve the scripted click's absence of focus. Stock Android API 35 delivers the early keys outside the editor and the final Up to the mouse-focused editor. The browser's scripted click and DOM active-descendant relationship remain distinct from the stock mouse control and Android's active option state description. Installed Fabric delivery and physical input remain open.",
      scene: "910",
    },
    {
      line: 1244,
      title:
        "prop: autoHighlight › asynchronous items › handles asynchronous results after an inline input blurs with autoHighlight=%s",
      remaining:
        "Both variants commit 32 through the stock Android input connection and receive a real editor blur after a mouse click and the sibling's explicit focus request. The list stays mounted, and only always highlights and exposes the option in the Android editor state description. Implicit HTML button focus, DOM active-descendant identity, installed Fabric delivery, physical input and iOS remain separate.",
      scenes: ["1244-true", "1244-always"],
    },
  ].map(({ line, title, remaining, ...scene }) => ({
    file: "src/autocomplete/root/AutocompleteRoot.test.tsx",
    line,
    title: `<Autocomplete.Root /> › ${title}`,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "autocomplete-highlight-window.native.test.tsx",
      receipt: "android-focus-scope/autocomplete-highlight-window.md",
      ...scene,
    },
  })),
);
behaviorResiduals.push(
  ...[
    "serializes {value,label} objects using their value field",
    "serializes multiple {value,label} objects into multiple hidden inputs",
    "falls back to itemToStringValue when object lacks value",
  ].map((title) => ({
    file: "src/combobox/root/ComboboxRoot.test.tsx",
    title: `<Combobox.Root /> › Form › serialization for object values › ${title}`,
    remaining:
      "The native Form submits the exact named values and array order. The original also asserts the browser's hidden input representation.",
  })),
  {
    file: "src/autocomplete/root/AutocompleteRoot.test.tsx",
    title: "<Autocomplete.Root /> › Form › submits the inline input value through native FormData",
    remaining:
      "The native Form submits the exact typed value once. The original also inspects the unnamed browser hidden input.",
  },
);
const selectScrollResiduals = {
  $name:
    "The packed renderer checks all five exact CSS inputs. The stock Android scroller reaches all five target offsets with mounted row bounds and one command per case. At 3× density the two 598-by-440 cases round their initial offsets to 215/3 and 217/3 points, and the upper row starts at 215/3 instead of 71.5. The literal fractional CSS geometry remains renderer coverage.",
  "does not start auto-scrolling for a mouse move that did not move the pointer":
    "The renderer delivers the zero-movement sample and observes no command. Stock Android drops an unchanged hover coordinate before delivering pointer moves. Browser synthesis when content moves beneath the cursor remains open.",
  "ignores pointer interaction when the arrow has no scrollable popup":
    "The renderer verifies an inert handler when explicitly delivered to the hidden arrow. The hidden mounted arrow offers no native pointer target for that delivery.",
};
for (const test of findAll(readSource(join(upstreamReact, "src", selectScrollPath)), isTest)) {
  const title = testName(test);
  if (
    title.endsWith("does not let continuous pointer movement postpone the scheduled scroll") ||
    title.endsWith("stops auto-scrolling once the pointer leaves the arrow") ||
    title.endsWith("snaps a sub-pixel offset to the exact top edge and then stops scrolling") ||
    title.endsWith("scrolls the popup itself when no Select.List is rendered") ||
    title.endsWith(
      "reflects scrollability on the %s arrow when the popup has no registered items",
    ) ||
    title.endsWith("hides the arrow when an item-less popup is already scrolled to its edge")
  )
    continue;
  behaviorResiduals.push({
    file: `src/${selectScrollPath}`,
    title,
    remaining: selectScrollResiduals[title.split(" › ").at(-1)],
  });
}
for (const [path, titles] of Object.entries(selectKeyboardCases)) {
  const source = readSource(join(upstreamReact, "src", path));
  for (const test of findAll(source, isTest)) {
    const title = testName(test);
    if (!titles.includes(title) || !/\btoHaveFocus\(/.test(test.getText(source))) continue;
    // Android window replays assert focus on the original option host.
    if (measuredSelectFocus.has(title)) continue;
    const file = `src/${path}`;
    if (title === selectControlledRemoval) {
      behaviorResiduals.push({
        file,
        title,
        line: 644,
        remaining:
          "Both controlled variants retain the original Alice View and native highlight when one update removes Carol and Dave and selects Bob. Trigger text changes to Bob, ArrowDown focuses the original Bob View, and onValueChange is never called. Literal HTML data-selected and data-highlighted, browser event delivery, installed Fabric transport, physical key delivery and iOS traversal remain open.",
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "select-focus-window.native.test.tsx",
          receipt: "android-focus-scope/select-controlled-removal-observations.json",
          scenes: ["root-644-single", "root-644-multiple"],
        },
      });
      continue;
    }
    const multipleFocus = selectMultipleFocus[title];
    if (multipleFocus) {
      behaviorResiduals.push({
        file,
        title,
        line: multipleFocus.line,
        remaining: multipleFocus.remaining,
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "select-focus-window.native.test.tsx",
          receipt: "android-focus-scope/select-multiple-focus-observations.json",
          scene: multipleFocus.scene,
        },
      });
      continue;
    }
    behaviorResiduals.push({
      file,
      title,
      remaining:
        "The renderer records focus requests on native refs and delivers the corresponding events. Platform focus and physical keyboard delivery still need device verification.",
    });
  }
}
behaviorResiduals.push(
  ...selectPopupInstantCases.flatMap(({ title, line, observation, control }) => {
    if (control) return [];
    const file = `src/${selectPopupInstantPath}`;
    return line
      ? [
          {
            file,
            title,
            line,
            remaining: `The Android API 35 window's primary mouse click focuses the shown popup. ${observation} Literal HTML data-open and data-instant, browser focus and event ordering, installed Fabric transport, physical input and iOS remain outside the replay.`,
            platformEvidence: {
              platform: "android-jvm-api-35",
              status: "passed",
              nativeFile: "select-focus-window.native.test.tsx",
              receipt: "android-focus-scope/select-popup-instant-observations.json",
              scene: `popup-${line}`,
            },
          },
        ]
      : [
          {
            file,
            title,
            remaining:
              "The renderer verifies the native ending phase through public transition state and consumer-requested retention. The browser case observes this phase during a CSS keyframe animation.",
          },
        ];
  }),
);
const selectFilterBehavior = behaviorCases[selectFilterListPath];
selectFilterBehavior.platformEvidenceByLine = {
  ...selectFilterBehavior.platformEvidenceByLine,
  1196: selectFilterTabEvidence[1196],
  1213: selectFilterTabEvidence[1213],
  ...Object.fromEntries(
    generatedListKeys.map(({ line, platformEvidence }) => [line, platformEvidence]),
  ),
};
behaviorResiduals.push(
  ...generatedListKeys
    .filter(({ line }) => [1428, 1455, 1504].includes(line))
    .map(({ line, title }) => ({
      file: `src/${selectFilterListPath}`,
      line,
      title,
      remaining:
        "On Android the focused list moves its highlight between identified options, and stepping above the first returns focus to the editor. The active descendant is read from the mounted React Native host props. The literal HTML attribute and screen-reader announcement remain unmeasured.",
    })),
);
behaviorResiduals.push({
  file: "src/combobox/chip/ComboboxChip.test.tsx",
  line: 243,
  title: "<Combobox.Chip /> › interaction behavior › closes the popup when a chip receives focus",
  remaining:
    "The packed API 35 Window replay verifies default-chip focus and one focus-out close without a public tab stop. Installed Android delivery of that setup remains open. On retained iOS 27.2 Fabric, stock and generic View ref requests leave the editor as UIKit first responder and keep the popup open. An editor-backed chip becomes first responder and closes once with its own focus event. The canceled variant keeps that chip focused with the list open.",
});
behaviorResiduals.push(
  ...[
    [
      "chips/ComboboxChips.test.tsx",
      306,
      "<Combobox.Chips /> › clears the highlighted chip when the popup opens",
      "chips-306",
      "Both left arrows move from caret zero to the same stock chip. Down from the chip opens the visible list and returns focus to the editor.",
    ],
    [
      "input/ComboboxInput.test.tsx",
      611,
      "<Combobox.Input /> › interaction behavior › clears the chip highlight when focus returns to the input",
      "input-611",
      "Two left arrows reach the preceding chip. Restoring native editor focus and pressing Left again reaches the last chip.",
    ],
    [
      "chip/ComboboxChip.test.tsx",
      476,
      "<Combobox.Chip /> › interaction behavior › mirrors chip keyboard navigation in RTL mode",
      "chip-476",
      "Right leaves the editor at caret zero, focuses both chips in reverse order and returns to the editor. Left from the first chip focuses both chips in order and returns to the editor.",
    ],
  ].map(([file, line, title, scene, observed]) => ({
    file: `src/combobox/${file}`,
    line,
    title,
    remaining: `Both packed API 35 key profiles pass. ${observed} Installed Fabric, iOS and DOM activeElement remain separate.`,
    platformEvidence: chipFocusEvidence(scene),
  })),
  {
    file: "src/combobox/chip/ComboboxChip.test.tsx",
    line: 276,
    title:
      "<Combobox.Chip /> › interaction behavior › should handle keyboard navigation when enabled",
    remaining:
      "Android Window navigation moves through the stock chips and returns to the editor. On retained iOS 27.2 Fabric, stock and generic Views cannot take first responder. HID Left and Right on the first-responder editor-backed chip do not traverse the chips or return to the Combobox editor.",
    platformEvidence: chipFocusEvidence("276"),
  },
  {
    file: "src/combobox/chip/ComboboxChip.test.tsx",
    line: 318,
    title:
      "<Combobox.Chip /> › interaction behavior › returns focus to the input for activation, vertical navigation, and text entry",
    remaining:
      "Both Android key profiles transfer focus for Enter, Space, ArrowDown, ArrowUp and printable input. Only the two arrows open the list. On retained iOS 27.2 Fabric, the stock chip cannot become the initial responder. HID Enter, Space, vertical arrows and printable input on an editor-backed chip do not return focus to the Combobox editor or open the list from the vertical arrows.",
    platformEvidence: chipFocusEvidence("318"),
  },
);
const [typingScrollCase, inlineScrollCase] =
  dedicatedCases["autocomplete/root/AutocompleteRoot.test.tsx"][
    "autocomplete-viewport.native.test.tsx"
  ];
behaviorResiduals.push(
  {
    file: "src/autocomplete/root/AutocompleteRoot.test.tsx",
    title: typingScrollCase,
    remaining:
      "The renderer asserts the ScrollView command. The separate iOS collection replay verifies the physical reset to zero after native text entry, with the outer scroll position and editor focus preserved.",
  },
  {
    file: "src/autocomplete/root/AutocompleteRoot.test.tsx",
    title: inlineScrollCase,
    remaining:
      "The Android collection replay verifies twenty OS ArrowDown events, the corresponding highlights, and native scroll offsets. The iOS replay verifies the offsets after events delivered to the mounted editor handler. iOS hardware ArrowDown delivery remains unverified.",
  },
);
behaviorResiduals.push({
  file: "src/select/filter-root/SelectFilterRoot.test.tsx",
  title:
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › prop: readOnly and disabled › does not commit a highlighted option with Enter while read-only",
  remaining:
    "The public native input highlights the option and Enter keeps the popup open without committing. React Native's list host does not expose the browser's aria-readonly attribute.",
});
behaviorResiduals.push({
  file: "src/select/filter-root/SelectFilterRoot.test.tsx",
  title:
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › semantics › renders a combobox trigger that opens a dialog with a searchbox and a listbox",
  remaining:
    "Stock Android accessibility nodes expose a named dialog, editable searchbox, named list and four options. Mouse opening and ArrowDown give or preserve input focus on the searchbox. Native modal isolation hides the combobox trigger from discovery while open. The literal button, listbox, ARIA ID relations and tabindex attributes are browser assertions. Installed accessibility services and iOS remain open. See android-focus-scope/selection-filter-window.md.",
});
behaviorResiduals.push({
  file: "src/select/filter-root/SelectFilterRoot.test.tsx",
  title:
    "<Select.FilterProvider><Select.Root/></Select.FilterProvider> › semantics › leaves a plain select nested inside the popup unfiltered",
  remaining:
    "Android window focus enters the portaled nested Select without dismissing the outer popup. Selecting Name commits only the inner value, and the outer stock editor still filters France on zz. The held-open nonmodal control filters France while Name remains visible and independently selectable. The default nested modal isolates the outer accessibility subtree. Literal browser roles, installed delivery and iOS remain separate. See android-focus-scope/selection-filter-window.md.",
});

for (const title of menuPopupEntryCases) {
  const remaining = title.endsWith("plays the enter transition for a submenu opened by the user")
    ? "A native responder press opens the submenu and starts its registered RN Animated entry. Browser CSS activation and device paint frames are outside the renderer."
    : title.includes("controlled close interrupts")
      ? "The close interrupts a registered 300 ms RN Animated entry in progress and ignores its completion. The original CSS transition discovery and native device paint frames are outside the renderer."
      : title.includes("instantly") ||
          title.includes("instant type") ||
          title.includes("as instant")
        ? "The native renderer checks committed starting and instant state through the original sequence. Enter uses the Android host activation fixture and registered RN Animated entry. OS key delivery, device paint frames and CSS selector effects are outside the renderer."
        : "The renderer checks committed starting state and whether the registered RN Animated entry runs. Browser selector polling, CSS styling and device paint frames are outside the renderer.";
  behaviorResiduals.push({ file: `src/${menuPopupEntryFile}`, title, remaining });
}
for (const { file, suite, lines } of menuIndicatorEntries) {
  for (const [index, title] of menuIndicatorExitCases.entries()) {
    if (index === 0) continue;
    behaviorResiduals.push({
      file: `src/${file}`,
      line: lines[index],
      title: `${suite} › ${title}`,
      remaining:
        index === 1
          ? "The packed iPhone trace sees native Animated completion and a faded keepMounted host that remains connected. The browser test waits for the CSS animationend event."
          : "The packed iPhone trace observes the ending state, a fading sample and Fabric removal. The synchronous DOM ending attribute check and CSS keyframe discovery remain browser coverage.",
    });
  }
}

for (const title of menuPositionerNodeCases) {
  behaviorResiduals.push({
    file: `src/${menuPositionerFile}`,
    title: `<Menu.Positioner /> › ${title}`,
    remaining:
      "The mounted native ref replaces the DOM query in the same emitter log. Escape reaches the popup's native host handler in the renderer. OS delivery and native focus at dispatch are outside this case.",
  });
}

for (const [scene, { title, status }] of Object.entries(contextMenuPointer.upstream.mapped)) {
  const prefix = `${contextMenuSecondarySuite} › `;
  const remaining = contextMenuSecondaryCases[title.slice(prefix.length)];
  if (
    !title.startsWith(prefix) ||
    !remaining ||
    status !== "passed" ||
    contextMenuPointer.final.stockAndroid[scene]?.status !== "passed"
  ) {
    throw new Error(`Missing qualified ContextMenu pointer observations at line ${scene}`);
  }
  behaviorResiduals.push({
    file: `src/${contextMenuRootFile}`,
    line: Number(scene),
    title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status,
      nativeFile: contextMenuPointer.fixture,
      receipt: "android-focus-scope/context-menu-pointer-observations.json",
      scene,
    },
  });
}

for (const { file, suite, cases } of [
  { file: submenuVoiceOverPath, suite: submenuVoiceOverSuite, cases: submenuVoiceOverCases },
  { file: submenuTriggerPath, suite: submenuTriggerSuite, cases: submenuTriggerRemainingCases },
  {
    file: submenuScreenReaderPath,
    suite: submenuScreenReaderSuite,
    cases: submenuScreenReaderCases,
  },
]) {
  for (const [title, remaining] of Object.entries(cases)) {
    behaviorResiduals.push({ file: `src/${file}`, title: `${suite} › ${title}`, remaining });
  }
}

for (const [scene, { line, title, status }] of Object.entries(
  contextMenuRelease.candidate.scenes,
)) {
  if (line === null) continue;
  if (status !== "passed" || !contextMenuRelease.candidate.jvmPassed) {
    throw new Error(`Missing Android ContextMenu release observations at line ${line}`);
  }
  behaviorResiduals.push({
    file: contextMenuRelease.upstreamFile,
    line,
    title,
    remaining:
      "The secondary contact and its timed release are verified in the stock Android Activity. Mouse delivery in an installed Fabric app and the browser document mouseup listener remain open.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status,
      nativeFile: contextMenuRelease.nativeFile,
      receipt: "android-focus-scope/context-menu-release-observations.json",
      scene,
    },
  });
}

const androidCompositionFile = "combobox/input/ComboboxInput.android.test.tsx";
const androidCompositionTitle =
  "<Combobox.Input /> on Android › propagates changes during Android composition";
dedicatedCases[androidCompositionFile] = {
  "combobox-composing-editor.native.test.tsx": [androidCompositionTitle],
};
behaviorResiduals.push({
  file: `src/${androidCompositionFile}`,
  title: androidCompositionTitle,
  remaining:
    "A mounted Android InputConnection produces stock TextInput changes while the marked spans are active. The packed Combobox publishes both the initial and replacement edits. Browser compositionStart and delivery by an installed IME remain outside this replay.",
});

const closedControlledPositioner =
  "<Combobox.Positioner /> › should not lock body scroll when controlled value={[]} triggers a re-render";
dedicatedCases["combobox/positioner/ComboboxPositioner.test.tsx"][
  "combobox-touch-scroll-lock.native.test.tsx"
] = [closedControlledPositioner];
behaviorResiduals.push({
  file: "src/combobox/positioner/ComboboxPositioner.test.tsx",
  title: closedControlledPositioner,
  remaining:
    "Two distinct native commits with fresh empty arrays leave the positioner unmounted and the page enabled. With an explicitly retained positioner the same background contact also produces no blocking responder. HTML overflow styles and physical page movement in this closed configuration remain open.",
});
if (process.env.RNBASE_COMBOBOX_HELD_RELEASE_EXCHANGE) {
  nativeContracts["combobox-held-release-window.native.test.tsx"] = Object.fromEntries(
    [
      ...comboboxHeldRelease.cases,
      ...comboboxHeldRelease.windowDragCases,
      ...comboboxHeldRelease.responderControls,
      ...comboboxHeldRelease.windowBoundaryCases,
    ].map(({ title }) => [title, 1]),
  );
}
if (process.env.RNBASE_COMBOBOX_CHIPS_MOUSE_EXCHANGE) {
  nativeContracts["combobox-chips-mouse-window.native.test.tsx"] = Object.fromEntries(
    require("#combobox-chips-mouse-cases").cases.map(({ title }) => [title, 1]),
  );
}
nativeContracts["combobox-touch-scroll-lock.native.test.tsx"][
  "leaves the enclosing ScrollView free when the closed controlled positioner is kept mounted"
] = 1;

const {
  nativeFile: anchoredTouchFile,
  menuFile,
  menuRows,
  menubarFile,
  menubarRows,
} = anchoredTouchScroll;
dedicatedCases[menubarFile] = {
  ...dedicatedCases[menubarFile],
  "menubar-touch-scroll.native.test.tsx": menubarRows,
};
behaviorResiduals.push(
  ...menubarRows.map(({ title }) => ({
    file: `src/${menubarFile}`,
    title,
    remaining:
      "The renderer verifies touch ownership, and the retained iPhone measures stock page scrolling through the menubar triggers and bar cutout for wide, narrow, and handed-off menus. Browser document lock styles and other platform input routes remain open.",
  })),
);
nativeContracts["menubar-touch-scroll.native.test.tsx"] = {
  "lets the page pan on the bar beneath a wide nonmodal menu": 1,
  "leaves an inline menu free to scroll inside the locked menubar cutout": 1,
};
dedicatedCases[menuFile][anchoredTouchFile] = menuRows;
behaviorResiduals.push({
  file: "src/menu/filter-root/MenuFilterRoot.test.tsx",
  line: 4779,
  title:
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › canceling changes › stays closed when onOpenChange is canceled",
  remaining:
    "The API 35 Window sends one trigger-press request per primary mouse gesture. The first veto keeps the trigger collapsed and the popup hidden through compatibility release, and a fresh gesture opens once. The browser role query and installed input delivery remain separate.",
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popover-toolbar-window.native.test.tsx",
    scenarios: ["menu-mouse-veto-open"],
    receipt: "android-focus-scope/filter-mouse-open-veto.md",
  },
});
behaviorResiduals.push(...anchoredTouchScroll.residuals(menuFile, menuRows));
nativeContracts[anchoredTouchFile] = {
  "does not hold a nonmodal %s trigger contact": 2,
  "leaves the parent %s trigger unheld while its nested Popover is open": 2,
};

module.exports = {
  behaviorCases,
  behaviorGaps,
  behaviorResiduals,
  comboboxPopupInstantWindowCases,
  dedicatedCases,
  nativeContracts,
};
