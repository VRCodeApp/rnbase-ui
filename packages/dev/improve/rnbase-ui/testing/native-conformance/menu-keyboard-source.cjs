const ts = require("typescript-js");
const { callName, findAll, isTest, testName } = require("#upstream");

const root = "<Menu.Root /> › when using $name › ";
const keyboard = `${root}keyboard navigation › `;
const typeahead = `${keyboard}text navigation › `;
const nonStringifiableTypeahead = `${typeahead}skips the non-stringifiable items`;
const hiddenArrowItem = `${keyboard}skips items hidden with CSS during keyboard navigation`;
const hiddenTypeaheadItem = `${typeahead}skips items hidden with CSS in text navigation`;
const menuHiddenNavigationCases = [hiddenArrowItem, hiddenTypeaheadItem];
const focusManagement = `${root}focus management › `;
const closeParent = `${root}prop: closeParentOnEsc › `;
const simultaneousSubmenu =
  "<Menu.Root /> › when a submenu opens in the same update as its root › ";
const simultaneousCanceled = `${simultaneousSubmenu}closes the submenu on Escape from the body when the root cancels its dismissal`;
const menuOutsideEscapeCases = [
  `${closeParent}does not close the parent menu when the Escape key is pressed while focus is outside the menus`,
  `${simultaneousSubmenu}requests the submenu dismissal on Escape from the body`,
  simultaneousCanceled,
];
const collectionHighlightCase =
  "<Menu.Root /> › prop: onItemHighlighted › reporting after the callback or the list changes › does not report a stale highlight reason for a later list change";
const hoverRoot = `${root}prop: openOnHover › `;
const hoverHighlight = "<Menu.Root /> › prop: highlightItemOnHover › ";
const highlightOnMove = `${hoverHighlight}highlights an item on mouse move by default`;
const highlightOnItem = "<Menu.Root /> › prop: onItemHighlighted › ";
const pointerHighlightEvents = `${highlightOnItem}passes native mouse and pointer events for pointer highlights`;
const submenuEnterHighlightEvent = `${highlightOnItem}passes the mouse event when a submenu trigger is hovered`;
const menuPointerHighlightCases = [pointerHighlightEvents, submenuEnterHighlightEvent];
const clearBeforeHighlightObserver =
  "<Menu.Root /> › prop: onItemHighlighted › reporting after the callback or the list changes › reports clearing a highlight made before onItemHighlighted was added";
const menuRootAccessibilityCases = [
  "<Menu.Root /> › opening › keeps focus in the popup when a screen reader press moves it to another trigger",
];
const submenuAccessibility = "<Menu.SubmenuTrigger /> with a screen reader press › ";
const submenuAccessibilityImmediate = `${submenuAccessibility}opens on a screen reader press without waiting a frame`;
const submenuAccessibilityDescendant = `${submenuAccessibility}reports the trigger, not a pressed descendant, as the opener`;
const menuSubmenuAccessibilityCases = [
  `${submenuAccessibility}toggles the submenu on repeated screen reader activation with the default \`openOnHover\``,
  submenuAccessibilityImmediate,
  submenuAccessibilityDescendant,
  `${submenuAccessibility}opens a filterable submenu from a filterable parent and focuses its input`,
  `${submenuAccessibility}keeps focus in a kept-mounted filterable submenu opened by a screen reader press`,
];
const menuAccessibilityCases = new Set([
  ...menuRootAccessibilityCases,
  ...menuSubmenuAccessibilityCases,
]);
const controlledHoverClose = `${root}controlled open interactions › closes after hovering out of a popup opened by its trigger`;
const rootHoverEntersSubmenu = `${hoverRoot}keeps a hover-opened menu open while the pointer moves into its open submenu`;
const rootHoverKeepsSubmenu = `${hoverRoot}should not close when submenu is hovered after root menu is hovered`;
const rootHoverWithinTrigger = `${root}submenu hover open › keeps a pending submenu hover-open when mouseout stays within the trigger`;
const rootPendingSiblingHover =
  "<Menu.Root /> › sibling submenus › keeps a pending hover open on a closed, kept-mounted submenu when a sibling opens";
const menuRootHoverHandoffCases = [
  rootHoverEntersSubmenu,
  rootHoverKeepsSubmenu,
  rootHoverWithinTrigger,
];
const restoreProgrammaticOpener = `${root}controlled open interactions › returns focus to the opener when a menu is opened programmatically`;
const nestedSingleClose = `${root}nested menus › calls onOpenChange with false exactly once per menu when a submenu item is clicked`;
const hoverEscape = `${root}nested menus › closes only a hover-opened submenu on Escape while focus stays on its trigger`;
const hoverThirdLevel = `${hoverRoot}keeps the parent submenu open after a third-level submenu closes due to sibling hover`;
const escapeThenLeave = `${focusManagement}focuses the trigger after Escape when the closing menu receives mouseleave`;
const menuHoverTailCases = [hoverEscape, hoverThirdLevel, escapeThenLeave];
const nestedReturnFocus = `${root}nested menus › returns focus to submenu triggers when closing nested menus`;
const nestedOutsideDismiss = `${root}nested menus › closes the entire tree when clicking outside the deepest submenu`;
const menuRootHoverTimers = [
  rootHoverWithinTrigger,
  `${root}prop: closeDelay › should close after delay`,
  `${root}prop: closeDelay › should close submenu after delay when hovering a sibling item`,
  `${root}prop: closeDelay › should not restart closeDelay on repeated mousemove over sibling items`,
  `${root}submenu hover open › opens a submenu after a plain delay without waiting for the pointer to rest`,
  `${root}submenu hover open › cancels a pending submenu hover-open when the pointer leaves via mouseout`,
];
const openRequests = "<Menu.Root /> › open change requests › ";
const parentMenuSubscriptions = "<Menu.Root /> › submenu parent store subscription › ";
const menuOpeningContainer =
  "<Menu.Root /> › prop: onOpenChangeComplete › completes initial opening once when a later update replaces the container ref";
const menuSubscriptionCases = [
  `${parentMenuSubscriptions}releases the subscriptions a submenu adds to its parent store when it unmounts`,
  `${parentMenuSubscriptions}releases them under StrictMode`,
  `${parentMenuSubscriptions}notifies submenu subscribers when shared parent state changes under StrictMode`,
];
const menuHoverCases = [
  rootHoverEntersSubmenu,
  rootHoverKeepsSubmenu,
  rootPendingSiblingHover,
  `${root}hover close › does not close after hovering out of a popup opened without trigger hover`,
  `${root}controlled open interactions › does not close after hovering out of a popup opened externally`,
  controlledHoverClose,
  `${hoverRoot}opens when the trigger is hovered and closes when it is no longer hovered`,
  `${hoverRoot}cancels a pending hover open when the \`close\` action is called`,
  `${hoverRoot}opens the submenu on hover with zero delay`,
  highlightOnMove,
  `${hoverHighlight}does not highlight items from mouse movement when disabled`,
  nestedSingleClose,
  `${openRequests}reports a close after the parent declined a hover open without canceling it`,
  `${openRequests}does not report a close after the parent canceled a hover open`,
];
const menuOpeningFocusCases = [
  `${focusManagement}focuses the first item after the menu is opened by keyboard`,
  `${focusManagement}focuses the first item when down arrow key opens the menu`,
  `${focusManagement}focuses the last item when up arrow key opens the menu`,
];
const menuRovingCoverage = [
  [
    742,
    `${typeahead}changes the highlighted item`,
    "Typing c then d transfers input focus from Aa to Ca to Cd.",
  ],
  [
    810,
    `${typeahead}skips natively disabled items in text navigation`,
    "Typing b transfers input focus from Apple to Blueberry. The rendered-disabled Banana stays disabled, unfocused, and unhighlighted.",
  ],
  [
    847,
    `${typeahead}changes the highlighted item using text navigation on label prop`,
    "After the mouse opens Menu, b, b, b focus displayed items 2, 3, and 3 using their explicit labels Ba and Bb.",
  ],
  [
    901,
    nonStringifiableTypeahead,
    "Typing b then c transfers input focus from Aa to Ba to Bc across the empty, nested, undefined, and null children.",
  ],
  [
    937,
    `${typeahead}navigate to options with diacritic characters`,
    "Typing b then ą transfers input focus from Aa to Ba to Bą.",
  ],
  [
    968,
    `${typeahead}navigate to next options that begin with diacritic characters`,
    "Typing ą transfers input focus from Aa to ąa.",
  ],
];
const menuRovingCases = menuRovingCoverage.map(([, title]) => title);
const menuKeyboardCases = [
  ...menuHiddenNavigationCases,
  ...menuPointerHighlightCases,
  ...menuHoverTailCases,
  ...menuOutsideEscapeCases,
  ...menuRovingCases,
  ...menuHoverCases,
  ...menuRootHoverTimers,
  nestedReturnFocus,
  nestedOutsideDismiss,
  restoreProgrammaticOpener,
  ...menuSubscriptionCases,
  menuOpeningContainer,
  "<Menu.Root /> › opening › highlights the first item when the items render a microtask after a keyboard opening",
  `${keyboard}changes the highlighted item using the arrow keys`,
  `${keyboard}includes disabled items during keyboard navigation`,
  `${keyboard}navigates across grouped items with arrow keys and text`,
  `${keyboard}changes the highlighted item using the Home and End keys`,
  `${typeahead}does not trigger the onClick event when Space is pressed during text navigation`,
  `${typeahead}does not open a submenu when pressing Space during a typeahead session`,
  `${typeahead}opens a focused submenu trigger with Space when not typing`,
  `${typeahead}matches "Item 2" after "Item " currently matches "Item 1"`,
  `${typeahead}matches a submenu trigger label after a space + numeric suffix`,
  `${root}nested menus › opens a nested menu of a $orientation $direction menu with $openKey key and closes it with $closeKey`,
  `${focusManagement}focuses the trigger after the menu is closed`,
  `${focusManagement}focuses the trigger after the menu is closed but not unmounted`,
  `${closeParent}does not close the parent menu when the Escape key is pressed by default`,
  `${closeParent}closes the parent menu when the Escape key is pressed  if \`closeParentOnEsc=true\``,
  `${root}prop: actionsRef › unmounts the menu when the \`unmount\` method is called`,
  "<Menu.Root /> › prop: disabled › does not highlight items with text navigation when controlled open",
  "<Menu.Root /> › dynamic items › skips null items when navigating",
  "<Menu.Root /> › trigger render cost › does not re-render the trigger while navigating the list",
  "<Menu.Root /> › prop: onItemHighlighted › passes the keydown event for keyboard highlights",
  "<Menu.Root /> › prop: onItemHighlighted › passes the keydown event for typeahead highlights",
  collectionHighlightCase,
  clearBeforeHighlightObserver,
  ...menuRootAccessibilityCases,
  "<Menu.Root /> › prop: onItemHighlighted › reporting after the callback or the list changes › reports highlights correctly after onItemHighlighted is removed and added back",
  "<Menu.Root /> › data-instant with a controlled `open` prop › keeps the instant type of a close request the parent accepts",
  "<Menu.Root /> › data-instant with a controlled `open` prop › drops the instant type of the open request when the prop closes the popup",
  "<Menu.Root /> › data-instant with a controlled `open` prop › drops the instant type of a dismissal when the prop reopens the popup",
  `${openRequests}reports the committed active trigger for a close that carries no trigger`,
  `${openRequests}reports two identical requests made in one tick twice`,
  `${openRequests}ignores a request made before the root has mounted`,
  `${openRequests}accepts a request made after the root has mounted in the same commit`,
  `${openRequests}ignores a request identical to the open state the root committed`,
  `${openRequests}ignores a close request while the menu is already closed`,
  `${openRequests}drops a request made after the root unmounts`,
  `${openRequests}resets allowMouseEnter once the menu unmounts after closing`,
  `${openRequests}marks a close without a reason as a dismissal`,
];
const filter = "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › ";
const filtering = `${filter}filtering › `;
const filterNavigation = `${filter}keyboard navigation › `;
const filterQueryNavigation = `${filterNavigation}resets the highlight when the query changes and rebuilds it from the first match`;
const filterConsumerHandlers = `${filter}consumer props › runs a consumer handler once per interaction on each composed part`;
const disabledFilterActivation =
  "filtered Menu items › disabled items › does not activate a highlighted disabled item with Enter";
const filteredItemText = "filtered Menu items › item text resolution › ";
const filterRenderedTextCases = [
  `${filteredItemText}matches text that a descendant rendered after the item registered`,
  `${filteredItemText}stops matching text that a descendant no longer renders`,
  `${filteredItemText}keeps the rendered text of a hidden item whose children render different text`,
];
const menuFilteredItemCases = [
  "filtered Menu items › keeps focus on the input when items are pressed",
  "filtered Menu items › item text resolution › matches an item whose children are an array while it is filtered out",
  "filtered Menu items › disabled items › keeps a disabled item reachable with the arrow keys",
  disabledFilterActivation,
  ...filterRenderedTextCases,
];
const detachedMenu = "<MenuRoot /> › nested menus › with $mode triggers › ";
const mouseDetachedKeyboard = `${detachedMenu}supports keyboard navigation regardless of which trigger opened the menu`;
const clickDetachedSubmenu = `${detachedMenu}opens a submenu on click when hover is disabled`;
const detachedOutsideDismiss = `${detachedMenu}closes every level when clicking outside the deepest submenu`;
const detachedControlled =
  "<MenuRoot /> › controlled open and triggerId fed from the change details, while StoreInspector serializes the store › opens from each trigger, an item, and both external buttons";
const detachedAcrossPopovers =
  "<MenuRoot /> › triggers in different popovers › closes the whole menu from a submenu item after the menu moved to another popover";
const detachedPopoverTree =
  "<MenuRoot /> › triggers in different popovers › places the menu under the node of the popover that holds its active trigger";
const menuDetachedCases = [
  mouseDetachedKeyboard,
  clickDetachedSubmenu,
  detachedOutsideDismiss,
  detachedControlled,
  detachedAcrossPopovers,
  detachedPopoverTree,
];
const submenuTouchToggle =
  "<Menu.SubmenuTrigger /> › closes a touch-opened submenu on a second tap";
const menuPopupLabelCase = "<Menu.Popup /> › uses aria-labelledby from a render element";
const menuPopupToolbarCase =
  "<Menu.Popup /> › stops toolbar navigation keys without blocking ordinary key events";
