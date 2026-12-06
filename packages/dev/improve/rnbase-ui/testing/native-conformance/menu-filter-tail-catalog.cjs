const root = "menu/filter-root/MenuFilterRoot.test.tsx";
const scoping = "menu/filter-root/MenuFilterRoot.scoping.test.tsx";
const fixture = "menu-filter-tail.native.test.tsx";
const provider = "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider>";
const independent = "independent menu focus inside a filterable menu";
const withProvider = (name) => `${provider} › ${name}`;
const filtering = (name) => withProvider(`filtering › ${name}`);
const focusNavigation = (name) => `${independent} › focus navigation › ${name}`;

const allReturnCases = [
  ...["plain", "filtered"].flatMap((kind) =>
    [
      ["ArrowRight", "ArrowLeft"],
      ["ArrowRight", "Shift+Tab"],
      ["Enter", "Escape"],
    ].map(([open, close]) => ({ id: `6123-${kind}-${open}-${close}`, kind, open, close })),
  ),
  { id: "4384-hover-leave-trigger", kind: "hover-ownership-trigger", close: "" },
  { id: "4395-hover-leave-popup", kind: "hover-ownership-popup", close: "" },
  { id: "4407-hover-query-reset", kind: "hover-ownership-query", close: "" },
  { id: "ownership-stock-hover", kind: "hover-ownership-stock", close: "" },
  { id: "1962-keyboard-and-hover", kind: "submenu-pointer", close: "" },
  { id: "52-checkbox-drag-release", kind: "drag-checkbox", close: "" },
  { id: "checkbox-drag-early", kind: "drag-early", close: "" },
  { id: "checkbox-drag-cancel", kind: "drag-cancel", close: "" },
  { id: "checkbox-drag-other-target", kind: "drag-other", close: "" },
  { id: "checkbox-drag-open-veto", kind: "drag-veto", close: "" },
  { id: "checkbox-legacy-click", kind: "drag-legacy", close: "" },
  { id: "submenu-without-pointer-events", kind: "submenu-stock", close: "" },
  { id: "3955-link-control-enter", kind: "link-control", close: "" },
  { id: "link-meta-shift-enter", kind: "link-meta-shift", close: "" },
  { id: "link-without-highlight", kind: "link-no-highlight", close: "" },
  { id: "link-plain-enter", kind: "link-plain", close: "" },
  { id: "link-caller-key-veto", kind: "link-veto", close: "" },
  { id: "3682-item-mouse-down", kind: "item-down", close: "" },
  { id: "942-independent-return", kind: "independent-return", close: "Shift+Tab" },
  { id: "independent-focus-redirect", kind: "independent-redirect", close: "Shift+Tab" },
  { id: "independent-close-veto", kind: "independent-veto", close: "Shift+Tab" },
  { id: "hover-without-pointer-events", kind: "method-hover-disabled", close: "" },
  { id: "1063-open-hover", kind: "method-hover", close: "" },
  { id: "1072-open-accessibility", kind: "method-accessibility", close: "" },
  { id: "1173-open-touch", kind: "method-touch", close: "" },
  { id: "1085-scoped-modal", kind: "forward-modal", close: "Tab" },
  { id: "scoped-clear-render", kind: "forward-clear-render", close: "Tab" },
  { id: "scoped-clear-opt-in", kind: "forward-clear-opt-in", close: "Tab" },
  { id: "1103-scoped-clear", kind: "forward-clear", close: "Tab" },
  { id: "1157-scoped-nonmodal", kind: "forward-nonmodal", close: "Tab" },
  { id: "926-forward-root", kind: "forward-root", close: "Tab" },
  { id: "1288-forward-submenu", kind: "forward-submenu", open: "ArrowRight", close: "Tab" },
  { id: "1347-forward-mouse", kind: "forward-mouse", open: "mouse", close: "Tab" },
  { id: "1416-click-filter", kind: "click-filter", open: "mouse", close: "" },
  { id: "click-opening-veto", kind: "click-veto", open: "mouse", close: "" },
  { id: "forward-auxiliary", kind: "forward-auxiliary", close: "Tab" },
  { id: "parent-editor-forward", kind: "forward", close: "Tab" },
  { id: "editor-key-veto", kind: "key-veto", close: "Shift+Tab" },
  { id: "5790-root", kind: "root", close: "Shift+Tab" },
  { id: "5816-root-veto", kind: "veto", close: "Shift+Tab" },
];
const returnCaseFilter = new RegExp(process.env.RNBASE_MENU_FILTER_RETURN_FILTER ?? ".");
const returnCases = allReturnCases.filter(
  ({ id, kind }) =>
    returnCaseFilter.test(id) &&
    (!kind.startsWith("drag-") ||
      (kind === "drag-legacy") ===
        (process.env.RNBASE_MENU_FILTER_RETURN_LEGACY_MOUSE === "true" &&
          process.env.RNBASE_MENU_FILTER_RETURN_POINTER === "false")) &&
    (!kind.startsWith("hover-ownership-") ||
      (kind === "hover-ownership-stock") ===
        (process.env.RNBASE_MENU_FILTER_RETURN_POINTER === "false")) &&
    (kind !== "submenu-pointer" || process.env.RNBASE_MENU_FILTER_RETURN_POINTER !== "false") &&
    (kind !== "submenu-stock" || process.env.RNBASE_MENU_FILTER_RETURN_POINTER === "false") &&
    (kind !== "method-hover" || process.env.RNBASE_MENU_FILTER_RETURN_POINTER !== "false") &&
    (kind !== "method-hover-disabled" ||
      process.env.RNBASE_MENU_FILTER_RETURN_POINTER === "false") &&
    (!(
      kind.startsWith("forward-") ||
      kind.startsWith("click-") ||
      kind.startsWith("method-") ||
      kind.startsWith("independent-") ||
      kind.startsWith("hover-ownership-") ||
      kind.startsWith("submenu-") ||
      kind.startsWith("drag-") ||
      kind.startsWith("link-") ||
      kind === "item-down"
    ) ||
      process.env.RNBASE_MENU_FILTER_RETURN_YOGA),
);

