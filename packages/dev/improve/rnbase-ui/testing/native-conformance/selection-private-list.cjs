const mouseWindow = require("#private-list-mouse-observations");

const separatorFile = "utils/listbox-separator/ListboxSeparator.test.tsx";
const typeaheadFile = "utils/popups/interactions/useTypeahead.test.tsx";
const navigationFile = "utils/popups/interactions/useListNavigation.test.tsx";
const webkitFile = "utils/popups/interactions/useListNavigation.webkit.test.tsx";
const nativeSeparator =
  "../node_modules/@rnbase-ui/react/dist/native/utils/listbox-separator/ListboxSeparator.js";

const separatorTitles = {
  "<ListboxSeparator /> › prop: orientation › sets data-orientation to $orientation": [
    "horizontal",
    "vertical",
  ].map(
    (orientation) =>
      `<ListboxSeparator /> › prop: orientation › sets data-orientation to ${orientation}`,
  ),
  "<ListboxSeparator /> › %s › exposes the listbox separator behavior": [
    "Autocomplete",
    "Combobox",
    "Select",
  ].map(
    (name) => `<ListboxSeparator /> › ${name}.Separator › exposes the listbox separator behavior`,
  ),
};

const behaviorCases = {
  [separatorFile]: {
    importReplacements: { "./ListboxSeparator": nativeSeparator },
    coverageScope: "native-internal",
    exactParameterTitles: (_node, title) => separatorTitles[title] ?? [title],
  },
};

const typeaheadTitles = [
  "passes the matching keydown event to onMatch",
  "rapidly focuses list items when they start with the same letter",
  "bails out of rapid focus of first letter if the list contains a string that starts with two of the same letter",
  "starts from the current activeIndex and correctly loops (strict: %s)",
  "capslock characters continue to match",
  "does not depend on locale-sensitive lowercasing",
  "matches when focus is within reference",
  "matches when focus is within floating",
  "onTyping is called with typing activity",
  "onTyping is called when the popup closes without moving focus",
  "skips hidden items when matching with elementsRef",
  "does not let hidden double-letter items block rapid cycling with elementsRef",
  "skips visibility:hidden items when matching with elementsRef",
].map((title) => `useTypeahead › ${title}`);