const menuPopupFinalFocus =
  "<Menu.Popup /> › prop: finalFocus › receives the interaction type of the item press that closed the menu";
const menuPopupCustomBoundary =
  "<Menu.Popup /> › enters the items at the list boundary when an arrow key leaves custom popup content";
const menuPopupBoundaryCases = [
  menuPopupCustomBoundary,
  "<Menu.Popup /> › moves focus into the items when the boundary item is already highlighted",
  "<Menu.Popup /> › moves focus into the items when the last item is already highlighted",
];
const submenuTriggerId = "<Menu.SubmenuTrigger /> › follows a submenu trigger id change";
const submenuDirectionalOpen =
  "<Menu.SubmenuTrigger /> › opens the submenu with $openKey and highlights a single item in $direction direction";
const menuSubmenuTriggerCases = [
  submenuTouchToggle,
  submenuTriggerId,
  submenuDirectionalOpen,
  "<Menu.SubmenuTrigger /> › uses the label prop for text navigation",
];
const filterClickFocus = `${filtering}focuses a click-opened filterable submenu input so typing filters the submenu`;
const filterRefocusTrigger = `${filter}does not seed a highlight when the trigger regains focus while open`;
const filterRefocusDetachedTrigger = `${filter}handle › does not highlight an item when another detached trigger receives focus`;
const filterHighlightReport = `${filter}prop: onItemHighlighted › `;
const filterHighlightByOrientation = `${filterHighlightReport}passes the keydown event to onItemHighlighted in a %s menu`;
const filterHighlightSubmenu = `${filterHighlightReport}passes the keydown events when entering and leaving a filterable submenu`;
const filterRestoreAfterEscape = `${filtering}returns virtual focus to the parent input on Escape and resumes filtering`;
const filterRtlSubmenu = `${filtering}uses RTL cross-axis keys to enter and leave a filterable submenu`;
const filterMoreLevels = `${filtering}opens a submenu from a filterable submenu input`;
const filterControlledOutsideFocus = `${filtering}does not reclaim focus when a controlled submenu closes after focus moves outside`;
const filterRestoreMatrix =
  "filterable menu navigation regressions › with a filtered submenu: %s › restores input focus after opening with %s and closing with %s";
const filterInputId = `${filter}uses the id passed to Menu.Input`;
const filterSubmenuTriggerKeepsFocus =
  "<Menu.SubmenuTrigger /> › keeps real focus on the parent input until the submenu opens";
const menuFilterSubmenuTriggerCases = [
  filterSubmenuTriggerKeepsFocus,
  "<Menu.SubmenuTrigger /> › accessible semantics of a plain submenu › reports a menu popup on a trigger whose submenu has no filter",
  "<Menu.SubmenuTrigger /> › accessible semantics of a plain submenu › lets a consumer override aria-haspopup",
  "<Menu.SubmenuTrigger /> › accessible semantics of a plain submenu › lets a consumer override aria-haspopup on the root trigger",
];
const filterHiddenComponentText = `${filter}keeps component-rendered item text after the item is filtered out`;
const filterHiddenComponentNavigation =
  "filterable menu navigation regressions › does not repeat matching when navigating past hidden component labels";
const filterPointerEntersSubmenu = `${filtering}moves focus into the submenu input once the pointer enters it`;
const filterPointerFocusCases = [
  filterPointerEntersSubmenu,
  `${filtering}closes a hover-opened submenu from a virtually focused parent`,
];
const filterPopupOwnership = `${filter}focus ownership inside the popup › `;
const filterHoverOwnership = `${filter}hover-opened submenu ownership › `;
const filterHoverLeavesTrigger = `${filterHoverOwnership}closes when the pointer sweeps off the trigger`;
const filterHoverLeavesPopup = `${filterHoverOwnership}closes when the pointer leaves the submenu popup`;
const filterHoverResetsQuery = `${filterHoverOwnership}closes and resets after a query was typed into the hover-opened submenu`;
const filterHoverOwnershipCases = [
  filterHoverLeavesTrigger,
  filterHoverLeavesPopup,
  filterHoverResetsQuery,
];
const filterPopupKeepsAuxFocus = `${filterPopupOwnership}leaves focus on another control in the popup when the pointer moves`;
const filterPopupDeferredFocus = `${filterPopupOwnership}opens a hovered submenu without moving focus until the pointer enters it`;
const filterPopupReturnsOnMove = `${filterPopupOwnership}returns focus to the parent input when the pointer moves back over the parent popup`;
const filterPopupReturnsAfterTap = `${filterPopupOwnership}returns focus to the parent input when a mouse enters the trigger after a tap`;
const filterPopupReturnsFromPlain = `${filterPopupOwnership}restores the parent input highlight when the pointer returns from a plain submenu`;
const filterPopupReturnsOnUnmount = `${filterPopupOwnership}returns focus to the parent input once a pointer-opened submenu unmounts`;
const filterPopupReturnsBetweenTriggers = `${filterPopupOwnership}moves focus back to the parent input while the pointer moves between submenu triggers`;
const filterPopupEntersPlainWithKey = `${filtering}focuses the first item when entering a hover-opened submenu from a filterable menu`;
const filterPopupRtlCloseKey = `${filter}returns focus to the input with the RTL submenu close key`;
const filterPopupCloseKeyMatrix =
  "<Menu.Popup /> filter input focus › returns focus with the %s %s close key";
const filterOpeningQueryKeepsItems = `${filter}opening with a query › keeps the matching items mounted`;
const filterPreview = `${filtering}prop: autoHighlight › preserves navigation with an inline filter and a highlighted-item preview`;
const filterItemRenderCost = `${filterNavigation}does not rerender unaffected items when the highlight moves`;
const filterShowsPointerFocus = `${filtering}marks the input focus-visible when the menu is opened with a pointer`;
const filterPlainTabBoundary = `${filtering}keeps plain menu items and submenu triggers out of the tab order in a filterable list`;
const retainedQuery = `${filter}closing with a query › `;
const retainedQueryReopen = `${retainedQuery}resets the query when the popup reopens before its exit transition completes`;
const retainedQueryRemoved = `${retainedQuery}resets the query when the menu is removed as its exit transition completes`;
const retainedExternalResults = `${filter}prop: filter › keeps externally filtered items while the popup animates out after $name`;
const menuRetainedQueryCases = [
  `${retainedQuery}keeps an item rendered from the controlled query while the popup animates out`,
  retainedQueryReopen,
  retainedQueryRemoved,
  `${retainedQuery}keeps the query until a popup that prevented unmounting is unmounted`,
  retainedExternalResults,
];
const filterNativePointerCases = [
  ...filterPointerFocusCases,
  ...filterHoverOwnershipCases,
  filterPopupKeepsAuxFocus,
  filterPopupDeferredFocus,
  filterPopupReturnsOnMove,
  filterPopupReturnsAfterTap,
  filterPopupReturnsFromPlain,
  filterPopupReturnsOnUnmount,
  filterPopupReturnsBetweenTriggers,
  filterPopupEntersPlainWithKey,
  `${filtering}retains the parent highlight when a submenu opens from a pointer`,
  `${filtering}closes the submenu when the query filters out its trigger`,
  `${filtering}uses dialog semantics for a filterable submenu`,
];
const filterSelectOnInput = `${filtering}filters items and selects the active item while focus remains on the input`;
const filterComposingEnter = `${filtering}does not activate the highlighted item when Enter commits an IME composition`;
const filterComposingArrow = `${filtering}does not forward submenu navigation keys while composing text`;
const menuFilterCompositionKeys = [filterComposingEnter, filterComposingArrow];
const menuFilterKeyboardCases = [
  ...menuFilterCompositionKeys,
  `${filtering}keeps Home and End as caret keys until an item is highlighted`,
  `${filtering}keeps the caret keys while a query is highlighted automatically`,
  `${filtering}keeps the caret keys after navigating to an item while the query is not empty`,
  `${filtering}cross-axis arrow keys with a query › opens the highlighted submenu with ArrowRight only from the end of the text`,
  `${filtering}cross-axis arrow keys with a query › closes the submenu with ArrowLeft only from the start of the text`,
  `${filtering}uses Home and End for list navigation after an item is highlighted`,
  `${filtering}leaves the uncontrolled query and visible items unchanged when a change is canceled`,
  `${filtering}clears a positional highlight when a controlled query replaces the visible item`,
  `${filtering}supports a detached trigger in a filterable menu`,
  `${filterNavigation}walks the list with the arrow keys and releases the highlight at the end`,
  `${filterNavigation}starts navigation from the top again after closing and reopening`,
  `${filterNavigation}keeps the highlight index in step with the highlighted item after the input is refocused`,
  filterQueryNavigation,
  `${filter}typeahead › does not move the highlight while typing into the input`,
  `${filter}keeps the query when the popup-close reset is canceled`,
  `${filter}does not set aria-selected on highlighted items outside WebKit`,
  `${filter}handle › opens from a trigger rendered outside the root`,
  `${filter}with a Viewport › keeps real focus on the input while the cursor moves through the list`,
  `${filtering}lets the ordinary parent menu own its main-axis navigation keys`,
  `${filtering}keeps disabled parent items reachable during main-axis navigation`,
  `${filtering}wraps parent navigation when loopFocus is enabled`,
  `${filtering}stops parent navigation at the boundary when loopFocus is disabled`,
  filterClickFocus,
  filterRefocusTrigger,
  filterRefocusDetachedTrigger,
  filterHighlightByOrientation,
  filterHighlightSubmenu,
  `${filterHighlightReport}reports no keyboard reason when Enter opens a filterable submenu`,
  `${filtering}opens a virtually focused submenu with Enter from the input`,
  filterRestoreAfterEscape,
  filterRtlSubmenu,
  filterMoreLevels,
  filterControlledOutsideFocus,
  filterRestoreMatrix,
  filterInputId,
  `${filtering}does not reopen a stale submenu with a cross-axis key`,
  filterHiddenComponentText,
  filterHiddenComponentNavigation,
  ...filterNativePointerCases,
  filterPopupRtlCloseKey,
  filterOpeningQueryKeepsItems,
  filterPreview,
  filterItemRenderCost,
  filterShowsPointerFocus,
  filterPlainTabBoundary,
  ...menuRetainedQueryCases,
  `${filtering}keeps cross-axis keys as caret keys while the submenu query is not empty (autoHighlight: %s)`,
  `${filtering}filters each menu item variant without changing its role`,
  filterSelectOnInput,
  `${filter}leaves modified editing keys to the input while an item is highlighted`,
  `${filter}does not open a highlighted submenu with a modified cross-axis key from the input`,
  filterConsumerHandlers,
];
const insertedHighlight = `${filter}prop: onItemHighlighted › does not report the item that takes the highlighted index when an item is inserted`;
const triggerRelay = `${filter}trigger key relay › `;
const triggerRelayModified = `${triggerRelay}keeps focus on the trigger for modified keys and cross-axis arrows`;
const retainedPlainSubmenu = `${filter}leaving a plain submenu while it animates out › `;
const retainedPlainPointerFocus = `${retainedPlainSubmenu}returns focus to the input as soon as the pointer closes the submenu`;
const menuRetainedScopingCases = [
  `${retainedPlainSubmenu}highlights the trigger as soon as %s closes the submenu`,
  `${retainedPlainSubmenu}keeps focus off the input while an item press closes the whole menu`,
  retainedPlainPointerFocus,
];
const menuScopingKeyboardCases = [
  ...menuRetainedScopingCases,
  `${filter}filters a submenu that uses FilterSubmenuRoot`,
  `${filter}enters and leaves a plain submenu with the cross-axis keys from the input`,
  `${filter}prop: onItemHighlighted › keeps the highlight when an item is appended after reopening from a filtered session`,
  "independent menu focus inside a filterable menu › focus navigation › closes the popup with Escape and returns focus to the trigger",
  "independent menu focus inside a filterable menu › focus navigation › leaves a filterable submenu accessible inside its parent",
  `${triggerRelay}moves ArrowDown from the trigger into the input and highlights the first item`,
  `${triggerRelay}moves a typed character from the trigger into the input`,
  triggerRelayModified,
  `${triggerRelay}lets a consumer onKeyDown cancel the relay`,
  insertedHighlight,
];
const submenu =
  "<Menu.FilterProvider><Menu.SubmenuRoot/></Menu.FilterProvider> › inside a plain parent menu › ";
const submenuPointer = "submenu pointer focus with filteredParent=%s › ";
const menuSubmenuPointerCases = [
  `${submenuPointer}handles a %s press without hover opening`,
  `${submenuPointer}does not focus the input after a touch press with hover opening enabled`,
  `${submenuPointer}does not focus a hover-opened input on a %s press`,
  `${submenuPointer}lets keyboard activation enter a hover-opened submenu`,
];
const submenuHoverKeepsHighlight = `${submenu}keeps the automatic highlight when the keyboard enters a hover-opened submenu`;
const submenuKeepsTypingOnHover = `${submenu}keeps focus in the submenu input when the pointer crosses the trigger again`;
const mixedSubmenuClose =
  "closing a filtered submenu from the keyboard › moves a horizontal parent on when a vertical submenu closes on its main-axis key (filterable parent: $parentFilterable, filterable submenu: $submenuFilterable)";
const retainedExternalSubmenu =
  "<Menu.FilterProvider><Menu.SubmenuRoot/></Menu.FilterProvider> › prop: filter › keeps externally filtered items while the submenu animates out";