function returnEvidence(line) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "menu-filter-return-window.native.test.tsx",
    receipt: "android-focus-scope/menu-filter-return.md",
    scenes: allReturnCases.filter(({ id }) => id.startsWith(line + "-")).map(({ id }) => id),
  };
}

const cases = {
  [root]: [
    [
      52,
      withProvider("keeps input focus after selecting an item by drag release"),
      undefined,
      withProvider("keeps input focus after a delayed native checkbox press"),
      returnEvidence(52),
    ],
    [
      861,
      filtering("does not highlight the first item while closing from the trigger with a pointer"),
      "The renderer moves focus to the trigger before pressing it and checks the retained popup across two frames. The browser's CSS exit animation and Safari pointer focus sequencing remain separate.",
    ],
    [
      926,
      filtering("moves focus past the menu when tabbing from the input"),
      undefined,
      undefined,
      returnEvidence(926),
    ],
    [
      1288,
      filtering(
        "closes a filterable submenu and moves focus to the next element when tabbing forward",
      ),
      undefined,
      undefined,
      returnEvidence(1288),
    ],
    [
      1347,
      filtering("closes a pointer-opened filterable submenu and moves focus forward when tabbing"),
      "Android Window Tab moves from the mouse-opened submenu editor to the field after Actions while the popup remains mounted. The native exit finishes through the public unmount action. The browser opacity transition remains unmeasured.",
      undefined,
      returnEvidence(1347),
    ],
    [
      1962,
      filtering("focuses the input when a filterable submenu opens with the keyboard"),
      "API 35 opens the submenu with hardware key events and retains the focused editor and input connection through mouse hover and keyboard navigation. Idle hover requires RN pointer dispatch. Literal browser active-descendant and highlighted attributes remain unverified.",
      undefined,
      returnEvidence(1962),
    ],
    [
      3682,
      withProvider("preserves input focus on item presses"),
      "A primary Android mouse press leaves the same editor and input connection focused while held, then activates Rename once on release in both pointer configurations. The literal cancelable DOM mousedown flag remains browser-specific.",
      undefined,
      returnEvidence(3682),
    ],
    [
      3955,
      withProvider("preserves modifiers when the input activates a link item"),
      undefined,
      undefined,
      returnEvidence(3955),
    ],
    [
      4279,
      withProvider(
        "server-side rendering › shows the empty state after hydration when no items are rendered",
      ),
      "The public native package server-renders without the empty contents and shows them after a separate native renderer mount. React DOM hydration and DOM serialization remain browser assertions.",
    ],
    [
      4912,
      withProvider(
        "IME composition › filters on the committed text, not the composition in progress",
      ),
      "The registered Android filter editor displays marked にほ and 日本 while both items remain visible and the public query callback stays silent. A stock unchanged finish clears the span and the bridge commits 日本 once, leaving only 日本語 visible in both key modes. Installed Fabric and keyboard delivery, iOS, and the browser composition events remain unverified.",
      "filters the native query on the committed Japanese edit",
      {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "menu-filter-composition-window.native.test.tsx",
        receipt: "android-focus-scope/menu-filter-composition.md",
        scenes: ["4912-default", "4912-generic"],
      },
    ],
    [
      5114,
      withProvider(
        "accessible names › points aria-controls at the id of a server-created render element",
      ),
    ],
    [
      5790,
      withProvider(
        "leaving the menu › closes and returns focus to the trigger on Shift+Tab from the input",
      ),
      undefined,
      undefined,
      returnEvidence(5790),
    ],
  ],
  [scoping]: [
    [
      942,
      `${independent} › returns to its own trigger on Shift+Tab`,
      undefined,
      undefined,
      returnEvidence(942),
    ],
    [
      1063,
      focusNavigation("does not trap a hover-opened popup"),
      "An API 35 mouse hover opens the Menu and leaves the external editor exposed to accessibility when RN pointer dispatch is enabled. With pointer dispatch disabled, the same MotionEvent emits no public hover and the Menu stays closed.",
      undefined,
      returnEvidence(1063),
    ],
    [
      1072,
      focusNavigation("does not trap a popup opened by an assistive technology click"),
      undefined,
      undefined,
      returnEvidence(1072),
    ],
    [
      1085,
      focusNavigation("lets Tab leave a modal filterable popup and closes it"),
      undefined,
      undefined,
      returnEvidence(1085),
    ],
    [
      1103,
      focusNavigation("skips Clear when tabbing out of the popup"),
      "With a nonempty filter, the stock Android Window skips Clear on Tab and focuses the next editor. The literal HTML tabindex attribute remains a browser assertion.",
      undefined,
      returnEvidence(1103),
    ],
    [
      1157,
      focusNavigation("lets Tab leave the popup with modal={false}"),
      undefined,
      undefined,
      returnEvidence(1157),
    ],
    [
      1173,
      focusNavigation("does not trap a menu opened by touch"),
      "The Android Window receives the finger contact, opens on release, leaves the editor unfocused, and exposes the external field in both pointer profiles. The browser original opens on the compatibility mousedown before release.",
      undefined,
      returnEvidence(1173),
    ],
  ],
};