const listNavigationTitle = (title) => `useListNavigation › ${title}`;
const listNavigationTitles = [
  "does not add role-dependent aria-orientation",
  "opens on ArrowDown and focuses first item",
  "opens on ArrowUp and focuses last item",
  "navigates down on ArrowDown",
  "navigates up on ArrowUp",
  "skips disabled item on initial navigation",
  "skips items hidden with CSS in navigation",
  "skips visibility:hidden items in navigation",
  "resets indexRef to -1 upon close",
  "prop: loopFocus › ArrowDown looping",
  "prop: loopFocus › ArrowUp looping",
  "prop: orientation › navigates down on ArrowRight",
  "prop: orientation › navigates up on ArrowLeft",
  "prop: rtl › navigates down on ArrowLeft",
  "prop: rtl › navigates up on ArrowRight",
  "prop: focusItemOnOpen › focuses the first item on click when true",
  "prop: focusItemOnOpen › does not focus the first item on click when false",
  "allowEscape + virtual › when true",
  "allowEscape + virtual › when false",
  "allowEscape + virtual › true - onNavigate is called with `null` when escaped",
  "reference focus › clears ordinary item focus when the open reference receives focus",
  "prop: openOnArrowKeyDown › opens on ArrowDown when true",
  "prop: openOnArrowKeyDown › opens on ArrowUp when true",
  "prop: openOnArrowKeyDown › does not open on ArrowDown when false",
  "prop: openOnArrowKeyDown › does not open on ArrowUp when false",
  "prop: disabledIndices › indices are skipped in focus order",
  "prop: focusItemOnHover › cancels pending item focus when the pointer leaves before focus lands",
  "prop: focusItemOnHover › true - focuses item on hover and syncs the active index",
  "prop: focusItemOnHover › true - syncs an item on hover when activeIndex is null but selectedIndex matches",
  "prop: focusItemOnHover › false - does not focus item on hover and does not sync the active index",
  "prop: focusItemOnHover › clears the active item when the pointer leaves a clipped container while still within the item bounds",
  "grid navigation › ArrowDown focuses first item",
  "grid navigation › focuses first non-disabled item in grid",
  "grid navigation › focuses next item using ArrowRight key, skipping disabled items",
  "grid navigation › focuses previous item using ArrowLeft key, skipping disabled items",
  "grid navigation › skips row and remains on same column when pressing ArrowDown",
  "grid navigation › skips row and remains on same column when pressing ArrowUp",
  "grid navigation › loops on the same column with ArrowDown",
  "grid navigation › loops on the same column with ArrowUp",
  'grid navigation › does not leave row with "both" orientation while looping',
  "grid navigation › looping works on last row",
  "grid navigation › wraps ArrowUp to the last row in the full list for virtualized rows",
  "grid navigation › clamps ArrowUp to the last item in a partial last row for virtualized rows",
  "grid navigation › clamps ArrowDown into a partial last row for virtualized rows",
  "grid navigation › does not wrap ArrowUp when loopFocus is false for virtualized rows",
  "grid navigation › still clamps ArrowDown into a partial last row when loopFocus is false",
  "grid navigation › falls back left in a partial last row when the preferred candidate is disabled",
  "grid navigation › falls back left when the preferred candidate is hidden",
  "grid navigation in a multi-column grid with disabled items › focuses first non-disabled item in grid",
  "grid navigation in a multi-column grid with disabled items › with rtl $rtl › focuses next item using $arrowToEnd key, skipping disabled items",
  "grid navigation in a multi-column grid with disabled items › with rtl $rtl › focuses previous item using $arrowToStart key, skipping disabled items",
  "grid navigation in a multi-column grid with disabled items › with rtl $rtl › looping works on last row",
  "grid navigation with changing list items",
  "grid navigation with disabled list items",
  "selectedIndex changing does not steal focus",
  "focus management in nested lists",
  "keyboard navigation in nested menus lists",
  "keyboard navigation in nested menus with different orientation",
  "Home or End key press is ignored for typeable combobox reference",
].map(listNavigationTitle);
const scrollTitle = listNavigationTitle(
  "prop: selectedIndex › scrolls the selected item into view on open",
);
const selectionFocusTitle = listNavigationTitle("selectedIndex changing does not steal focus");
const selectionWindowSuite = "private-list-selection-window.native.test.tsx";

// Exact declarations exercised by the mounted Android exchange in android-focus-scope.
const windowNavigationLines = {
  183: "does not add role-dependent aria-orientation",
  194: "opens on ArrowDown and focuses first item",
  204: "opens on ArrowUp and focuses last item",
  214: "navigates down on ArrowDown",
  240: "navigates up on ArrowUp",
  266: "skips disabled item on initial navigation",
  291: "skips items hidden with CSS in navigation",
  444: "prop: loopFocus › ArrowDown looping",
  470: "prop: loopFocus › ArrowUp looping",
  498: "prop: orientation › navigates down on ArrowRight",
  524: "prop: orientation › navigates up on ArrowLeft",
  552: "prop: rtl › navigates down on ArrowLeft",
  578: "prop: rtl › navigates up on ArrowRight",
  686: "reference focus › clears ordinary item focus when the open reference receives focus",
  732: "prop: disabledIndices › indices are skipped in focus order",
  898: "grid navigation › ArrowDown focuses first item",
  909: "grid navigation › focuses first non-disabled item in grid",
  918: "grid navigation › focuses next item using ArrowRight key, skipping disabled items",
  935: "grid navigation › focuses previous item using ArrowLeft key, skipping disabled items",
  953: "grid navigation › skips row and remains on same column when pressing ArrowDown",
  968: "grid navigation › skips row and remains on same column when pressing ArrowUp",
  986: "grid navigation › loops on the same column with ArrowDown",
  1004: "grid navigation › loops on the same column with ArrowUp",
  1024: 'grid navigation › does not leave row with "both" orientation while looping',
  1049: "grid navigation › looping works on last row",
  1197: "grid navigation in a multi-column grid with disabled items › focuses first non-disabled item in grid",
  1210: "grid navigation in a multi-column grid with disabled items › with rtl $rtl › focuses next item using $arrowToEnd key, skipping disabled items",
  1250: "grid navigation in a multi-column grid with disabled items › with rtl $rtl › focuses previous item using $arrowToStart key, skipping disabled items",
  1296: "grid navigation in a multi-column grid with disabled items › with rtl $rtl › looping works on last row",
};
const windowNavigationTitles = new Set(
  Object.values(windowNavigationLines).map(listNavigationTitle),
);