const menuSubmenuKeyboardCases = [
  mixedSubmenuClose,
  retainedExternalSubmenu,
  submenuHoverKeepsHighlight,
  submenuKeepsTypingOnHover,
  `${submenu}closes with Escape and returns focus to the highlighted trigger`,
  `${submenu}opens with the cross-axis key and focuses the submenu input`,
  `${submenu}closes with the cross-axis close key and returns focus to the trigger`,
  `${submenu}hands the cursor back to the submenu input when the open key repeats`,
  `${submenu}moves along the parent list with the main-axis keys`,
  `${submenu}leaves a key that is neither an axis nor an activation key to the parent`,
  "filtered submenu trigger navigation › prevents native scrolling when moving along the parent menu",
  "closing a filtered submenu from the keyboard › ignores a close key that composes text in the submenu input",
  "closing a filtered submenu from the keyboard › does not wrap a filterable parent when closing from its first item (filterable submenu: %s)",
];
const menuItemKeyboardCases = [
  "<Menu.Item /> › preserves focus moved by onClick after $press activation",
  "<Menu.Item /> › disabled state › skips a natively disabled item during keyboard navigation",
  "<Menu.Item /> › disabled state › can be focused but not interacted with when disabled",
  "<Menu.Item /> › perf: does not rerender menu items unnecessarily",
];
const itemPointerCancellation = "<Menu.Item /> › allows onMouseDown to call preventBaseUIHandler";
const checkbox = "<Menu.CheckboxItem /> › ";
const menuCheckboxKeyboardCases = [
  `${checkbox}state management › toggles the checked state when Space is pressed`,
  `${checkbox}state management › toggles with Space after closing during typeahead and reopening`,
  `${checkbox}state management › does not toggle when Space is pressed during an active typeahead session`,
  `${checkbox}state management › toggles the checked state when Enter is pressed`,
  `${checkbox}state management › keeps the state when closed and reopened`,
  `${checkbox}prop: focusableWhenDisabled › can be focused but not interacted with when disabled`,
  `${checkbox}perf: does not rerender menu items unnecessarily`,
];
const radio = "<Menu.RadioItem /> › ";
const menuRadioKeyboardCases = [
  `${radio}state management › selects the item when $key is pressed`,
  `${radio}state management › does not select when Space is pressed during an active typeahead session`,
  `${radio}prop: focusableWhenDisabled › can be focused but not interacted with when a radio group is disabled`,
  `${radio}can be focused but not interacted with when individual items are disabled`,
  `${radio}perf: does not rerender menu items unnecessarily`,
];
const menuTriggerKeyboardCases = [
  "<Menu.Trigger /> › preventBaseUIHandler › prevents opening the menu with keyboard when `preventBaseUIHandler` is called in onClick",
  "<Menu.Trigger /> › keyboard navigation › opens the menu when pressing $key on a $buttonType button",
];
const triggerPointerCancellation =
  "<Menu.Trigger /> › preventBaseUIHandler › prevents opening the menu with a mouse when `preventBaseUIHandler` is called in onMouseDown";
const disabledTrigger = "<Menu.Trigger /> › prop: disabled › should render a disabled button";
const impatientTrigger = "<Menu.Trigger /> › impatient clicks with `openOnHover=true` › ";
const rapidMoveClick = `${impatientTrigger}does not close the menu if the user clicks too quickly`;
const menuTriggerTimers = [
  rapidMoveClick,
  `${impatientTrigger}closes the menu if the user clicks patiently`,
  `${impatientTrigger}sticks if the user clicks impatiently`,
  `${impatientTrigger}sticks when clicked before the hover delay completes`,
];

const initialHighlight = "filterable menu initial highlight › ";
const initialScreenReader = `${initialHighlight}focuses a submenu input when a screen reader press opens the submenu`;
const initialTouch = `${initialHighlight}does not focus the input when an item is tapped after a touch open`;
const menuInitialHighlightCases = [
  initialScreenReader,
  initialTouch,
  `${initialHighlight}highlights the first enabled action and keeps the input in the arrow loop`,
  `${initialHighlight}highlights the $position enabled action when $key opens the menu`,
  `${initialHighlight}clears the initial highlight when typing and permits an empty result`,
  `${initialHighlight}does not focus the input when opened on hover`,
  `${initialHighlight}highlights the first action again when reopening`,
];

const menuList = "<Menu.List /> › ";
const listFocusReturns = `${menuList}clears the highlight when focus returns to the input from an item`;
const listFocusAlways = `${menuList}keeps the highlight when focus returns to the input with autoHighlight="always"`;
const listFocusReplay = `${menuList}replays keys from an item that holds real focus and activates on Enter`;
const focusedList = `${menuList}keys on a focused list › `;
const listSemantics = "filterable menu list semantics › ";
const horizontalList = `${listSemantics}horizontal list without autoHighlight › `;
const pointerListOpen =
  "<Menu.List /> in a plain menu › focuses the list rather than the presentational popup on a pointer open";
const pointerListUp =
  "<Menu.List /> in a plain menu › enters the list from the end with ArrowUp after a pointer open without looping";
const menuListKeyboardCases = [
  listFocusReplay,
  listFocusReturns,
  listFocusAlways,
  `${menuList}keeps virtual focus on the input without making the list tabbable`,
  `${focusedList}replays navigation keys on the input instead of scrolling`,
  `${focusedList}commits the highlighted item when Enter lands on the list`,
  `${focusedList}still closes the menu with Escape`,
  `${focusedList}hands typing keys back to the input`,
  `${listSemantics}reads an item id when navigating to it`,
  `${listSemantics}exposes horizontal navigation on the menu instead of the dialog`,
  `${horizontalList}enters the results with the vertical arrows after typing`,
  `${horizontalList}enters the results from the end with ArrowUp`,
  `${horizontalList}highlights the first item when opened from the trigger with ArrowDown`,
  "<Menu.List /> in a plain menu › navigates the items with the keyboard",
  pointerListOpen,
  pointerListUp,
];
const positioner = "<Menu.Positioner /> › ";
const menuPositionerCases = [
  `${positioner}closes an open submenu with a sibling reason when its controlled parent closes`,
  `${positioner}closes an open submenu with imperativeAction when the parent closes through actionsRef`,
  `${positioner}prop: keepMounted › when keepMounted=true, should keep the content mounted when closed`,
  `${positioner}prop: keepMounted › when keepMounted=false, should unmount the content when closed`,
];
const menuBackdropCases = [
  "<Menu.Backdrop /> › sets `pointer-events: none` style on backdrop if opened by hover",
  "<Menu.Backdrop /> › does not set `pointer-events: none` style on backdrop if opened by click",
];
const triggerless = "<Menu.Root /> without a trigger › ";
const triggerlessEscape = `${triggerless}%s › keeps nested Escape and focus local, keepMounted=%s`;
const triggerlessSibling = `${triggerless}closes a sibling submenu without closing the root on %s`;
const triggerlessRemount = `${triggerless}keeps one tree node for the menu when a real trigger renders $name`;
const triggerlessExternalAnchor = `${triggerless}supports an external anchor across reopen, keepMounted=%s`;
const menuTriggerlessCases = [
  triggerlessEscape,
  triggerlessSibling,
  triggerlessRemount,
  triggerlessExternalAnchor,
  `${triggerless}keeps an initially open submenu attached to the root`,
];

const menubar = "<Menubar /> › when using $name › ";
const menubarKeys = `${menubar}keyboard interactions › `;
const menubarDelayedTouchCases = [
  "<Menubar /> › ignores a delayed touch click immediately after focus opens another menu",
  "<Menubar /> › keeps a controlled menu open on a delayed touch click it ignores, until the cooldown ends",
  "<Menubar /> › closes on a touch item click immediately after focus opens another menu",
];
const menubarNestedPointerCases = [
  `${menubar}hover behavior › should open nested submenus on hover when parent menu is open`,
  `${menubar}hover behavior › should open another menu on hover when a nested submenu is open`,
  `${menubar}closeOnClick on nested items behavior › should respect closeOnClick on nested items when the menu was opened on click`,
  `${menubar}closeOnClick on nested items behavior › should respect closeOnClick on nested items when the menu was opened on hover`,
];
const menubarMixedInputCases = [
  `${menubar}mixed mouse and keyboard interactions › should allow keyboard navigation after opening a menu with mouse click`,
  `${menubar}mixed mouse and keyboard interactions › should allow clicking a menu trigger then navigating to another menu with keyboard`,
];
const menubarOutsideTouch = `${menubar}touch interactions › closes the entire tree on a single outside press after opening a submenu`;
const menubarMissingContext = "<Menubar /> › throws when the menubar context is missing";
const triggerlessMenubarOutsideFocus =
  "<Menubar /> › keeps focus on an outside target when a triggerless menubar menu closes";
const menubarTabFocus = `${menubar}focus behavior › focuses a menubar item without immediately opening the menu`;
const menubarTabDisabled = `${menubar}prop: disabled › disables child menus when menubar is disabled`;
const menubarTabAfterDisabled =
  "<Menubar /> › disabled state › keeps the menubar reachable when the first trigger is disabled";
const menubarTabCases = [menubarTabFocus, menubarTabDisabled, menubarTabAfterDisabled];
const contextMenuTabCases = ["Shift+Tab", "Tab"].map(
  (key) => `<ContextMenu.Root /> › returns focus to the focused surface when closing with ${key}`,
);
const menubarKeyboardCases = [
  ...menubarDelayedTouchCases,
  menubarMissingContext,
  triggerlessMenubarOutsideFocus,
  ...menubarTabCases,
  ...menubarNestedPointerCases,
  ...menubarMixedInputCases,
  menubarOutsideTouch,
  `${menubarKeys}should navigate between menubar items with arrow keys`,
  `${menubarKeys}moves focus to the first and last triggers with Home and End`,
  `${menubarKeys}should open the menu with Space key`,
  `${menubarKeys}should navigate within the menu using arrow keys`,
  `${menubarKeys}should open the submenu with right arrow key`,
  `${menubarKeys}should close the menu with Escape key`,
  `${menubarKeys}should close submenu with left arrow key and return focus to submenu trigger`,
  `${menubarKeys}closes open submenus when navigating to the next menubar item with ArrowRight`,
  `${menubarKeys}should navigate between menus using left/right arrow keys when menus are open`,
  `${menubar}prop: loopFocus › when loopFocus == true › should loop around to the first item after the last one`,
  `${menubar}prop: loopFocus › when loopFocus == true › should loop around to the last item after the first one`,
  `${menubar}prop: loopFocus › when loopFocus == false › should stay on the last item when navigating beyond it`,
  `${menubar}prop: loopFocus › when loopFocus == false › should stay on the first item when navigating before it`,
  `${menubar}role › moves between triggers with the main-axis arrow keys when vertical`,
  "filterable menubar menus › preserves %s trigger navigation",
];

const menuNativeKeyboardCases = new Set([
  ...menuKeyboardCases,
  ...menuFilterKeyboardCases,
  ...menuFilterSubmenuTriggerCases,
  ...menuFilteredItemCases,
  ...menuDetachedCases,
  ...menuSubmenuTriggerCases,
  menuPopupLabelCase,
  menuPopupToolbarCase,
  menuPopupFinalFocus,
  ...menuPopupBoundaryCases,
  filterPopupCloseKeyMatrix,
  ...menuScopingKeyboardCases,
  ...menuSubmenuKeyboardCases,
  ...menuSubmenuPointerCases,
  ...menuSubmenuAccessibilityCases,
  ...menuItemKeyboardCases,
  itemPointerCancellation,
  ...menuCheckboxKeyboardCases,
  ...menuRadioKeyboardCases,
  ...menuTriggerKeyboardCases,
  triggerPointerCancellation,
  disabledTrigger,
  ...menuTriggerTimers,
  ...menuInitialHighlightCases,
  ...menuListKeyboardCases,
  ...menuPositionerCases,
  ...menuBackdropCases,
  ...menuTriggerlessCases,
  ...menubarKeyboardCases,
  ...contextMenuTabCases,
]);

const pointerPressCases = new Set([
  triggerPointerCancellation,
  nestedReturnFocus,
  nestedSingleClose,
  pointerListUp,
  mouseDetachedKeyboard,
  detachedControlled,
  menuPopupFinalFocus,
  filterClickFocus,
  filterSubmenuTriggerKeepsFocus,
  filterRefocusTrigger,
  filterRefocusDetachedTrigger,
  filterSelectOnInput,
  filterConsumerHandlers,
  ...menubarMixedInputCases,
  ...menubarNestedPointerCases,
  menuItemKeyboardCases[0],
  `${typeahead}changes the highlighted item using text navigation on label prop`,
  `${focusManagement}focuses the trigger after the menu is closed`,
  `${focusManagement}focuses the trigger after the menu is closed but not unmounted`,
  "<Menu.Root /> › trigger render cost › does not re-render the trigger while navigating the list",
  `${filtering}supports a detached trigger in a filterable menu`,
  `${filter}handle › opens from a trigger rendered outside the root`,
]);

