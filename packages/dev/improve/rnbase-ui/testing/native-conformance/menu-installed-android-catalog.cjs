// Installed Fabric replays recorded in device/menu-installed-android/receipt.json.
/** @type {[file: string, line: number, title: string, scenes: string[]][]} */
const rows = [
  [
    "menu/filter-submenu-root/MenuFilterSubmenuRoot.test.tsx",
    695,
    "closing a filtered submenu from the keyboard › moves a horizontal parent on when a vertical submenu closes on its main-axis key (filterable parent: $parentFilterable, filterable submenu: $submenuFilterable)",
    ["fsub-plain-filter", "fsub-filter-plain", "fsub-filter-filter"],
  ],
  [
    "menu/root/MenuRoot.detached-triggers.test.tsx",
    834,
    "<MenuRoot /> › triggers in different popovers › closes the whole menu from a submenu item after the menu moved to another popover",
    ["popovers"],
  ],
  [
    "menu/submenu-trigger/MenuSubmenuTrigger.test.tsx",
    31,
    "<Menu.SubmenuTrigger /> › keeps a hover-opened submenu open when pressing %s",
    ["submenu-enter", "submenu-space"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    1166,
    "<Menu.Root /> › when using $name › nested menus › closes only a hover-opened submenu on Escape while focus stays on its trigger",
    ["hover-escape-contained", "hover-escape-detached"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    1307,
    "<Menu.Root /> › when using $name › nested menus › closes submenus when focus is lost by shift-tabbing from a nested menu",
    ["shift-tab-contained", "shift-tab-detached"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    2491,
    "<Menu.Root /> › when using $name › prop: openOnHover › keeps a hover-opened menu open while the pointer moves into its open submenu",
    ["hover-into"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    2671,
    "<Menu.Root /> › when using $name › prop: openOnHover › should not close when submenu is hovered after root menu is hovered",
    ["hover-submenu-contained", "hover-submenu-detached"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    2721,
    "<Menu.Root /> › when using $name › prop: openOnHover › keeps the parent submenu open after a third-level submenu closes due to sibling hover",
    ["third-level-contained", "third-level-detached"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    3019,
    "<Menu.Root /> › when using $name › submenu hover open › keeps a pending submenu hover-open when mouseout stays within the trigger",
    ["pending-open-contained", "pending-open-detached"],
  ],
  [
    "menu/filter-root/MenuFilterRoot.test.tsx",
    4384,
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › hover-opened submenu ownership › closes when the pointer sweeps off the trigger",
    ["filter-sweep"],
  ],
  [
    "menu/filter-root/MenuFilterRoot.test.tsx",
    4395,
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › hover-opened submenu ownership › closes when the pointer leaves the submenu popup",
    ["filter-leave"],
  ],
  [
    "menu/filter-root/MenuFilterRoot.test.tsx",
    4407,
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › hover-opened submenu ownership › closes and resets after a query was typed into the hover-opened submenu",
    ["filter-reset"],
  ],
  [
    "context-menu/root/ContextMenuRoot.test.tsx",
    101,
    "<ContextMenu.Root /> › interactions › does not activate a submenu trigger when releasing the context menu pointer over it",
    ["context-sub-trigger"],
  ],
  [
    "context-menu/root/ContextMenuRoot.test.tsx",
    151,
    "<ContextMenu.Root /> › interactions › ignores mouseup directly under the cursor when the context menu spawns there",
    ["context-under"],
  ],
  [
    "context-menu/root/ContextMenuRoot.test.tsx",
    187,
    "<ContextMenu.Root /> › interactions › ignores mouseup directly under the cursor when alignOffset is negative",
    ["context-negative"],
  ],
  [
    "context-menu/root/ContextMenuRoot.test.tsx",
    286,
    "<ContextMenu.Root /> › returns focus to the focused surface when closing with Shift+Tab",
    ["context-shift-tab"],
  ],
  [
    "context-menu/root/ContextMenuRoot.test.tsx",
    315,
    "<ContextMenu.Root /> › returns focus to the focused surface when closing with Tab",
    ["context-tab"],
  ],
  [
    "context-menu/trigger/ContextMenuTrigger.test.tsx",
    98,
    "<ContextMenu.Trigger /> › does not cancel opening menu on mouseup after mousedown outside before 500ms",
    ["context-early"],
  ],
  [
    "context-menu/trigger/ContextMenuTrigger.test.tsx",
    128,
    "<ContextMenu.Trigger /> › cancels opening menu on mouseup after mousedown outside after 500ms",
    ["context-late"],
  ],
  [
    "context-menu/trigger/ContextMenuTrigger.test.tsx",
    207,
    "<ContextMenu.Trigger /> › aborts the pending document mouseup listener when the trigger unmounts",
    ["context-unmount"],
  ],
  [
    "menu/popup/MenuPopup.test.tsx",
    367,
    "<Menu.Popup /> › prop: finalFocus › receives the mouse interaction type after a drag-release item selection",
    ["drag-release"],
  ],
  [
    "menu/item/MenuItem.test.tsx",
    58,
    "<Menu.Item /> › native press focuses a $name item before mouseup and click without hover focus",
    ["item-default", "item-native"],
  ],
  [
    "menubar/Menubar.test.tsx",
    398,
    "<Menubar /> › when using $name › focus behavior › focuses a menubar item without immediately opening the menu",
    ["menubar-contained", "menubar-detached", "menubar-multiple"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    214,
    "<Menu.Root /> › hover opening › stays open while the pointer crosses the gap from the trigger to the popup",
    ["hover-gap"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    1575,
    "<Menu.Root /> › when using $name › nested popups › keeps focus in a nested alert dialog popup when the pointer leaves the triggering menu item",
    ["nested-alert"],
  ],
  [
    "menu/filter-root/MenuFilterRoot.test.tsx",
    1347,
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filtering › closes a pointer-opened filterable submenu and moves focus forward when tabbing",
    ["fc-tab"],
  ],
  [
    "menu/positioner/MenuPositioner.test.tsx",
    768,
    "<Menu.Positioner /> › nodeOpenChange across popup families › fires while the positioner is mounted for a menu nested in a popover",
    ["pos-in-popover"],
  ],
  [
    "menu/positioner/MenuPositioner.test.tsx",
    821,
    "<Menu.Positioner /> › nodeOpenChange across popup families › fires while the positioner is mounted for a menu with a popover nested in it",
    ["pos-with-popover"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    2781,
    "<Menu.Root /> › when using $name › prop: openOnHover › modal behavior › reopens on hover after an impatient click closes via item press",
    ["reopen-after-item"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    3105,
    "<Menu.Root /> › when using $name › mouse interaction › continues arrow navigation from a checkbox item selected by drag release",
    ["drag-checkbox"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    3148,
    "<Menu.Root /> › when using $name › mouse interaction › focuses a disabled item on drag release without activating it",
    ["drag-disabled"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    3184,
    "<Menu.Root /> › when using $name › mouse interaction › closes the menu on click, drag outside, release",
    ["drag-outside"],
  ],
  [
    "menu/root/MenuRoot.test.tsx",
    4898,
    "<Menu.Root /> › open change requests › leaves focus outside the menu when a keepMounted submenu reopens on hover",
    ["keepmounted-submenu"],
  ],
  [
    "menu/trigger/MenuTrigger.test.tsx",
    406,
    "<Menu.Trigger /> › impatient clicks with `openOnHover=true` › should keep the menu open when re-hovered and clicked within the patient threshold",
    ["patient-rehover"],
  ],
  [
    "menu/root/MenuRoot.detached-triggers.test.tsx",
    551,
    "<MenuRoot /> › nested menus › with $mode triggers › selects nested items with click, drag, release",
    ["two-contained", "two-detached"],
  ],
  [
    "menu/filter-root/MenuFilterRoot.test.tsx",
    4779,
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › canceling changes › stays closed when onOpenChange is canceled",
    ["filter-veto"],
  ],
  [
    "menu/filter-root/MenuFilterRoot.test.tsx",
    5459,
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › focus ownership inside the popup › returns focus to the parent input when a mouse enters the trigger after a tap",
    ["input-after-tap"],
  ],
  [
    "menu/filter-root/MenuFilterRoot.test.tsx",
    5520,
    "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › focus ownership inside the popup › restores the parent input highlight when the pointer returns from a plain submenu",
    ["input-plain-return"],
  ],
  [
    "menu/filter-root/MenuFilterRoot.scoping.test.tsx",
    1063,
    "independent menu focus inside a filterable menu › focus navigation › does not trap a hover-opened popup",
    ["open-hover"],
  ],
  [
    "menu/filter-root/MenuFilterRoot.scoping.test.tsx",
    1173,
    "independent menu focus inside a filterable menu › focus navigation › does not trap a menu opened by touch",
    ["open-touch"],
  ],
];

// Shared conformance rows keep their registration's line, so the title picks the row.
const conformance =
  "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › filterable popup conformance › ";
/** @type {[title: string, scenes: string[]][]} */
const sharedRows = [
  [
    "input focus on open › focuses the input only for a mouse open: $pointerType",
    ["fc-open-mouse", "fc-open-touch", "fc-open-pen"],
  ],
  ["does not highlight an item when a controlled open follows a keyboard open", ["fc-reopen"]],
  [
    "does not highlight an item when a controlled open follows an ignored keyboard open",
    ["fc-ignored"],
  ],
];

const evidence = (scenes) => ({
  platform: "android-fabric-api-36",
  status: "passed",
  receipt: "../device/menu-installed-android/receipt.json",
  scenes,
});

const installedMenuSharedRows = sharedRows.map(([title, scenes]) => ({
  file: "src/menu/filter-root/MenuFilterRoot.test.tsx",
  line: 90,
  title: conformance + title,
  platformEvidence: evidence(scenes),
}));

// Partial rows of other families that these replays complete. A row's residual is replaced by the
// recording, so each entry names the pinned title only where one line registers several rows.
/** @type {[file: string, line: number, title: string | undefined, scenes: string[]][]} */
const partialRows = [
  [
    "popover/close/PopoverClose.test.tsx",
    180,
    undefined,
    ["pm-close-mouse", "pm-close-keyboard", "pm-trap-mouse", "pm-trap-keyboard"],
  ],
  ["popover/close/PopoverClose.test.tsx", 205, undefined, ["pm-empty-mouse", "pm-empty-keyboard"]],
];

const installedMenuPartialRows = partialRows.map(([file, line, title, scenes]) => ({
  file: `src/${file}`,
  line,
  ...(title === undefined ? {} : { title }),
  platformEvidence: evidence(scenes),
}));

const installedMenuRows = rows.map(([file, line, title, scenes]) => ({
  file: `src/${file}`,
  line,
  title,
  platformEvidence: evidence(scenes),
}));

module.exports = { installedMenuPartialRows, installedMenuRows, installedMenuSharedRows };