const stationaryPointerSuite = "private-list-stationary-pointer.native.test.tsx";
const stationaryPointerTitles = [
  "ignores stationary mousemove events fired when the list scrolls beneath the pointer",
  "keeps keyboard modality when a stationary pointermove fires on the floating element",
].map((name) => `useListNavigation (WebKit) › ${name}`);

const dedicatedCases = {
  [webkitFile]: { [stationaryPointerSuite]: stationaryPointerTitles },
  [navigationFile]: {
    "private-list-navigation.native.test.tsx": listNavigationTitles,
    "private-list-scroll.native.test.tsx": [scrollTitle],
  },
  [typeaheadFile]: { "private-typeahead.native.test.tsx": typeaheadTitles },
};

const behaviorResiduals = [
  [
    "capslock characters continue to match",
    "The packed API 35 window passes CapsLock down and up with the modeled Android lock bit and verifies uppercase and lowercase matches through generic and registered key delivery. Physical keyboard lock state and installed delivery remain open.",
  ],
  [
    "matches when focus is within reference",
    "The packed API 35 window verifies that a key from the focused read-only editor reaches the reference with generic key delivery enabled. Generic-off verifies the registered non-editor reference route. The read-only editor receives no printable key event in that older configuration.",
  ],
  [
    "matches when focus is within floating",
    "The packed API 35 window verifies editor-to-row focus and the retained query across native blur in generic and registered key delivery. The highlighted row advances while its original focused sibling retains native focus. Installed delivery and browser focus semantics remain open.",
  ],
  [
    "skips visibility:hidden items when matching with elementsRef",
    "Checks a registered hidden native item that still has a layout slot. React Native styles do not have CSS visibility semantics.",
  ],
].map(([title, remaining]) => ({
  file: `src/${typeaheadFile}`,
  title: `useTypeahead › ${title}`,
  remaining,
}));

behaviorResiduals.push(
  ...stationaryPointerTitles.map((title) => ({
    file: `src/${webkitFile}`,
    title,
    remaining:
      "Stock Fabric delivers mouse samples at identical window coordinates on different targets after keyboard opening. The replay checks highlight ownership and native focus commands, then moves the mouse ten points. The browser uses WebKit-generated zero-delta events during scrolling. OS event generation and actual focus remain outside this renderer.",
  })),
);

const focusRequests =
  "Checks active state and imperative focus commands on registered native refs. Native focus ownership and hardware delivery require a device.";
const nestedFocus =
  "Replays the JSDOM-guarded key sequence against real nested native interaction stores. The renderer observes focus requests and dispatches through their requested hosts. Native bubbling, focus ownership and restoration require a device.";
const navigationResiduals = new Map(
  [
    [
      "skips visibility:hidden items in navigation",
      focusRequests +
        " Native has no CSS visibility property. The fixture registers a hidden but laid-out host.",
    ],
    ["focus management in nested lists", nestedFocus],
    ["keyboard navigation in nested menus lists", nestedFocus],
    ["keyboard navigation in nested menus with different orientation", nestedFocus],
    [
      "Home or End key press is ignored for typeable combobox reference",
      "The public native Combobox keeps focus in its TextInput. Checks its key adapter, highlighted host and active descendant through the same key sequence. Actual caret and hardware focus delivery require a device.",
    ],
  ].map(([title, remaining]) => [listNavigationTitle(title), remaining]),
);

