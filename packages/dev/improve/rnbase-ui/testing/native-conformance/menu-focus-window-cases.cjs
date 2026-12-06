const nestedSuite = "<Popover.Root /> › nested popups from other families";
const nested = {
  "nested-switch": "keeps the popover open while pressing between the triggers of a nested menu",
  "nested-escape": "closes on Escape after a nested menu that switched triggers has closed",
};

const pointerEvents = process.env.RNBASE_MENU_FOCUS_POINTER_EVENTS !== "false";
const triggerSuite = "<Menu.Trigger />";
const popupBoundary = {
  "boundary-button":
    "enters the items at the list boundary when an arrow key leaves custom popup content",
  "boundary-first": "moves focus into the items when the boundary item is already highlighted",
  "boundary-last": "moves focus into the items when the last item is already highlighted",
};
const groups = [
  [
    "<Menu.Popup />",
    {
      ...popupBoundary,
      "boundary-veto": "keeps focus on custom content that stops the arrow key",
      "boundary-list": "enters an explicit Menu list from its sibling control",
      "boundary-horizontal": "enters the last item from custom content in a horizontal Menu",
    },
  ],
  [
    pointerEvents ? triggerSuite + " › tabbing backward from the open trigger" : triggerSuite,
    Object.fromEntries(
      [true, false].map((modal) => [
        modal ? "trigger-modal" : "trigger-nonmodal",
        pointerEvents
          ? `focuses the preceding element when modal=${modal}`
          : `keeps responder-only mouse traversal working when modal=${modal}`,
      ]),
    ),
  ],
  [
    triggerSuite,
    {
      "trigger-release-veto":
        "keeps the focused item when the opening trigger's release is canceled",
    },
  ],
  [
    "<Menu.Popup />",
    {
      "hidden-trigger":
        "does not move focus behind a modal dialog to its trigger when an item hides the menu trigger",
      "hidden-trigger-live":
        "does not move focus behind a modal dialog to its trigger in a live region when an item hides the menu trigger",
      autofocus:
        "keeps focus on an input that autofocuses when the trigger is hidden as the menu closes",
      "no-autofocus": "does not focus the newly mounted editor without autofocus",
    },
  ],
  [
    "<Menu.Root />",
    {
      ignored: "returns focus on Escape after a controlled root ignores a Shift+Tab close",
      canceled: "keeps focus in the menu when a Shift+Tab close is canceled",
      backward: "moves focus back to the trigger after an accepted Shift+Tab close",
      forward: "moves focus to the next stock editor after an accepted Tab close",
      modified: "leaves the popup focused when a modified Tab is outside the Menu key binding",
    },
  ],
  [nestedSuite, nested],
];
const filter = new RegExp(process.env.RNBASE_MENU_FOCUS_OWNERSHIP_FILTER ?? ".");
const selected = groups.flatMap(([suite, titles]) =>
  Object.entries(titles)
    .filter(([id]) => filter.test(id))
    .map(([id, title]) => ({ id, suite, title })),
);

const submenuTabTitle = "closes submenus when focus is lost by shift-tabbing from a nested menu";
const submenuTabRows = [
  { id: "1307-contained", name: "contained triggers", scenario: "original" },
  { id: "1307-detached", name: "detached triggers", scenario: "original" },
  { id: "outside-focus", name: "contained triggers", scenario: "outside" },
  { id: "cancel-close", name: "detached triggers", scenario: "cancel" },
];
const submenuTabCases = submenuTabRows.filter(({ id }) =>
  new RegExp(process.env.RNBASE_MENU_SUBMENU_TAB_FILTER ?? ".").test(id),
);

const ordinaryReleaseScenarios = [
  { id: "secondary", device: "secondary" },
  { id: "secondary-kept-open", device: "secondary", closeOnClick: false },
  { id: "primary", device: "primary" },
  { id: "touch", device: "touch" },
  { id: "keyboard", device: "keyboard" },
  { id: "cancelled-primary", device: "primary", cancel: true },
  { id: "cancelled-secondary-then-primary", device: "secondary", cancel: true, thenPrimary: true },
];
const releaseFilter = new RegExp(process.env.RNBASE_ORDINARY_MENU_RELEASE_FILTER ?? ".");
const ordinaryReleaseCases = ordinaryReleaseScenarios
  .filter(({ id }) => releaseFilter.test(id))
  .map((scenario) => ({
    ...scenario,
    title: `ordinary public Menu item handles ${scenario.id} on a stock Android window`,
  }));

module.exports = {
  popupBoundary,
  nestedSuite,
  nested,
  selected,
  submenuTabCases,
  submenuTabTitle,
  ordinaryReleaseCases,
};