function menuKeyboardEdits(source, _path, wanted) {
  const tests = [...wanted].filter((node) => menuNativeKeyboardCases.has(testName(node)));
  const hasTriggerlessCases = tests.some((test) => menuTriggerlessCases.includes(testName(test)));
  if (!tests.length) return [];
  const frameControlImport = tests.some((test) => testName(test) === menuPopupCustomBoundary)
    ? 'import { holdFrames } from "#floating-focus-replay-fixture";\n'
    : "";
  const edits = [
    [
      0,
      0,
      'import { observeMenuHost, renderMenuKeyboard, expectMenuFocus, focusMenuHost, requestMenuHostFocus, blurMenuHost, pressMenuKeys, pressMenuPointer, releaseMenuTouch, pressOutsideMenu, hoverMenuPointer, moveMenuPointer, sendMenuPointer, menuCaret, selectMenuCaret, expectMenuKeyboardPayload, expectMenuCallbackHost, menuCallbackHost, dispatchMenuHostKey, isMenuHostHighlighted, waitMenuFrame } from "#menu-keyboard-fixture";\nimport { isHiddenFromAccessibility } from "@testing-library/react-native";\n' +
        frameControlImport,
    ],
  ];
  if (
    tests.some(
      (test) =>
        menuAccessibilityCases.has(testName(test)) || testName(test) === initialScreenReader,
    )
  ) {
    edits.push([0, 0, 'import { activateMenuAccessibility } from "#menu-keyboard-fixture";\n']);
  }
  if (
    tests.some(
      (test) =>
        menubarNestedPointerCases.includes(testName(test)) || testName(test) === initialTouch,
    )
  ) {
    edits.push([0, 0, 'import { pressMenuPointerType } from "#menu-keyboard-fixture";\n']);
  }
  if (
    tests.some(
      (test) =>
        menubarNestedPointerCases.includes(testName(test)) || testName(test) === menubarTabFocus,
    )
  ) {
    edits.push([0, 0, 'import { waitForNativeTimer } from "#collection-fixture";\n']);
  }
  const replace = (node, replacement) => edits.push([node.getStart(source), node.end, replacement]);
  const text = (node) => node.getText(source);
  if (tests.some((test) => menuPointerHighlightCases.includes(testName(test)))) {
    edits.push([0, 0, 'import { emitMenuPointer } from "#menu-keyboard-fixture";\n']);
  }
  if (tests.some((test) => menuOutsideEscapeCases.includes(testName(test)))) {
    edits.push([
      0,
      0,
      'import { observeNativeBack } from "#overlay-fixture";\nimport { expectNoMenuFocus } from "#menu-keyboard-fixture";\n',
    ]);
  }
  if (tests.some((test) => testName(test) === menuPopupToolbarCase)) {
    const toolbar = source.statements.find(
      (node) => node.moduleSpecifier?.text === "../../toolbar/root/ToolbarRootContext",
    );
    replace(
      toolbar,
      'import { Toolbar } from "@rnbase-ui/react/toolbar";\nimport { PortalHost } from "@rnbase-ui/react/host";',
    );
  }
  if (tests.some((test) => testName(test) === mixedSubmenuClose)) {
    const submenu = findAll(source, ts.isFunctionDeclaration).find(
      (node) => node.name?.text === "Submenu",
    );
    const props = submenu.parameters[0].type;
    edits.push([
      props.end - 1,
      props.end - 1,
      "; onOpenChange?: Menu.SubmenuRoot.Props['onOpenChange']",
    ]);
    const root = findAll(submenu, ts.isJsxOpeningElement).find(
      (node) => text(node.tagName) === "Menu.SubmenuRoot",
    );
    edits.push([root.tagName.end, root.tagName.end, " onOpenChange={props.onOpenChange}"]);
  }
  if (tests.some((test) => filterHoverOwnershipCases.includes(testName(test)))) {
    const menu = findAll(source, ts.isFunctionDeclaration).find(
      (node) => node.name?.text === "HoverMenu",
    );
    const [, submenu] = findAll(menu, ts.isJsxOpeningElement).filter(
      (node) => text(node.tagName) === "Menu.Popup",
    );
    edits.push([submenu.tagName.end, submenu.tagName.end, ' data-testid="submenu-hover-popup"']);
  }
  const inspectedMenu = tests.find((test) => testName(test) === detachedControlled);
  if (inspectedMenu) {
    const inspector = source.statements.find(
      (node) => node.moduleSpecifier?.text === "@base-ui/utils/store",
    );
    replace(inspector.moduleSpecifier, '"@rnbase-ui/utils/store"');
    edits.push([0, 0, 'import { menuEventHostId } from "#menu-keyboard-fixture";\n']);
    const app = findAll(source, ts.isFunctionDeclaration).find((node) => node.name?.text === "App");
    const inspectorElement = findAll(app, ts.isJsxSelfClosingElement).find(
      (node) => text(node.tagName) === "StoreInspector",
    );
    const lastPlayback = findAll(
      inspectedMenu,
      (node) =>
        ts.isExpressionStatement(node) && text(node) === "await expectOpenWith('Playback');",
    ).at(-1);
    if (!inspectorElement || !lastPlayback)
      throw new Error("Missing detached Menu inspector proof");
    edits.push([inspectorElement.attributes.end, inspectorElement.attributes.end, " defaultOpen"]);
    edits.push([
      lastPlayback.end,
      lastPlayback.end,
      `\n      await waitFor(() => {
        expect(screen.getAllByText(/"activeTriggerId": "second-trigger"/, { includeHiddenElements: true })).not.toHaveLength(0);
      });`,
    ]);
    for (const button of findAll(app, ts.isJsxElement).filter(
      (node) => text(node.openingElement.tagName) === "button",
    )) {
      const action = button.openingElement.attributes.properties.find(
        (prop) => text(prop.name) === "onClick",
      );
      const label = button.children.map(text).join("").trim();
      replace(
        button,
        `<Pressable accessibilityRole="button" data-test-menu-host="${label}" ref={observeMenuHost("${label}", false)} onPress=${text(action.initializer)}><Text>${label}</Text></Pressable>`,
      );
    }
    const triggerId = findAll(app, ts.isPropertyAccessExpression).find(
      (node) => text(node) === "eventDetails.trigger?.id",
    );
    replace(triggerId, "menuEventHostId(eventDetails.trigger)");
  }
  if (tests.some((test) => menuRetainedQueryCases.includes(testName(test)))) {
    const fixture = findAll(source, ts.isFunctionDeclaration).find(
      (node) => node.name?.text === "ControlledQueryMenu",
    );
    const style = findAll(fixture, ts.isJsxElement).find(
      (node) => text(node.openingElement.tagName) === "style",
    );
    replace(style, "");
    const menu = findAll(fixture, ts.isJsxOpeningElement).find(
      (node) => text(node.tagName) === "Menu.Root",
    );
    edits.push([
      menu.attributes.end,
      menu.attributes.end,
      " onOpenChange={props.rootProps?.onOpenChange ?? ((open, details) => { if (!open) details.preventUnmountOnClose(); })}",
    ]);
    const helpers = fixture.parent.statements.filter(ts.isFunctionDeclaration);
    const itemNames = helpers.find((node) => node.name.text === "getItemNames");
    replace(
      itemNames.body,
      '{ return screen.getAllByRole("menuitem", { includeHiddenElements: true }).map(nativeText); }',
    );
    const openAndType = helpers.find((node) => node.name.text === "openAndType");
    const open = findAll(openAndType, ts.isCallExpression).find(
      (call) => callName(call.expression) === "user.click",
    );
    replace(open.expression, "pressMenuPointer");
    const focus = findAll(openAndType, ts.isCallExpression).find(
      (call) => callName(call.expression) === "expect.toHaveFocus",
    );
    replace(focus, "expectMenuFocus(input, false)");
  }
  if (tests.some((test) => menuRetainedScopingCases.includes(testName(test)))) {
    const fixture = findAll(source, ts.isFunctionDeclaration).find(
      (node) => node.name?.text === "PlainSubmenuMenu",
    );
    const style = findAll(fixture, ts.isJsxElement).find(
      (node) => text(node.openingElement.tagName) === "style",
    );
    replace(style, "");
    for (const host of findAll(fixture, ts.isJsxOpeningElement)) {
      if (["Menu.Root", "Menu.SubmenuRoot"].includes(text(host.tagName))) {
        edits.push([
          host.tagName.end,
          host.tagName.end,
          " onOpenChange={(open, details) => { if (!open) details.preventUnmountOnClose(); }}",
        ]);
      }
    }
  }
  if (tests.some((test) => menubarTabCases.includes(testName(test)))) {
    edits.push([
      0,
      0,
      'import { focusFirstNativeMenubarTrigger, expectNoMenuFocus } from "#menu-keyboard-fixture";\n',
    ]);
  }
  if (tests.some((test) => menuSubmenuPointerCases.includes(testName(test)))) {
    const press = source.statements.find(
      (node) => ts.isFunctionDeclaration(node) && node.name?.text === "press",
    );
    replace(press.body, "{ await pressMenuPointerType(trigger, pointerType); }");
    edits.push([0, 0, 'import { pressMenuPointerType } from "#menu-keyboard-fixture";\n']);
  }
  if (tests.some((test) => testName(test) === filterOpeningQueryKeepsItems)) {
    edits.push([0, 0, 'import { expectMenuContainsHost } from "#menu-keyboard-fixture";\n']);
  }
  if (tests.some((test) => testName(test) === triggerlessMenubarOutsideFocus)) {
    edits.push([0, 0, 'import { menuBackdropSurfaces } from "#menu-keyboard-fixture";\n']);
  }
  if (tests.some((test) => testName(test) === menubarMissingContext)) {
    const probe = source.statements.find(
      (node) => node.moduleSpecifier?.text === "./MenubarContext",
    );
    replace(
      probe.moduleSpecifier,
      '"../../../../../../../npm/@rnbase-ui/react/dist/native/menubar/MenubarContext.js"',
    );
  }
  if (tests.some((test) => testName(test) === menuOpeningContainer)) {
    edits.push([0, 0, 'import { PortalHost } from "@rnbase-ui/react/host";\n']);
  }
  const hasNativeStoreProbe = tests.some((test) => {
    const title = testName(test);
    return (
      menuSubscriptionCases.includes(title) ||
      title === submenuTriggerId ||
      title === triggerlessRemount
    );
  });
  if (hasNativeStoreProbe) {
    const probe = source.statements.find((node) =>
      node.moduleSpecifier?.text?.endsWith("/MenuRootContext"),
    );
    replace(
      probe.moduleSpecifier,
      '"../../../../../../../npm/@rnbase-ui/react/dist/native/menu/root/MenuRootContext.js"',
    );
  }
  if (tests.some((test) => menuTriggerTimers.includes(testName(test)))) {
    const constants = source.statements.find(
      (node) => node.moduleSpecifier?.text === "../../internals/constants",
    );
    replace(constants.moduleSpecifier, '"@rnbase-ui/react/internals/constants"');
  }
  const repeatedSubmenu = hasTriggerlessCases
    ? source.statements.find(
        (node) => ts.isFunctionDeclaration(node) && node.name?.text === "Submenu",
      )
    : undefined;
  const siblingSubmenu = tests.some((test) => testName(test) === filterPopupReturnsBetweenTriggers)
    ? findAll(
        source,
        (node) =>
          ts.isFunctionDeclaration(node) &&
          node.name?.text === "Submenu" &&
          node.parent.parent.name?.text === "SiblingSubmenus",
      )[0]
    : undefined;
  if (hasTriggerlessCases) {
    edits.push([
      0,
      0,
      'import { collectionAnchor } from "#collection-fixture";\nimport { isMenuHostConnected } from "#menu-keyboard-fixture";\n',
    ]);
    const anchor = findAll(source, ts.isJsxAttribute).find(
      (node) =>
        text(node.name) === "anchor" && text(node.initializer.expression) === "document.body",
    );
    replace(anchor.initializer.expression, "collectionAnchor");
  }
  const changeDetails = source.statements.find(
    (node) => node.moduleSpecifier?.text === "../../internals/createBaseUIEventDetails",
  );
  if (changeDetails) {
    replace(changeDetails.moduleSpecifier, '"@rnbase-ui/react/internals/createBaseUIEventDetails"');
  }
  const menuHosts = new Set([
    "Menu.Trigger",
    "Menu.Item",
    "Menu.CheckboxItem",
    "Menu.RadioItem",
    "Menu.SubmenuTrigger",
    "Menu.Popup",
    "Menu.List",
    "Menu.Input",
    "ContextMenu.Trigger",
    "ContextMenu.Popup",
    "textarea",
  ]);

  for (const node of findAll(
    source,
    (item) => ts.isJsxOpeningElement(item) || ts.isJsxSelfClosingElement(item),
  )) {
    const tag = text(node.tagName);
    if (
      tag.startsWith("ContextMenu.") &&
      !tests.some(
        (test) =>
          contextMenuTabCases.includes(testName(test)) &&
          node.pos >= test.pos &&
          node.end <= test.end,
      )
    ) {
      continue;
    }
    if (
      tag === "Menu.Positioner" ||
      tag === "ContextMenu.Positioner" ||
      (tag === "Popover.Positioner" &&
        tests.some((test) => testName(test) === detachedAcrossPopovers))
    ) {
      edits.push([node.tagName.end, node.tagName.end, ' data-test-collection-positioner=""']);
    } else if (menuHosts.has(tag)) {
      const attribute = (name) =>
        node.attributes.properties.find(
          (prop) => ts.isJsxAttribute(prop) && text(prop.name) === name,
        );
      if (attribute("ref")) continue;
      const key = (attribute("data-testid") ?? attribute("key"))?.initializer;
      const insideRepeatedSubmenu =
        repeatedSubmenu && node.pos >= repeatedSubmenu.pos && node.end <= repeatedSubmenu.end;
      const insideSiblingSubmenu =
        siblingSubmenu && node.pos >= siblingSubmenu.pos && node.end <= siblingSubmenu.end;
      const id = `"menu-host-${node.getStart(source)}"${
        insideRepeatedSubmenu
          ? ' + ":" + label'
          : insideSiblingSubmenu
            ? ' + ":" + submenuProps.label'
            : key && ts.isJsxExpression(key)
              ? ` + ":" + (${text(key.expression)})`
              : ""
      }`;
      if (tag === "textarea") {
        replace(node.tagName, "TextInput");
        if (ts.isJsxOpeningElement(node)) replace(node.parent.closingElement.tagName, "TextInput");
      }
      edits.push([
        node.tagName.end,
        node.tagName.end,
        ` data-test-menu-host={${id}} ref={observeMenuHost(${id}, ${tag === "Menu.Input" || tag === "textarea"})}`,
      ]);
    }
  }

  const keyboardHelpers = findAll(
    source,
    (node) =>
      ts.isFunctionDeclaration(node) &&
      [
        "openWithKeyboard",
        "renderControlled",
        "renderMenuAcrossPopovers",
        "focusList",
        "focusItem",
        "waitForParentFocus",
        "openByHover",
        "openAndHoverTrigger",
        "leakedSubscriptionsAfterSubmenuUnmount",
      ].includes(node.name?.text),
  );
  for (const test of [...tests, ...keyboardHelpers]) {
    const title = ts.isCallExpression(test) ? testName(test) : undefined;
    if (menuOutsideEscapeCases.includes(title)) {
      const start = test.arguments[1].body.getStart(source) + 1;
      edits.push([start, start, "const nativeBack = observeNativeBack();"]);
    }
    if (title === simultaneousCanceled) {
      const callback = test.arguments[1];
      const start = callback.body.getStart(source) + 1;
      edits.push([start, start, "const onRootDismiss = vi.fn();"]);
      const submenu = findAll(test, ts.isJsxOpeningElement).find(
        (node) => text(node.tagName) === "Menu.SubmenuRoot",
      );
      // Android Back begins at the submenu. Request bubbling so this replay tests parent cancellation.
      edits.push([submenu.tagName.end, submenu.tagName.end, " closeParentOnEsc"]);
      const cancel = findAll(test, ts.isCallExpression).find(
        (call) => callName(call.expression) === "eventDetails.cancel",
      );
      edits.push([cancel.parent.end, cancel.parent.end, "onRootDismiss(eventDetails.reason);"]);
      const end = callback.body.end - 1;
      edits.push([
        end,
        end,
        "expect(onRootDismiss).toHaveBeenCalledTimes(1); expect(onRootDismiss).toHaveBeenCalledWith(REASONS.escapeKey);",
      ]);
    }
    if (title === escapeThenLeave) {
      const style = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "style",
      );
      replace(style, "");
      const menu = findAll(test, ts.isJsxSelfClosingElement).find(
        (node) => text(node.tagName) === "TestMenu",
      );
      edits.push([
        menu.tagName.end,
        menu.tagName.end,
        " rootProps={{ actionsRef, onOpenChange(open, details) { if (!open) details.preventUnmountOnClose(); } }}",
      ]);
      const callback = test.arguments[1];
      edits.push([
        callback.body.getStart(source) + 1,
        callback.body.getStart(source) + 1,
        "const actionsRef = React.createRef();",
      ]);
    }
    if (title === menuPopupToolbarCase) {
      const [toolbar, wrapper] = findAll(test, ts.isJsxElement).filter((node) =>
        ["ToolbarRootContext.Provider", "div"].includes(text(node.openingElement.tagName)),
      );
      replace(toolbar.openingElement, '<Toolbar.Root orientation="horizontal">');
      replace(toolbar.closingElement, "</Toolbar.Root>");
      replace(wrapper.openingElement, "<View onKeyDown={onParentKeyDown}><PortalHost>");
      replace(wrapper.closingElement, "</PortalHost></View>");
    }
    if (title === mixedSubmenuClose) {
      const body = test.arguments.find(ts.isArrowFunction).body;
      edits.push([
        body.getStart(source) + 1,
        body.getStart(source) + 1,
        "let cancelClose = true; const onCloseAttempt = vi.fn();",
      ]);
      const child = findAll(test, ts.isJsxSelfClosingElement).find(
        (node) => text(node.tagName) === "Submenu",
      );
      edits.push([
        child.tagName.end,
        child.tagName.end,
        " onOpenChange={(open, details) => { if (!open) { onCloseAttempt(details.reason); if (cancelClose) details.cancel(); } }}",
      ]);
    }
    const opensHoverOwner =
      ts.isFunctionDeclaration(test) && test.name?.text === "openAndHoverTrigger";
    if (title === initialTouch) {
      const touch = findAll(test, ts.isVariableDeclaration).find(
        (node) => text(node.name) === "touch",
      );
      replace(touch.parent.parent, "");
    }
    if (title === rootHoverEntersSubmenu) {
      const pointer = findAll(test, ts.isBindingElement).find(
        (node) => text(node.name) === "pointer",
      );
      replace(pointer.parent.parent.parent.parent, "");
      const ignoreActWarnings = findAll(test, ts.isCallExpression).find(
        (call) => callName(call.expression) === "ignoreActWarnings",
      );
      replace(ignoreActWarnings.parent, "");
    }
    if (title === detachedPopoverTree) {
      const declarations = findAll(test, ts.isVariableDeclaration);
      const popoverIds = declarations.find((node) => text(node.name) === "popoverNodeIds");
      replace(
        popoverIds.parent.parent,
        "const popoverHandles = { first: Popover.createHandle(), second: Popover.createHandle() };",
      );
      const menuStore = declarations.find((node) => text(node.name) === "menuStore");
      replace(menuStore.parent.parent, "");
      const captureNames = ["CapturePopoverNodeId", "CaptureMenuStore"];
      for (const capture of findAll(
        test,
        (node) =>
          (ts.isFunctionDeclaration(node) && captureNames.includes(node.name?.text)) ||
          (ts.isJsxSelfClosingElement(node) && captureNames.includes(text(node.tagName))),
      )) {
        replace(capture, "");
      }
      const root = findAll(test, ts.isJsxOpeningElement).find(
        (node) => text(node.tagName) === "Popover.Root",
      );
      edits.push([root.tagName.end, root.tagName.end, " handle={popoverHandles[name]}"]);
      const renderCall = findAll(test, ts.isCallExpression).find(
        (call) => callName(call.expression) === "render",
      );
      edits.push([
        renderCall.parent.parent.end,
        renderCall.parent.parent.end,
        `
        const menuStore = handle.store;
        const popoverNodeIds = {
          first: popoverHandles.first.store.select('popupNodeId'),
          second: popoverHandles.second.store.select('popupNodeId'),
        };
        expect(popoverNodeIds.first).toBeDefined();
        expect(popoverNodeIds.second).toBeDefined();
        expect(popoverNodeIds.first).not.toBe(popoverNodeIds.second);
        `,
      ]);
    }
    if (menuPopupBoundaryCases.includes(title)) {
      const custom = findAll(test, ts.isJsxElement).find((node) =>
        ["button", "a"].includes(text(node.openingElement.tagName)),
      );
      const role = text(custom.openingElement.tagName) === "button" ? "button" : "link";
      replace(
        custom,
        `<Pressable accessibilityRole="${role}" focusable data-test-menu-host="popup-content" ref={observeMenuHost("popup-content", false)}><Text>${custom.children.map(text).join("")}</Text></Pressable>`,
      );
    }
    if (
      [...menuRetainedScopingCases, ...menuRetainedQueryCases, retainedExternalSubmenu].includes(
        title,
      )
    ) {
      const body = test.arguments.find(ts.isArrowFunction).body;
      for (const statement of body.statements) {
        if (text(statement).startsWith("globalThis.BASE_UI_ANIMATIONS_DISABLED")) {
          replace(statement, "");
        }
      }
    }
    if (title === retainedQueryRemoved) {
      const body = test.arguments.find(ts.isArrowFunction).body;
      const rootProps = findAll(test, ts.isJsxAttribute).find(
        (node) => node.name.text === "rootProps",
      ).initializer.expression;
      const start = body.getStart(source) + 1;
      edits.push([start, start, "const actionsRef = React.createRef();"]);
      const propsStart = rootProps.getStart(source) + 1;
      edits.push([propsStart, propsStart, "actionsRef,"]);
    }
    if (title === retainedExternalResults) {
      const body = test.arguments.find(ts.isArrowFunction).body;
      edits.push([
        body.getStart(source) + 1,
        body.getStart(source) + 1,
        "const actionsRef = React.createRef();",
      ]);
      const style = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "style",
      );
      replace(style, '<View testID="filter-outside-surface" />');
      const menu = findAll(test, ts.isJsxOpeningElement).find(
        (node) => text(node.tagName) === "Menu.Root",
      );
      edits.push([
        menu.tagName.end,
        menu.tagName.end,
        " actionsRef={actionsRef} onOpenChange={(open, details) => { if (!open) details.preventUnmountOnClose(); }}",
      ]);
      const itemNames = findAll(test, ts.isFunctionDeclaration).find(
        (node) => node.name?.text === "getItemNames",
      );
      replace(
        itemNames.body,
        '{ return screen.getAllByRole("menuitem", { includeHiddenElements: true }).map(nativeText); }',
      );
    }
    if (title === retainedExternalSubmenu) {
      const body = test.arguments.find(ts.isArrowFunction).body;
      edits.push([
        body.getStart(source) + 1,
        body.getStart(source) + 1,
        "const actionsRef = React.createRef();",
      ]);
      const style = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "style",
      );
      replace(style, "");
      const submenu = findAll(test, ts.isJsxOpeningElement).find(
        (node) => text(node.tagName) === "Menu.SubmenuRoot",
      );
      edits.push([
        submenu.tagName.end,
        submenu.tagName.end,
        " actionsRef={actionsRef} onOpenChange={(open, details) => { if (!open) details.preventUnmountOnClose(); }}",
      ]);
      const folderNames = findAll(test, ts.isFunctionDeclaration).find(
        (node) => node.name?.text === "getFolderNames",
      );
      replace(
        folderNames.body,
        '{ return within(screen.getByTestId("submenu-list", { includeHiddenElements: true })).getAllByRole("menuitem", { includeHiddenElements: true }).map(nativeText); }',
      );
    }
    if (filterRenderedTextCases.includes(title)) {
      const component = findAll(test, ts.isFunctionDeclaration).find((node) =>
        ["AsyncLabel", "Translate"].includes(node.name?.text),
      );
      const returnedText = component.body.statements.find(ts.isReturnStatement).expression;
      replace(returnedText, `<Text>{${text(returnedText)}}</Text>`);
    }
    if (title === filterPopupKeepsAuxFocus) {
      const body = test.arguments[1].body;
      edits.push([
        body.getStart(source) + 1,
        body.getStart(source) + 1,
        "const onPointerMove = vi.fn();",
      ]);
      const popup = findAll(test, ts.isJsxOpeningElement).find(
        (node) => text(node.tagName) === "Menu.Popup",
      );
      edits.push([popup.tagName.end, popup.tagName.end, " onPointerMove={onPointerMove}"]);
    }
    if (
      [filterPopupKeepsAuxFocus, filterPopupRtlCloseKey, filterPopupCloseKeyMatrix].includes(title)
    ) {
      const button = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "button",
      );
      replace(
        button,
        `<Pressable accessibilityRole="button" focusable data-test-menu-host="filter-auxiliary" ref={observeMenuHost("filter-auxiliary", false)}><Text>${button.children.map(text).join("")}</Text></Pressable>`,
      );
    }
    if (title === filterPreview) {
      const preview = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "div",
      );
      replace(preview.openingElement.tagName, "Text");
      replace(preview.closingElement.tagName, "Text");
    }
    if (title === filterItemRenderCost) {
      for (const host of findAll(test, ts.isJsxSelfClosingElement)) {
        if (text(host.tagName) === "div") {
          replace(host, "<View {...props}><Text>{props.children}</Text></View>");
        }
      }
    }
    if (title === submenuAccessibilityDescendant) {
      const trigger = findAll(test, ts.isPropertyAssignment).find(
        (prop) => text(prop.name) === "trigger" && text(prop.initializer) === "submenuTrigger",
      );
      replace(trigger.initializer, "menuCallbackHost(submenuTrigger)");
    }
    if (title === filterControlledOutsideFocus) {
      const outside = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "button",
      );
      replace(
        outside,
        '<Pressable accessibilityRole="button" focusable data-test-menu-host="filter-outside" ref={observeMenuHost("filter-outside", false)}><Text>Outside</Text></Pressable>',
      );
    }
    if (title === filterInputId) {
      const label = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "label",
      );
      replace(label, '<Text nativeID="action-filter-label">Filter actions</Text>');
      const input = findAll(test, ts.isJsxSelfClosingElement).find(
        (node) => text(node.tagName) === "Menu.Input",
      );
      edits.push([
        input.tagName.end,
        input.tagName.end,
        ' accessibilityLabelledBy="action-filter-label"',
      ]);
    }
    const itemRerenders = title?.endsWith("perf: does not rerender menu items unnecessarily");
    if (itemRerenders) {
      const callback = test.arguments.find(ts.isArrowFunction);
      replace(callback.parameters[0], "");
      const browserGuard = findAll(test, ts.isIfStatement).find(
        (node) => text(node.expression) === "isJSDOM",
      );
      replace(browserGuard, "");
      const customHost = findAll(test, ts.isJsxSelfClosingElement).find(
        (node) => text(node.tagName) === "li",
      );
      replace(
        customHost,
        "<View {...other} accessible ref={ref}><Text>{other.children}</Text></View>",
      );
      const popup = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "Menu.Popup",
      );
      edits.push(
        [popup.getStart(source), popup.getStart(source), "<React.StrictMode>"],
        [popup.end, popup.end, "</React.StrictMode>"],
      );
    }
    const pointerTiming = menuRootHoverTimers.includes(title) || menuTriggerTimers.includes(title);
    // Awaiting renderer work between inputs can let real interaction timers expire.
    if (pointerTiming || title === nonStringifiableTypeahead || title === rootHoverEntersSubmenu) {
      const body = test.arguments.find(ts.isArrowFunction).body;
      const start = body.getStart(source) + 1;
      edits.push(
        [start, start, "vi.useFakeTimers(); try {"],
        [body.end - 1, body.end - 1, "} finally { vi.useRealTimers(); }"],
      );
    }
    const triggerHoverHelper = ts.isFunctionDeclaration(test) && test.name?.text === "openByHover";
    const focusList = ts.isFunctionDeclaration(test) && test.name?.text === "focusList";
    if (focusList) {
      const start = test.getStart(source);
      edits.push([start, start, "async "]);
    }
    if (pointerPressCases.has(title)) {
      for (const node of findAll(test, ts.isJsxSelfClosingElement)) {
        if (text(node.tagName) === "input") replace(node, "<TextInput />");
      }
    }
    if (title === triggerPointerCancellation) {
      for (const node of findAll(test, ts.isJsxAttribute)) {
        if (text(node.name) === "onMouseDown") replace(node.name, "onPointerDown");
      }
    }
    if (title === itemPointerCancellation) {
      const handler = findAll(test, ts.isJsxAttribute).find(
        (node) => text(node.name) === "onMouseDown",
      );
      edits.push([
        test.arguments[1].body.getStart(source) + 1,
        test.arguments[1].body.getStart(source) + 1,
        `const onPointerDown = vi.fn(${text(handler.initializer.expression)});`,
      ]);
      replace(handler, "onPointerDown={onPointerDown}");
    }
    if (title === menuPopupLabelCase) {
      const renderElement = findAll(test, ts.isJsxSelfClosingElement).find(
        (node) => text(node.tagName) === "section",
      );
      replace(renderElement.tagName, "View");
    }
    if (contextMenuTabCases.includes(title)) {
      const renderedButton = findAll(test, ts.isJsxSelfClosingElement).find(
        (node) => text(node.tagName) === "button",
      );
      replace(renderedButton, '<Pressable accessibilityRole="button" />');
    }
    if (title === triggerlessMenubarOutsideFocus) {
      const outside = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "button",
      );
      replace(
        outside,
        '<TextInput testID="outside" accessibilityLabel="Outside" data-test-menu-host="menubar-outside" ref={observeMenuHost("menubar-outside", true)} />',
      );
    }
    if (title === menuOpeningContainer) {
      const host = findAll(test, ts.isJsxSelfClosingElement).find(
        (node) => text(node.tagName) === "div",
      );
      replace(host.tagName, "PortalHost");
    }
    if (title === filterSelectOnInput) {
      const scrollShim = findAll(test, ts.isIfStatement).find(
        (node) => text(node.expression) === "isJSDOM",
      );
      replace(scrollShim, "");
    }
    if (title === triggerlessEscape) {
      const rootNode = findAll(test, ts.isVariableDeclaration).find(
        (node) => text(node.name) === "root",
      );
      edits.push([
        rootNode.parent.parent.end,
        rootNode.parent.parent.end,
        "const rootHost = menuCallbackHost(root);",
      ]);
      const connected = findAll(test, ts.isPropertyAccessExpression).find(
        (node) => text(node) === "root.isConnected",
      );
      replace(connected, "isMenuHostConnected(rootHost)");
    }
    if (title === triggerlessExternalAnchor) {
      const opener = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "button",
      );
      replace(
        opener,
        '<Pressable accessibilityRole="button" data-test-menu-host="external-anchor" ref={observeMenuHost("external-anchor", false)} onPress={(event) => setAnchor(event.currentTarget)}><Text>Open</Text></Pressable>',
      );
    }
    if (title === restoreProgrammaticOpener) {
      const opener = findAll(test, ts.isJsxElement).find(
        (node) => text(node.openingElement.tagName) === "button",
      );
      replace(
        opener,
        '<Pressable accessibilityRole="button" data-test-menu-host="programmatic-opener" ref={observeMenuHost("programmatic-opener", false)} onPress={() => setOpen(true)}><Text>Open menu programmatically</Text></Pressable>',
      );
    }
    if (title === menuTriggerKeyboardCases[1]) {
      const span = findAll(test, ts.isJsxSelfClosingElement).find(
        (node) => text(node.tagName) === "span",
      );
      replace(span, '<Text testID="custom-trigger-host" />');
    }
    if (title === menuCheckboxKeyboardCases[3]) {
      const callback = test.arguments[1];
      const gate = callback.body.statements[0];
      if (!ts.isIfStatement(gate) || text(gate.expression) !== "isJSDOM") {
        throw new Error("Expected the browser-only skip in Menu.CheckboxItem Enter coverage");
      }
      replace(callback.parameters[0], "");
      replace(gate, "");
    }
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      if (title === insertedHighlight && text(node) === "item?.textContent") {
        replace(node, "item");
      } else if (node.name.text === "selectionStart" || node.name.text === "selectionEnd") {
        replace(
          node,
          `menuCaret(${text(node.expression)}, "${node.name.text === "selectionStart" ? "start" : "end"}")`,
        );
      } else if (node.name.text === "value" && text(node.expression) === "input") {
        replace(node, "input.props.value");
      } else if (
        node.name.text === "testid" &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "dataset"
      ) {
        replace(node, `${text(node.expression.expression)}.props.testID`);
      } else if (
        node.name.text === "id" &&
        ts.isElementAccessExpression(node.expression) &&
        text(node.expression.expression) === "items"
      ) {
        replace(node, `nativeHostId(${text(node.expression)})`);
      }
    }
    if (title === pointerHighlightEvents) {
      for (const event of findAll(test, ts.isNewExpression)) {
        if (["MouseEvent", "PointerEvent"].includes(text(event.expression))) {
          replace(event.parent.parent.parent, "");
        }
      }
    }
    const calls = findAll(test, ts.isCallExpression);
    if (title === menuPopupCustomBoundary) {
      const [firstArrow, secondArrow] = calls.filter(
        (call) => text(call.expression) === "user.keyboard",
      );
      const beforeFirstArrow = firstArrow.parent.getStart(source);
      const beforeSecondArrow = secondArrow.parent.getStart(source);
      // The first command's late frame must not undo the accepted focus on Custom.
      edits.push([beforeFirstArrow, beforeFirstArrow, "const frames = holdFrames();\n"]);
      edits.push([beforeSecondArrow, beforeSecondArrow, "await frames.next();\n"]);
    }
    if (menuBackdropCases.includes(title)) {
      for (const node of findAll(test, ts.isPropertyAccessExpression)) {
        if (node.name.text === "style" && node.parent?.name?.text === "pointerEvents") {
          replace(node.name, "props");
        }
      }
    }
    const contextMenuTabEntry = contextMenuTabCases.includes(title)
      ? calls.find((call) => callName(call.expression) === "user.tab")
      : undefined;
    // The post-query ArrowDown must have a real editor binding on Android.
    const afterQuery =
      title === filterQueryNavigation
        ? calls.findLast((call) => callName(call.expression) === "user.keyboard")
        : undefined;
    for (const call of calls) {
      const name = callName(call.expression);
      const [arg] = call.arguments;
      if (
        ["render", "renderFakeTimers", "vbrRender"].includes(name) &&
        call.arguments.length === 1
      ) {
        replace(call.expression, "renderMenuKeyboard");
        edits.push([arg.getStart(source), arg.getStart(source), `${name}, `]);
        if (title === collectionHighlightCase || title === insertedHighlight) {
          edits.push([arg.end, arg.end, ", { observeOrder: true }"]);
        } else if (
          [...filterPointerFocusCases, filterControlledOutsideFocus, filterRestoreMatrix].includes(
            title,
          ) ||
          [
            filterPopupKeepsAuxFocus,
            filterPopupDeferredFocus,
            filterPopupReturnsOnMove,
            filterPopupReturnsAfterTap,
            filterPopupReturnsFromPlain,
            filterPopupReturnsOnUnmount,
            filterPopupReturnsBetweenTriggers,
            filterPopupEntersPlainWithKey,
            submenuKeepsTypingOnHover,
            mixedSubmenuClose,
            filterShowsPointerFocus,
            clearBeforeHighlightObserver,
            filterPopupRtlCloseKey,
            filterPopupCloseKeyMatrix,
          ].includes(title) ||
          menuAccessibilityCases.has(title) ||
          menuRootHoverHandoffCases.includes(title) ||
          menuHoverTailCases.includes(title) ||
          menuOutsideEscapeCases.includes(title) ||
          filterHoverOwnershipCases.includes(title) ||
          [initialScreenReader, initialTouch].includes(title) ||
          menuPopupBoundaryCases.includes(title) ||
          menuRetainedScopingCases.includes(title)
        ) {
          edits.push([
            arg.end,
            arg.end,
            ", { observeContainment: true, deliverFocusTransitions: true }",
          ]);
        } else if (
          [
            filterHiddenComponentText,
            filterHiddenComponentNavigation,
            filterOpeningQueryKeepsItems,
            ...filterRenderedTextCases,
          ].includes(title)
        ) {
          edits.push([arg.end, arg.end, ", { observeText: true }"]);
        } else if (
          [
            submenuDirectionalOpen,
            triggerlessExternalAnchor,
            restoreProgrammaticOpener,
            listFocusReturns,
            listFocusAlways,
            listFocusReplay,
          ].includes(title)
        ) {
          edits.push([arg.end, arg.end, ", { deliverFocusTransitions: true }"]);
        }
      } else if (
        title === menuOpeningContainer &&
        name === "render" &&
        call.arguments.length === 2
      ) {
        replace(call, `renderMenuKeyboard(render, ${text(arg)})`);
      } else if (title === filterOpeningQueryKeepsItems && name === "expect.toContainElement") {
        replace(call, `expectMenuContainsHost(rename, ${text(arg)})`);
      } else if (opensHoverOwner && name === "user.click") {
        replace(call, `pressMenuPointer(${text(arg)}, true)`);
      } else if (opensHoverOwner && name === "user.hover") {
        replace(call.expression, "hoverMenuPointer");
      } else if (opensHoverOwner && name === "fireEvent.mouseMove") {
        replace(call, `await moveMenuPointer(${text(arg)})`);
      } else if (title === filterPopupReturnsAfterTap && name === "firePointer.down") {
        replace(
          call,
          'await sendMenuPointer(submenuInput, "pointerDown", { pointerType: "touch", button: 0, buttons: 1, timeStamp: 10 })',
        );
      } else if (title === filterPopupReturnsAfterTap && name === "fireEvent.pointerOver") {
        replace(
          call,
          `await sendMenuPointer(submenuTrigger, "pointerOver", { pointerType: "touch" });
          await waitMenuFrame();
          expectMenuFocus(submenuInput, false);
          await sendMenuPointer(submenuTrigger, "pointerOver");
          await waitMenuFrame()`,
        );
      } else if (title === filterPopupReturnsFromPlain && name === "fireEvent.mouseOver") {
        replace(
          call,
          `await sendMenuPointer(trigger, "pointerOver", { relatedTarget: menuCallbackHost(item) });
          await waitMenuFrame()`,
        );
      } else if (title === filterPopupReturnsAfterTap && name === "fireEvent.mouseOver") {
        replace(call, "");
      } else if (filterHoverOwnershipCases.includes(title) && name === "user.hover") {
        const to = text(arg).replace(/^await /, "");
        const popup = 'screen.getByTestId("submenu-hover-popup")';
        const trigger = 'screen.getByRole("menuitem", { name: "Share" })';
        if (to.includes("'Email'")) {
          replace(
            call,
            `sendMenuPointer(${trigger}, "pointerLeave", { relatedTarget: menuCallbackHost(await ${to}) });
            await sendMenuPointer(${popup}, "pointerEnter", { relatedTarget: menuCallbackHost(${trigger}) });
            await hoverMenuPointer(await ${to});
            await waitMenuFrame();
            expect(${popup}).toBeOnTheScreen()`,
          );
        } else if (to.includes("'Duplicate'")) {
          replace(
            call,
            `sendMenuPointer(${popup}, "pointerLeave", { relatedTarget: menuCallbackHost(${to}) }); await hoverMenuPointer(${to})`,
          );
        } else if (to.includes("'Rename'")) {
          replace(
            call,
            `sendMenuPointer(${trigger}, "pointerLeave", { relatedTarget: menuCallbackHost(${to}) }); await hoverMenuPointer(${to})`,
          );
        } else {
          replace(call.expression, "hoverMenuPointer");
        }
      } else if (name === "ReactDOM.flushSync" && call.arguments.length === 1) {
        replace(
          call,
          title === submenuKeepsTypingOnHover
            ? "await moveMenuPointer(trigger)"
            : `(${text(arg)})()`,
        );
      } else if (pointerTiming && name === "clock.tick") {
        replace(call, `await act(() => vi.advanceTimersByTime(${text(arg)}))`);
      } else if (
        [
          filterShowsPointerFocus,
          clearBeforeHighlightObserver,
          retainedQueryReopen,
          ...menuPopupBoundaryCases,
        ].includes(title) &&
        name === "user.click"
      ) {
        replace(call, `pressMenuPointer(${text(arg)}, true)`);
      } else if (title === retainedExternalResults && name === "user.click") {
        replace(
          call,
          text(arg) === "document.body"
            ? 'pressOutsideMenu(screen.getByTestId("filter-outside-surface", { includeHiddenElements: true }))'
            : `pressMenuPointer(${text(arg)}, true)`,
        );
      } else if (
        [retainedExternalResults, retainedExternalSubmenu, retainedQueryRemoved].includes(title) &&
        ts.isPropertyAccessExpression(call.expression) &&
        call.expression.name.text === "forEach" &&
        text(call.expression.expression) === "popup.getAnimations()"
      ) {
        replace(call, "await act(() => actionsRef.current?.unmount())");
      } else if (
        menuAccessibilityCases.has(title) &&
        ["pressWithScreenReader", "fireScreenReaderMouseDown"].includes(name)
      ) {
        replace(
          call,
          `await activateMenuAccessibility(${text(arg)}${title === submenuAccessibilityImmediate ? ", false" : ""})`,
        );
      } else if (menuAccessibilityCases.has(title) && name === "waitForFrames") {
        replace(call.parent, "await waitMenuFrame(); await waitMenuFrame()");
      } else if (title === initialScreenReader && name === "pressLikeIOSVoiceOver") {
        replace(call, `await activateMenuAccessibility(${text(arg)})`);
      } else if (title === initialTouch && name === "firePointer.down") {
        if (text(arg) === "trigger") {
          replace(call, 'await pressMenuPointerType(trigger, "touch")');
        } else {
          replace(
            call,
            'await sendMenuPointer(item, "pointerDown", { pointerType: "touch", button: 0, buttons: 1, timeStamp: 30 })',
          );
        }
      } else if (title === initialTouch && name === "firePointer.up") {
        replace(
          call,
          text(arg) === "trigger"
            ? ""
            : 'await sendMenuPointer(item, "pointerUp", { pointerType: "touch", button: 0, buttons: 0, timeStamp: 40 })',
        );
      } else if (
        title === initialTouch &&
        ["fireEvent.mouseDown", "fireEvent.mouseUp", "fireEvent.click"].includes(name)
      ) {
        replace(call, "");
      } else if (title === initialTouch && name === "fireEvent.mouseOver") {
        replace(call, 'await sendMenuPointer(item, "pointerEnter", { pointerType: "touch" })');
      } else if (title === initialTouch && name === "fireEvent.mouseMove") {
        replace(call, 'await moveMenuPointer(item, { pointerType: "touch" })');
      } else if (title === retainedPlainPointerFocus && name === "userEvent.hover") {
        if (text(arg).includes("'Rename'")) {
          edits.push([
            call.parent.getStart(source),
            call.parent.getStart(source),
            `await sendMenuPointer(screen.getByTestId("submenu"), "pointerLeave", { relatedTarget: menuCallbackHost(${text(arg)}) });`,
          ]);
        }
        replace(call.expression, "hoverMenuPointer");
      } else if (pointerTiming && name === "fireEvent.click") {
        replace(call, `await pressMenuPointer(${text(arg)})`);
      } else if (pointerTiming && name === "fireEvent.mouseMove") {
        const move = title === rapidMoveClick ? "hoverMenuPointer" : "moveMenuPointer";
        replace(call, `await ${move}(${call.arguments.map(text).join(", ")})`);
      } else if (
        name === "fireEvent.mouseMove" &&
        ([
          filterRestoreAfterEscape,
          filterRtlSubmenu,
          filterMoreLevels,
          ...filterNativePointerCases,
        ].includes(title) ||
          (title === submenuKeepsTypingOnHover && text(arg) === "input"))
      ) {
        if (title === filterPointerEntersSubmenu) {
          edits.push([
            call.getStart(source),
            call.getStart(source),
            'await moveMenuPointer(submenuInput, { pointerType: "touch" }); expectMenuFocus(parentInput, false);',
          ]);
        }
        if (title === filterPopupReturnsOnMove && text(arg) === "submenuTrigger") {
          edits.push([
            call.getStart(source),
            call.getStart(source),
            'await moveMenuPointer(submenuTrigger, { pointerType: "touch" }); expectMenuFocus(submenuInput, false);',
          ]);
        }
        replace(
          call,
          title === filterPopupKeepsAuxFocus
            ? `expectMenuFocus(auxiliary, false); await moveMenuPointer(${text(arg)}); expect(onPointerMove).toHaveBeenCalledTimes(1)`
            : `await moveMenuPointer(${text(arg)})`,
        );
      } else if (
        [
          ...filterNativePointerCases,
          ...menuSubmenuPointerCases,
          submenuHoverKeepsHighlight,
          submenuKeepsTypingOnHover,
          clearBeforeHighlightObserver,
        ].includes(title) &&
        name === "user.hover"
      ) {
        if (
          (title === filterPopupReturnsOnUnmount && text(arg).includes("'Rename'")) ||
          (title === filterPopupReturnsBetweenTriggers && text(arg).includes("'Share'"))
        ) {
          const previous = title === filterPopupReturnsOnUnmount ? "submenuInput" : "firstInput";
          edits.push([
            call.parent.getStart(source),
            call.parent.getStart(source),
            `await sendMenuPointer(${previous}, "pointerLeave", { relatedTarget: menuCallbackHost(${text(arg)}) });`,
          ]);
        }
        replace(call.expression, "hoverMenuPointer");
      } else if (title === clearBeforeHighlightObserver && name === "user.unhover") {
        edits.push([
          call.parent.getStart(source),
          call.parent.getStart(source),
          'await sendMenuPointer(one, "pointerLeave", { pointerType: "touch" }); expectNativeAttribute(one, "data-highlighted", false);',
        ]);
        replace(call, 'sendMenuPointer(one, "pointerLeave")');
      } else if (menuSubmenuPointerCases.includes(title) && name === "fireEvent.click") {
        replace(call, 'await dispatchMenuHostKey(trigger, { key: "Enter" }, "keyDown")');
      } else if (
        menuSubmenuPointerCases.includes(title) &&
        name === "expect.toBe" &&
        text(arg) === "pointerType === 'mouse'"
      ) {
        replace(call, 'expectMenuFocus(input, pointerType !== "mouse")');
      } else if (
        title === filterSubmenuTriggerKeepsFocus &&
        name === "expect.toHaveAttribute" &&
        arg.text === "tabindex"
      ) {
        replace(call, 'expect(submenuTrigger).toHaveProp("focusable", false)');
      } else if (
        title === filterRestoreMatrix &&
        name === "user.keyboard" &&
        text(arg) === "closeKey"
      ) {
        replace(
          call,
          '(closeKey.includes("Tab") ? dispatchMenuHostKey(child, { key: "Tab", shiftKey: true }, "keyDown") : pressMenuKeys(closeKey))',
        );
      } else if (
        pointerTiming &&
        (name === "fireEvent.mouseEnter" ||
          name === "fireEvent.mouseLeave" ||
          name === "fireEvent.mouseOut")
      ) {
        if (title === rootHoverWithinTrigger && name === "fireEvent.mouseOut") {
          replace(
            call,
            `await sendMenuPointer(submenuTrigger, "pointerOut", { relatedTarget: menuCallbackHost(submenuTrigger) });
            expect(screen.queryByTestId("submenu")).toBe(null)`,
          );
        } else {
          const phase = name === "fireEvent.mouseEnter" ? "pointerEnter" : "pointerLeave";
          replace(call, `await sendMenuPointer(${text(arg)}, ${JSON.stringify(phase)})`);
        }
      } else if (name === "waitSingleFrame") {
        replace(call.expression, "waitMenuFrame");
      } else if (itemRerenders && name === "screen.getAllByRole") {
        replace(
          call,
          `screen.container.queryAll((node) => node.props.role === ${text(arg)} && node.props.accessible)`,
        );
      } else if (title === submenuTouchToggle && name === "waitForAnimationFrame") {
        replace(call.expression, "waitMenuFrame");
      } else if (title === submenuTouchToggle && name === "user.pointer") {
        const target = arg.properties.find((part) => text(part.name) === "target");
        replace(call, `releaseMenuTouch(${text(target.initializer)})`);
      } else if (title === submenuDirectionalOpen && name === "submenuItems.find") {
        replace(
          call,
          `submenuItems.find((item) => menuCallbackHost(item) === menuCallbackHost(screen.getByText("2.1")))`,
        );
      } else if (title === submenuDirectionalOpen && name === "item.hasAttribute") {
        replace(call, `item.props[${text(arg)}] !== undefined`);
      } else if (
        title === submenuDirectionalOpen &&
        name === "expect.toEqual" &&
        text(call.expression.expression.arguments[0]) === "highlightedItems"
      ) {
        edits.push([
          call.parent.end,
          call.parent.end,
          `
          await dispatchMenuHostKey(submenuItem1, { key: direction === "ltr" ? "ArrowLeft" : "ArrowRight" }, "keyDown");
          await waitFor(() => {
            expect(screen.queryByText("2.1")).toBeNull();
            expectMenuFocus(submenuTrigger, false);
            expect(screen.getByRole("menuitem", { name: "2" })).toHaveAttribute("data-highlighted");
          });`,
        ]);
      } else if (menuSubmenuTriggerCases.includes(title) && name === "fireEvent.focus") {
        replace(call, `await focusMenuHost(${text(arg)})`);
        if (title === submenuDirectionalOpen) {
          edits.push([
            call.parent.end,
            call.parent.end,
            'expect(screen.getByRole("menuitem", { name: "2" })).toHaveAttribute("data-highlighted");',
          ]);
        }
      } else if (
        title === clickDetachedSubmenu &&
        name === "expect.toBe" &&
        text(call.expression.expression.arguments[0]) === "submenuItem.textContent"
      ) {
        replace(call, "expect(submenuItem).toHaveTextContent(/^Nested$/)");
      } else if (name === "wait" && menubarNestedPointerCases.includes(title)) {
        replace(call.expression, "waitForNativeTimer");
      } else if (name === "wait" && title === menubarTabFocus) {
        replace(call.expression, "waitForNativeTimer");
      } else if (name === "user.tab" && menubarTabCases.includes(title)) {
        replace(call, "focusFirstNativeMenubarTrigger()");
      } else if (contextMenuTabEntry && name === "user.tab") {
        replace(
          call,
          call === contextMenuTabEntry
            ? "focusMenuHost(surface)"
            : `dispatchMenuHostKey(screen.getByRole("menu"), { key: "Tab", shiftKey: ${arg !== undefined} }, "keyDown")`,
        );
      } else if (contextMenuTabEntry && name === "fireEvent.contextMenu") {
        edits.push([call.parent.end, call.parent.end, "await waitMenuFrame();"]);
      } else if (
        name === "expect.toHaveFocus" &&
        title === menubarTabDisabled &&
        text(call.expression.expression.arguments[0]) === "document.body"
      ) {
        replace(call, "expectNoMenuFocus()");
      } else if (
        name === "expect.toHaveAttribute" &&
        title === menubarTabAfterDisabled &&
        arg.text === "tabindex"
      ) {
        const target = text(call.expression.expression.arguments[0]);
        replace(call, `expect(${target}.props.focusable).toBe(${call.arguments[1].text === "0"})`);
      } else if (title === nestedSingleClose && name === "fireEvent.mouseLeave") {
        // The original delivers leave and click together before the 50 ms hover timeout.
        // Native renderer delivery is asynchronous, so control that timer through both events.
        replace(
          call,
          `vi.useFakeTimers(); try { await sendMenuPointer(${text(arg)}, "pointerLeave")`,
        );
      } else if (title === nestedSingleClose && name === "wait") {
        replace(call, `act(() => vi.advanceTimersByTime(${text(arg)}))`);
        const end = call.parent.parent.end;
        edits.push([end, end, "} finally { vi.useRealTimers(); }"]);
      } else if (title === nestedSingleClose && name === "user.hover") {
        replace(call.expression, "hoverMenuPointer");
      } else if (title === hoverEscape && name === "user.keyboard") {
        replace(call, `pressMenuKeys(${text(arg)})`);
        edits.push([
          call.parent.parent.getStart(source),
          call.parent.parent.getStart(source),
          "expectMenuFocus(submenuTrigger, false);",
        ]);
      } else if (
        menuOutsideEscapeCases.includes(title) &&
        name === "expect.toBe" &&
        text(arg) === "document.body"
      ) {
        replace(
          call,
          'expectNoMenuFocus(); expectNativeAttribute(screen.getByTestId("submenu"), "data-open", false)',
        );
      } else if (
        menuOutsideEscapeCases.includes(title) &&
        name === "user.keyboard" &&
        ["{Escape}", "[Escape]"].includes(arg?.text)
      ) {
        replace(
          ts.isAwaitExpression(call.parent) ? call.parent : call,
          "expect(await nativeBack.request(nativeBack.registeredRequest())).toBe(true)",
        );
      } else if (
        menuHoverTailCases.includes(title) &&
        ["user.hover", "userEvent.hover"].includes(name)
      ) {
        replace(call.expression, "hoverMenuPointer");
      } else if (title === hoverThirdLevel && name === "fireEvent.mouseMove") {
        replace(call, `await moveMenuPointer(${text(arg)})`);
      } else if (title === hoverThirdLevel && name === "fireEvent.mouseLeave") {
        replace(call, `await sendMenuPointer(${text(arg)}, "pointerLeave")`);
      } else if (title === escapeThenLeave && name === "fireEvent.mouseLeave") {
        replace(
          call,
          `const ending = screen.getByTestId("menu", { includeHiddenElements: true });
          expectNativeAttribute(ending, "data-ending-style", false);
          await sendMenuPointer(ending, "pointerLeave");
          await act(() => actionsRef.current.unmount())`,
        );
      } else if (menuBackdropCases.includes(title) && ["user.hover", "user.click"].includes(name)) {
        const action = name === "user.hover" ? "hoverMenuPointer" : "pressMenuPointer";
        replace(call, `${action}(screen.getByRole("button", { name: "Open" }))`);
      } else if (title === nestedSingleClose && name === "fireEvent.click") {
        replace(call, `await releaseMenuTouch(${text(arg)})`);
      } else if (name === "user.hover" && menubarNestedPointerCases.includes(title)) {
        replace(call.expression, "hoverMenuPointer");
      } else if (
        name === "user.click" &&
        menubarNestedPointerCases.includes(title) &&
        call.arguments[1]
      ) {
        const delay = call.arguments[1].properties.find((prop) => text(prop.name) === "delay");
        replace(call, `pressMenuPointerType(${text(arg)}, "mouse", ${text(delay.initializer)})`);
      } else if (name === "user.hover" && triggerHoverHelper) {
        replace(call.expression, "hoverMenuPointer");
      } else if (name === "pressWithTouch" && title === menubarOutsideTouch) {
        const press = text(arg) === "outside" ? "pressOutsideMenu" : "releaseMenuTouch";
        replace(call, `await ${press}(${text(arg)})`);
      } else if (title === rootPendingSiblingHover && name === "vi.useFakeTimers") {
        // Keep the hover timeout on the test clock while React Native runs its intervals.
        replace(call, 'vi.useFakeTimers({ doNotFake: ["setInterval", "clearInterval"] })');
      } else if (
        title === nonStringifiableTypeahead &&
        name === "user.keyboard" &&
        arg.text === "c"
      ) {
        // Keep the two keys in one typeahead session while asserting the focus after each key.
        replace(call, `act(() => vi.advanceTimersByTime(100)); await pressMenuKeys(${text(arg)})`);
      } else if (title === rootHoverEntersSubmenu && name === "wait") {
        // Deliver the entire pointer crossing before advancing past the close delay.
        replace(call.parent, `vi.advanceTimersByTime(${text(arg)})`);
      } else if (menuHoverCases.includes(title) && name === "wait") {
        // The browser wait is already inside act. Keep that scope around the timer.
        replace(call, `new Promise((resolve) => setTimeout(resolve, ${text(arg)}))`);
      } else if (
        menuHoverCases.includes(title) &&
        (name === "enterWithMouse" || name === "userEvent.hover" || name === "pointer.hover")
      ) {
        const prefix = ts.isAwaitExpression(call.parent) ? "" : "await ";
        if (title === rootHoverEntersSubmenu && text(arg).includes("'Deep'")) {
          replace(
            call,
            `sendMenuPointer(screen.getByTestId("menu"), "pointerLeave", { relatedTarget: menuCallbackHost(${text(arg)}) });
            await sendMenuPointer(screen.getByRole("menuitem", { name: "More" }), "pointerLeave", { relatedTarget: menuCallbackHost(${text(arg)}) });
            await sendMenuPointer(screen.getByTestId("submenu"), "pointerEnter");
            await hoverMenuPointer(${text(arg)})`,
          );
        } else {
          replace(call, `${prefix}hoverMenuPointer(${text(arg)})`);
        }
      } else if (menuHoverCases.includes(title) && name === "moveMouse") {
        replace(call, `await sendMenuPointer(${text(arg)}, "pointerLeave")`);
      } else if (menuHoverCases.includes(title) && name === "fireEvent.mouseMove") {
        replace(
          call,
          `${title === highlightOnMove ? "const hoverPayload = " : ""}await moveMenuPointer(${text(arg)})`,
        );
      } else if (
        menuHoverCases.includes(title) &&
        (name === "fireEvent.mouseEnter" || name === "fireEvent.mouseLeave")
      ) {
        const target = text(arg) === "positioner" ? 'screen.getByRole("menu")' : text(arg);
        const phase = name === "fireEvent.mouseEnter" ? "pointerEnter" : "pointerLeave";
        const related =
          title === rootHoverKeepsSubmenu && phase === "pointerLeave"
            ? ", { relatedTarget: menuCallbackHost(submenu) }"
            : "";
        replace(call, `await sendMenuPointer(${target}, "${phase}"${related})`);
      } else if (title === controlledHoverClose && name === "expect.toBe" && text(arg) === "null") {
        // Native hover schedules its close independently of the animation frame.
        replace(call, `await waitFor(() => ${text(call)})`);
      } else if (
        [pointerHighlightEvents, submenuEnterHighlightEvent].includes(title) &&
        name === "fireEvent.click"
      ) {
        replace(call, `await pressMenuPointer(${text(arg)})`);
      } else if (title === pointerHighlightEvents && name === "fireEvent") {
        if (text(call.arguments[1]) === "hoverEvent") {
          replace(call, `const hoverEvent = await moveMenuPointer(${text(arg)})`);
        } else {
          replace(call, `const leaveEvent = await emitMenuPointer(${text(arg)}, "pointerLeave")`);
        }
      } else if (title === submenuEnterHighlightEvent && name === "fireEvent.mouseEnter") {
        replace(
          call,
          'await sendMenuPointer(submenuTrigger, "pointerEnter", { pointerType: "touch" }); expect(onItemHighlighted).not.toHaveBeenCalled(); const enterEvent = await emitMenuPointer(submenuTrigger, "pointerEnter")',
        );
      } else if (
        title === pointerHighlightEvents &&
        call.expression.name?.text === "toBeInstanceOf"
      ) {
        replace(
          call,
          text(arg) === "MouseEvent"
            ? 'expect(details.event).toEqual(expect.objectContaining({ type: "pointermove", pointerType: "mouse" }))'
            : 'expect(details.event.type).not.toBe("pointerleave")',
        );
      } else if (
        title === submenuEnterHighlightEvent &&
        call.expression.name?.text === "toBeInstanceOf"
      ) {
        replace(
          call,
          'expect(details.event).toBe(enterEvent); expect(enterEvent).toEqual(expect.objectContaining({ type: "pointerenter", pointerType: "mouse" }))',
        );
      } else if (title === highlightOnMove && name === "expect.any" && text(arg) === "Event") {
        replace(call, "hoverPayload");
      } else if (title === pointerListOpen && name === "fireEvent.mouseDown") {
        replace(call, `await pressMenuPointer(${text(arg)})`);
      } else if (title === pointerListOpen && name === "fireEvent.click") {
        replace(call, "");
      } else if (title === menuPopupFinalFocus && name === "fireEvent.pointerDown") {
        replace(call, `await pressMenuPointer(${text(arg)})`);
      } else if (title === menuPopupFinalFocus && name === "fireEvent.click") {
        replace(call, "");
      } else if (title === itemPointerCancellation && name === "expect.not.toThrow") {
        replace(
          call,
          'await expect(sendMenuPointer(item, "pointerDown")).resolves.toBeUndefined(); expect(onPointerDown).toHaveBeenCalledTimes(1)',
        );
      } else if (title === filterComposingEnter && name === "expect.not.toHaveBeenCalled") {
        edits.push([
          call.parent.end,
          call.parent.end,
          'expectMenuFocus(input, false); await pressMenuKeys("[Enter]"); expect(onClick).toHaveBeenCalledTimes(1);',
        ]);
      } else if (title === filterComposingArrow && name === "expect.toBe" && text(arg) === "null") {
        edits.push([
          call.parent.end,
          call.parent.end,
          'expectMenuFocus(input, false); await pressMenuKeys("[ArrowRight]", { requireEditorBinding: true }); await queryNativeRole("findByRole", "textbox", { name: "Filter folders" });',
        ]);
      } else if (
        title === triggerRelayModified &&
        name === "user.keyboard" &&
        arg.text === "{Control>}r{/Control}"
      ) {
        replace(call, 'dispatchMenuHostKey(trigger, { key: "r", ctrlKey: true }, "keyDown")');
      } else if (name === "user.keyboard" || name === "userEvent.keyboard") {
        if (title === mixedSubmenuClose && arg.text === "[ArrowLeft]") {
          const before = call.parent.parent.getStart(source);
          edits.push([
            before,
            before,
            `await pressMenuKeys("[ArrowLeft]");
            expect(onCloseAttempt).toHaveBeenCalledWith("list-navigation");
            expectNativeAttribute(trigger, "data-popup-open", false);
            expectNativeAttribute(screen.getByRole("menuitem", { name: "First" }), "data-highlighted", true);
            cancelClose = false;
          `,
          ]);
        }
        if (title === disabledFilterActivation && arg.text === "[ArrowDown][ArrowDown][Enter]") {
          replace(
            call,
            `pressMenuKeys("[ArrowDown][ArrowDown]");
            expect(input).toHaveAttribute("aria-activedescendant", screen.getByRole("menuitem", { name: "Archive" }).props.nativeID);
            await pressMenuKeys("[Enter]")`,
          );
        } else {
          replace(call.expression, "pressMenuKeys");
        }
        if (call === afterQuery) {
          edits.push([arg.end, arg.end, ", { requireEditorBinding: true }"]);
        }
      } else if (name === "user.click" && pointerPressCases.has(title)) {
        replace(call.expression, "pressMenuPointer");
        if (menubarMixedInputCases.includes(title) || title === detachedControlled) {
          edits.push([arg.end, arg.end, ", true"]);
        }
      } else if (
        name === "user.click" &&
        [nestedOutsideDismiss, detachedOutsideDismiss].includes(title)
      ) {
        const outside = text(arg) === "outside" || text(arg) === "screen.getByTestId('outside')";
        replace(call.expression, outside ? "pressOutsideMenu" : "pressMenuPointer");
      } else if (
        name === "user.click" &&
        [triggerlessExternalAnchor, restoreProgrammaticOpener].includes(title)
      ) {
        replace(call.expression, "pressMenuPointer");
        if (["anchor", "opener"].includes(text(arg))) {
          edits.push([
            call.parent.getStart(source),
            call.parent.getStart(source),
            `await focusMenuHost(${text(arg)});`,
          ]);
        }
      } else if (
        title === triggerlessExternalAnchor &&
        name === "vi.spyOn" &&
        text(arg) === "window"
      ) {
        replace(arg, "globalThis");
      } else if (title === triggerlessExternalAnchor && name === "onTestFinished") {
        replace(call.parent, "try {");
        const body = test.arguments.find(ts.isArrowFunction).body;
        edits.push([
          body.end - 1,
          body.end - 1,
          "} finally { requestFrame.mockRestore(); cancelFrame.mockRestore(); }",
        ]);
      } else if (title === triggerlessExternalAnchor && name === "advanceFrame") {
        const previous = call.parent.parent.parent.statements;
        const index = previous.indexOf(call.parent.parent);
        if (text(previous[index - 1]).startsWith("await user.click(nested)")) {
          edits.push([call.parent.parent.end, call.parent.parent.end, "await advanceFrame();"]);
        }
      } else if (title === triggerlessMenubarOutsideFocus && name === "user.click") {
        replace(
          call.parent.parent,
          "expect(menuBackdropSurfaces()).toHaveLength(0); await pressOutsideMenu(outside, user.press);",
        );
      } else if (
        title === submenuTriggerId &&
        name === "expect.toBe" &&
        text(arg) === "submenuTrigger"
      ) {
        replace(arg, "menuCallbackHost(submenuTrigger)");
      } else if (title === triggerlessSibling && text(call.expression) === "user[method]") {
        replace(call.expression, '(method === "hover" ? hoverMenuPointer : pressMenuPointer)');
      } else if (
        name === "expect.toHaveProperty" &&
        title === disabledTrigger &&
        arg.text === "disabled"
      ) {
        replace(call, `expect(${text(call.expression.expression.arguments[0])}).toBeDisabled()`);
      } else if (name === "fireEvent" && menubarDelayedTouchCases.includes(title)) {
        const payload = call.arguments[1];
        if (
          !ts.isNewExpression(payload) ||
          text(payload.expression) !== "PointerEvent" ||
          payload.arguments[0]?.text !== "click"
        ) {
          throw new Error("Expected a delayed Menubar touch click");
        }
        replace(call, `await releaseMenuTouch(${text(arg)})`);
      } else if (title === menuPopupToolbarCase && name === "fireEvent") {
        const [, initializer] = call.arguments[1].arguments;
        const key = initializer.properties.find((prop) => text(prop.name) === "key");
        replace(
          call,
          `await dispatchMenuHostKey(${text(arg)}, { key: ${text(key.initializer)} }, "keyDown")`,
        );
      } else if (name === "fireEvent.keyDown" || name === "fireEvent.keyUp") {
        const phase = name === "fireEvent.keyDown" ? "keyDown" : "keyUp";
        const awaitEvent = ts.isAwaitExpression(call.parent) ? "" : "await ";
        if (title === filterPopupCloseKeyMatrix) {
          edits.push([
            call.getStart(source),
            call.getStart(source),
            'await dispatchMenuHostKey(action, { key: "F1" }, "keyDown"); expectMenuFocus(action, false);',
          ]);
        }
        replace(
          call,
          `${awaitEvent}dispatchMenuHostKey(${call.arguments.map(text).join(", ")}, "${phase}")`,
        );
      } else if (
        menuHiddenNavigationCases.includes(title) &&
        name === "expect.toHaveAttribute" &&
        arg?.text === "tabindex"
      ) {
        replace(call, 'expect(hiddenItem).toHaveProp("focusable", false)');
      } else if (
        menuRovingCases.includes(title) &&
        name === "expect.toHaveAttribute" &&
        arg?.text === "tabindex"
      ) {
        const tabIndex = call.arguments[1].text;
        if (tabIndex !== "0" && tabIndex !== "-1") {
          throw new Error(`Unexpected tabindex assertion in ${title}`);
        }
        // The renderer checks the highlight. The mounted Android replay observes focus and Tab.
        replace(
          call,
          `expect(isMenuHostHighlighted(${text(call.expression.expression.arguments[0])})).toBe(${tabIndex === "0"})`,
        );
      } else if (
        title === `${menuList}keeps virtual focus on the input without making the list tabbable` &&
        name === "expect.toHaveAttribute" &&
        arg?.text === "tabindex"
      ) {
        replace(
          call,
          `expect(${text(call.expression.expression.arguments[0])}).toHaveProp("focusable", false)`,
        );
      } else if (
        name === "expect.toBe" &&
        title === menuTriggerKeyboardCases[1] &&
        text(call.expression.expression.arguments[0]) === "button.tagName"
      ) {
        replace(
          call,
          'expect(button.props.testID).toBe(buttonType === "native" ? undefined : "custom-trigger-host")',
        );
      } else if (
        name === "expect.toHaveBeenLastCalledWith" &&
        text(call.expression.expression.arguments[0]) === "onItemHighlighted" &&
        text(arg) !== "undefined" &&
        (text(arg) === "one" ||
          [
            highlightOnMove,
            pointerHighlightEvents,
            submenuEnterHighlightEvent,
            insertedHighlight,
            filterHighlightByOrientation,
            filterHighlightSubmenu,
          ].includes(title))
      ) {
        replace(arg, `menuCallbackHost(${text(arg)})`);
      } else if (name === "isHiddenFromAssistiveTechnology") {
        replace(call.expression, "isHiddenFromAccessibility");
      } else if (
        ts.isPropertyAccessExpression(call.expression) &&
        call.expression.name.text === "toBeInaccessible"
      ) {
        const receiver = call.expression.expression;
        const negated = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
        const assertion = negated ? receiver.expression : receiver;
        replace(
          call,
          `expect(isHiddenFromAccessibility(${text(assertion.arguments[0])})).toBe(${!negated})`,
        );
      } else if (name?.endsWith(".setSelectionRange")) {
        replace(
          call,
          `${ts.isAwaitExpression(call.parent) ? "" : "await "}selectMenuCaret(${text(call.expression.expression)}, ${call.arguments.map(text).join(", ")})`,
        );
      } else if (name?.endsWith(".toBeInstanceOf") && arg?.getText(source) === "KeyboardEvent") {
        replace(
          call,
          `expectMenuKeyboardPayload(${text(call.expression.expression.arguments[0])})`,
        );
      } else if (
        ts.isPropertyAccessExpression(call.expression) &&
        call.expression.name.text === "toBe" &&
        ts.isCallExpression(call.expression.expression) &&
        text(call.expression.expression.arguments[0]).endsWith(".trigger") &&
        arg
      ) {
        replace(
          call,
          `expectMenuCallbackHost(${text(call.expression.expression.arguments[0])}, ${text(arg)})`,
        );
      } else if (ts.isPropertyAccessExpression(call.expression) && call.arguments.length === 0) {
        const { expression: target, name: operation } = call.expression;
        if (operation.text === "focus") {
          let owner = call.parent;
          while (owner && !ts.isFunctionLike(owner)) owner = owner.parent;
          const asynchronous =
            (focusList && owner === test) ||
            owner?.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword);
          const handler = asynchronous ? "focusMenuHost" : "requestMenuHostFocus";
          replace(
            call,
            `${asynchronous && !ts.isAwaitExpression(call.parent) ? "await " : ""}${handler}(${text(target)})`,
          );
        } else if (operation.text === "blur") {
          replace(
            call,
            `${ts.isAwaitExpression(call.parent) ? "" : "await "}blurMenuHost(${text(target)})`,
          );
        } else if (operation.text === "toHaveFocus") {
          const negated = ts.isPropertyAccessExpression(target) && target.name.text === "not";
          const expectCall = negated ? target.expression : target;
          if (ts.isCallExpression(expectCall) && callName(expectCall.expression) === "expect") {
            replace(call, `expectMenuFocus(${text(expectCall.arguments[0])}, ${negated})`);
          }
        }
      }
    }
  }
  return edits;
}