const sparseStateOnlyTitles = new Set(
  [
    "wraps ArrowUp to the last row in the full list for virtualized rows",
    "clamps ArrowUp to the last item in a partial last row for virtualized rows",
    "clamps ArrowDown into a partial last row for virtualized rows",
    "does not wrap ArrowUp when loopFocus is false for virtualized rows",
    "still clamps ArrowDown into a partial last row when loopFocus is false",
    "falls back left in a partial last row when the preferred candidate is disabled",
    "falls back left when the preferred candidate is hidden",
  ].map((title) => listNavigationTitle(`grid navigation › ${title}`)),
);

for (const title of listNavigationTitles) {
  if (navigationResiduals.has(title) || windowNavigationTitles.has(title)) continue;
  if (
    / › (resets indexRef|allowEscape \+ virtual|prop: openOnArrowKeyDown)/.test(title) ||
    sparseStateOnlyTitles.has(title)
  )
    continue;
  navigationResiduals.set(title, focusRequests);
}
navigationResiduals.set(
  scrollTitle,
  "Checks the public native Select's scrollTo command on open for the selected first item outside the supplied native viewport. The actual ScrollView position and frame timing require a device.",
);

const mouseResiduals = {
  606: "Stock Android releases a primary mouse click on the reference. Row zero selects before the frame and takes Android focus on the next frame through the shipped popup focus bridge.",
  614: "The same primary click leaves the active index empty and sends no navigation. The mounted window never focuses row zero through either frame.",
  746: "A stock mouse leave reaches row zero before its deferred focus command. The first frame clears the active index and calls onNavigate(null). No focus command or native focus reaches the row or popup.",
  801: "The real hit targets a nested View while the item is currentTarget. Row one selects, navigates and takes Android focus. Moving to bare popup space defers the clear and then focuses the popup.",
  813: "A selected index of one leaves the active index empty before hover. Stock mouse movement over the child targets its owning row for navigation, active index and native focus.",
  825: "The matched mouse enter and move reach the same physical child with hover focus disabled. No navigation, active row or native item focus follows.",
  835: "The stock mounted Android View clips row one. Moving across the clip emits a leave even though the point is inside the row frame. The deferred callback clears navigation and focus returns to the popup.",
};
for (const [scene, { title, status }] of Object.entries(mouseWindow.upstream.mapped)) {
  const native = mouseResiduals[scene];
  if (
    !native ||
    !listNavigationTitles.includes(title) ||
    status !== "passed" ||
    mouseWindow.withFocusBridge[scene]?.status !== "passed"
  ) {
    throw new Error(`Missing private list mouse observations at line ${scene}`);
  }
  navigationResiduals.delete(title);
  behaviorResiduals.push({
    file: `src/${navigationFile}`,
    title,
    line: Number(scene),
    remaining: `${native} Raw stock View commands leave the window unfocused in this touch-mode sequence. Browser event scheduling and installed-device delivery remain open.`,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status,
      nativeFile: mouseWindow.fixture,
      receipt: "android-focus-scope/private-list-mouse-observations.json",
      scene,
    },
  });
}
navigationResiduals.delete(selectionFocusTitle);
behaviorResiduals.push({
  file: `src/${navigationFile}`,
  title: selectionFocusTitle,
  line: 1398,
  remaining:
    "The open private list starts with native focus on Blueberry and active index one. In both API 35 key profiles a stock reference focus and click select index one without a new focus request. The same mounted reference holds focus through another selection, and an already focused item also keeps focus when only selection changes. Browser click and animation-frame sequencing and installed React Native delivery remain separate.",
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: selectionWindowSuite,
    receipt: "android-focus-scope/private-list-selection.md",
    scene: "1398",
  },
});
const emojiGridWindow = "private-emoji-grid-window.native.test.tsx";
const emojiGridCases = [
  {
    line: 1310,
    title: "grid navigation with changing list items",
    scenes: ["1310-appl"],
    remaining:
      "A primary Android click opens the portaled picker. The nonmodal manager focuses the stock search editor with a working input connection. Hardware typing filters to apple and pineapple, and both Down presses keep the same editor focused with a numeric virtual active index. The browser focus and data-active-index assertions and installed delivery remain open.",
  },
  {
    line: 1340,
    title: "grid navigation with disabled list items",
    scenes: ["1340-o", "1340-fresh"],
    remaining:
      "The same mounted editor retains input focus through native typing and virtual navigation. Typing o leaves orange disabled and inactive. A fresh open and Down, Down, Right, Up make cherry active while Android still reports it unselected. Browser data-active and installed input delivery remain open.",
  },
];
for (const { line, title, scenes, remaining } of emojiGridCases) {
  const exactTitle = listNavigationTitle(title);
  navigationResiduals.delete(exactTitle);
  behaviorResiduals.push({
    file: `src/${navigationFile}`,
    title: exactTitle,
    line,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: emojiGridWindow,
      receipt: "android-focus-scope/private-emoji-grid.md",
      scenes,
    },
  });
}
for (const [title, remaining] of navigationResiduals) {
  behaviorResiduals.push({ file: `src/${navigationFile}`, title, remaining });
}