const dedicatedCases = Object.fromEntries(
  Object.entries(cases).map(([file, rows]) => [
    file,
    {
      [fixture]: rows.map(([line, title, remaining, nativeTitle, platformEvidence]) =>
        platformEvidence && !remaining
          ? { line, title, ...(nativeTitle && { nativeTitle }), platformEvidence }
          : nativeTitle
            ? { title, nativeTitle }
            : title,
      ),
    },
  ]),
);
const behaviorResiduals = Object.entries(cases).flatMap(([file, rows]) =>
  rows.flatMap(([line, title, remaining, , platformEvidence]) =>
    remaining
      ? [
          {
            file: `src/${file}`,
            line,
            title,
            remaining,
            ...(platformEvidence && { platformEvidence }),
          },
        ]
      : [],
  ),
);
const compositionCases = [
  { id: "4912-default", generic: false, kind: "original" },
  { id: "4912-generic", generic: true, kind: "original" },
  { id: "ordinary", generic: false, kind: "ordinary" },
  ...(process.env.RNBASE_MENU_FILTER_LEGACY_BRIDGE
    ? []
    : [
        { id: "2791-default", generic: false, kind: "candidate-enter" },
        { id: "2791-generic", generic: true, kind: "candidate-enter" },
        { id: "2826-default", generic: false, kind: "candidate-submenu" },
        { id: "2826-generic", generic: true, kind: "candidate-submenu" },
        { id: "marked-space-default", generic: false, kind: "candidate-space" },
        { id: "marked-space-generic", generic: true, kind: "candidate-space" },
        { id: "blur-cancel", generic: false, kind: "blur" },
        { id: "draft-veto", generic: false, kind: "draft-veto" },
        { id: "query-veto", generic: true, kind: "query-veto" },
      ]),
];

const nativeContracts = {
  ...(process.env.RNBASE_MENU_FILTER_RETURN_EXCHANGE && {
    "menu-filter-return-window.native.test.tsx": Object.fromEntries(
      returnCases.map(({ id }) => [id, 1]),
    ),
  }),
  ...(process.env.RNBASE_MENU_FILTER_COMPOSITION_EXCHANGE && {
    "menu-filter-composition-window.native.test.tsx": Object.fromEntries(
      compositionCases.map(({ id }) => [id, 1]),
    ),
  }),
  [fixture]: { "keeps the filtered tree open when focus-out closure is canceled": 1 },
};

module.exports = {
  dedicatedCases,
  behaviorResiduals,
  nativeContracts,
  compositionCases,
  returnCases,
  returnEvidence,
};