function menuStoreSourceEdits(source) {
  const edits = [];
  const replace = (node, value) => edits.push([node.getStart(source), node.end, value]);
  const privateModules = new Map([
    ["./MenuStore", "menu/store/MenuStore.native.js"],
    ["./menuTreeEvents", "menu/utils/menuTreeEvents.js"],
    ["../../utils/popups/tree/PopupTreeRegistry", "utils/popups/tree/PopupTreeRegistry.js"],
  ]);
  for (const { moduleSpecifier } of source.statements) {
    const path = privateModules.get(moduleSpecifier?.text);
    if (path) {
      replace(
        moduleSpecifier,
        JSON.stringify(`../../../../../../../npm/@rnbase-ui/react/dist/native/${path}`),
      );
    } else if (moduleSpecifier?.text === "../../internals/createBaseUIEventDetails") {
      replace(moduleSpecifier, '"@rnbase-ui/react/internals/createBaseUIEventDetails"');
    }
  }
  const elementFactories = findAll(
    source,
    (node) => ts.isCallExpression(node) && callName(node.expression) === "document.createElement",
  );
  if (elementFactories.length)
    edits.push([
      0,
      0,
      `import { render as renderMenuStoreHost } from "@testing-library/react-native";
async function createMenuStoreTrigger() {
  let host;
  await renderMenuStoreHost(<View ref={(element) => { host = element; }} />);
  return host;
}
`,
    ]);
  for (const test of findAll(source, isTest)) {
    const renderHost = findAll(
      test,
      (node) => ts.isCallExpression(node) && callName(node.expression) === "document.createElement",
    );
    if (renderHost.length) {
      const callback = test.arguments.find(ts.isArrowFunction);
      edits.push([callback.getStart(source), callback.getStart(source), "async "]);
      renderHost.forEach((call) => replace(call, "await createMenuStoreTrigger()"));
    }
    for (const node of findAll(test, ts.isNewExpression)) {
      if (["MouseEvent", "KeyboardEvent"].includes(node.expression.getText(source))) {
        replace(node.expression, "Event");
      }
    }
  }
  return edits;
}

module.exports = {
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
  menuFilterCompositionKeys,
  filterNativePointerCases,
  filterHoverOwnershipCases,
  filterPopupReturnsAfterTap,
  filterPopupReturnsFromPlain,
  filterRestoreMatrix,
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
};