function privateListDisposition(file, title) {
  if (file === `src/${webkitFile}` && stationaryPointerTitles.includes(title)) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: [title],
    };
  }
  if (file === `src/${typeaheadFile}` && typeaheadTitles.includes(title)) {
    return {
      coverageScope: "native-internal",
      exactNativeTitles: true,
      nativeTitleVariants: title.includes("%s")
        ? [false, true].map((strict) => title.replace("%s", String(strict)))
        : [title],
    };
  }
  if (file === `src/${navigationFile}`) {
    if (listNavigationTitles.includes(title) || title === scrollTitle) {
      return {
        coverageScope: "native-internal",
        exactNativeTitles: true,
        nativeTitleVariants: title.includes("$rtl")
          ? [false, true].map((rtl) =>
              title
                .replace("$rtl", String(rtl))
                .replace("$arrowToStart", rtl ? "ArrowRight" : "ArrowLeft")
                .replace("$arrowToEnd", rtl ? "ArrowLeft" : "ArrowRight"),
            )
          : [title],
      };
    }
  }
  return undefined;
}

function privateListApiImport(file, fixture, importPath) {
  return file === `src/${separatorFile}` &&
    fixture === "ListboxSeparator" &&
    importPath === "./ListboxSeparator"
    ? nativeSeparator
    : undefined;
}

module.exports = {
  behaviorCases,
  behaviorResiduals,
  dedicatedCases,
  privateListApiImport,
  privateListDisposition,
  nativeContracts: {
    ...(process.env.RNBASE_PRIVATE_EMOJI_GRID_EXCHANGE && {
      [emojiGridWindow]: Object.fromEntries(
        [...emojiGridCases.flatMap(({ scenes }) => scenes), "explicit-opt-out"].map((id) => [
          `mounted private EmojiPicker ${id}`,
          1,
        ]),
      ),
    }),
    ...(process.env.RNBASE_PRIVATE_LIST_SELECTION_EXCHANGE && {
      [selectionWindowSuite]: {
        [selectionFocusTitle]: 1,
        [listNavigationTitle("moves real item focus on ArrowDown without changing selection")]: 1,
      },
    }),
    "private-list-navigation-window.native.test.tsx": Object.fromEntries(
      Object.entries(windowNavigationLines).flatMap(([line, title]) =>
        (title.includes("$rtl") ? [`${line}-false`, `${line}-true`] : [line]).map((id) => [
          `Android list navigation window: ${id}`,
          1,
        ]),
      ),
    ),
    [stationaryPointerSuite]: {
      "lets a mouse with no previous sample take focus on its first item move": 1,
      "keeps different mouse pointer IDs independent at the same coordinates": 1,
      "preserves the public Menu keyboard highlight when a stationary move changes targets": 1,
    },
    "private-list-navigation.native.test.tsx": {
      "native pending list focus › keeps initial focus pending across touch leave and transitions between items": 1,
      "native pending list focus › lets %s supersede the pending initial item focus": 2,
      "native pending list focus › ignores a retired focus callback after closing and reopening": 1,
    },
  },
};
