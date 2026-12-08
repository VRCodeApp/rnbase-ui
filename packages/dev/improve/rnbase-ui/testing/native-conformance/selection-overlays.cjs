const menuFocusWindow = require("#menu-focus-window-cases");
const {
  anchoredSourceEdits,
  anchoredOverlayNativeSourceEdits,
  detachedDialogSourceEdits,
  drawerProviderSourceEdits,
  drawerGestureSourceEdits,
  drawerPopupNativeSourceEdits,
  drawerRootNativeSourceEdits,
  drawerSnapPointSourceEdits,
  drawerSwipeSourceEdits,
  drawerViewportSourceEdits,
  dialogPortalSourceEdits,
  dialogRootSourceEdits,
  dialogPopoverDismissalSourceEdits,
  overlaySourceEdits,
  overlayFixtureSourceEdits,
  popoverDetachedSourceEdits,
  popoverHoverFocusSourceEdits,
  popoverPositionerSourceEdits,
  popoverTriggerSourceEdits,
  toastProviderSourceEdits,
  toastLabelSourceEdits,
  toastNativeSourceEdits,
  toastSourceEdits,
  toastSwipeSourceEdits,
  toastViewportSourceEdits,
  tooltipNativeSourceEdits,
  tooltipDisabledHostSourceEdits,
} = require("#overlay-behavior");
const { behaviorGaps } = require("#overlay-gaps");
const anchoredTouchScroll = require("#anchored-touch-scroll-catalog");
const { drawerPlatformGaps } = require("#drawer-platform-gaps");
const navigationFocusObservations = require("#navigation-focus-observations");
const { tooltip: tooltipWindowReturn } =
  require("#hover-trigger-window-return-observations").declarations;
const toastWindowTimer = require("#toast-window-timer-observations");
const toastFocusRecordings = [
  {
    receipt: "android-focus-scope/toast-focus-observations.json",
    recording: require("#toast-focus-observations"),
  },
  {
    receipt: "android-focus-scope/toast-focus-followup-observations.json",
    recording: require("#toast-focus-followup-observations"),
  },
  {
    receipt: "android-focus-scope/toast-close-transaction-observations.json",
    recording: require("#toast-close-transaction-observations"),
  },
  {
    receipt: "android-focus-scope/toast-viewport-exit-focus-observations.json",
    recording: require("#toast-viewport-exit-focus-observations"),
  },
];
const { arrayLiteralOf, callName } = require("#upstream");
const ts = require("typescript-js");

function cases(suite, ...titles) {
  return titles.map((title) => `${suite} › ${title}`);
}

function toastCases(only) {
  return { only, sourceEdits: toastSourceEdits, lowerBrowserGuards: true };
}

const behaviorCases = {
  "drawer/content/DrawerContent.test.tsx": { portable: true },
  "drawer/indent/DrawerIndent.test.tsx": { portable: true },
  "drawer/indent-background/DrawerIndentBackground.test.tsx": { portable: true },
  "tooltip/popup/TooltipPopup.test.tsx": [
    "<Tooltip.Popup /> › should render the children",
    "<Tooltip.Popup /> › throws a descriptive error when rendered outside <Tooltip.Positioner>",
  ],
  "alert-dialog/root/AlertDialogRoot.test.tsx": {
    sourceEdits: overlaySourceEdits,
    lowerBrowserGuards: true,
    omitDeclarations: ["AlertDialogState"],
    omitSetup: [
      "popupConformanceTests",
      "dialogRootSharedTests",
      "detachedTriggersConformanceTests",
    ],
    only: [
      "<AlertDialog.Root /> › prop: onOpenChange › keeps the trigger data-popup-open attribute and handle.isOpen when a controlled close is vetoed",
      "<AlertDialog.Root /> › prop: onOpenChange › does not close when the backdrop is clicked",
      "<AlertDialog.Root /> › ARIA attributes",
      "<AlertDialog.Root /> › renders a viewport",
      "<AlertDialog.Root /> › synchronizes trigger ARIA attributes when initially open with a handle",
      "<AlertDialog.Root /> › synchronizes detached trigger ARIA attributes when initially open with a handle",
      "<AlertDialog.Root /> › does not re-render inactive detached triggers when the popup opens and closes",
      "<AlertDialog.Root /> › handle-backed roots › rewires the trigger and keeps pointer dismissal disabled after the root remounts while open",
      "<AlertDialog.Root /> › modality › makes other interactive elements on the page inert when a modal dialog is open",
    ],
  },
  "dialog/title/DialogTitle.test.tsx": [
    "<Dialog.Title /> › prop: render › labels the popup with the id of the render element",
    "<Dialog.Title /> › prop: render › does not reference a missing id when the render element removes it",
    "<Dialog.Title /> › with two titles › does not let an older title without an id clear the newer title",
    "<Dialog.Title /> › with two titles › does not let an older title that unmounts clear the newer title",
  ],
  "dialog/root/DialogRoot.detached-triggers.test.tsx": {
    sourceEdits: overlaySourceEdits,
    portable: true,
    suites: ["<Dialog.Root /> › handle-backed root ownership"],
    lowerBrowserGuards: true,
    omitSetup: ["detachedTriggersConformanceTests"],
    include: [
      ...cases("<Dialog.Root /> › multiple triggers within Root", "keeps the payload reactive"),
      ...cases(
        "<Dialog.Root /> › multiple detached triggers",
        "attaches fresh root state when the root remounts after being unmounted while open",
        "resets stale payload when a handle-backed root remounts",
        "notifies persistent detached triggers after attaching fresh root state on remount",
        "resets stale controlled open state when a handle-backed root remounts uncontrolled",
        "does not warn when a handle-backed root remounts controlled after being uncontrolled",
        "keeps ARIA controls in sync when a detached handle is recreated while open",
        "keeps the payload reactive",
      ),
      ...cases(
        "<Dialog.Root /> › imperative actions on the handle",
        "associates an imperative open-by-id with a persistent detached trigger after the root remounts",
        "stops resolving a handle-A trigger after the root switches to handle B",
        "does not associate the only rendered trigger when opened with a payload",
        "does not let a trigger that mounts while open replace the programmatic payload",
        "keeps the programmatic payload when a controlled dialog declines a close request",
      ),
    ],
  },
  "dialog/trigger/DialogTrigger.test.tsx": [
    "<Dialog.Trigger /> › throws a descriptive error without a root or handle",
  ],
  "dialog/backdrop/DialogBackdrop.test.tsx": cases(
    "<Dialog.Backdrop /> › prop: forceRender",
    "renders only the root backdrop by default",
    "always renders by default when not nested",
    "renders only the root backdrop with multiple nesting levels",
    "always renders when true",
  ),
  "dialog/close/DialogClose.test.tsx": {
    sourceEdits: overlaySourceEdits,
    only: [
      ...cases("<Dialog.Close /> › prop: disabled", "disables the button", "custom element"),
      ...cases(
        "<Dialog.Close />",
        "closes the dialog when undefined is passed to the `onClick` prop",
        "does not close the dialog when the Base UI click handler is prevented",
      ),
    ],
  },
  "dialog/portal/DialogPortal.test.tsx": cases(
    "<Dialog.Portal />",
    "throws a descriptive error when a portaled part is rendered without <Dialog.Portal>",
  ),
  "dialog/popup/DialogPopup.test.tsx": {
    sourceEdits: overlaySourceEdits,
    omitSetup: ["popupFocusPropsTests"],
    only: [
      ...cases(
        "<Dialog.Popup />",
        "throws a descriptive error when rendered outside <Dialog.Root>",
      ),
      ...cases(
        "<Dialog.Popup /> › prop: keepMounted",
        "should keep the dialog mounted when keepMounted=true",
        "should not keep the dialog mounted when keepMounted=$name",
      ),
      ...cases("<Dialog.Popup /> › prop: id", "keeps the generated id when undefined ($name)"),
      ...cases(
        "<Dialog.Popup /> › prop: initialFocus",
        "focuses the popup itself rather than inner content when opened by touch",
      ),
      ...cases(
        "<Dialog.Popup /> › prop: finalFocus",
        "respects finalFocus when initialFocus points outside the popup",
        "moves final focus to trigger if initialFocus points outside the popup and finalFocus is not specified",
      ),
    ],
  },
  "dialog/root/DialogRoot.test.tsx": {
    sourceEdits: (source, path, wanted) => [
      ...anchoredSourceEdits(source, path, wanted),
      ...dialogRootSourceEdits(source, path, wanted),
    ],
    omitSetup: ["popupConformanceTests", "dialogRootSharedTests"],
    only: [
      ...cases(
        "<Dialog.Root />",
        "keeps trigger ownership when another trigger mounts while open",
        "closes one sibling dialog per Escape press when several open together",
      ),
      ...cases(
        "<Dialog.Root /> › when using $name",
        "ARIA attributes",
        "prop: onOpenChange › reports no trigger when closing with an initial trigger id that is not mounted",
        "prop: onOpenChange › calls onOpenChange with the reason for change when user clicks backdrop while the modal dialog is open",
      ),
    ],
  },
  "dialog/viewport/DialogViewport.test.tsx": {
    sourceEdits: overlaySourceEdits,
    only: cases(
      "<Dialog.Viewport />",
      "renders only when the dialog is mounted by default",
      "stays mounted when used within a keepMounted portal",
    ),
  },
  "drawer/popup/DrawerPopup.test.tsx": {
    sourceEdits: overlaySourceEdits,
    omitSetup: ["popupFocusPropsTests"],
    omitDeclarations: ["PopupHeightProbe"],
    only: [
      ...cases(
        "<Drawer.Popup /> › prop: id",
        "sets a custom id that the trigger controls",
        "keeps the generated id when undefined",
      ),
      ...cases(
        "<Drawer.Popup />",
        "does not throw when a popup render function produces no element",
        "applies a negative snap point offset to upward drawers",
      ),
    ],
  },
  "drawer/provider/DrawerProvider.test.tsx": {
    sourceEdits: drawerProviderSourceEdits,
    omitDeclarations: ["ProviderControls", "VisualStateCase"],
    only: cases(
      "<Drawer.Provider />",
      "stays active until every open drawer is closed or removed",
      "allows indent parts to render without a provider",
    ),
  },
  "drawer/root/DrawerRoot.test.tsx": {
    omitSetup: ["vi.mock"],
    omitDeclarations: [
      "useIdMockState",
      "ActiveSnapPointDisplay",
      "SnapPointResetCase",
      "DefaultSnapPointResetCase",
      "SnapPointChangeDetailsCase",
      "CanceledCloseSnapPointResetCase",
      "SnapPointContextControls",
      "NestedSwipeProgressProbe",
      "NestedSwipeProgressSubscriber",
      "NestedSwipeProgressControls",
      "MissingRootContextConsumer",
    ],
    only: cases(
      "<Drawer.Root />",
      "exposes the attributes rendered by borrowed trigger and close parts",
      "supports detached triggers with handles",
      "does not re-render inactive detached triggers when the popup opens and closes",
      "supports imperative actions with handles",
      "attaches fresh root state when a handle-backed root remounts",
      "synchronizes trigger aria-controls with the popup id",
    ),
  },
  "drawer/swipe-area/DrawerSwipeArea.test.tsx": {
    sourceEdits: drawerSwipeSourceEdits,
    omitSetup: ["vi.mock"],
    omitDeclarations: [
      "useIdMockState",
      "eventUtilsMockState",
      "StoreProbe",
      "pressOutside",
      "pressOutsideTouch",
    ],
    only: cases(
      "<Drawer.SwipeArea />",
      "opens the drawer when swiped in the open direction",
      "does not open when the swipe direction never locks to the open direction",
      "does not open the drawer when disabled",
      "respects custom swipeDirection",
      "opens the drawer when swiped with touch events",
      "applies data-swiping during an active swipe gesture",
    ),
  },
  "navigation-menu/content/NavigationMenuContent.test.tsx": {
    omitSetup: ["describeConformance.skip"],
    sourceEdits: overlayFixtureSourceEdits,
    only: cases(
      "<NavigationMenu.Content />",
      "moves content into the popup and keeps it there when switching triggers",
      "keeps content mounted inside the popup when closed if the portal is kept mounted",
    ),
  },
  "navigation-menu/link/NavigationMenuLink.test.tsx": {
    nativeTextFocus: true,
    lowerBrowserGuards: true,
    only: [
      ...cases(
        "<NavigationMenu.Link /> › prop: closeOnClick",
        "closes the menu when clicking a link when true",
        "does not close the menu when clicking a link when false",
      ),
      ...cases(
        "<NavigationMenu.Link /> › prop: active",
        'when `true`, renders with aria-current="page"',
        'when `false`, does not render with aria-current="page"',
      ),
      "<NavigationMenu.Link /> › keeps the menu open when a link loses focus without a related target",
    ],
  },
  "navigation-menu/root/NavigationMenuRoot.test.tsx": {
    sourceEdits: overlaySourceEdits,
    only: [
      ...cases(
        "<NavigationMenu.Root />",
        "does not apply aria-orientation to the top-level list or root element",
        "does not apply aria-orientation to nested lists or root elements",
      ),
      ...cases(
        "<NavigationMenu.Root /> › interactions",
        "opens on hover with mouse input",
        "does not open on hover with touch input",
        "opens on click with touch input",
        "does not close menu when clicking a different trigger on touch",
        "restores hover open after a quick click then trigger switch",
        "closes after pointerdown on a link in a hover-open popup when pointer leaves",
      ),
      ...cases(
        "<NavigationMenu.Root /> › patient click threshold",
        "stays open if hovered then clicked within the patient threshold",
        "closes if hovered then clicked after the patient threshold",
      ),
      "<NavigationMenu.Root /> › prop: defaultValue › should respect defaultValue",
      "<NavigationMenu.Root /> › prop: delay › respects custom delay value",
      "<NavigationMenu.Root /> › prop: closeDelay › respects custom closeDelay value",
      ...cases(
        "<NavigationMenu.Root /> › prop: onValueChange",
        "should call onValueChange when value changes",
        "should be controlled by value prop",
        "does not open when onValueChange cancels the interaction",
        "treats a falsy item value (%s) as a valid open value",
      ),
      ...cases(
        "<NavigationMenu.Root /> › prop: disabled",
        "does not open on click when the trigger is disabled",
        "does not open on hover when the trigger is disabled",
        "does not open on touch when the trigger is disabled",
      ),
      ...cases(
        "<NavigationMenu.Root /> › prop: actionsRef",
        "keeps the popup mounted until the unmount action completes closing",
        "automatically unmounts with an actions ref and completes closing once",
        "closes through the `close` action so `onValueChange` can opt out",
        "keeps the opt-out when the `close` action is called again while closed",
        "ignores `unmount` while the popup is open",
        "still unmounts on a later close after `unmount` was called while open",
      ),
      ...cases(
        "<NavigationMenu.Root /> › nested popups",
        "keeps a hover-open menu open when pointerdown happens on a nested dialog trigger",
        "keeps the menu open when interacting with a nested dialog",
        "keeps the menu open when interacting with a nested popover",
      ),
      ...cases(
        "<NavigationMenu.Root /> › nested menus",
        "opens nested menu on hover and stays open when hovering over nested popup",
        "handles inline nested menu without positioner/popup correctly",
        "keeps parent menu open when hovering inline nested triggers without defaultValue",
        "closes the parent menu after a nested submenu closes on delayed hover-out",
        "closes the parent menu when a nested link with closeOnClick is clicked",
        "calls onValueChange on the parent root when nested closeOnClick link is clicked",
        "closes all levels when a deeply nested link with closeOnClick is clicked",
      ),
      ...cases(
        "<NavigationMenu.Root /> › nested menus › inline nested viewport",
        "renders viewport content correctly for inline nested menu",
        "switches content in viewport when hovering different nested triggers",
        "closes inline nested viewport when parent menu closes",
        "maintains inline viewport state when hovering between triggers and content",
        "handles click interactions on inline nested menu triggers",
        "adds popup-open data attributes to the active icon",
        "treats a falsy value (%s) as open for inline nested trigger interactions",
        "propagates a nested close with a falsy open value to the parent root",
      ),
    ],
  },
  "popover/popup/PopoverPopup.test.tsx": {
    omitSetup: ["popupFocusPropsTests"],
    only: [
      "<Popover.Popup /> › throws a descriptive error when rendered outside <Popover.Root>",
      "<Popover.Popup /> › throws a descriptive error when rendered outside <Popover.Positioner>",
      "<Popover.Popup /> › should render the children",
    ],
  },
  "preview-card/popup/PreviewCardPopup.test.tsx": [
    "<PreviewCard.Popup /> › throws a descriptive error when rendered outside <PreviewCard.Root>",
    "<PreviewCard.Popup /> › throws a descriptive error when rendered outside <PreviewCard.Positioner>",
    "<PreviewCard.Popup /> › should render the children",
  ],
  "popover/close/PopoverClose.test.tsx": cases(
    "<Popover.Close />",
    "renders when popover is closed",
    "should close popover when clicked",
    "reports no trigger when the active trigger id has no mounted trigger",
  ),
  "popover/positioner/PopoverPositioner.test.tsx": {
    omitSetup: ["positionerConformanceTests"],
    only: cases(
      "<Popover.Positioner />",
      "throws a descriptive error when rendered outside <Popover.Portal>",
    ),
  },
  "popover/root/PopoverRoot.test.tsx": {
    sourceEdits: anchoredSourceEdits,
    lowerBrowserGuards: true,
    omitSetup: ["popupConformanceTests"],
    only: [
      ...cases(
        "<Popover.Root /> › closing before the popup attaches",
        "unmounts the popup when a layout effect closes it on mount",
        "unmounts the popup when a layout effect closes it right after a press opens it",
      ),
      ...cases(
        "<Popover.Root /> › when using $name",
        "should render the children",
        "uncontrolled open › should close when the anchor is clicked twice",
        "controlled open › should call onChange when the open state changes",
        "controlled open › unmounts on a normal close after preventUnmountOnClose and external reopen",
        "prop: defaultOpen › remains uncontrolled, so a trigger click closes it",
        "BaseUIChangeEventDetails › onOpenChange cancel() prevents closing from a close press without changing the trigger",
        "BaseUIChangeEventDetails › unmounts on a later normal close after a preventUnmountOnClose cycle and reopen",
      ),
      ...cases(
        "<Popover.Root /> › when using $name › prop: actionsRef",
        "unmounts the popover when the `unmount` method is called",
        "does not repeat closing completion when `unmount` is called after the automatic unmount",
        "keeps the opt-out when a controlled close is applied in a transition",
        "ignores `unmount` while the popup is open",
        "unmounts when `close` and `unmount` are called in one batch",
        "unmounts when `close` and `unmount` are called in one batch while controlled",
        "still unmounts on a later close after `unmount` was called while open",
        "still unmounts on a later close after `unmount` and a reopen in one batch",
        "completes closing once when `unmount` is called twice in one batch",
      ),
    ],
  },
  "preview-card/positioner/PreviewCardPositioner.test.tsx": {
    omitSetup: ["positionerConformanceTests"],
    only: cases(
      "<PreviewCard.Positioner />",
      "throws a descriptive error when rendered outside <PreviewCard.Portal>",
    ),
  },
  "preview-card/root/PreviewCardRoot.test.tsx": {
    sourceEdits: anchoredSourceEdits,
    lowerBrowserGuards: true,
    nativeTextFocus: true,
    omitSetup: ["beforeEach", "popupConformanceTests"],
    only: [
      ...cases(
        "<PreviewCard.Root />",
        "keeps the payload while a controlled reopen moves to another trigger",
        "data-instant › is focus when the card opens from trigger focus",
      ),
      ...cases(
        "<PreviewCard.Root /> › when using $name › uncontrolled open",
        "should open when the trigger is hovered",
        "should close when the trigger is unhovered",
        "should close when the trigger is blurred",
      ),
      ...cases(
        "<PreviewCard.Root /> › when using $name › prop: onOpenChange",
        "should call onOpenChange when the open state changes",
        "does not close after hovering out of a popup opened externally",
        "closes after hovering out of a popup opened by its trigger",
        "does not call onOpenChange again when the trigger is re-hovered while open",
      ),
      ...cases(
        "<PreviewCard.Root /> › when using $name › prop: actionsRef",
        "closes the preview card when the `close` method is called",
      ),
    ],
  },
  "preview-card/trigger/PreviewCardTrigger.test.tsx": cases(
    "<PreviewCard.Trigger />",
    "throws without PreviewCard.Root or a handle",
  ),
  "preview-card/viewport/PreviewCardViewport.test.tsx": {
    omitSetup: ["viewportConformanceTests"],
    only: cases(
      "<PreviewCard.Viewport />",
      "throws a descriptive error when rendered outside <PreviewCard.Positioner>",
    ),
  },
  "tooltip/portal/TooltipPortal.test.tsx": {
    sourceEdits: overlaySourceEdits,
    only: cases(
      "<Tooltip.Portal /> › prop: keepMounted",
      "renders the closed popup as hidden instead of unmounting it",
      "unmounts the closed popup by default",
    ),
  },
  "tooltip/positioner/TooltipPositioner.test.tsx": {
    omitSetup: ["positionerConformanceTests"],
    only: cases(
      "<Tooltip.Positioner />",
      "prop: side › uses the side prop over the default",
      "throws a descriptive error when rendered outside <Tooltip.Root>",
      "throws a descriptive error when rendered outside <Tooltip.Portal>",
    ),
  },
  "tooltip/root/TooltipRoot.test.tsx": {
    sourceEdits: anchoredSourceEdits,
    lowerBrowserGuards: true,
    omitSetup: ["beforeEach", "afterEach", "popupConformanceTests"],
    only: [
      ...cases(
        "<Tooltip.Root />",
        "keeps the payload while a controlled reopen moves to another trigger",
        "preventUnmountOnClose() › unmounts on a normal close after a prevented close and initially open remount",
      ),
      ...cases(
        "<Tooltip.Root /> › when using $name › prop: disabled",
        "should close if open when becoming disabled",
        "reopens when re-enabled if the disabled close was canceled",
        "does not report the open completion again when it toggles on a kept-mounted open tooltip",
        "does not throw error when combined with defaultOpen",
        "marks the trigger as disabled when the root is disabled",
      ),
      ...cases(
        "<Tooltip.Root /> › when using $name › prop: actionsRef",
        "closes the tooltip when the `close` method is called",
      ),
    ],
  },
  "tooltip/trigger/TooltipTrigger.test.tsx": {
    omitSetup: ["beforeEach"],
    only: cases(
      "<Tooltip.Trigger />",
      "throws a descriptive error when rendered without a root or a handle",
    ),
  },
  "toast/action/ToastAction.test.tsx": toastCases(
    cases(
      "<Toast.Action />",
      "performs an action when clicked",
      "forwards actionProps to the button",
      "does not render if it has no children",
      "renders content passed through the render prop",
      "does not render a childless render prop when there is no action content",
      "renders the toast action content through a childless render prop",
    ),
  ),
  "toast/close/ToastClose.test.tsx": {
    ...toastCases(cases("<Toast.Close />", "closes the toast when clicked")),
    nativeTextFocus: true,
  },
  "toast/root/ToastRoot.test.tsx": {
    lowerBrowserGuards: true,
    sourceEdits: toastSwipeSourceEdits,
    only: cases(
      "<Toast.Root /> › swipe behavior",
      "dismisses toast when swiped down with downward swipe direction",
      "dismisses toast when swiped left with leftward swipe direction",
      "dismisses toast when swiped right with rightward swipe direction",
      "allows swiping in multiple directions when specified",
      "does not dismiss when swiped in non-specified direction",
      "does not dismiss when swipe distance is below threshold",
    ),
  },
  "toast/createToastManager.test.tsx": toastCases([
    ...cases(
      "createToastManager › add",
      "adds a toast",
      "upserts a toast when adding with an existing id",
    ),
    ...cases(
      "createToastManager › promise",
      "adds a toast with the loading state that is updated with the success state",
      "does not inherit a loading timeout when success does not specify one",
      "adds a toast with the loading state that is updated with the error state",
      "does not reopen a dismissed promise toast when it resolves",
    ),
    ...cases(
      "createToastManager › update",
      "updates a toast",
      "derives the update from the current toast when given a function",
      "resets the auto-dismiss timer when updating with the same timeout value",
      "resets the auto-dismiss timer when updating from 0 to a timeout, then updating with the same timeout again",
      "auto-dismisses when updating timeout from 0 to a positive value",
      "schedules a timer when updating a loading toast to a non-loading type",
      "does not clear the auto-dismiss timer when updated twice before a re-render",
    ),
    ...cases(
      "createToastManager › close",
      "closes a toast",
      "closes all toasts",
      "does not call onClose when closing toasts that are already ending",
    ),
  ]),
  "toast/useToastManager.test.tsx": toastCases([
    ...cases(
      "useToast › add",
      "adds a toast to the viewport that auto-dismisses after 5s by default",
      "ignores transitionStatus when upserting an existing toast",
      "increments updateKey when adding again with the same id",
      "option: timeout › dismisses the toast after the specified timeout",
      "option: title › renders the title",
      "option: description › renders the description",
      "option: type › renders the type",
      "option: onClose › calls onClose when the toast is closed",
      "option: onClose › calls onClose when the toast auto-dismisses",
      "option: onRemove › calls onRemove when the toast is removed",
    ),
    ...cases(
      "useToast › promise",
      "displays success state as description after promise resolves",
      "displays error state as description after promise rejects",
      "passes data when success is a function",
      "accepts a function that returns full options for the success state",
      "passes data when error is a function",
      "supports custom options",
      "does not reopen a dismissed promise toast when it resolves",
    ),
    ...cases(
      "useToast › promise › timeout handling",
      "auto-dismisses success toast after default timeout when promise resolves",
      "auto-dismisses error toast after default timeout when promise rejects",
      "uses custom timeout from success options when promise resolves",
      "uses custom timeout from error options when promise rejects",
      "uses provider timeout when no custom timeout is specified",
      "does not inherit a loading timeout when success does not specify one",
      "does not auto-dismiss when timeout is set to 0",
    ),
    ...cases(
      "useToast › update",
      "updates the toast",
      "increments updateKey when updating a toast",
      "auto-dismisses when timeout changes from 0 to a positive value",
      "schedules a timer when updating a loading toast to a non-loading type",
    ),
    ...cases("useToast › close", "closes a toast", "closes all toasts"),
    ...cases("useToast › prop: timeout", "applies a changed timeout to toasts added afterwards"),
    ...cases(
      "useToast › prop: limit",
      "marks toasts as limited when the limit is exceeded",
      "unmarks toasts as limited when the limit is not exceeded",
      "preserves limited state when upserting a limited toast",
      "recomputes limited toasts when the limit prop changes",
    ),
  ]),
};

const additionalCases = {
  "dialog/backdrop/DialogBackdrop.test.tsx": ['<Dialog.Backdrop /> › has role="presentation"'],
  "dialog/description/DialogDescription.test.tsx": [
    "<Dialog.Description /> › prop: render › describes the popup with the id of the render element",
    "<Dialog.Description /> › prop: render › does not reference a missing id when the render element removes it",
    "<Dialog.Description /> › with two descriptions › does not let an older description without an id clear the newer description",
    "<Dialog.Description /> › with two descriptions › does not let an older description that unmounts clear the newer description",
  ],
  "dialog/popup/DialogPopup.test.tsx": [
    "<Dialog.Popup /> › style hooks › adds the `nested` and `nested-dialog-open` style hooks if a dialog has a parent dialog",
    "<Dialog.Popup /> › style hooks › adds the `nested` and `nested-dialog-open` style hooks if a dialog has a parent alert dialog",
  ],
  "dialog/root/DialogRoot.detached-triggers.test.tsx": [
    "<Dialog.Root /> › handle-backed root ownership › multiple roots sharing one handle › does not warn when one root replaces another during a route transition",
    "<Dialog.Root /> › handle-backed root ownership › multiple roots sharing one handle › keeps the newer root attached after the older root unmounts",
    "<Dialog.Root /> › handle-backed root ownership › multiple roots sharing one handle › restores control to the previous root when a newer overlapping root detaches",
    "<Dialog.Root /> › handle-backed root ownership › multiple roots sharing one handle › keeps the root attached through Strict Mode effect replay",
  ],
  "dialog/root/DialogRoot.test.tsx": [
    "<Dialog.Root /> › reports nested drawer counts before passive effects",
    "<Dialog.Root /> › when using $name › prop: modal › makes other interactive elements on the page inert when a modal dialog is open",
    "<Dialog.Root /> › when using $name › prop: modal › does not make other interactive elements on the page inert when a non-modal dialog is open",
    "<Dialog.Root /> › when using $name › prop: modal › should render an internal backdrop when `true`",
    "<Dialog.Root /> › when using $name › prop: modal › should not render an internal backdrop when `false`",
    "<Dialog.Root /> › when using $name › does not dismiss previous modal dialog when clicking new modal dialog",
  ],
  "drawer/popup/DrawerPopup.test.tsx": [
    "<Drawer.Popup /> › defaults initial focus to the popup element",
    "<Drawer.Popup /> › ignores a queued measurement after the popup unmounts",
    "<Drawer.Popup /> › keeps the parent nested state when a closed handle-backed nested drawer mounts",
    "<Drawer.Popup /> › does not treat dialogs inside nested drawers as nested drawers",
    "<Drawer.Popup /> › does not treat alert dialogs inside nested drawers as nested drawers",
    "<Drawer.Popup /> › clears parent nested drawer state as soon as a nested drawer closes",
  ],
  "drawer/root/DrawerRoot.test.tsx": [
    "<Drawer.Root /> › resets the active snap point when closing",
    "<Drawer.Root /> › resets to the default snap point when provided",
    "<Drawer.Root /> › provides event details when snap point changes",
    "<Drawer.Root /> › does not reset snap point when a close is canceled",
    "<Drawer.Root /> › honors canceled snap point changes and falls back from invalid uncontrolled values",
    "<Drawer.Root /> › normalizes invalid nested swipe progress without notifying for duplicate values",
    "<Drawer.Root /> › throws a descriptive error when the root context is missing",
    "<Drawer.Root /> › does not dismiss a controlled drawer via swipe when open is always true",
    "<Drawer.Root /> › does not restore snap point when a controlled swipe close is accepted by the parent",
    "<Drawer.Root /> › stays on the current snap point after repeated stationary samples",
    "<Drawer.Root /> › keeps the drawer open on low-velocity swipes near a snap point",
    "<Drawer.Root /> › keeps the drawer open when the release velocity reverses during an upward swipe",
    "<Drawer.Root /> › chooses the nearest sequential snap point on a slow drag",
    "<Drawer.Root /> › advances a sequential snap point toward dismissal",
    "<Drawer.Root /> › dismisses past the final sequential snap point",
    "<Drawer.Root /> › dismisses when a slow snap-point drag ends closer to closed",
    "<Drawer.Root /> › dismisses from upward snap points using upward velocity",
    "<Drawer.Root /> › keeps the first sequential snap point on a fast opening flick",
    "<Drawer.Root /> › keeps the current snap point after a sub-threshold drag",
    "<Drawer.Root /> › dismisses a non-sequential snap point when closed is nearest",
    "<Drawer.Root /> › closes an uncontrolled drawer after a slow long drag",
  ],
  "drawer/root/DrawerSnapPoints.test.tsx": [
    "Drawer snap point composition › resolves supported units, filters invalid values, clamps heights, and keeps the last duplicate",
    "Drawer snap point composition › uses fractional and pixel snap points and resolves null or invalid active values as closed",
    "Drawer snap point composition › produces no resolved snap point when the list is empty",
    "Drawer snap point composition › resolves a single snap point without a deduplication pass",
  ],
  "drawer/root/useDrawerSnapPoints.test.ts": [
    "getSnapPointSwipeMovement › returns the raw movement when the drag does not overshoot the open edge",
    "getSnapPointSwipeMovement › returns the raw movement at the open edge (nextOffset === 0)",
    "getSnapPointSwipeMovement › damps the movement with a square root once the drag overshoots the open edge",
    "closestSnapPointIndex › returns the closest value and keeps the first value on ties",
    "closestSnapPointIndex › returns -1 when there are no values",
  ],
  "navigation-menu/arrow/NavigationMenuArrow.test.tsx": [
    "<NavigationMenu.Arrow /> › throws a descriptive error when rendered outside <NavigationMenu.Positioner>",
  ],
  "navigation-menu/icon/NavigationMenuIcon.test.tsx": [
    "<NavigationMenu.Icon /> › throws a descriptive error when rendered outside <NavigationMenu.Item>",
  ],
  "navigation-menu/list/NavigationMenuList.test.tsx": [
    "<NavigationMenu.List /> › throws a descriptive error when rendered outside <NavigationMenu.Root>",
  ],
  "navigation-menu/root/NavigationMenuRoot.test.tsx": [
    "<NavigationMenu.Root /> › interactions › opens on click with mouse input",
    "<NavigationMenu.Root /> › interactions › does not close menu when clicking a different trigger with mouse",
  ],
  "navigation-menu/trigger/NavigationMenuTrigger.test.tsx": [
    "<NavigationMenu.Trigger /> › applies the data-disabled style hook only when disabled",
  ],
  "toast/arrow/ToastArrow.test.tsx": [
    "<Toast.Arrow /> › throws a descriptive error when rendered outside <Toast.Positioner>",
  ],
  "toast/content/ToastContent.test.tsx": [
    "<Toast.Content /> › marks content behind the frontmost toast with data-behind",
  ],
  "toast/positioner/ToastPositioner.test.tsx": [
    "<Toast.Positioner /> › falls back to the viewport when no anchor is provided",
    "<Toast.Positioner /> › lets positioner props override the ones carried on the toast",
    "<Toast.Positioner /> › throws a descriptive error when rendered outside <Toast.Provider>",
  ],
  "toast/store.test.ts": [
    "ToastStore › keeps toast metadata synchronized after mutations",
    "ToastStore › ignores height recalculations while a toast is transitioning out",
    "ToastStore › ignores mutations that target an unknown toast",
    "ToastStore › replaces custom data wholesale when updating a toast",
    "ToastStore › derives the update from the current toast when given a function",
    "ToastStore › passes a toast without custom data to the updater",
    "ToastStore › stores a function passed as custom data instead of calling it",
    "ToastStore › does not call the updater for a missing or ending toast",
    "ToastStore › keeps a toast added from inside an updater",
    "ToastStore › keeps a toast closed from inside its updater closed",
    "ToastStore › stores a function as the value when re-adding a toast under an existing id",
    "ToastStore › replaces custom data when re-adding a toast under an existing id",
    "ToastStore › uses the loading id to update an existing toast while the promise is pending",
    "ToastStore › stores a function passed as custom data on a promise toast",
    "ToastStore › does not invoke onRemove for a toast that is no longer in the store",
    "ToastStore › limit › recomputes limited flags when the limit changes",
    "ToastStore › timer pausing › re-pauses timers after all toasts are closed and a new one is added",
    "ToastStore › timer pausing › re-pauses timers after the last active toast closes while ending toasts remain",
    "ToastStore › timer pausing › re-pauses timers after the last timed toast closes while untimed toasts remain",
    "ToastStore › timer pausing › keeps a rescheduled timer paused while expanded, and runs it once collapsed",
    "ToastStore › timer pausing › does not extend the remaining time across repeated pause/resume cycles",
    "ToastStore › timer pausing › restarts the full delay when the clock jumped past the timeout before pausing",
    "ToastStore › timer pausing › re-pauses timers after the last timed toast becomes untimed",
    "ToastStore › timer pausing › does not consume the remaining time twice when paused while the provider effect is torn down",
    "ToastStore › timer pausing › accumulates active time across hover cycles so the toast still dismisses",
  ],
  "toast/useToastManager.test.tsx": [
    "useToast › add › replaces a closing toast when adding again with the same id",
    "useToast › in dialog › toasts in dialogs are accessible and not aria-hidden",
  ],
  "toast/utils/isRenderableNode.test.ts": [
    "isRenderableNode › treats renderable primitives as content",
    "isRenderableNode › treats non-rendering values as empty",
    "isRenderableNode › recurses into arrays",
    "hasRenderableChildren › requires an element whose children are renderable",
  ],
  "toast/viewport/ToastViewport.test.tsx": [
    "<Toast.Viewport /> › throws a descriptive error when rendered outside <Toast.Provider>",
  ],
};

function extendBehaviorCases(selections, options) {
  for (const [path, only] of Object.entries(selections)) {
    const previous = behaviorCases[path];
    const selection = Array.isArray(previous) ? { only: previous } : (previous ?? {});
    behaviorCases[path] = {
      ...selection,
      ...(selection.portable
        ? { include: [...(selection.include ?? []), ...only] }
        : { only: [...(selection.only ?? []), ...only] }),
      ...options[path],
    };
  }
}

const additionalCasesOptions = {
  "dialog/popup/DialogPopup.test.tsx": {
    sourceEdits: (source, path, wanted) => [
      ...overlayFixtureSourceEdits(source, path, wanted),
      ...overlaySourceEdits(source, path, wanted),
    ],
  },
  "dialog/root/DialogRoot.detached-triggers.test.tsx": {
    sourceEdits: (source, path, wanted) => [
      ...overlayFixtureSourceEdits(source, path, wanted),
      ...overlaySourceEdits(source, path, wanted),
    ],
  },
  "dialog/root/DialogRoot.test.tsx": {
    sourceEdits: (source, path, wanted) => [
      ...overlayFixtureSourceEdits(source, path, wanted, { nativePointerEvents: false }),
      ...anchoredSourceEdits(source, path, wanted),
      ...dialogRootSourceEdits(source, path, wanted),
      ...dialogPopoverDismissalSourceEdits(source, path, wanted),
    ],
    lowerBrowserGuards: true,
  },
  "drawer/popup/DrawerPopup.test.tsx": {
    sourceEdits: drawerPopupNativeSourceEdits,
    nativeClicks: true,
    nativeTextFocus: true,
    lowerBrowserGuards: true,
  },
  "drawer/root/DrawerRoot.test.tsx": {
    sourceEdits: drawerRootNativeSourceEdits,
    omitDeclarations: ["useIdMockState"],
    lowerBrowserGuards: true,
  },
  "drawer/root/DrawerSnapPoints.test.tsx": { sourceEdits: drawerSnapPointSourceEdits },
  "drawer/root/useDrawerSnapPoints.test.ts": { sourceEdits: overlayFixtureSourceEdits },
  "navigation-menu/root/NavigationMenuRoot.test.tsx": {
    sourceEdits: (source, path, wanted) => [
      ...overlayFixtureSourceEdits(source, path, wanted),
      ...overlaySourceEdits(source, path, wanted),
    ],
  },
  "navigation-menu/trigger/NavigationMenuTrigger.test.tsx": {
    sourceEdits: overlayFixtureSourceEdits,
  },
  "toast/arrow/ToastArrow.test.tsx": {
    sourceEdits: toastSourceEdits,
    lowerBrowserGuards: true,
  },
  "toast/content/ToastContent.test.tsx": {
    sourceEdits: toastSourceEdits,
    lowerBrowserGuards: true,
  },
  "toast/positioner/ToastPositioner.test.tsx": {
    sourceEdits: toastSourceEdits,
    lowerBrowserGuards: true,
  },
  "toast/store.test.ts": { sourceEdits: overlayFixtureSourceEdits },
  "toast/useToastManager.test.tsx": {
    sourceEdits: (source, path, wanted) => [
      ...overlayFixtureSourceEdits(source, path, wanted),
      ...toastSourceEdits(source, path, wanted),
    ],
  },
  "toast/utils/isRenderableNode.test.ts": { sourceEdits: overlayFixtureSourceEdits },
  "toast/viewport/ToastViewport.test.tsx": { sourceEdits: toastSourceEdits },
};

extendBehaviorCases(additionalCases, additionalCasesOptions);

const secondPassCases = {
  "dialog/root/DialogRoot.test.tsx": [
    "<Dialog.Root /> › when using $name › keeps accessible names and descriptions in sync when label parts change",
  ],
  "preview-card/root/PreviewCardRoot.test.tsx": [
    "<PreviewCard.Root /> › data-instant › is dismiss when Escape closes the card",
    "<PreviewCard.Root /> › when using $name › uncontrolled open › should open when the trigger is focused",
    "<PreviewCard.Root /> › nested preview card interactions › keeps the parent preview card open when clicking nested trigger",
    "<PreviewCard.Root /> › nested preview card interactions › keeps the parent preview card open when hovering nested trigger",
  ],
  "toast/provider/ToastProvider.test.tsx": [
    "<Toast.Provider /> › syncs a changed timeout before descendant layout effects",
    "<Toast.Provider /> › syncs a changed limit before descendant layout effects",
    "<Toast.Provider /> › does not sync provider props from an abandoned render",
    "<Toast.Provider /> › React.Activity › pauses the auto-dismiss timer while hidden and resumes it with the remaining time once revealed",
    "<Toast.Provider /> › React.Activity › does not start the timer of a toast updated while hidden until it is revealed",
  ],
  "toast/utils/useToastLabelPart.test.tsx": [
    "useToastLabelPart › <$name /> › throws a descriptive error when rendered outside <Toast.Root>",
    "useToastLabelPart › <$name /> › renders a numeric zero child",
    "useToastLabelPart › <$name /> › prop: render › renders content passed through the render prop",
    "useToastLabelPart › <$name /> › prop: render › renders content passed through a render function",
    "useToastLabelPart › <$name /> › prop: render › does not render a childless render prop when there is no content",
    "useToastLabelPart › <$name /> › does not let an older part cleanup clear a newer part",
    "useToastLabelPart › <$name /> › does not let an older part without an id clear a newer part",
  ],
  "toast/viewport/ToastViewport.test.tsx": [
    "<Toast.Viewport /> › timers › keeps a toast added while the window is blurred paused until the window regains focus",
    "<Toast.Viewport /> › timers › keeps timers paused when the window blurs again before its focus settles",
    "<Toast.Viewport /> › timers › runs the timer of a toast added after the window regained focus while empty",
  ],
  "tooltip/root/TooltipRoot.detached-triggers.test.tsx": [
    "<Tooltip.Root /> › does not re-render inactive triggers › when opened and closed imperatively",
    "<Tooltip.Root /> › does not re-render inactive triggers › when the popup moves to another trigger",
    "<Tooltip.Root /> › does not re-render inactive triggers › when focus opens and closes the popup",
    "<Tooltip.Root /> › does not re-render inactive triggers › when hover opens and closes the popup",
    "<Tooltip.Root /> › multiple triggers within Root › should close when the active trigger unmounts",
    "<Tooltip.Root /> › multiple triggers within Root › should remain open when the active trigger unmount close is canceled",
    "<Tooltip.Root /> › multiple detached triggers › should close when the active detached trigger unmounts",
    "<Tooltip.Root /> › multiple detached triggers › should close when hovering a disabled trigger while another trigger is open",
  ],
  "tooltip/root/TooltipRoot.test.tsx": [
    "<Tooltip.Root /> › marks the popup data-instant dismiss when Escape closes it",
    "<Tooltip.Root /> › trigger unmount during the open delay › does not open once the hovered $name has unmounted",
    "<Tooltip.Root /> › when using $name › uncontrolled open › should open when the trigger is hovered",
    "<Tooltip.Root /> › when using $name › uncontrolled open › does not open when a touch pointer hovers the trigger",
    "<Tooltip.Root /> › when using $name › prop: disabled › should not open when disabled",
    "<Tooltip.Root /> › when using $name › prop: disabled › should not open on focus when the trigger is disabled",
    "<Tooltip.Root /> › when using $name › prop: disabled › keeps the tooltip disabled when the root is disabled and the trigger opts back in",
    "<Tooltip.Root /> › when using $name › prop: trackCursorAxis › makes the positioner inert when tracking both axes",
    "<Tooltip.Root /> › when using $name › instant animations › marks the popup as instant when opened by focus, but not when opened by hover",
    "<Tooltip.Root /> › when using $name › dismissal › should not open when the trigger was clicked before delay duration",
    "<Tooltip.Root /> › when using $name › dismissal › should close when the trigger is clicked after delay duration",
    "<Tooltip.Root /> › when using $name › dismissal › should not close when the trigger is clicked after delay duration and closeOnClick is false",
    "<Tooltip.Root /> › closes a tooltip that is still open when another tooltip in the group opens",
    "nested tooltips › should keep a focus-opened outer tooltip open when hovering over a nested trigger",
    "nested tooltips › should keep a controlled-open outer tooltip open when hovering over a nested trigger",
    "nested tooltips › should allow the parent tooltip to open when a nested trigger is disabled",
    "<Tooltip.Root /> › when using $name › uncontrolled open › should open when the trigger is focused",
  ],
  "tooltip/trigger/TooltipTrigger.test.tsx": [
    "<Tooltip.Trigger /> › opens when the rendered trigger element has its own id",
  ],
  "popover/positioner/PopoverPositioner.test.tsx": [
    "<Popover.Positioner /> › remains anchored if keepMounted=false",
    "<Popover.Positioner /> › remains anchored if keepMounted=true",
  ],
};

const anchorOptions = {
  sourceEdits: anchoredOverlayNativeSourceEdits,
  nativeTextFocus: true,
  nativeClicks: true,
  lowerBrowserGuards: true,
};

const secondPassOptions = {
  "popover/positioner/PopoverPositioner.test.tsx": {
    sourceEdits: popoverPositionerSourceEdits,
    lowerBrowserGuards: true,
  },
  "preview-card/root/PreviewCardRoot.test.tsx": anchorOptions,
  "toast/provider/ToastProvider.test.tsx": { sourceEdits: toastProviderSourceEdits },
  "toast/utils/useToastLabelPart.test.tsx": { sourceEdits: toastSourceEdits },
  "toast/viewport/ToastViewport.test.tsx": {
    sourceEdits: toastViewportSourceEdits,
    lowerBrowserGuards: true,
  },
  "tooltip/root/TooltipRoot.detached-triggers.test.tsx": {
    ...anchorOptions,
    omitSetup: ["beforeEach", "detachedTriggersConformanceTests"],
  },
  "tooltip/root/TooltipRoot.test.tsx": anchorOptions,
  "tooltip/trigger/TooltipTrigger.test.tsx": {
    sourceEdits: overlayFixtureSourceEdits,
    lowerBrowserGuards: true,
  },
};

extendBehaviorCases(secondPassCases, secondPassOptions);

const gestureAndLifecycleCases = {
  "drawer/root/DrawerRoot.test.tsx": [
    "<Drawer.Root /> › clears swipe-dismiss styles when swipe close is canceled",
    "<Drawer.Root /> › restores snap point and swipe offsets when swipe close is canceled",
    "<Drawer.Root /> › damps active snap point overshoot after the swipe direction is established",
    "<Drawer.Root /> › allows dragging past a snap point when snapToSequentialPoints is enabled",
    "<Drawer.Root /> › advances on a short flick with a trailing stationary sample: %s",
    "<Drawer.Root /> › advances to the next snap point on fast flicks when snapToSequentialPoints is enabled",
    "<Drawer.Root /> › opens from a controlled null snap point",
    "<Drawer.Root /> › dismisses from a controlled null snap point",
    "<Drawer.Root /> › finishes a controlled accepted dismissal while kept mounted",
    "<Drawer.Root /> › restores a snap point when a controlled parent rejects dismissal",
  ],
  "drawer/swipe-area/DrawerSwipeArea.test.tsx": [
    "<Drawer.SwipeArea /> › commits a released-move quick flick exactly once when a real pointerup trails it",
    "<Drawer.SwipeArea /> › does not open on an in-place press-release without movement",
  ],
  "drawer/viewport/DrawerViewport.test.tsx": [
    "<Drawer.Viewport /> › cancels pointer drags and ignores compatibility touch pointer cancellation",
    "<Drawer.Viewport /> › ignores touchstart when there is no active touch",
    "<Drawer.Viewport /> › ignores swipe input until a popup is mounted",
    "<Drawer.Viewport /> › does not start pointer swipes while a closed drawer remains mounted",
  ],
  "popover/root/PopoverRoot.test.tsx": [
    "<Popover.Root /> › when using $name › prop: actionsRef › completes closing once when a popup descendant calls `unmount` on a controlled close",
    "<Popover.Root /> › when using $name › prop: actionsRef › completes closing once when a popup descendant calls `unmount` in the commit that applies a pending `unmount`",
    "<Popover.Root /> › when using $name › prop: actionsRef › drops `unmount` when a controlled close is declined",
    "<Popover.Root /> › when using $name › prop: actionsRef › closes the popover when the `close` method is called",
    "<Popover.Root /> › when using $name › prop: actionsRef › clears the active trigger when `unmount` is called right after a controlled close",
    "<Popover.Root /> › when using $name › prop: actionsRef › clears the active trigger when a popup part calls `unmount` as a controlled close renders",
    "<Popover.Root /> › when using $name › prop: modal › should not render an internal backdrop when `false`",
    "<Popover.Root /> › when using $name › nested popup interactions › should close child popover when clicking parent popover",
    "<Popover.Root /> › preventUnmountOnClose() › does not leak from a canceled close into a synchronous second close",
    "<Popover.Root /> › preventUnmountOnClose() › unmounts on a normal close after a prevented close and initially open remount",
    "<Popover.Root /> › close requests › reports the active trigger for an outside press close",
    "<Popover.Root /> › close requests › marks a close without a reason as a dismissal",
  ],
};

extendBehaviorCases(gestureAndLifecycleCases, {
  "drawer/swipe-area/DrawerSwipeArea.test.tsx": {
    sourceEdits: (source, path, wanted) => [
      ...drawerSwipeSourceEdits(source, path, wanted),
      ...drawerGestureSourceEdits(source, path, wanted),
    ],
  },
  "drawer/viewport/DrawerViewport.test.tsx": {
    sourceEdits: drawerViewportSourceEdits,
    nativeClicks: true,
    lowerBrowserGuards: true,
  },
  "popover/root/PopoverRoot.test.tsx": {
    ...anchorOptions,
    sourceEdits: (source, path, wanted) => [
      ...anchoredOverlayNativeSourceEdits(source, path, wanted),
      ...dialogPopoverDismissalSourceEdits(source, path, wanted),
    ],
  },
});

extendBehaviorCases(
  {
    "alert-dialog/root/AlertDialogRoot.test.tsx": cases(
      "<AlertDialog.Root /> › handle-backed roots",
      "enforces alert dialog state for handle-backed roots",
    ),
    "drawer/popup/DrawerPopup.test.tsx": cases(
      "<Drawer.Popup />",
      "warns in development when not rendered within a viewport",
      "warns without relying on React owner-stack support",
    ),
    "dialog/root/DialogRoot.detached-triggers.test.tsx": [
      ...cases(
        "<Dialog.Root /> › does not re-render inactive triggers",
        "when the popup moves to another trigger",
      ),
      ...cases(
        "<Dialog.Root />",
        "resets nested state recorded while open when a handle-backed dialog closes",
        "updates the parent nested state each time a handle-backed nested dialog opens and closes",
        "keeps the parent nested state when a closed handle-backed nested dialog mounts",
      ),
    ],
    "drawer/viewport/DrawerViewport.test.tsx": cases(
      "<Drawer.Viewport />",
      "cleans up when the popup unmounts during an active swipe",
      "publishes and clears swipe progress through Drawer.Provider",
      "publishes resting snap progress before descendant layout effects",
    ),
    "popover/backdrop/PopoverBackdrop.test.tsx": cases(
      "<Popover.Backdrop />",
      "does not start an entry phase when initially open (controlled=%s)",
      "does not set `pointer-events: none` style on backdrop if opened by click",
    ),
    "popover/close/PopoverClose.test.tsx": cases(
      "<Popover.Close />",
      "keeps the trigger when closing with a tooltip trigger close button",
      "falls back to the active trigger element when the active trigger id is unregistered",
    ),
    "popover/popup/PopoverPopup.test.tsx": cases(
      "<Popover.Popup /> › prop: id",
      "keeps the generated id when undefined",
    ),
    "popover/root/PopoverRoot.test.tsx": cases(
      "<Popover.Root /> › when using $name › prop: modal",
      "should render an internal backdrop when `true`",
    ),
    "popover/root/PopoverRoot.detached-triggers.test.tsx": [
      ...cases(
        "<Popover.Root />",
        "opens by trigger from a descendant layout effect on initial mount",
        "keeps registration on the attached store when a stale-ref component swaps its host node",
        "does not detach the consumer ref when the handle attaches to a root",
      ),
      ...cases(
        "<Popover.Root /> › does not re-render inactive triggers",
        "when a click opens and closes the popup",
        "when a touch press opens and closes the popup",
        "when a modal popup closes from Popover.Close",
        "when the popup moves to another trigger",
      ),
    ],
    "popover/trigger/PopoverTrigger.test.tsx": cases(
      "<Popover.Trigger />",
      "throws a descriptive error when rendered without a root or a handle",
    ),
    "tooltip/root/TooltipRoot.test.tsx": cases(
      "<Tooltip.Root /> › when using $name › uncontrolled open",
      "should close when the trigger is blurred",
    ),
    "tooltip/arrow/TooltipArrow.test.tsx": cases(
      "<Tooltip.Arrow />",
      "is hidden from assistive technology and mirrors the resolved side",
    ),
    "toast/utils/useToastLabelPart.test.tsx": [
      ...cases("useToastLabelPart › <$name />", "does not render if it has no children"),
      ...cases(
        "useToastLabelPart › <$name /> › prop: render",
        "does not render when a render function returns no element",
      ),
    ],
    "popover/title/PopoverTitle.test.tsx": [
      ...cases("<Popover.Title />", "labels the popup element with its id"),
      ...cases(
        "<Popover.Title /> › prop: id",
        "labels the popup element with a custom id",
        "keeps the generated id when undefined",
      ),
      ...cases(
        "<Popover.Title /> › prop: render",
        "labels the popup with the id of the render element",
        "does not reference a missing id when the render element removes it",
      ),
      ...cases(
        "<Popover.Title /> › with two titles",
        "does not let an older title without an id clear the newer title",
        "does not let an older title that unmounts clear the newer title",
      ),
    ],
    "popover/description/PopoverDescription.test.tsx": [
      ...cases("<Popover.Description />", "describes the popup element with its id"),
      ...cases(
        "<Popover.Description /> › prop: id",
        "describes the popup element with a custom id",
        "keeps the generated id when undefined",
      ),
      ...cases(
        "<Popover.Description /> › prop: render",
        "describes the popup with the id of the render element",
        "does not reference a missing id when the render element removes it",
      ),
      ...cases(
        "<Popover.Description /> › with two descriptions",
        "does not let an older description without an id clear the newer description",
        "does not let an older description that unmounts clear the newer description",
      ),
    ],
  },
  {
    "alert-dialog/root/AlertDialogRoot.test.tsx": {
      omitDeclarations: [],
      sourceEdits: (source, path, wanted) => [
        ...overlayFixtureSourceEdits(source, path, wanted),
        ...overlaySourceEdits(source, path, wanted),
      ],
    },
    "dialog/root/DialogRoot.detached-triggers.test.tsx": {
      sourceEdits: detachedDialogSourceEdits,
    },
    "popover/backdrop/PopoverBackdrop.test.tsx": { sourceEdits: overlayFixtureSourceEdits },
    "popover/close/PopoverClose.test.tsx": { sourceEdits: overlayFixtureSourceEdits },
    "popover/popup/PopoverPopup.test.tsx": { sourceEdits: overlayFixtureSourceEdits },
    "popover/root/PopoverRoot.detached-triggers.test.tsx": {
      ...anchorOptions,
      sourceEdits: popoverDetachedSourceEdits,
      omitSetup: ["beforeEach", "detachedTriggersConformanceTests"],
    },
    "popover/trigger/PopoverTrigger.test.tsx": { omitSetup: ["beforeEach"] },
    "popover/title/PopoverTitle.test.tsx": { sourceEdits: overlayFixtureSourceEdits },
    "popover/description/PopoverDescription.test.tsx": { sourceEdits: overlayFixtureSourceEdits },
  },
);

const navigationBarePopupTab =
  "<NavigationMenu.Root /> › tabbing › returns focus to the trigger when no viewport focus guard is rendered";
const navigationLastNestedTab =
  "<NavigationMenu.Root /> › nested menus › inline nested viewport › tabs from the last link of the last nested panel to the next top-level trigger";
const navigationTabCases = [
  ...cases(
    "<NavigationMenu.Root /> › tabbing",
    "moves focus through the menu correctly",
    "closes the menu when tabbing forward out",
    "returns to the last submenu item when shift+tabbing after tabbing out of it",
    "closes the menu when tabbing back out",
  ),
  navigationLastNestedTab,
  ...cases(
    "<NavigationMenu.Root /> › nested menus › inline nested viewport",
    "tabs between nested triggers and links without opening inactive panels",
    "returns to the last inline submenu item when shift+tabbing after leaving it",
  ),
];
const navigationResizeCases = cases(
  "<NavigationMenu.Root /> › nested menus › inline nested viewport",
  "does not animate popup sizing when nested default content mounts during opening",
  "does not animate popup sizing when kept nested default content first moves into the portal",
  "keeps inline mutation resize interruptible when content updates again mid-transition",
  "preserves the current size when an interrupted mutation temporarily measures zero",
  "ignores the initial open size reset once a trigger switch has started",
  "seeds the popup width from the exiting panel when reopening after hovering a top-level link",
  "closes on the short exit path after switching content",
  "does not collapse auto-sized popup to zero on close if measurement temporarily returns 0",
);
const navigationRetainedVisibilitySizing =
  "<NavigationMenu.Root /> › nested menus › inline nested viewport › updates popup sizing when a kept nested content hidden attribute changes";
const navigationCloseSizeCases = cases(
  "<NavigationMenu.Root /> › prop: onValueChange",
  "preserves popup size when controlled value closes externally",
  "preserves popup size when controlled value closes externally with keepMounted portal",
);
const navigationAnimatedUnmount =
  "<NavigationMenu.Root /> › prop: actionsRef › unmounts immediately when called while the popup is closing";
const navigationLayoutViewport = "<NavigationMenu.Positioner /> › uses the layout viewport";
const navigationTriggerSizeCases = cases(
  "<NavigationMenu.Trigger />",
  "handles positioner width correctly",
  "does not let a previously hovered trigger reapply popup sizes after a later switch",
  "does not let interrupted mutation resizing reapply popup sizes after a later switch",
);
const navigationHoverPathCases = cases(
  "<NavigationMenu.Root /> › nested menus › inline nested viewport",
  "scopes inline safePolygon pointer events to the submenu list while traversing to the viewport",
  "keeps an inline submenu open while traversing toward a viewport on the %s",
  "clears inline safePolygon pointer events when the pointer leaves the traversal path",
  "keeps inline safePolygon pointer events when returning to the original trigger before traversing again",
);
const navigationTopLevelHoverPathCases = cases(
  "<NavigationMenu.Root /> › interactions",
  "blocks pointer events on the list while traversing from a top-level trigger to the popup",
  "reapplies top-level safePolygon pointer events after returning from the popup and switching triggers",
  "keeps top-level safePolygon pointer events active when switching directly to a different trigger",
  "clears top-level safePolygon pointer events on trigger pointerdown",
  "scopes safePolygon pointer events to the document for a custom list element",
  "blocks pointer events on sibling top-level triggers when opened through real hover",
);
const navigationTriggerHoverCases = cases(
  "<NavigationMenu.Trigger />",
  "releases the pointer-events lock on the list when the open trigger unmounts",
  "releases the pointer-events lock when the pointer sweeps across a trigger without the menu opening",
);
const navigationTriggerOwnership = [
  {
    line: 584,
    nativeTitle:
      "mounted NavigationMenu pointer ownership › 584 releases the open trigger after a controlled close and detach",
    remaining:
      "API 35 Window hover opens A, removes its trigger and visible content on the external close without another mouse event, then hits the original B host and opens its content. Replaying with a stale native list mask redirects B's coordinates to the root. The upstream CSS pointer-events lock and installed pointer delivery remain unverified.",
  },
  {
    line: 625,
    nativeTitle:
      "mounted NavigationMenu pointer ownership › 625 cancels the pending trigger during a quick sweep with a retained portal",
    remaining:
      "API 35 Window hover enters and leaves A before its open deadline. The portal stays mounted, A emits no change, and the next physical hit opens B. A fault that ignores the early leave opens A at the canceled deadline. The upstream eager CSS pointer-events lock and installed pointer delivery remain unverified.",
  },
];

const navigationContentAfterHydration = cases(
  "<NavigationMenu.Content />",
  "keeps the content mounted (hidden) post-hydration when keepMounted is true",
  "does not keep the content mounted post-hydration when keepMounted is false",
);
const navigationHoverHitFile = "navigation-menu/root/NavigationMenuRoot.webkit.test.tsx";
const navigationHoverHitTests = [
  {
    line: 104,
    title:
      "<NavigationMenu.Root /> (Safari) › blocks top-level pointer events for hover-open menus",
    nativeTitle:
      "top NavigationMenu › keeps the hovered panel open across its sibling trigger and a separately hit view",
    remaining:
      "The Android JVM hits the sibling trigger and adjacent view while the original panel stays open, then hits its link. WebKit list and body CSS pointer-events assertions remain browser coverage. Installed Fabric and iOS pointer delivery are unverified.",
  },
  {
    line: 120,
    title:
      "<NavigationMenu.Root /> (Safari) › keeps nested safePolygon pointer events scoped on WebKit",
    nativeTitle:
      "inline NavigationMenu › keeps the hovered panel open across its sibling trigger and a separately hit view",
    remaining:
      "The Android JVM hits the sibling submenu trigger and a view in the parent panel while the inline panel stays open, then hits its link. WebKit submenu-list and body CSS pointer-events assertions remain browser coverage. Installed Fabric and iOS pointer delivery are unverified.",
  },
];

const navigationKeyboardSwitch =
  "<NavigationMenu.Root /> › prop: onValueChange › does not emit a duplicate onValueChange when switching items via keyboard";

const dedicatedCases = {
  [navigationHoverHitFile]: {
    "navigation-menu-hover-hit.native.test.tsx": navigationHoverHitTests,
  },
  "navigation-menu/content/NavigationMenuContent.test.tsx": {
    "navigation-menu-content-server.native.test.tsx": [
      ...cases(
        "<NavigationMenu.Content /> › server-side rendering",
        "keeps the content mounted (hidden) in the DOM when keepMounted is true",
        "does not keep the content mounted in the DOM when keepMounted is false",
      ),
      ...navigationContentAfterHydration,
    ],
  },
  "navigation-menu/list/NavigationMenuList.test.tsx": {
    "navigation-menu-keyboard.native.test.tsx": [
      "<NavigationMenu.List /> › stops vertical navigation keys from escaping the list",
      "<NavigationMenu.List /> › item removal › navigates from the focused trigger after an earlier item is removed",
    ],
  },
  "navigation-menu/positioner/NavigationMenuPositioner.test.tsx": {
    "navigation-menu-placement.native.test.tsx": [navigationLayoutViewport],
  },
  "navigation-menu/trigger/NavigationMenuTrigger.test.tsx": {
    "navigation-menu-keyboard.native.test.tsx": cases(
      "<NavigationMenu.Trigger />",
      "opens a vertical menu with the mirrored arrow key in RTL mode",
      "keeps focus on the trigger when opened with %s",
      "handles focus and positioner height",
    ),
    "navigation-menu-placement.native.test.tsx": [
      "<NavigationMenu.Trigger /> › repositions the positioner when switching triggers via hover",
      ...navigationTriggerSizeCases,
    ],
    "navigation-menu-hover-requests.native.test.tsx": navigationTriggerHoverCases,
  },
  "navigation-menu/root/NavigationMenuRoot.test.tsx": {
    "navigation-menu-exit.native.test.tsx": [navigationAnimatedUnmount],
    "navigation-menu-tab-boundary.native.test.tsx": [navigationBarePopupTab],
    "navigation-menu-retained-sizing.native.test.tsx": [navigationRetainedVisibilitySizing],
    "navigation-menu-direction.native.test.tsx": cases(
      "<NavigationMenu.Root /> › interactions",
      "reports %s activation direction when switching in either direction",
    ),
    "navigation-menu-keyboard.native.test.tsx": [
      ...cases(
        "<NavigationMenu.Root /> › interactions",
        "returns focus to trigger when closing menu",
        "respects focus outside when clicking menu",
        "does not restore focus to the trigger when closed via hover",
        "does not restore focus to the trigger when focus moves outside",
        "restores hover open after a touch click closes outside",
        "restores hover open after touching a nested submenu trigger and closing outside",
      ),
      navigationKeyboardSwitch,
      "<NavigationMenu.Root /> › prop: disabled › does not open via keyboard when the trigger is disabled",
      "<NavigationMenu.Root /> › prop: actionsRef › keeps the opt-out when focus leaves the trigger during a manual exit",
      "<NavigationMenu.Root /> › tabbing › closes after tabbing out of arbitrary tabbable content",
      ...navigationTabCases,
      ...cases(
        "<NavigationMenu.Root /> › nested menus › inline nested viewport",
        "allows arrow key navigation to submenu triggers",
        "allows arrow key navigation with 3+ levels of nesting",
      ),
    ],
    "navigation-menu-placement.native.test.tsx": [
      ...navigationCloseSizeCases,
      ...navigationResizeCases,
      "<NavigationMenu.Root /> › prop: onValueChange › clears activation direction when controlled value closes externally after switching triggers",
      "<NavigationMenu.Root /> › prop: side › pins the popup to the right edge when side is %s so it grows leftward",
      ...cases(
        "<NavigationMenu.Root /> › nested menus › inline nested viewport",
        "updates popup sizing when inline nested content is inserted while active",
        "updates popup sizing when switching kept inline nested content",
        "updates popup sizing when the window is resized while the popup is open",
        "updates popup sizing immediately when switching to a keepMounted trigger",
      ),
      "initial open › suppresses the positioner transition for the first frame while initially open",
    ],
    "navigation-menu-hover-requests.native.test.tsx": [
      ...navigationHoverPathCases,
      ...navigationTopLevelHoverPathCases,
    ],
  },
  "navigation-menu/root/NavigationMenuRootContext.test.ts": {
    "navigation-menu-context.native.test.tsx": cases(
      "NavigationMenuRootContext",
      "sets a development display name",
      "omits the display name in production",
    ),
  },
  "toast/store.test.ts": {
    "toast-viewport-interactions.native.test.tsx": cases(
      "ToastStore › timer pausing",
      "re-pauses timers after the last toast is closed and a new one is added",
    ),
  },
  "toast/arrow/ToastArrow.test.tsx": {
    "toast-public-contracts.native.test.tsx": cases(
      "<Toast.Arrow />",
      "mirrors the resolved side of its positioner",
    ),
  },
  "toast/root/ToastRoot.test.tsx": {
    "toast-public-contracts.native.test.tsx": [
      {
        title: "<Toast.Root /> › closes when pressing escape",
        line: 715,
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "toast-focus-window.native.test.tsx",
          receipt: "android-focus-scope/toast-root-escape.md",
          scene: "root-715",
        },
      },
      "<Toast.Root /> › sets the vertical offset CSS variable",
    ],
  },
  "tooltip/root/TooltipRoot.test.tsx": {
    "hover-overlay-close-ownership.native.test.tsx": cases(
      "<Tooltip.Root /> › close requests",
      "reports the active trigger for an Escape close",
    ),
    "tooltip-cursor.native.test.tsx": [
      ...cases(
        "<Tooltip.Root />",
        "tracks the cursor on the first delayed hover when trackCursorAxis is x",
        "stops tracking the cursor after trackCursorAxis is disabled while closed",
        "updates the tracked cursor position after closing and reopening",
      ),
      ...cases(
        "<Tooltip.Root /> › cursor anchor after a close",
        "anchors a reopen without a pointer to the last cursor position",
      ),
    ],
  },
  "dialog/root/DialogRoot.test.tsx": {
    "dialog-touch-dismissal.native.test.tsx": cases(
      "<Dialog.Root /> › touch outside press",
      "closes a non-modal dialog without a backdrop",
      "closes a trap-focus dialog without a backdrop",
      "does not close when another touch is still active on touchend",
      "does not close when two touches are lifted simultaneously on touchend",
      "does not close when multiple touches move past the drag dismissal threshold",
    ),
  },
  "drawer/popup/DrawerPopup.test.tsx": {
    "drawer-responder.native.test.tsx": cases(
      "<Drawer.Popup />",
      "stops composite navigation keys from escaping the popup",
    ),
  },
  "drawer/root/DrawerRoot.test.tsx": {
    "drawer-responder.native.test.tsx": cases(
      "<Drawer.Root />",
      "uses a size-based swipe threshold",
    ),
  },
  "drawer/swipe-area/DrawerSwipeArea.test.tsx": {
    "drawer-responder.native.test.tsx": cases(
      "<Drawer.SwipeArea />",
      "opens on a quick flick that lands its whole travel in a single touch move",
      "does not apply or close swipe state when a controlled parent rejects opening",
      "cancels an active opening gesture when the swipe area becomes disabled",
      "re-enables outside press dismissal for a touch outside press after opening by swipe",
    ),
  },
  "drawer/viewport/DrawerViewport.test.tsx": {
    "drawer-keyboard.native.test.tsx": cases(
      "<Drawer.Viewport />",
      "uses the event target for non-keyboard touch scroll arbitration",
    ),
  },
  "drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx": {
    "drawer-keyboard.native.test.tsx": cases(
      "<Drawer.VirtualKeyboardProvider />",
      "tops the scroll container padding up to the visibility margin below the overlap",
      "does not add keyboard scroll slack by default",
      "restores keyboard scroll slack when the drawer closes",
      "keeps the keyboard inset when focus moves directly to another keyboard input",
      "stops pending realignment once the user starts scrolling while geometry is changing",
      "does not focus a keyboard input while a nested drawer is open",
      "restores the previous scroll slack when focus moves to a different scroll container",
      "clears inset and slack when the focused field is removed",
    ),
  },
  "toast/createToastManager.test.tsx": {
    "toast.native.test.tsx": ["createToastManager › add › returns a toast id"],
  },
  "toast/useToastManager.test.tsx": {
    "toast.native.test.tsx": [
      "useToast › add › keeps multiple providers isolated when one provider updates",
    ],
    "toast-public-contracts.native.test.tsx": [
      "useToast › add › option: priority › applies correct ARIA attributes for high priority toasts",
      "useToast › promise › timeout handling › pauses timers when hovering over toast",
      "useToast › in dialog › high priority toasts in dialogs have correct accessibility structure",
    ],
  },
  "toast/viewport/ToastViewport.test.tsx": {
    "toast-viewport-interactions.native.test.tsx": [
      ...cases(
        "<Toast.Viewport />",
        "rebinds owner-document listeners once across empty store cycles",
        "collapses when the pointer moves away after the hovered toast was closed",
        "sets the measured frontmost toast height CSS variable",
        "keeps expanded on mouseleave when focus-visible is inside",
        "keeps expanded during an active touch swipe even if mouseleave fires",
        "keeps expanded when a touch swipe is canceled without leaving the viewport",
        "collapses after a touch swipe is canceled if mouseleave already fired",
      ),
      {
        line: 885,
        title: "<Toast.Viewport /> › timers › pauses timers when the viewport is focused",
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "toast-window-timer.native.test.tsx",
          receipt: "android-focus-scope/toast-window-timer.md#f6-entry-redirect-and-close",
          scene: "885",
        },
      },
      {
        line: 973,
        title:
          "<Toast.Viewport /> › timers › keeps timers paused while still %s after the other interaction ends",
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "toast-window-timer.native.test.tsx",
          receipt: "android-focus-scope/toast-window-timer.md#public-button-focus",
          scenes: ["973-hovering", "973-focused"],
        },
      },
      {
        line: 1295,
        title: "<Toast.Viewport /> › timers › resumes timers when the viewport is blurred",
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "toast-window-timer.native.test.tsx",
          receipt: "android-focus-scope/toast-window-timer.md#public-button-focus",
          scene: "1295",
        },
      },
      ...cases(
        "<Toast.Viewport /> › timers",
        "collapses and resumes timers on a touch outside the viewport",
        "ignores a mouse pointerdown outside the viewport",
        "runs new toast timers after onFocus closes the last toast",
        "runs the timer of a toast added by a window focus listener after the window blurred while empty",
        "keeps timers paused on viewport blur while the window is blurred",
        "collapses a deferred mouseleave after a closing toast is removed while blurred",
        "resumes timers when the window regains focus",
        "keeps timers paused on mouseleave while the window is blurred",
      ),
      ...cases(
        "<Toast.Viewport /> › real browser input",
        "keeps timers paused when the window regains focus while a toast is hovered",
      ),
    ],
  },
};

const nativeContracts = {
  ...(process.env.RNBASE_HOVER_POPUP_DISMISS_FOCUS_EXCHANGE && {
    "hover-popup-dismissal-focus-window.native.test.tsx": Object.fromEntries(
      ["tooltip", "preview-card"]
        .flatMap((family) => ["accepted", "veto"].map((mode) => `${family}-${mode}`))
        .filter((id) =>
          new RegExp(process.env.RNBASE_HOVER_POPUP_DISMISS_FOCUS_FILTER ?? ".").test(id),
        )
        .map((id) => [`${id} holds the dismissal through popup focus return`, 1]),
    ),
  }),
  ...(process.env.RNBASE_DRAWER_POPUP_KEY_EXCHANGE && {
    "drawer-popup-key-window.native.test.tsx": {
      "<Drawer.Popup /> › stops composite navigation keys from escaping the popup": 1,
    },
  }),
  ...(process.env.RNBASE_TOOLTIP_DISABLED_TARGET_EXCHANGE && {
    "tooltip-disabled-target-window.native.test.tsx": Object.fromEntries(
      [
        ["116-disabled-toolbar", "delayed disabled Toolbar.Button"],
        ["control-enabled-toolbar", "delayed enabled Toolbar.Button"],
        ["718-rendered-disabled", "handoff to the rendered disabled button"],
        ["control-rendered-enabled", "handoff to the rendered enabled button"],
        ["control-logically-disabled-hover", "a logically disabled trigger does not own hover"],
        [
          "574-logically-disabled-focus",
          "focus on a logically disabled trigger closes the open Tooltip",
        ],
      ]
        .filter(([id]) =>
          new RegExp(process.env.RNBASE_TOOLTIP_DISABLED_TARGET_FILTER ?? ".").test(id),
        )
        .map(([id, title]) => [id + " " + title, 1]),
    ),
  }),
  "navigation-menu-exit.native.test.tsx": {
    "native NavigationMenu exit › finishes automatically after a canceled exit and a subsequent controlled close": 1,
    "native NavigationMenu exit › honors a controlled close request's manual hold after the native animation finishes": 1,
  },
  "navigation-menu-placement.native.test.tsx": {
    "<NavigationMenu.Positioner /> › centers the popup when no keyboard occludes the window": 1,
    "<NavigationMenu.Positioner /> › clips the layout-viewport shift to the caller's collision boundary": 1,
    "<NavigationMenu.Positioner /> › still flips a bottom popup above the keyboard": 1,
    "native inline NavigationMenu.Positioner › positions a popup under the Root without a Portal": 1,
  },
  "navigation-menu-retained-sizing.native.test.tsx": {
    "native retained NavigationMenu sizing › updates placement from the positioner's own layout after a retained panel switch": 1,
    "native retained NavigationMenu sizing › discards a superseded size when a retained panel becomes visible again": 1,
    "native retained NavigationMenu sizing › preserves inline placement through an empty measurement and prefers newer layout": 1,
  },
  "navigation-menu-hover-requests.native.test.tsx": {
    "native hover request ownership › cancels an unopened trigger's request when the trigger unmounts": 1,
  },
  "navigation-menu-hover-hit.native.test.tsx": Object.fromEntries([
    ...["top", "inline"].flatMap((scope) =>
      [
        "activates a directly hovered sibling outside the path",
        "closes after a stationary pointer leaves the active trigger",
      ].map((title) => [`${scope} NavigationMenu › ${title}`, 1]),
    ),
    ...(process.env.RNBASE_NAVIGATION_TRIGGER_OWNERSHIP_EXCHANGE
      ? navigationTriggerOwnership.map(({ nativeTitle }) => [nativeTitle, 1])
      : []),
  ]),
  "navigation-menu-keyboard.native.test.tsx": {
    "native inline submenu ownership › dismisses the submenu when pressing inside the parent panel": 1,
  },
  "navigation-menu-tab-boundary.native.test.tsx": {
    "native NavigationMenu tab destinations › replays backward traversal for the %s setup": 4,
    "native NavigationMenu tab destinations › replays forward traversal for the %s setup": 3,
    "native NavigationMenu tab destinations › preserves a focus-out veto with a related blur target: %s": 2,
    "native NavigationMenu tab destinations › dismisses a bare popup when the user activates an outside button": 1,
  },
  "navigation-menu-direction.native.test.tsx": {
    "native trigger geometry › keeps the last direction when both triggers occupy the same position on the active axis": 1,
    "native trigger geometry › follows reversed on-screen positions in %s when registration order stays the same": 2,
  },
  "drawer-keyboard.native.test.tsx": {
    "<Drawer.VirtualKeyboardProvider /> › keeps a field already revealed by the native window resize stationary": 1,
    "<Drawer.VirtualKeyboardProvider /> › preserves the measurable host ref when a render callback spreads props onto ScrollView": 1,
  },
  "overlay-toast-activity.native.test.tsx": {
    "resumes the remaining toast timeout when its hovered viewport is removed": 1,
  },
  "overlay-toast-exit.native.test.tsx": {
    "ignores completion from a superseded native exit": 1,
    "completes removal for a mounted toast outside the viewport": 1,
  },
  "overlay-tooltip-touch.native.test.tsx": {
    "handles a press after a touch-opened tooltip (closeOnClick=%s)": 2,
  },
};

const drawerBackFile = "drawer/root/DrawerRoot.test.tsx";
const drawerBackCases = {
  "closes when the watcher requests a close":
    "The browser callback reports the CloseWatcher reason and the DOM watcher becomes inactive. The native modal request uses escape-key and tears down the native subscription.",
  "keeps the same watcher active when a cancelable close request is canceled":
    "The browser checks the CloseWatcher instance count and the identity and active flag of the original watcher. The native modal subscription stays registered across cancellation and is removed after the accepted request.",
  "steps through content on back presses until one cannot be prevented (controlled: %s)":
    "The browser tracks its watcher identity and forces dismissal on a noncancelable request. Native BackHandler keeps processing requests while the app consumes a step and closes when the app accepts the next request.",
  "destroys the watcher on unmount":
    "The browser checks the CloseWatcher active flag. The native subscription is removed once and its saved callback reports that no overlay consumed Back.",
};
extendBehaviorCases(
  { [drawerBackFile]: cases("<Drawer.Root /> › CloseWatcher", ...Object.keys(drawerBackCases)) },
  {},
);
const behaviorResiduals = Object.entries(drawerBackCases).map(([title, remaining]) => ({
  file: `src/${drawerBackFile}`,
  title: `<Drawer.Root /> › CloseWatcher › ${title}`,
  remaining,
}));
behaviorResiduals.push(
  ...navigationHoverHitTests.map(({ title, line, remaining }) => ({
    file: `src/${navigationHoverHitFile}`,
    title,
    line,
    remaining,
  })),
);

// Each of these original focus, visibility and keyboard assertions now runs with stock RN flags.
const completedNavigationFocus = new Set([
  "list-29",
  "list-77",
  "root-1492",
  "root-1567",
  "root-3295",
  "root-3329",
  "trigger-167",
  "trigger-200-ArrowDown",
  "trigger-200-Enter",
  "trigger-200-Space",
]);
const navigationFocusResiduals = {
  "root-1520":
    "The primary mouse release focuses the original trigger. Clicking Outside activates it once and closes the content with outside-press. The stock outside Button leaves Android input focus empty after that click.",
  "root-1545":
    "With Android pointer dispatch enabled, button-free mouse motion opens and closes the panel and preserves outside focus. Stock RN with pointer dispatch disabled does not expose the same hover stream. The original also checks the literal aria-expanded attribute.",
  "root-2031":
    "The original disabled trigger receives focus. ArrowDown leaves the content unmounted and emits no open request. The original HTML aria-expanded assertion remains browser-specific.",
  "root-2184":
    "The outside click blurs the trigger during the retained exit. Manual unmount removes the popup and delivers one close completion. The literal aria-expanded attribute is browser-specific.",
  "root-2436":
    "Tab reaches the arbitrary Pressable, then the outside Button. Outside holds input focus, the popup unmounts and the native trigger collapses. The literal aria-expanded attribute is browser-specific.",
};
for (const { file, line, title, remaining, variants } of navigationFocusObservations.declarations) {
  if (variants.every((variant) => completedNavigationFocus.has(variant.case))) continue;
  const scene = variants[0].case;
  const residual = navigationFocusResiduals[scene];
  behaviorResiduals.push({
    file,
    line,
    title,
    remaining: residual ?? remaining,
    ...(residual && {
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "navigation-menu-focus-window.native.test.tsx",
        receipt: "android-focus-scope/navigation-default-focus.md",
        scene,
      },
    }),
    ...(line === 1725 &&
      title === navigationKeyboardSwitch && {
        remaining:
          "A mounted API 35 window delivers a same-pointer primary mouse click and the two physical key presses. Right focuses the second native trigger without another request. Down switches once, keeps that host focused, and changes its Android node action from Expand to Collapse. Literal aria-expanded, installed Fabric and device input remain unverified.",
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "navigation-menu-focus-window.native.test.tsx",
          receipt: "android-focus-scope/navigation-keyboard-switch-observations.json",
          scene: "root-1725",
        },
      }),
  });
}
for (const { file, titles, remaining } of [
  {
    file: "root/NavigationMenuRoot.test.tsx",
    titles: [navigationAnimatedUnmount],
    remaining:
      "The native renderer clears the controlled value, drives a React Native Animated exit, and verifies immediate removal through unmount. DOM Element.getAnimations() and its Web Animations completion promise remain browser assertions. Device animation and removal have not been replayed.",
  },
  {
    file: "content/NavigationMenuContent.test.tsx",
    titles: navigationContentAfterHydration,
    remaining:
      "The native renderer verifies hidden content and its link on a fresh mount. The original observes the content after hydration of the server tree.",
  },
  {
    file: "root/NavigationMenuRoot.test.tsx",
    titles: [navigationLastNestedTab],
    remaining:
      "The last link in the nested panel takes scripted focus. Native Tab reaches the next top-level trigger while the original nested panel stays expanded. The literal aria-expanded attribute is browser-specific.",
  },
  {
    file: "root/NavigationMenuRoot.test.tsx",
    titles: [navigationBarePopupTab],
    remaining:
      "In the mounted Android window, Tab preserves input focus on the clickable trigger when it is the only focusable control. The public native renderer confirms the bare popup stays expanded. The upstream test focuses a DOM guard directly. Physical Fabric input and iOS traversal require device verification.",
  },
  {
    file: "trigger/NavigationMenuTrigger.test.tsx",
    titles: ["<NavigationMenu.Trigger /> › handles focus and positioner height"],
    remaining:
      "Native verifies the actual focus command for arrow navigation and placement after 18- and 36-point layout samples. Physical Tab traversal and the browser's CSS height remain unverified by this fixture.",
  },
  {
    file: "root/NavigationMenuRoot.test.tsx",
    titles: navigationResizeCases,
    remaining:
      "Native verifies layout sample ordering, popup visibility and caller-owned exit where applicable. CSS size writes and Web Animations timing remain browser assertions.",
  },
  {
    file: "root/NavigationMenuRoot.test.tsx",
    titles: navigationCloseSizeCases,
    remaining:
      "Native requests caller-owned retention before the controlled prop changes and verifies measured placement until completion. The browser discovers an automatic exit animation.",
  },
  {
    file: "trigger/NavigationMenuTrigger.test.tsx",
    titles: navigationTriggerSizeCases,
    remaining:
      "Native verifies placement and rejects superseded native layout deliveries. Browser CSS width writes remain browser assertions.",
  },
  {
    file: "root/NavigationMenuRoot.test.tsx",
    titles: navigationHoverPathCases,
    remaining:
      "The renderer verifies measured pointer travel in four directions and timed dismissal. The Android hit-test fixture also verifies rightward travel to an inline viewport across an adjacent view. DOM pointer-event locks and physical mouse delivery remain unverified in native.",
  },
  {
    file: "root/NavigationMenuRoot.test.tsx",
    titles: navigationTopLevelHoverPathCases,
    remaining:
      "The renderer checks sibling activation, path reset, and caller-owned pointer props. The Android hit-test fixture also verifies crossing a sibling trigger, switching outside the path, and keeping unrelated views hittable. CSS list and body locks and physical mouse delivery remain browser or device assertions.",
  },
]) {
  for (const title of titles) {
    behaviorResiduals.push({ file: `src/navigation-menu/${file}`, title, remaining });
  }
}
navigationTriggerOwnership.forEach(({ line, remaining }, index) => {
  behaviorResiduals.push({
    file: "src/navigation-menu/trigger/NavigationMenuTrigger.test.tsx",
    line,
    title: navigationTriggerHoverCases[index],
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "navigation-menu-hover-hit.native.test.tsx",
      receipt: "android-focus-scope/navigation-trigger-ownership-observations.json",
      scene: String(line),
    },
  });
});
behaviorResiduals.push({
  file: "src/navigation-menu/root/NavigationMenuRoot.test.tsx",
  title:
    "<NavigationMenu.Root /> › prop: onValueChange › clears activation direction when controlled value closes externally after switching triggers",
  remaining:
    "The kept native content clears its activation direction when the controlled value becomes null. The browser also holds its automatic CSS exit animation open.",
});
const navigationSizingSuite = "<NavigationMenu.Root /> › nested menus › inline nested viewport";
for (const [line, title, remaining] of [
  [
    3379,
    `${navigationSizingSuite} › updates popup sizing when inline nested content is inserted while active`,
    "The API 35 Yoga replay measures the inserted child and the larger open popup from the committed hosts. The ResizeObserver-free browser fallback, CSS size custom properties and animation completion remain web assertions.",
  ],
  [
    3558,
    `${navigationSizingSuite} › updates popup sizing when switching kept inline nested content`,
    "The API 35 Yoga replay observes the retained child switch and anchored resize, including with only the explicit measurement response. Literal DOM hidden attributes, CSS size custom properties and animation completion remain web assertions.",
  ],
  [
    3622,
    navigationRetainedVisibilitySizing,
    "The API 35 Yoga replay hides and restores an active kept subtree at an unchanged selection. The DOM hidden attribute write, MutationObserver delivery and positioner CSS custom properties remain web assertions.",
  ],
  [
    3792,
    `${navigationSizingSuite} › updates popup sizing when the window is resized while the popup is open`,
    "The API 35 Yoga replay changes the mounted surface dimensions and verifies wrapping, anchored bounds and the native instant state. Browser window resize dispatch, the literal data-instant checkpoints and CSS size custom properties remain web assertions.",
  ],
  [
    3845,
    `${navigationSizingSuite} › updates popup sizing immediately when switching to a keepMounted trigger`,
    "The first API 35 Yoga layout showing the new retained panel has the new popup dimensions. Placement follows its layout notification. Immediate inline CSS custom property writes and restoration to auto after animation remain web assertions.",
  ],
]) {
  behaviorResiduals.push({
    file: "src/navigation-menu/root/NavigationMenuRoot.test.tsx",
    line,
    title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "navigation-menu-sizing-window.native.test.tsx",
      receipt: "android-focus-scope/navigation-menu-sizing-window-observations.json",
      scene: String(line),
    },
  });
}

const keyboardProviderFile =
  "src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx";
const keyboardNativeResiduals = {
  "tops the scroll container padding up to the visibility margin below the overlap":
    "With a real UIKit keyboard covering 194 points, a zero-padding ScrollView gains 202 points of content. The padded control gains 194, both reveal the same eight-point margin, and blur restores original content size. Browser-only: resolved CSS paddingBottom strings.",
  "restores keyboard scroll slack when the drawer closes":
    "The browser asserts restoration of inline CSS, including overflow anchoring and scroll-padding. Native removes its temporary tail on close and keyboard dismissal. Browser-only: inline CSS strings for paddingBottom, scrollPaddingBottom and overflowAnchor.",
  "keeps the keyboard inset when focus moves directly to another keyboard input":
    "A physical UIKit Next press reveals the new field with the same settled keyboard frame and scroll content slack. Browser-only: the --drawer-keyboard-inset CSS custom property.",
  "does not focus a keyboard input while a nested drawer is open":
    "Browser tap recovery tries to synthesize focus through DOM hit testing. Native leaves focus to the system, disables parent alignment while the nested drawer is open, and verifies that the child scroller owns its focused field. Browser-only: data-nested-drawer-open, touchend.defaultPrevented and the HTMLElement.focus spy.",
  "clears inset and slack when the focused field is removed":
    "The renderer removes the temporary tail while the host remains mounted. In UIKit, removing the focused editor with its nested host dismisses the keyboard and leaves the other scrollers' content sizes and offsets intact. Browser-only: inline paddingBottom and the --drawer-keyboard-inset CSS custom property.",
};
for (const [title, remaining] of Object.entries(keyboardNativeResiduals)) {
  behaviorResiduals.push({
    file: keyboardProviderFile,
    title: `<Drawer.VirtualKeyboardProvider /> › ${title}`,
    remaining,
  });
}

const toastRootLayout = {
  "recalculates height when content mutates": {
    line: 172,
    scene: "grow",
    remaining:
      "On iPhone Fabric both the title and description wrap across five lines after an update. The same root grows to the measured height, publishes it through style state, and shrinks again on the inverse update. DOM wrapping and CSS custom-property serialization remain browser assertions.",
  },
  "clears the starting state and restores the height when re-adding an ending toast": {
    line: 254,
    scene: "reopen",
    remaining:
      "iPhone Fabric retains the same root through onExit, hides its public height during exit, and restores measured height after starting clears without another native layout notification. A second reopen also restores a new height measured during exit. CSS opacity transitions and custom-property serialization remain browser assertions.",
  },
  "registers an active toast after its root remounts": {
    line: 326,
    scene: "remount",
    remaining:
      "iPhone Fabric remounts the active toast under a new tag and publishes the increased height of its multiline title. The mounted Android Activity dispatches F6 and Tab to the new tag and restores the original Add button on F6. Installed Android and iOS hardware traversal and browser focus and CSS assertions remain open.",
  },
};
const toastRootLifecycle = {
  "keeps stacking intact when re-adding an ending toast among other toasts":
    "The browser holds exit with an opacity transition and serializes --toast-index and --toast-height. Native checks the same retained stack order, measured height and behind state with onExit and numeric render/style state.",
  "clears swipe state when re-adding a swipe-dismissed toast":
    "Browser PointerEvents and an opacity transition keep the root available for the CSS movement checks. Native uses real responder samples and onExit, verifies the same retained root and direction state, and observes zero native translation on both axes.",
  "clears swipe state when a retained root is reused for another toast":
    "The browser verifies movement CSS variables after the index-keyed host is assigned a different toast. Native verifies the same host and state reset with onExit and two numeric native translations.",
};
const toastSwipeResiduals = {
  "locks to a single axis on the first move of a two-axis swipe":
    "CSS movement variables are browser presentation. The native responder replay asserts exactly zero horizontal translation and nonzero vertical translation from the same diagonal samples.",
  "cancels a vertical swipe when the pointer changes its mind":
    "The final CSS Y movement value must serialize as 0px. Native observes zero translateY and preserves the previously armed direction, reversal and dismissal assertions.",
  "cancels a horizontal swipe when the pointer changes its mind":
    "The final CSS X movement value must serialize as 0px. Native observes zero translateX and preserves the previously armed direction, reversal and dismissal assertions.",
  "applies [data-swiping] attribute when swiping":
    "The browser styles on primary pointerdown before movement. Native keeps the root unclaimed on an initial touch for control and scroll arbitration, and applies data-swiping when movement obtains the responder.",
};
const toastInterruptResiduals = {
  "resets drag state after releasing a far swipe even when the release lands on the document": {
    line: 1555,
    scene: "far-release",
    remaining:
      "Android delivers the held touch to its original Toast outside the Window. Both input routes reset the damped translation and accept the next primary swipe. Browser document dispatch and literal CSS remain open. See android-focus-scope/toast-outside-release.md.",
  },
  "resets drag state after a document pointercancel": {
    line: 1588,
    scene: "window-cancel",
    remaining:
      "A stock Android ACTION_CANCEL clears the active swipe and both translations on the same Toast. Browser document dispatch and literal CSS remain open. See android-focus-scope/toast-outside-release.md.",
  },
};
const toastRootFile = "toast/root/ToastRoot.test.tsx";
const toastLayoutReceipt = "../device/toast-layout/observations.json";
function recordToastLayout(file, title, line, scene, remaining) {
  behaviorResiduals.push({
    file: `src/${file}`,
    line,
    title,
    remaining,
    platformEvidence: {
      platform: "ios-fabric-27.2",
      status: "passed",
      nativeFile: "toast-layout-device-fixture.jsx",
      receipt: toastLayoutReceipt,
      scene,
      ...(line === 326 && {
        focus: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "toast-focus-window.native.test.tsx",
          scene: "root-326",
        },
      }),
    },
  });
}
if (process.env.RNBASE_MENU_FOCUS_OWNERSHIP_EXCHANGE) {
  nativeContracts["menu-focus-ownership-window.native.test.tsx"] = Object.fromEntries(
    menuFocusWindow.selected.map(({ suite, title }) => [`${suite} › ${title}`, 1]),
  );
}
if (process.env.RNBASE_TOAST_FOCUS_EXCHANGE) {
  nativeContracts["toast-focus-window.native.test.tsx"] = require("#toast-focus-window-cases");
}
if (process.env.RNBASE_TOAST_WINDOW_TIMER_EXCHANGE) {
  nativeContracts["toast-window-timer.native.test.tsx"] = Object.fromEntries(
    require("#toast-window-timer-cases").map((id) => [
      `replays Toast timer route ${id} with stock AppState delivery`,
      1,
    ]),
  );
}
if (process.env.RNBASE_TOAST_SWIPE_EXCHANGE) {
  nativeContracts["toast-swipe-window.native.test.tsx"] = Object.fromEntries(
    require("#toast-swipe-window-cases").map(({ id }) => [
      `stock Android Toast swipe from ${id}`,
      1,
    ]),
  );
}

const toastPointerSuite = "<Toast.Root /> › swipe behavior";
const toastSecondaryPointer = `${toastPointerSuite} › does not start a swipe from a non-primary pointer button`;
dedicatedCases[toastRootFile]["toast-pointer-swipe.native.test.tsx"] = [toastSecondaryPointer];
recordToastLayout(
  toastRootFile,
  "<Toast.Root /> › sets the vertical offset CSS variable",
  97,
  "add",
  "The iPhone Fabric style callback gives the newest toast zero offset and the older toast the actual height of its predecessor. Applying that offset places the older native view at the measured distance on resize, reopen and removal. CSS custom-property serialization remains a browser assertion.",
);
behaviorResiduals.push({
  file: `src/${toastRootFile}`,
  line: 1245,
  title: toastSecondaryPointer,
  remaining:
    "The packed API 35 Window delivers secondary mouse down, 100-point movement and release to the same Toast root with RN pointer dispatch off and on. It remains mounted with no swipe, translation or close callback. The first fresh primary or finger contact still translates and closes once. Browser event synthesis, DOM data-swiping and pointer capture, and installed physical input remain outside the exchange.",
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "toast-swipe-window.native.test.tsx",
    receipt: "android-focus-scope/toast-secondary-swipe.md",
    scene: "secondary",
  },
});
nativeContracts["toast-pointer-swipe.native.test.tsx"] = {
  [`${toastPointerSuite} › dismisses on the owning primary mouse release`]: 1,
  [`${toastPointerSuite} › resets on the owning pointer cancel and accepts a fresh drag`]: 1,
  [`${toastPointerSuite} › keeps compatibility touches from swiping for mouse button 0`]: 1,
  [`${toastPointerSuite} › keeps compatibility touches from swiping for mouse button 2`]: 1,
  [`${toastPointerSuite} › ignores a pointer swipe starting inside a marked descendant`]: 1,
  [`${toastPointerSuite} › leaves pointer events and activation on the toast action`]: 1,
};
const toastPositionerFile = "toast/positioner/ToastPositioner.test.tsx";
const toastManagerFile = "toast/useToastManager.test.tsx";
const toastPositionerIndexTitle =
  "<Toast.Positioner /> › --toast-index › keeps the DOM index while a toast animates out";
const toastObjectResiduals = {
  "works correctly when toast objects are recreated (not referentially equal)":
    "The browser serializes --toast-index. Native observes zero from the public numeric state for the recreated toast and presses the original Close part.",
  "correctly calculates indices for multiple toasts with recreated objects":
    "The browser serializes --toast-index. Native observes the original three recreated objects and their exact numeric order through render/style state.",
};
extendBehaviorCases(
  {
    [toastRootFile]: [
      ...cases(
        "<Toast.Root />",
        "keeps dynamic title and description ids synchronized with mounted label parts",
        "maps the active swipe direction to its data attribute",
        ...Object.keys(toastRootLayout),
        ...Object.keys(toastRootLifecycle),
      ),
      ...cases(
        "<Toast.Root /> › swipe behavior",
        "dismisses with a real %s pointer swipe",
        "closes toast when swiping in the specified direction beyond threshold",
        "does not close toast when swiping in the specified direction below threshold",
        "does not close toast when swiping in a non-specified direction",
        "locks the gesture to the horizontal axis when it starts sideways",
        "locks the gesture to the vertical axis when it starts upright",
        "ignores swipe gestures when toast is anchored",
        ...Object.keys(toastSwipeResiduals),
      ),
      ...cases(
        "<Toast.Root /> › swipe behavior › supports multiple swipe directions",
        "up + right",
        "right + left",
        "up + down",
      ),
      ...cases(
        "<Toast.Root /> › drag behavior regression",
        ...Object.keys(toastInterruptResiduals),
      ),
      ...cases("<Toast.Root /> › object identity", ...Object.keys(toastObjectResiduals)),
    ],
    [toastPositionerFile]: [
      "<Toast.Positioner /> › positions an anchored toast against its anchor element",
      toastPositionerIndexTitle,
    ],
    [toastManagerFile]: cases(
      "useToast › add",
      "does not call onRemove when replacing an ending toast",
      "calls onRemove once after replacing an ending toast and later removing the replacement",
    ),
    "toast/utils/useToastLabelPart.test.tsx": [
      ...cases(
        "useToastLabelPart › <$name />",
        "renders the toast $field by default",
        "adds $attribute to the root element",
        "clears $attribute from the root when the content is removed",
      ),
      ...cases(
        "useToastLabelPart › <$name /> › prop: render",
        "wires $attribute to a part rendered through the render prop",
        "wires $attribute to the id of the render element",
        "does not add $attribute when the render element removes the id",
        "renders the toast $field through a childless render prop",
      ),
    ],
  },
  {
    [toastPositionerFile]: {
      sourceEdits: (source, path, wanted) => [
        ...toastSourceEdits(source, path, wanted),
        ...toastNativeSourceEdits(source, path, wanted),
      ],
    },
    "toast/utils/useToastLabelPart.test.tsx": { sourceEdits: toastLabelSourceEdits },
  },
);
for (const [title, { line, scene, remaining }] of Object.entries(toastRootLayout)) {
  recordToastLayout(toastRootFile, `<Toast.Root /> › ${title}`, line, scene, remaining);
}
for (const [suite, residuals] of [
  ["<Toast.Root />", toastRootLifecycle],
  ["<Toast.Root /> › swipe behavior", toastSwipeResiduals],
  ["<Toast.Root /> › object identity", toastObjectResiduals],
]) {
  behaviorResiduals.push(
    ...Object.entries(residuals).map(([title, remaining]) => ({
      file: `src/${toastRootFile}`,
      title: `${suite} › ${title}`,
      remaining,
    })),
  );
}
for (const [title, { line, scene, remaining }] of Object.entries(toastInterruptResiduals)) {
  behaviorResiduals.push({
    file: `src/${toastRootFile}`,
    line,
    title: `<Toast.Root /> › drag behavior regression › ${title}`,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      scene,
      nativeFile: "toast-swipe-window.native.test.tsx",
      receipt: "android-focus-scope/toast-outside-release.md",
    },
  });
}
recordToastLayout(
  toastPositionerFile,
  toastPositionerIndexTitle,
  139,
  "close",
  "iPhone Fabric keeps the positioner tag and index zero on the retained exiting toast. The same older positioner moves from index one to zero. CSS animation and --toast-index serialization remain browser assertions.",
);

extendBehaviorCases(
  {
    "tooltip/root/TooltipRoot.test.tsx": [
      ...cases(
        "<Tooltip.Root /> › when using $name › uncontrolled open",
        "should close when the trigger is unhovered",
      ),
      ...cases(
        "<Tooltip.Root /> › when using $name › dismissal",
        "should not open when the trigger receives pointerdown before delay duration",
        "should open when the trigger was clicked before delay duration and closeOnClick is false",
      ),
      ...cases(
        "<Tooltip.Root /> › hoverable popup",
        "survives the trip from the trigger to the popup, then closes after leaving it",
        "closes on that same trip when `disableHoverablePopup` is set",
      ),
    ],
    "toast/provider/ToastProvider.test.tsx": cases(
      "<Toast.Provider /> › React.Activity",
      "keeps the timer paused after reveal while the viewport is still hovered",
    ),
    "drawer/viewport/DrawerViewport.test.tsx": cases(
      "<Drawer.Viewport />",
      "toggles data-swiping on the backdrop while swiping",
    ),
  },
  {
    "tooltip/root/TooltipRoot.test.tsx": { sourceEdits: tooltipNativeSourceEdits },
  },
);

dedicatedCases["popover/trigger/PopoverTrigger.test.tsx"] = {
  ...dedicatedCases["popover/trigger/PopoverTrigger.test.tsx"],
  "popover-ownership.native.test.tsx": cases(
    "<Popover.Trigger /> › openOnHover opened by touch",
    "keeps ownership on the tapped trigger when a sibling trigger is hovered",
    "hands ownership to a hovered sibling trigger when opened by mouse",
  ),
};

extendBehaviorCases(
  {
    "dialog/root/DialogRoot.test.tsx": [
      ...cases(
        "<Dialog.Root /> › when using $name",
        "rewires dismiss interactions after closing and reopening",
        "prop: onOpenChange › calls onOpenChange with the reason for change when user clicks outside while the non-modal dialog is open",
        "prop: onOpenChange › clicks on user backdrop › detects clicks on user backdrop",
        "prop: onOpenChange › emits a single internal openchange when closing on Escape",
        "prop: onOpenChange › does not emit internal openchange when an Escape close is canceled",
        "prop: disablePointerDismissal › $outcome the dialog when clicking outside if disablePointerDismissal=$disablePointerDismissal",
        "dismisses non-nested dialogs one by one",
        "nested popups › should not dismiss the dialog when dismissing outside a nested select popup",
      ),
      ...cases(
        "<Dialog.Root />",
        "closes the newest sibling dialog on Escape after an older one remounts its popup",
        "closes a popover opened during a nested dialog, not the parent, on Escape after the nested dialog closes",
      ),
    ],
    "popover/root/PopoverRoot.test.tsx": [
      ...cases(
        "<Popover.Root />",
        "keeps the popover open when Escape closes a nested dialog after a backdrop press",
      ),
      ...cases(
        "<Popover.Root /> › when using $name",
        "uncontrolled open › rewires dismiss interactions after closing and reopening",
        "controlled open › does not close after hovering out of a popup opened externally",
        "controlled open › closes after hovering out of a popup opened by its trigger",
        "prop: defaultOpen › does not close after hovering out of a popup opened without trigger hover",
        "prop: delay › should open after delay with rest type by default",
        "prop: closeDelay › should close after delay",
      ),
      ...cases(
        "<Popover.Root /> › after a close from a trigger",
        "closes when that trigger is pressed after a controlled open without a trigger",
      ),
      ...cases(
        "<Popover.Root /> › popup tree membership",
        "knows its tree, node and parent from the first render, and registers its node under that id",
        "closes on Escape and on an outside press while a kept-mounted popover nested in it is closed",
        "closes on Escape after a nested popover closes once its portal unmounted while open",
        "closes only a kept-mounted nested popover on Escape from the parent while it is open, then the parent",
      ),
    ],
  },
  {},
);

const popoverGeometryFile = "popover/positioner/PopoverPositioner.test.tsx";
const popoverOriginTitles = cases(
  "<Popover.Positioner /> › transform origin",
  "points to the anchor center for center alignment",
  "points to the popup start edge for start alignment",
  "points to the popup logical start edge for start alignment in RTL",
  "uses the floating element direction for RTL alignment",
  "points to the popup end edge for end alignment",
  "points to the popup logical end edge for end alignment in RTL",
  "places the side coordinate first for horizontal sides",
  "points to the popup end edge for horizontal end alignment",
  "accounts for sideOffset",
  "accounts for sideOffset on top side",
  "keeps the popup start edge as the origin with alignOffset",
  "does not let the virtual arrow displace the popup on a narrow anchor",
  "points to the flipped edge when the alignment flips",
  "keeps the popup start edge as the origin for a 1px cross-axis shift",
  "points to the anchor center when start alignment is shifted on the cross axis",
  "points to the anchor center when end alignment is shifted on the cross axis",
  "points to the anchor center when horizontal alignment is shifted on the cross axis",
  "points to the arrow when present regardless of alignment",
  "points to the anchor center when the popup is shifted to overlap the anchor",
);
behaviorResiduals.push(
  {
    file: "src/popover/root/PopoverRoot.test.tsx",
    title:
      "<Popover.Root /> › keeps the popover open when Escape closes a nested dialog after a backdrop press",
    remaining:
      "The original asserts mouse-open focus moves to the nested input and a vetoed backdrop click moves focus to document.body. Native touch opens by requesting focus on the dialog popup, then replays BackHandler after the same veto. Mouse-open input focus and device focus after the backdrop press remain unverified.",
  },
  ...[
    "closes the newest sibling dialog on Escape after an older one remounts its popup",
    "closes a popover opened during a nested dialog, not the parent, on Escape after the nested dialog closes",
  ].map((title) => ({
    file: "src/dialog/root/DialogRoot.test.tsx",
    title: `<Dialog.Root /> › ${title}`,
    remaining:
      "The original asserts document.body retains focus before Escape. Native replays the registered BackHandler without a focused overlay target. Device focus while reordering these overlays remains unverified.",
  })),
  ...[
    "closes on Escape after a nested popover closes once its portal unmounted while open",
    "closes only a kept-mounted nested popover on Escape from the parent while it is open, then the parent",
  ].map((title) => ({
    file: "src/popover/root/PopoverRoot.test.tsx",
    title: `<Popover.Root /> › popup tree membership › ${title}`,
    remaining:
      "The browser moves DOM focus to the Inside parent button before Escape. The native fixture dispatches Escape from that control and checks which overlay closes. OS focus placement remains unverified.",
  })),
  {
    file: "src/drawer/root/DrawerRoot.test.tsx",
    title:
      "<Drawer.Root /> › damps active snap point overshoot after the swipe direction is established",
    remaining:
      "The browser keeps the inline transform empty while publishing the damped movement through --drawer-swipe-movement-y. Native applies that same numeric displacement through translateY.",
  },
  {
    file: "src/drawer/viewport/DrawerViewport.test.tsx",
    title:
      "<Drawer.Viewport /> › cancels pointer drags and ignores compatibility touch pointer cancellation",
    remaining:
      "The browser has both mouse pointer cancellation and compatibility PointerEvents from a finger. Native uses responder termination for the claimed drag and ignores the separate unclaimed touch pointer cancellation notification.",
  },
  {
    file: "src/drawer/viewport/DrawerViewport.test.tsx",
    title: "<Drawer.Viewport /> › cleans up when the popup unmounts during an active swipe",
    remaining:
      "The browser asserts data-swiping stays present for the extra pointermove after Popup removal and clears on pointerup. Native releases the removed popup's ownership immediately and ignores the remaining drag without calling onOpenChange.",
  },
  {
    file: "src/drawer/viewport/DrawerViewport.test.tsx",
    title: "<Drawer.Viewport /> › publishes and clears swipe progress through Drawer.Provider",
    remaining:
      "The browser subtracts its first 1px sample and publishes 0.39 through --drawer-swipe-progress, plus a 100px CSS height. Native measures the full 40px travel from touch start over the same 100px popup and publishes 0.4 and 100. Both reset progress and remove the height when the gesture reverses.",
  },
  {
    file: "src/popover/root/PopoverRoot.detached-triggers.test.tsx",
    title:
      "<Popover.Root /> › does not re-render inactive triggers › when the popup moves to another trigger",
    remaining:
      "The browser also expects no preceding focus guard next to the old trigger and two DOM focus guard siblings around the new trigger. Native has no DOM focus guards. Native preserves the trigger's expanded and pressed states, popup ownership, dismissal, and zero inactive-trigger rerenders.",
  },
);

behaviorResiduals.push(
  {
    file: "src/toast/useToastManager.test.tsx",
    title:
      "useToast › add › option: priority › applies correct ARIA attributes for high priority toasts",
    remaining:
      "Native verifies the nonmodal assertive alert and title relationship, followed by dismissal. DOM alertdialog and aria-atomic remain browser assertions. Verify announcement interruption with TalkBack and VoiceOver.",
  },
  {
    file: "src/toast/useToastManager.test.tsx",
    title:
      "useToast › in dialog › high priority toasts in dialogs have correct accessibility structure",
    remaining:
      "Native verifies the alert is nonmodal and requests an immediate iOS announcement while a dialog is open. DOM aria-hidden alert placement and actual VoiceOver announcement ordering remain unverified.",
  },
);

extendBehaviorCases(
  {
    "tooltip/provider/TooltipProvider.test.tsx": [
      ...cases(
        "<Tooltip.Provider /> › prop: delay",
        "waits for the delay before showing the tooltip",
        "respects delay=0",
        "respects trigger delay prop over provider delay prop",
      ),
      ...cases(
        "<Tooltip.Provider /> › prop: closeDelay",
        "waits for the closeDelay before hiding the tooltip",
        "uses the latest closeDelay after the prop updates",
      ),
      ...cases(
        "<Tooltip.Provider /> › prop: timeout",
        "opens an adjacent tooltip instantly while the group is active",
        "respects a trigger delay over delay=0 outside the instant phase",
        "requires the full delay again once the timeout elapses",
      ),
    ],
    "tooltip/root/TooltipRoot.test.tsx": cases(
      "<Tooltip.Root /> › when using $name",
      "controlled open › should call onOpenChange when the open state changes",
      "controlled open › does not call onOpenChange again when the trigger is re-hovered while open",
      "prop: defaultOpen › closes when the trigger is unhovered after opening by default",
      "prop: delay › should open after rest delay",
      "prop: closeDelay › should close after delay",
      "preventUnmountOnClose() › does not prevent unmounting on later closes",
      "prop: actionsRef › unmounts the tooltip when the `unmount` method is called",
      "prop: disableHoverablePopup › applies pointer-events: none to the positioner when `disableHoverablePopup = true`",
      "prop: disableHoverablePopup › does not apply pointer-events: none to the positioner when `disableHoverablePopup = false`",
      "prop: trackCursorAxis › keeps the positioner hoverable when tracking a single axis",
      "dismissal › reopens on hover after the trigger is clicked closed",
    ),
    "preview-card/root/PreviewCardRoot.test.tsx": cases(
      "<PreviewCard.Root /> › when using $name",
      "prop: defaultOpen › closes when the trigger is unhovered after opening by default",
      "prop: defaultOpen › does not close after hovering out of a popup opened without trigger hover",
      "prop: delay › should open after delay with rest type by default",
      "prop: closeDelay › should close after delay",
      "prop: actionsRef › unmounts the preview card when the `unmount` method is called",
    ),
    "preview-card/root/PreviewCardRoot.detached-triggers.test.tsx": [
      ...cases(
        "<PreviewCard.Root /> › does not re-render inactive triggers",
        "when opened and closed imperatively",
        "when the popup moves to another trigger",
        "when focus opens and closes the popup",
        "when hover opens and closes the popup",
      ),
      ...cases(
        "<PreviewCard.Root /> › multiple triggers within Root",
        "should open the preview card immediately when hovering another trigger",
        "should switch immediately when focusing another trigger while open",
        "should close when the active trigger unmounts",
        "should remain open when the active trigger unmount close is canceled",
      ),
      ...cases(
        "<PreviewCard.Root /> › multiple detached triggers",
        "should close when the active detached trigger unmounts",
      ),
    ],
    "preview-card/backdrop/PreviewCardBackdrop.test.tsx": cases(
      "<PreviewCard.Backdrop />",
      "sets `pointer-events: none` style",
    ),
    "popover/backdrop/PopoverBackdrop.test.tsx": cases(
      "<Popover.Backdrop />",
      "sets `pointer-events: none` style on backdrop if opened by hover",
    ),
    "popover/root/PopoverRoot.test.tsx": cases(
      "<Popover.Root /> › when using $name › focus management",
      "does not move focus to the popover when opened with hover",
      "does not change focus when opened with hover and closed",
    ),
    "popover/trigger/PopoverTrigger.test.tsx": [
      ...cases("<Popover.Trigger /> › prop: disabled", "does not open on hover when disabled"),
      ...cases(
        "<Popover.Trigger /> › style hooks",
        "should have the data-popup-open and data-pressed attributes when open by clicking",
        "should have the data-popup-open but not the data-pressed attribute when open by hover",
        "should not have the data-popup-open and data-pressed attributes when open by click when `openOnHover=true` and `delay=0`",
        "should have the data-popup-open and data-pressed attributes when open by click when `openOnHover=true`",
      ),
      ...cases(
        "<Popover.Trigger /> › impatient clicks with `openOnHover=true`",
        "closes the popover if the user clicks patiently",
        "sticks if the user clicks impatiently",
        "sticks when clicked before the hover delay completes",
        "should keep the popover open when re-hovered and clicked within the patient threshold",
      ),
    ],
    "toast/content/ToastContent.test.tsx": cases(
      "<Toast.Content />",
      "reflects the expanded state when the viewport is hovered",
    ),
    "toast/viewport/ToastViewport.test.tsx": [
      ...cases(
        "<Toast.Viewport />",
        "removes expanded on mouseleave when focus-visible not inside",
      ),
      ...cases(
        "<Toast.Viewport /> › timers",
        "pauses timers when hovering",
        "resumes timers when not hovering",
        "stays expanded on a touch inside the viewport",
      ),
    ],
    "dialog/portal/DialogPortal.test.tsx": cases(
      "<Dialog.Portal /> › Suspense integration",
      'should not throw "Maximum update depth exceeded" when Suspense boundary is outside Portal',
    ),
  },
  {
    "tooltip/provider/TooltipProvider.test.tsx": {
      ...anchorOptions,
      omitSetup: ["beforeEach"],
    },
    "preview-card/root/PreviewCardRoot.detached-triggers.test.tsx": {
      ...anchorOptions,
      omitSetup: ["beforeEach", "detachedTriggersConformanceTests"],
      omitDeclarations: ["CLOSE_TRANSITION_MS", "CLOSE_TRANSITION_TIMEOUT"],
    },
    "preview-card/backdrop/PreviewCardBackdrop.test.tsx": {
      sourceEdits: overlayFixtureSourceEdits,
    },
    "toast/content/ToastContent.test.tsx": {
      sourceEdits: (source, path, wanted) => [
        ...toastSourceEdits(source, path, wanted),
        ...overlayFixtureSourceEdits(source, path, wanted),
      ],
    },
    "dialog/portal/DialogPortal.test.tsx": { sourceEdits: dialogPortalSourceEdits },
    "popover/root/PopoverRoot.test.tsx": {
      sourceEdits: (source, path, wanted) => [
        ...anchoredOverlayNativeSourceEdits(source, path, wanted),
        ...dialogPopoverDismissalSourceEdits(source, path, wanted),
        ...popoverHoverFocusSourceEdits(source, path, wanted),
      ],
    },
    "popover/trigger/PopoverTrigger.test.tsx": { sourceEdits: popoverTriggerSourceEdits },
  },
);

behaviorResiduals.push(
  ...[
    {
      line: 1093,
      title: "does not move focus to the popover when opened with hover",
      remaining:
        "With Android pointer events enabled, a mouse hover shows the Close button while the original trigger keeps native focus. Stock pointer dispatch supplies no public hover event. Installed mouse delivery remains unverified.",
    },
    {
      line: 1114,
      title: "does not change focus when opened with hover and closed",
      remaining:
        "With Android pointer events enabled, hovering the trigger and then the first editor opens and closes the popup while the last editor retains native focus. The literal browser CSS exit and installed delivery remain unverified. Stock pointer dispatch supplies no public hover event.",
    },
  ].map(({ line, title, remaining }) => ({
    file: "src/popover/root/PopoverRoot.test.tsx",
    line,
    title: `<Popover.Root /> › when using $name › focus management › ${title}`,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "popover-tab-window.native.test.tsx",
      receipt: "android-focus-scope/popover-editor-tab.md",
      scene: `${line}-contained, ${line}-detached, ${line}-multiple`,
    },
  })),
  {
    file: "src/drawer/popup/DrawerPopup.test.tsx",
    line: 145,
    title: "<Drawer.Popup /> › stops composite navigation keys from escaping the popup",
    remaining:
      "With generic native key delivery enabled, stock API 35 ArrowDown reaches the focused ReactEditText and stops at the public Drawer Popup, while a reaches the outer callback. Both profiles insert a and preserve editor focus. The generic-off profile emits neither key to Fabric and supplies no propagation assertion. The installed replay in device/drawer-contacts/popup-focus.json passes both assertions with an inline portal. Under a PortalHost the wrapping View is no native ancestor and receives neither key, so the hosted case remains open. This is a port gap: upstream bubbles the key out of Drawer.Portal to its logical ancestor, and a PortalHost does not, so the inline run does not answer the declaration.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "drawer-popup-key-window.native.test.tsx",
      receipt: "android-focus-scope/drawer-popup-focus.md",
      scene: "drawer-popup-145",
    },
  },
  {
    file: "src/drawer/swipe-area/DrawerSwipeArea.test.tsx",
    title:
      "<Drawer.SwipeArea /> › cancels an active opening gesture when the swipe area becomes disabled",
    remaining:
      "Native immediately clears responder state on disable and ignores the old release. Since native requests open at release, the browser's interim popup and synchronous provider visual reset before passive effects are not exercised.",
  },
);

for (const [suite, entries] of Object.entries({
  "<Toast.Viewport />": {
    "keeps expanded when a touch swipe is canceled without leaving the viewport":
      "The renderer cancels an owned native swipe while a mouse pointer is still inside, verifies the same toast remains open and expanded, and collapses on later pointer leave. A touch-only native responder termination ends touch ownership, which differs from the browser pointer-capture hover state.",
    "rebinds owner-document listeners once across empty store cycles":
      "The portaled viewport handles touch within and outside its own host on each empty-to-populated cycle and keeps one AppState subscription. An iframe owner document and F6 routing remain browser and native hardware concerns respectively.",
    "sets the measured frontmost toast height CSS variable":
      "The native viewport's public render/style state receives the measured height of the frontmost toast and restores the previous toast height when the newest closes. Yoga measurement and CSS variable serialization are outside the renderer assertion.",
  },
  "<Toast.Viewport /> › timers": {
    "collapses a deferred mouseleave after a closing toast is removed while blurred":
      "The renderer holds the exiting toast through onExit, retains expansion on pointer leave until exit completes, and keeps the other timer paused while backgrounded. Verify animated exit completion and actual AppState delivery on device.",
  },
})) {
  behaviorResiduals.push(
    ...Object.entries(entries).map(([title, remaining]) => ({
      file: "src/toast/viewport/ToastViewport.test.tsx",
      title: `${suite} › ${title}`,
      remaining,
    })),
  );
}

extendBehaviorCases(
  {
    "tooltip/root/TooltipRoot.test.tsx": [
      ...cases(
        "<Tooltip.Root /> › when using $name",
        "animations › toggles instant animations for adjacent tooltips only while opening",
        "BaseUIChangeEventDetails › allowPropagation() prevents stopPropagation on Escape while still closing",
        "dismissal › should close when Escape is pressed",
      ),
      ...cases(
        "nested tooltips",
        "should not open the outer tooltip when hovering over a nested tooltip trigger",
        "should not open the outer tooltip when moving between sibling nested triggers",
        "should not open ancestor tooltips when hovering over a third-level nested trigger",
        "should open the outer tooltip when moving from a nested trigger to the parent area with zero delay",
        "should not open a disabled outer tooltip when moving from a nested trigger to the parent area with zero delay",
        "should reopen the delayed outer tooltip when moving from a nested trigger to the parent area",
        "should not re-announce an open outer tooltip when the pending reopen fires",
        "should support nested triggers inside a detached parent trigger",
        "should not reopen the outer tooltip when rapidly moving back to a nested trigger",
        "should not reopen the outer tooltip when hovering the nested tooltip popup",
        "should cancel the pending parent reopen when the pointer leaves the parent trigger",
        "should not open the outer tooltip when the pointer moves onto a nested trigger before the delay expires",
        "should restart the parent delay when moving from a nested trigger to the parent area",
        "should close the outer tooltip when the pointer moves from outer area onto a nested trigger",
        "should not open the outer tooltip when focusing a nested tooltip trigger",
        "should close a focus-opened inner tooltip when the inner trigger loses focus",
        "falls back to the event target when the composed path is empty",
        "should open the outer tooltip when hovering over the non-nested area",
        "should not reopen the outer tooltip via the local reopen path for touch pointers",
        "should allow mouse hover after leaving a touch interaction",
        "should not open the outer tooltip when moving from the outer popup to a nested trigger",
        "should suppress the safePolygon-driven open while a nested trigger is hovered",
        "should support nested triggers with a Provider delay={0}",
      ),
    ],
    "tooltip/root/TooltipRoot.detached-triggers.test.tsx": [
      "<Tooltip.Root /> › closes a cursor-tracking tooltip when an inactive trigger is pressed",
      "<Tooltip.Root /> › multiple triggers within Root › hands off open state and payload to a trigger with its own DOM id while open",
      "<Tooltip.Root /> › multiple detached triggers › should switch to a rendered disabled button trigger when trigger hover is enabled",
    ],
    "tooltip/trigger/TooltipTrigger.test.tsx": [
      "<Tooltip.Trigger /> › removes `data-popup-open` as soon as `open` becomes false",
      "<Tooltip.Trigger /> › opens on delayed hover when rendered as a disabled toolbar button",
      "<Tooltip.Trigger /> › once the tooltip has unmounted › does not request an open when its previously active trigger is hovered while the tooltip is open without a trigger",
    ],
    "tooltip/viewport/TooltipViewport.test.tsx": [
      "<Tooltip.Viewport /> › should mirror the instant animation type of the tooltip",
    ],
  },
  {
    "tooltip/trigger/TooltipTrigger.test.tsx": {
      ...anchorOptions,
      sourceEdits: tooltipDisabledHostSourceEdits,
    },
    "tooltip/root/TooltipRoot.detached-triggers.test.tsx": {
      sourceEdits: tooltipDisabledHostSourceEdits,
    },
    "tooltip/viewport/TooltipViewport.test.tsx": {
      ...anchorOptions,
      omitSetup: ["viewportConformanceTests"],
    },
  },
);

function tooltipDisabledTargetEvidence(line, scene) {
  return {
    line,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "tooltip-disabled-target-window.native.test.tsx",
      receipt: "android-focus-scope/tooltip-disabled-target-observations.json",
      scene,
    },
  };
}

behaviorResiduals.push(
  {
    file: "src/tooltip/root/TooltipRoot.test.tsx",
    title:
      "<Tooltip.Root /> › when using $name › animations › toggles instant animations for adjacent tooltips only while opening",
    remaining:
      "The original parameter table verifies the same instant and ending states through the public native host. Native holds exit with preventUnmountOnClose; browser CSS transition counts have no native counterpart.",
  },
  {
    file: "src/tooltip/root/TooltipRoot.detached-triggers.test.tsx",
    title:
      "<Tooltip.Root /> › multiple detached triggers › should switch to a rendered disabled button trigger when trigger hover is enabled",
    remaining:
      "A stock Android API 35 mouse move reaches the rendered button while its accessibility node stays disabled. The original popup host survives the handoff to payload 2, with one hover request from each trigger. The DOM test uses scripted events with pointer-events none. Installed Fabric and physical input remain unverified.",
    ...tooltipDisabledTargetEvidence(718, "718-rendered-disabled"),
  },
  {
    file: "src/tooltip/trigger/TooltipTrigger.test.tsx",
    title:
      "<Tooltip.Trigger /> › opens on delayed hover when rendered as a disabled toolbar button",
    remaining:
      "The stock Android API 35 window hits the accessibility-disabled Toolbar.Button and opens its tooltip once at 20 ms without moving focus. Literal DOM disabled attributes, installed Fabric and physical input remain open.",
    ...tooltipDisabledTargetEvidence(116, "116-disabled-toolbar"),
  },
  {
    file: "src/tooltip/root/TooltipRoot.test.tsx",
    title: "nested tooltips › falls back to the event target when the composed path is empty",
    remaining:
      "The native replay resolves the event target through the actual mounted trigger ancestry and keeps its parent closed. The original empty DOM composedPath fallback is browser-specific. Verify the numeric target variant on a native host that delivers tags.",
  },
  {
    file: "src/tooltip/root/TooltipRoot.test.tsx",
    title:
      "nested tooltips › should suppress the safePolygon-driven open while a nested trigger is hovered",
    remaining:
      "Native replays the same parent hover followed by nested pointer over and repeated moves and keeps the parent closed. Native uses measured hover handoff where the browser uses DOM safePolygon event tracking.",
  },
);

require("#drawer-coverage").registerDrawerCoverage(
  behaviorCases,
  behaviorResiduals,
  dedicatedCases,
  nativeContracts,
);

const intentionalOverlayBackdropCases = [
  "uses intentional outside press with user backdrop (mouse): closes on click, not on mousedown",
  "uses intentional outside press with internal backdrop (modal=true): closes on click, not on mousedown",
];

extendBehaviorCases(
  {
    "dialog/root/DialogRoot.test.tsx": [
      ...cases(
        "<Dialog.Root /> › when using $name › outside press event with backdrops",
        ...intentionalOverlayBackdropCases,
      ),
      "<Dialog.Root /> › when using $name › nested popups › should not dismiss the dialog when dismissing outside a nested modal menu",
    ],
    "dialog/root/DialogRoot.detached-triggers.test.tsx": [
      "<Dialog.Root /> › does not re-render inactive triggers › when the popup opens and closes",
    ],
    "popover/root/PopoverRoot.test.tsx": cases(
      "<Popover.Root /> › when using $name › outside press event with backdrops",
      ...intentionalOverlayBackdropCases,
    ),
    "popover/root/PopoverRoot.detached-triggers.test.tsx": [
      "<Popover.Root /> › hands off hover between detached triggers when the rendered component retains a stale ref",
      ...cases(
        "<Popover.Root /> › does not re-render inactive triggers › with openOnHover",
        "when a hover opens the popup",
        "when a press takes over a hover-opened popup",
      ),
      "<Popover.Root /> › after a prop-only reopen › keeps the popup open when the last hovered trigger is pressed",
    ],
  },
  {},
);

dedicatedCases["dialog/popup/DialogPopup.test.tsx"] = {
  ...dedicatedCases["dialog/popup/DialogPopup.test.tsx"],
  "dialog-interactions.native.test.tsx": cases(
    "<Dialog.Popup /> › nested dialog count",
    "provides the number of open nested dialogs as a CSS variable",
    "decrements the count when an open nested dialog is unmounted",
    "does not change the count when a closed nested dialog is unmounted",
    "increments for nested alert dialog and decrements on close (cross-type)",
  ),
};
dedicatedCases["dialog/root/DialogRoot.detached-triggers.test.tsx"] = {
  ...dedicatedCases["dialog/root/DialogRoot.detached-triggers.test.tsx"],
  "dialog-interactions.native.test.tsx": [
    "<Dialog.Root /> › opens a handle-backed dialog as topmost over a dialog that opened while it was closed",
    ...[
      [
        114,
        "<Dialog.Root /> › closes a nonmodal dialog on Escape from an inactive trigger inside a popover on every open",
        "inactive-in-popover",
      ],
      [
        1497,
        "<Dialog.Root /> › multiple detached triggers › closes a non-modal dialog with Escape from an inactive detached trigger",
        "inactive-detached",
      ],
    ].map(([line, title, scene]) => ({
      line,
      title,
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "detached-active-window.native.test.tsx",
        receipt: "android-focus-scope/detached-active-trigger.md",
        scene,
      },
    })),
  ],
};

const dialogDetachedRoot = "dialog/root/DialogRoot.detached-triggers.test.tsx";
const dialogHandleOwnership = "<Dialog.Root /> › handle-backed root ownership";
const dialogDelayedTriggers = [
  {
    line: 315,
    title: `${dialogHandleOwnership} › hydrates a detached trigger from the stable fallback store`,
    nativeTitle: `${dialogHandleOwnership} › moves the mounted detached trigger from its stable fallback store to the default-open root`,
    remaining:
      "The real server dispatcher reads the closed fallback snapshot even while the live root is open. A fresh native trigger keeps its host, name and ID as it moves from the fallback store to the live root and back. Same-tree React DOM hydration, the preexisting HTML button's identity, and its in-place ARIA and data attribute updates remain browser assertions.",
  },
  {
    line: 339,
    title: `${dialogHandleOwnership} › keeps the server snapshot stable when the root closes before a delayed trigger hydrates`,
    nativeTitle: `${dialogHandleOwnership} › keeps the detached server snapshot closed while the root closes before the delayed native trigger mounts`,
    remaining:
      "The server snapshot stays closed before attachment, while the default-open native root is live, and after its imperative close. A fresh native Suspense commit mounts the named trigger closed on release and the same host expands and collapses on subsequent handle actions. Selective hydration of the same DOM tree and the already-present HTML button's closed ARIA state and identity throughout the delay remain browser assertions.",
  },
];
dedicatedCases[dialogDetachedRoot]["dialog-delayed-trigger.native.test.tsx"] =
  dialogDelayedTriggers.map(({ line, title, nativeTitle }) => ({ line, title, nativeTitle }));
behaviorResiduals.push(
  ...dialogDelayedTriggers.map(({ title, remaining }) => ({
    file: `src/${dialogDetachedRoot}`,
    title,
    remaining,
  })),
);

dedicatedCases["dialog/root/DialogRoot.test.tsx"] = {
  ...dedicatedCases["dialog/root/DialogRoot.test.tsx"],
  "dialog-interactions.native.test.tsx": [
    {
      line: 1407,
      title: "<Dialog.Root /> › does not close on a right-button outside press",
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "private-reference-dismiss-window.native.test.tsx",
        receipt: "android-focus-scope/private-reference-dismiss.md",
        scene: "dialog-1407",
      },
    },
  ],
};
dedicatedCases["dialog/trigger/DialogTrigger.test.tsx"] = {
  ...dedicatedCases["dialog/trigger/DialogTrigger.test.tsx"],
  "dialog-interactions.native.test.tsx": cases(
    "<Dialog.Trigger /> › prop: disabled",
    "disables the dialog",
    "custom element",
  ),
};
function retainedPopoverEvidence(line) {
  return {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "popover-tab-window.native.test.tsx",
    receipt: "android-focus-scope/popover-editor-tab.md",
    scene: ["contained", "detached", "multiple"].map((layout) => `${line}-${layout}`).join(", "),
  };
}

dedicatedCases["popover/root/PopoverRoot.test.tsx"] = {
  ...dedicatedCases["popover/root/PopoverRoot.test.tsx"],
  "popover-interactions.native.test.tsx": [
    ...cases(
      "<Popover.Root /> › data-instant with a controlled `open` prop",
      "keeps the instant type of a close request the parent accepts",
      "drops the instant type of the open request when the prop closes the popup",
      "drops the instant type of a dismissal when the prop reopens the popup",
    ),
    ...cases(
      "<Popover.Root /> › hover open after a dismissal",
      "renders the open popup without the dismissal instant type",
      "cancels a pending hover open when the `close` action is called",
    ),
    ...cases(
      "<Popover.Root /> › hover intent across opens › with multiple triggers",
      "keeps a click-opened popup open when the pointer leaves its trigger",
      "closes on leave when hovering another trigger takes over a click-opened popup",
      "does not move back to a clicked trigger when its pending hover delay elapses after another trigger takes over",
    ),
    ...cases(
      "<Popover.Root /> › popup tree membership",
      "closes a hover-opened popover on leave while a kept-mounted popover nested in it is closed",
      "keeps a hover-opened popover open when the pointer leaves it for an open popover nested in it",
    ),
    ...cases(
      "<Popover.Root /> › when using $name › nested popup interactions",
      "keeps the parent popover open when press starts in nested popover and ends outside",
      "should not close popover when scrolling nested popup on touch",
    ),
    "<Popover.Root /> › when using $name › prop: modal › with openOnHover › enables modal behavior after a hover-open is clicked",
    "<Popover.Root /> › outside press in a dialog outside its React tree › closes when pressing inside a modal dialog opened before it",
    "<Popover.Root /> › when using $name › nested menu interactions › keeps the popover open when a nested menu opens via pointer using a shared container",
    "<Popover.Root /> › when using $name › nested menu interactions › keeps the popover open when a nested menu opens via Enter using a shared container",
    {
      title:
        "<Popover.Root /> › when using $name › focus management › focuses the trigger after the popover is closed but not unmounted",
      line: 1029,
      platformEvidence: retainedPopoverEvidence(1029),
    },
    ...Object.entries(menuFocusWindow.nested).map(([scene, title]) => ({
      title: `${menuFocusWindow.nestedSuite} › ${title}`,
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "menu-focus-ownership-window.native.test.tsx",
        receipt: "android-focus-scope/menu-focus-ownership.md",
        scene,
      },
    })),
  ],
};
dedicatedCases["popover/popup/PopoverPopup.test.tsx"] = {
  ...dedicatedCases["popover/popup/PopoverPopup.test.tsx"],
  "popover-hidden-focus.native.test.tsx": [
    "<Popover.Popup /> › focuses the popup when the active element becomes display:none",
  ],
  "popover-interactions.native.test.tsx": [
    "<Popover.Popup /> › openOnHover: delay + click › returns focus to the trigger if opened by click before the hover delay completes",
  ],
};
nativeContracts["release-leave.native.test.tsx"] = Object.fromEntries(
  ["popover", "preview card"].flatMap((family) =>
    [
      "stays open for the leave that React Native sends from a release",
      "closes when the pointer leaves after a release",
      "closes for the leave of a pen that cannot hover",
      "stays open for a trigger's release leave",
    ].map((title) => [`native release leave on a hover-opened ${family} › ${title}`, 1]),
  ),
);
nativeContracts["popover-accessibility-outside.native.test.tsx"] = Object.fromEntries(
  ["accessibility action", "accessibility tap"].flatMap((kind) =>
    [
      "dismisses once for a Button outside, after running it",
      "stays open for a Button inside",
      "leaves the trigger to toggle the popover itself",
      "keeps a nonmodal dialog open for its own Button and dismisses it for one outside",
      "closes only a nested popover for a Button in its parent",
    ].map((title) => [`native ${kind} around a popover › ${title}`, 1]),
  ),
);
nativeContracts["popover-mouse-popup-focus.native.test.tsx"] = {
  "asks a mouse-opened nonmodal popup to take focus without becoming a Tab stop": 1,
  "leaves a popup with an explicit initial focus on the ordinary command": 1,
  "gives a parent's hardware Escape to the open popover nested in it, then to the parent": 1,
};
nativeContracts["overlay-pointer-focus-removal.native.test.tsx"] = Object.fromEntries(
  ["dialog", "popover"].map((kind) => [
    `native pointerdown removal › moves focus to the ${kind} popup when the removal commits after the next frame`,
    1,
  ]),
);
nativeContracts["popover-positioning-rounding.native.test.tsx"] = {
  "keeps a popup in place when its reported size differs by one physical pixel": 1,
};
nativeContracts["popover-hidden-focus.native.test.tsx"] = {
  "native Popover hidden focus controls › honors explicit initial focus suppression on an initially open Popover": 1,
  "native Popover hidden focus controls › preserves the popup focus fallback on a later controlled reopen": 1,
  "native Popover hidden focus controls › recovers the popup only when the mounted button becomes hidden": 1,
  "native Popover hidden focus controls › preserves caller-owned editor focus while the other button hides": 1,
  "native Popover hidden focus controls › cancels recovery when the editor accepts focus before the frame": 1,
};
dedicatedCases[popoverGeometryFile] = {
  ...dedicatedCases[popoverGeometryFile],
  "popover-transform-origin.native.test.tsx": popoverOriginTitles,
  "popover-positioning.native.test.tsx": cases(
    "<Popover.Positioner />",
    "does not follow the anchor when its ancestor scrolls",
    "observes a custom anchor for keepMounted auto-updates",
    "remains anchored to the trigger when closing from a tooltip trigger close",
  ),
};
nativeContracts["popover-transform-origin.native.test.tsx"] = {
  "native Popover transform origin controls › retains fractional layout dimensions for a scaled arrow": 1,
  "native Popover transform origin controls › uses inherited RTL when the positioner has no local direction": 1,
  "native Popover transform origin controls › uses local native layout direction ahead of inherited direction": 1,
  "native Popover transform origin controls › follows a clamped arrow center on a horizontal side": 1,
  "native Popover transform origin controls › uses the measured side and functional offset after a side flip": 1,
  "native Popover transform origin controls › updates the anchor center when the overlap leaves placement unchanged": 1,
  "native Popover transform origin controls › keeps a state style callback's explicit origin and transform": 1,
  "native Popover transform origin controls › keeps a render element's style precedence over the part style": 1,
};
dedicatedCases["popover/trigger/PopoverTrigger.test.tsx"]["popover-interactions.native.test.tsx"] =
  [
    {
      title:
        "<Popover.Trigger /> › should toggle closed with Enter or Space when rendering a <div>",
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "popover-tab-window.native.test.tsx",
        receipt: "android-focus-scope/popover-editor-tab.md",
        scene: "488-contained",
      },
    },
  ];
dedicatedCases["popover/trigger/PopoverTrigger.test.tsx"][
  "popover-interactions.native.test.tsx"
].push(...cases("<Popover.Trigger /> › prop: disabled", "disables the popover", "custom element"));

behaviorResiduals.push(
  ...["dialog", "popover"].flatMap((family) => {
    const part = family === "dialog" ? "Dialog" : "Popover";
    const stock = family === "dialog" ? 35 : 48;
    const custom = family === "dialog" ? 59 : 71;
    const scope = family === "dialog" ? "dialog-non-modal" : "popover";
    return [
      { line: stock, host: "stock", name: `disables the ${family}` },
      { line: custom, host: "custom", name: "custom element" },
    ].map(({ line, host, name }) => ({
      file: `src/${family}/trigger/${part}Trigger.test.tsx`,
      line,
      title: `<${part}.Trigger /> › prop: disabled › ${name}`,
      remaining:
        "Android API 35 skips the disabled trigger in both Tab directions and focuses its enabled counterpart. On iPhone, the disabled trigger exposes the disabled accessibility trait and stays closed after a touch. The enabled control opens. UIKit Tab moved between the two editors in both configurations. Disablement-specific UIKit traversal, installed Android delivery and literal HTML disabled attributes remain open.",
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "popup-initial-focus-window.native.test.tsx",
        receipt: "android-focus-scope/disabled-popup-trigger-observations.json",
        iosReceipt: "../device/trigger-disabled-ios/observations.json",
        iosTrial: `${family}-${host === "custom" ? "view" : "stock"}-disabled`,
        scene: `${scope}-trigger-${host}-disabled`,
      },
    }));
  }),
  ...[
    [
      "<Popover.Root /> › when using $name › nested menu interactions › keeps the popover open when a nested menu opens via Enter using a shared container",
      "The same native PortalHost is used by both popups and the registered Enter handler opens each while retaining the parent. Physical key routing across portals remains device-only.",
    ],
    [
      `${menuFocusWindow.nestedSuite} › ${menuFocusWindow.nested["nested-switch"]}`,
      "Both Android Menu triggers expose Expand while closed. After each real mouse click only the active trigger exposes Collapse. Both View identities persist, the new item appears, and the parent remains visible without a change callback. The literal HTML aria-expanded attributes remain browser coverage.",
    ],
  ].map(([title, remaining]) => ({
    file: "src/popover/root/PopoverRoot.test.tsx",
    title,
    remaining,
  })),
  {
    file: "src/popover/popup/PopoverPopup.test.tsx",
    title:
      "<Popover.Popup /> › openOnHover: delay + click › returns focus to the trigger if opened by click before the hover delay completes",
    line: 152,
    remaining:
      "The mounted Android Window returns focus to the pressed trigger after Close. With pointer events enabled, the click wins before the hover delay expires. Stock pointer dispatch supplies no public hover event. Installed mouse delivery remains unverified.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "popover-tab-window.native.test.tsx",
      receipt: "android-focus-scope/popover-editor-tab.md",
      scene: "152-press",
    },
  },
);

const popoverDetachedRootFile = "popover/root/PopoverRoot.detached-triggers.test.tsx";
const detachedFocusTitles = cases(
  "<Popover.Root /> › multiple triggers within Root",
  "returns focus to the active trigger when opening programmatically from body focus",
  "returns focus to the previous element when the trigger unmounts while open",
);
const nestedPopoverFocusTitles = [
  "<Popover.Root /> › when using $name › nested popup interactions › returns focus through nested programmatic popovers in close order",
  "<Popover.Root /> › after a close from a trigger › returns focus to that trigger when a later open started from the body",
];
function programmaticPopoverFocus(line, title, scene = `programmatic-${line}`) {
  return {
    line,
    title,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "detached-active-window.native.test.tsx",
      receipt: "android-focus-scope/detached-active-trigger.md",
      scene,
    },
  };
}
dedicatedCases[popoverDetachedRootFile] = {
  ...dedicatedCases[popoverDetachedRootFile],
  "popover-focus-ownership.native.test.tsx": [
    programmaticPopoverFocus(510, detachedFocusTitles[0]),
    detachedFocusTitles[1],
  ],
  "popover-positioning.native.test.tsx": cases(
    "<Popover.Root /> › multiple detached triggers",
    "keeps positioning correct when conditional triggers unmount and the tree remounts",
  ),
  "popover-retained-exit.native.test.tsx": cases(
    "<Popover.Root /> › multiple detached triggers",
    "does not apply the trigger-change instant to a hover close after switching triggers",
    "does not apply the trigger-change instant to a non-hover close after switching triggers",
    "does not apply the trigger-change instant after switching back to the original trigger",
  ),
};
dedicatedCases["popover/root/PopoverRoot.test.tsx"]["popover-focus-ownership.native.test.tsx"] = [
  programmaticPopoverFocus(2624, nestedPopoverFocusTitles[0], "nested-opener-mouse"),
  programmaticPopoverFocus(3418, nestedPopoverFocusTitles[1]),
];
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-interactions.native.test.tsx"].push(
  "<Dialog.Root /> › when using $name › nested popups › should not close the parent menu when Escape is pressed in a nested dialog",
);
behaviorResiduals.push({
  file: `src/${popoverDetachedRootFile}`,
  title: detachedFocusTitles[1],
  line: 580,
  remaining:
    "A stock Android Pressable stays unfocused after the ordinary mouse click that focuses the browser button. When Tab first focuses the previous View, closing after trigger removal restores that same View in both pointer configurations.",
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "detached-active-window.native.test.tsx",
    receipt: "android-focus-scope/detached-active-trigger.md",
    scene: "removed-trigger-focused",
  },
});

const nativeDialogExitTitle =
  "<Dialog.Root /> › when using $name › waits for the exit transition to finish before unmounting";
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-exit-backdrop.native.test.tsx"] = [
  "<Dialog.Root /> › when using $name › prop: onOpenChange › clicks on user backdrop › does not change open state on non-main button clicks",
];
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-controlled-exit.native.test.tsx"] = [
  nativeDialogExitTitle,
];
nativeContracts["dialog-controlled-exit.native.test.tsx"] = {
  "<Dialog.Root /> › when using $name › hides a controlled close with an unadvertised Animated exit": 3,
  "<Dialog.Root /> › when using $name › keeps the same controlled dialog through a canceled exit and the next close": 3,
  "<Dialog.Root /> › reports explicit release of the registered controlled Dialog inline": 1,
};
nativeContracts["dialog-exit-backdrop.native.test.tsx"] = {
  "<Dialog.Root /> › when using $name › retains an action-owned exit until explicit release": 3,
};
dedicatedCases["popover/root/PopoverRoot.test.tsx"]["popover-interactions.native.test.tsx"].push(
  "<Popover.Root /> › when using $name › hover close transitions › reopens immediately when re-hovering the trigger during a hover close transition",
);
behaviorResiduals.push({
  file: "src/dialog/root/DialogRoot.test.tsx",
  line: 803,
  title: nativeDialogExitTitle,
  remaining:
    "An independent open=false prop update retains the same visible Fabric popup in all three trigger arrangements while its custom host advertises the real 200 ms React Native Animated exit. The retained host becomes hidden after one completion, with no onOpenChange request. A stock Animated host without registration hides immediately. Literal browser CSS discovery, role-query and transitionend behavior, and installed presentation remain unverified by this fixture.",
});

const crossFamilyTooltipHover =
  "<Popover.Root /> › nested popups from other families › currently closes a hover-opened popover when the pointer leaves it for a tooltip popup opened inside it";
dedicatedCases["popover/root/PopoverRoot.test.tsx"]["popover-cross-family-hover.native.test.tsx"] =
  [
    crossFamilyTooltipHover,
    "<Popover.Root /> › nested popups from other families › currently closes a hover-opened popover when the pointer leaves it for a select popup opened inside it",
  ];
behaviorResiduals.push({
  file: "src/popover/root/PopoverRoot.test.tsx",
  title: crossFamilyTooltipHover,
  remaining:
    "The mounted native hosts exercise the pointer handoff and the exact hover-close callback. The fixture supplies Fabric host ancestry from the rendered tree. Verify numeric relatedTarget delivery with a mouse or trackpad on device.",
});

const toastFocusCoverage = {
  "toast/root/ToastRoot.test.tsx": {
    "<Toast.Root /> › swipe behavior › prevents native touchmove only during an active touch swipe":
      "The renderer verifies responder slop, dominant-axis filtering, active ownership, and reset. An iOS ScrollView replay moved horizontally with the toast retained, then dismissed it on an upward swipe. The DOM touchmove.defaultPrevented assertion and Android scroll routing remain distinct.",
    "<Toast.Root /> › swipe behavior › does not start swiping from elements with the data-base-ui-swipe-ignore attribute":
      "On iPhone Fabric the declared ancestor, forwarding override and opaque adapted host each suppressed a swipe on a measured leaf while preserving touch delivery. The same-position unmarked control moved and closed. An opaque stock View with an internal marker requires a declared ancestor or a forwarded handler. The browser attribute query and physical mouse or pen delivery remain outside this replay.",
    "<Toast.Root /> › swipe behavior › does not start swiping from elements with the legacy data-swipe-ignore attribute":
      "The legacy marker follows the same native touch path. The renderer repeats the gesture and unmarked control. The DOM closest lookup across opaque descendants remains browser-specific.",
  },
  "toast/viewport/ToastViewport.test.tsx": {
    "<Toast.Viewport /> › timers › keeps timers paused on F6 after the outer focus guard returned focus to the page":
      "A second delivered focus visit pauses the same timer after an earlier blur, then expires at its remaining deadline. The browser focus guard and F6 dispatch are outside this fixture.",
  },
};

for (const [path, mappings] of Object.entries(toastFocusCoverage)) {
  dedicatedCases[path] = {
    ...dedicatedCases[path],
    "toast-focus-ownership.native.test.tsx": Object.keys(mappings),
  };
  behaviorResiduals.push(
    ...Object.entries(mappings).map(([title, remaining]) => ({
      file: `src/${path}`,
      title,
      remaining,
    })),
  );
}

const scopedToastViewportFile = "toast/viewport/ToastViewport.test.tsx";
const scopedToastViewport = "<Toast.Viewport /> › ";
function toastTimerTransfer(line, title) {
  return {
    line,
    title: scopedToastViewport + "timers › " + title,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "toast-window-timer.native.test.tsx",
      receipt: "android-focus-scope/toast-window-timer.md#focus-transfer-and-timer-expiry",
      scene: String(line),
    },
  };
}
const toastViewportRedirectTimer = "runs timers when onFocus redirects focus outside the viewport";
const toastMouseFocusRows = [
  [162, "gets focused when F6 is pressed"],
  [180, "focuses first toast upon tab after viewport is focused"],
  [199, "returns focus to previous element when pressing shift+Tab on first toast"],
  [219, "returns focus to previous element when pressing shift+Tab on last toast"],
  [246, "returns focus to previous element when F6 is pressed from inside the viewport"],
];
dedicatedCases[scopedToastViewportFile]["toast-focus-ownership.native.test.tsx"].push(
  scopedToastViewport + "timers › " + toastViewportRedirectTimer,
  toastTimerTransfer(1053, "keeps the viewport focused when Tab is pressed without shift"),
  {
    line: 1889,
    title:
      scopedToastViewport +
      "real browser input › keeps timers paused when a hovered toast is clicked while nothing had focus",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "toast-window-timer.native.test.tsx",
      receipt: "android-focus-scope/toast-window-timer.md",
      scene: "1889",
    },
  },
);
for (const [line, title, remaining] of [
  [
    905,
    toastViewportRedirectTimer,
    "The viewport focus callback redirects through the public Button ref in both Android View focus configurations. The same Button regains Window focus and the Toast closes at 5000 ms in the controlled clock. The installed Android emulator also returns focus to the original Button and closes the Toast once. The literal browser data-expanded attribute remains open.",
  ],
  [
    934,
    "runs new toast timers after onFocus closes the last toast",
    "Native F6 enters the viewport, the caller closes the last Toast and focus returns to the same mounted Button. The next Toast mounts collapsed. Mouse hover and leave pause and resume its timer with pointer dispatch enabled or disabled on the current Android bridge. DOM hover and installed delivery remain separate.",
  ],
]) {
  behaviorResiduals.push({
    file: `src/${scopedToastViewportFile}`,
    line,
    title: scopedToastViewport + "timers › " + title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "toast-window-timer.native.test.tsx",
      receipt:
        line === 905
          ? "android-focus-scope/toast-window-timer.md#public-button-focus"
          : "android-focus-scope/toast-window-timer.md#f6-entry-redirect-and-close",
      scene: String(line),
    },
  });
}
const noOriginToastTitle =
  scopedToastViewport + "returns focus to the body on F6 when nothing had focus before entering";
const disabledToastOriginTimer =
  "timers › resumes timers after tabbing past the last toast when the F6 origin was disabled";
const scopedToastCases = {
  "leaves F6 to the browser when the viewport was entered without F6":
    "A manually focused mounted Android toast receives both F6 phases and keeps focus. The public renderer preserves the expanded viewport without sending a shortcut command. Device keyboard delivery and the DOM dispatch result remain open.",
  "leaves F6 to the browser when the viewport was entered without F6 after an earlier F6 visit":
    "A mounted Android F6 visit and Shift+Tab return clear the previous origin. Both phases of a later F6 reach the manually focused toast. Physical input and browser default focus are outside the replay.",
  "leaves F6 to the browser when the element focused before F6 was removed":
    "Removing the mounted Android origin leaves both F6 phases with the focused viewport. The public renderer removes the editor and keeps the toast expanded. Browser body membership and physical delivery remain open.",
  "leaves shift+Tab to the browser on a viewport focused without F6 after an earlier F6 visit":
    "After an F6 visit ends, the manually focused Android viewport receives the Shift+Tab chord without a Toast command. Ordinary platform traversal after delegation and DOM dispatch remain open.",
  "real browser input › leaves F6 to the browser when its origin becomes $name":
    "The mounted Android view owns both F6 phases when the original target is hidden, disabled, or beneath an ancestor that blocks descendant focus. The public renderer checks the unavailable editor and retained expansion. HTML inert and real hardware dispatch remain open.",
  "ignores F6 while the viewport is empty":
    "The empty Android providers leave the stock TextInput focused after F6. The renderer verifies inactive bindings and no command for an unscoped key. A browser key event's dispatchEvent return value has no native equivalent.",
  [disabledToastOriginTimer]:
    "Real Android Tab from the last Action skips the same mounted disabled origin and focuses the original Other button without a Toast focus command. The viewport collapses and consumes exactly the remaining timeout. The separate trailing HTML focus guard and literal data-expanded attribute remain browser coverage.",
  "focus management › returns focus when no toast can receive focus":
    "Android F6 focuses the viewport with a limit-zero stack and Tab restores the TextInput. The renderer verifies that there is no eligible first tag. The original browser focus guard has no Android host.",
};

dedicatedCases[scopedToastViewportFile] = {
  ...dedicatedCases[scopedToastViewportFile],
  "toast-scoped-keyboard.native.test.tsx": [
    ...Object.keys(scopedToastCases).map((title) => scopedToastViewport + title),
    ...[
      [268, "keeps focus where the viewport moves it on F6 and returns it to the F6 origin"],
      [314, "returns focus to the F6 origin when focusing the viewport closes the last toast"],
      [350, "does not restore focus on an F6 press prevented by the consumer"],
      [550, "returns focus to the page on $name after F6 with two providers"],
    ].map(([line, title]) => ({
      line,
      title: scopedToastViewport + title,
      ...(line === 550 && {
        parameterTitles: () =>
          ["F6", "shift+Tab"].map((key) => scopedToastViewport + title.replace("$name", key)),
      }),
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "toast-focus-window.native.test.tsx",
        receipt:
          "android-focus-scope/toast-focus-window.md#viewport-callbacks-and-two-provider-return",
        ...(line === 550
          ? { scenes: ["viewport-550-f6", "viewport-550-tab"] }
          : { scene: `viewport-${line}` }),
      },
    })),
    toastTimerTransfer(
      1023,
      "restores focus and resumes timers on shift+Tab out of the focused viewport",
    ),
    ...toastMouseFocusRows.map(([line, title]) => ({
      line,
      title: scopedToastViewport + title,
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "toast-focus-window.native.test.tsx",
        receipt: "android-focus-scope/toast-viewport-mouse-focus.md",
        scene: `viewport-${line}`,
      },
    })),
    { title: noOriginToastTitle, parameterTitles: () => [noOriginToastTitle] },
  ],
};
behaviorResiduals.push(
  ...Object.entries(scopedToastCases).map(([title, remaining]) => ({
    file: `src/${scopedToastViewportFile}`,
    title: scopedToastViewport + title,
    remaining,
    ...(title === disabledToastOriginTimer && {
      line: 1355,
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "toast-window-timer.native.test.tsx",
        receipt: "android-focus-scope/toast-window-timer.md#tab-past-a-disabled-f6-origin",
        scenes: ["1355", "1355-remainder"],
      },
    }),
  })),
);
for (const { line, title, renderer, remaining } of [
  {
    line: 1705,
    title: "returns focus to the trigger when every toast is closed",
    renderer: "toast-scoped-keyboard.native.test.tsx",
    remaining:
      "Closing the entire stack while its toast has Android Window focus restores the same Add button. Android Tab supplies the entry that the pinned browser test simulates by focusing its DOM guard.",
  },
  {
    line: 1780,
    title: "leaves focus alone when it is outside the viewport",
    renderer: "toast-focus-ownership.native.test.tsx",
  },
]) {
  const fullTitle = scopedToastViewport + "focus management › " + title;
  dedicatedCases[scopedToastViewportFile][renderer].push({
    line,
    title: fullTitle,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "toast-focus-window.native.test.tsx",
      receipt: "android-focus-scope/toast-close-all.md",
      scene: `viewport-${line}`,
    },
  });
  if (remaining) {
    behaviorResiduals.push({
      file: `src/${scopedToastViewportFile}`,
      line,
      title: fullTitle,
      remaining,
    });
  }
}

nativeContracts["toast-scoped-keyboard.native.test.tsx"] = {
  "native Toast viewport keyboard scope › keeps eligibility in activation order and publishes the first committed toast host": 1,
  "<Toast.Viewport /> › focus management › keeps the current focus when a sibling survives or focus has already left": 1,
};

for (const { line, title, remaining } of toastWindowTimer.declarations) {
  const scene = String(line);
  if (!toastWindowTimer.runs.baseline.scenes[scene]?.passed) {
    throw new Error(`Missing passing Android Toast window timer observations at line ${line}`);
  }
  behaviorResiduals.push({
    file: toastWindowTimer.upstream.file,
    line,
    title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "toast-window-timer.native.test.tsx",
      receipt: "android-focus-scope/toast-window-timer-observations.json",
      scene,
    },
  });
}

for (const { line, title, scene, remaining } of [
  {
    line: 641,
    title: "keeps expanded on mouseleave when focus-visible is inside",
    scene: "viewport-641",
    remaining:
      "The packed API 35 Activity mouse-clicks Add, enters the viewport with F6, and Tabs onto the toast root. Actual mouse enter and leave preserve the public expanded state and the focused native View. Additional Tabs reach Close and Action. The same leave retains expansion with Action focused, and focusing outside collapses. The browser :focus-visible selector, mouse event synthesis, data-expanded attribute, and installed delivery remain platform-specific.",
  },
  {
    line: 665,
    title: "keeps expanded during an active touch swipe even if mouseleave fires",
    scene: "viewport-666",
    remaining:
      "A stock Android touchscreen move of 20 points activates the swipe. A separate mouse enters and leaves the public viewport during that contact. The viewport stays expanded through leave and collapses when the finger releases without dismissal. The browser's synthetic mouseleave, DOM pointer capture and data-expanded attribute remain browser assertions. Installed device delivery remains unverified.",
  },
]) {
  behaviorResiduals.push({
    file: `src/${scopedToastViewportFile}`,
    line,
    title: scopedToastViewport + title,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "toast-focus-window.native.test.tsx",
      receipt: "android-focus-scope/toast-viewport-expanded.md",
      scene,
    },
  });
}

for (const { receipt, recording } of toastFocusRecordings) {
  for (const {
    file,
    line,
    title,
    scene,
    variants,
    rendererFile,
    remaining,
  } of recording.declarations) {
    const scenes = variants?.map((variant) => variant.scene) ?? [scene];
    if (!scenes.length || scenes.some((id) => !recording.observations[id]?.keyPhases.length)) {
      throw new Error(`Missing Android Toast focus observations for ${file}:${line}`);
    }
    if (
      file === `src/${scopedToastViewportFile}` &&
      toastMouseFocusRows.some(([mouseLine]) => mouseLine === line)
    )
      continue;
    dedicatedCases[file.slice(4)][rendererFile].push(title);
    behaviorResiduals.push({
      file,
      line,
      title,
      remaining,
      platformEvidence: {
        platform: "android-jvm-api-35",
        status: "passed",
        nativeFile: "toast-focus-window.native.test.tsx",
        receipt,
        ...(variants ? { variants } : { scene }),
      },
    });
  }
}

behaviorResiduals.push({
  file: "src/toast/viewport/ToastViewport.test.tsx",
  title: noOriginToastTitle,
  remaining:
    "A focused Android Activity window with no focused View receives F6, Tab and F6. The mounted Android replay observes viewport focus, toast focus and no focused View again. The packed renderer verifies the matching PortalHost, viewport and toast commands. Physical delivery on a build with this bridge and the browser's document.body identity remain open.",
});

const tooltipRemainingCoverage = {
  "tooltip/arrow/TooltipArrow.test.tsx": {
    "<Tooltip.Arrow /> › is marked uncentered when it cannot point at the anchor":
      "Measured native anchor and arrow rectangles force arrow padding to clamp the position. The renderer checks the offset and uncentered state; native measurement and paint remain unverified.",
    "<Tooltip.Arrow /> › is not marked uncentered when it can point at the anchor":
      "Measured native rectangles let the arrow center on the anchor and clear the uncentered state. Native measurement and paint remain unverified.",
  },
  "tooltip/root/TooltipRoot.detached-triggers.test.tsx": {
    "<Tooltip.Root /> › handle-backed root ownership › keeps a default-open root open while a detached trigger migrates after the initial commit":
      "The retained iPhone also verifies the root-first same-commit case. Fabric migrated onto the original trigger before the first sampled microtask and kept the trigger, popup and handle open through 240 ms with zero close requests. The rollback closed the missing-trigger control. The original ReactDOM scheduling and console checks remain unobserved.",
    "<Tooltip.Root /> › multiple detached triggers › should close when focusing a disabled trigger while another trigger is open":
      "Stock Android API 35 focus moves from the first detached trigger to the logically disabled second trigger. Its accessibility node stays disabled and the first popup closes once without opening the second. Installed Fabric and physical focus traversal remain unverified.",
  },
  "tooltip/root/TooltipRoot.test.tsx": {
    "<Tooltip.Root /> › when using $name › animations › unmounts an exiting tooltip when another tooltip opens":
      "Across the three trigger arrangements the native popup unmounts, the adjacent popup opens, and the first reports only its original open and hover close. Native has no browser CSS transition to interrupt.",
    "<Tooltip.Root /> › cursor anchor after a close › keeps following the cursor while a kept-mounted tooltip is closed":
      "A stock Android mouse move over a sibling in the owning PortalHost updates the same hidden positioner on reopen. Android delivers the move outside the trigger at the pinned X coordinate. DOM document-wide routing and installed device delivery remain outside this replay.",
    "<Tooltip.Root /> › keeps the tooltip open when moving across spaced triggers without a closeDelay":
      "Native pointer movements within the measured popup gap preserve the same mounted tooltip and update each detached trigger's payload without a close. A body-level browser move and OS pointer routing remain distinct.",
    "<Tooltip.Root /> › hover changes › commits a hover open while the hover event is dispatched":
      "A stock Android hover enter requests open during the same Fabric event dispatch. The public popup commits after the batch and becomes visible after mounted geometry returns, without advancing the hover clock. Browser flushSync and same-stack DOM presence remain browser-specific.",
    "<Tooltip.Root /> › hover changes › reopens immediately when re-hovering the trigger during its close transition":
      "The public close-retention callback holds the native exit, and the same trigger reopens it before its original delay without remounting. The renderer observes subscription state and native host identity in place of CSS keyframe execution.",
  },
  "tooltip/trigger/TooltipTrigger.test.tsx": {
    [tooltipWindowReturn.title]: tooltipWindowReturn.remaining,
  },
  "tooltip/viewport/TooltipViewport.test.tsx": {
    "<Tooltip.Viewport /> › anchors the positioner from the far edge while it transitions":
      "The measured native popup keeps its facing edge fixed as the width changes at left placement. This verifies recomputed native coordinates after each layout, without browser right-style writes or animation interpolation.",
  },
};

for (const [path, mappings] of Object.entries(tooltipRemainingCoverage)) {
  const cursorTitle =
    "<Tooltip.Root /> › cursor anchor after a close › keeps following the cursor while a kept-mounted tooltip is closed";
  const immediateHoverTitle =
    "<Tooltip.Root /> › hover changes › commits a hover open while the hover event is dispatched";
  const titles = Object.keys(mappings);
  dedicatedCases[path] = {
    ...dedicatedCases[path],
    ...(path === "tooltip/trigger/TooltipTrigger.test.tsx"
      ? { "hover-overlay-window-focus.native.test.tsx": titles }
      : { "tooltip-remaining.native.test.tsx": titles.filter((title) => title !== cursorTitle) }),
    ...(titles.includes(cursorTitle) && {
      "tooltip-cursor.native.test.tsx": [
        ...(dedicatedCases[path]?.["tooltip-cursor.native.test.tsx"] ?? []),
        cursorTitle,
      ],
    }),
  };
  behaviorResiduals.push(
    ...Object.entries(mappings).map(([title, remaining]) => ({
      file: `src/${path}`,
      title,
      remaining,
      ...(title.endsWith(
        "should close when focusing a disabled trigger while another trigger is open",
      ) && tooltipDisabledTargetEvidence(574, "574-logically-disabled-focus")),
      ...(title === tooltipWindowReturn.title && {
        line: tooltipWindowReturn.line,
        platformEvidence: tooltipWindowReturn.platformEvidence,
      }),
      ...((title === cursorTitle || title === immediateHoverTitle) && {
        line: title === cursorTitle ? 1481 : 1713,
        platformEvidence: {
          platform: "android-jvm-api-35",
          status: "passed",
          nativeFile: "tooltip-retained-hover-window.native.test.tsx",
          receipt: "android-focus-scope/tooltip-retained-hover-observations.json",
          scene: title === cursorTitle ? "retained" : "immediate",
        },
      }),
    })),
  );
}

const tooltipDetachedRoot = "tooltip/root/TooltipRoot.detached-triggers.test.tsx";
const tooltipDelayedTriggers = [
  {
    line: 37,
    title: "<Tooltip.Root /> › keeps a default-open root open until its detached trigger hydrates",
    nativeTitle:
      "<Tooltip.Root /> › keeps a default-open root open until its detached trigger mounts after Suspense",
    remaining:
      "A real server render captures the detached trigger's closed snapshot in the same tree as its default-open root. A fresh native commit keeps the same handle open during Suspense and opens the mounted stock trigger on reveal. Browser stream and Suspense boundary handling, same-tree selective hydration and reuse of the preexisting DOM host remain open.",
  },
  {
    line: 97,
    title:
      "<Tooltip.Root /> › keeps an open root open when ownership moves to a trigger that has not hydrated",
    nativeTitle:
      "<Tooltip.Root /> › keeps a controlled root open while ownership moves to a trigger awaiting a second native root",
    remaining:
      "The controlled native owner removes A, stays open without a request and assigns the open state to stock B in a second independent native root. Server snapshots remain closed, including during the live handoff. Inserting and hydrating B's preexisting browser markup in its separate DOM container and reusing that host remain open.",
  },
];
dedicatedCases[tooltipDetachedRoot]["tooltip-delayed-triggers.native.test.tsx"] =
  tooltipDelayedTriggers.map(({ line, title, nativeTitle }) => ({ line, title, nativeTitle }));
behaviorResiduals.push(
  ...tooltipDelayedTriggers.map(({ title, remaining }) => ({
    file: `src/${tooltipDetachedRoot}`,
    title,
    remaining,
  })),
);

const tooltipOpacityFile = "tooltip/root/TooltipRoot.test.tsx";
const tooltipOpacityTitle =
  "<Tooltip.Root /> › when using $name › animations › inline opacity: 0 is removed before user CSS transitions run";
dedicatedCases[tooltipOpacityFile]["shared-popup-hover-delay.native.test.tsx"] = [
  ...(dedicatedCases[tooltipOpacityFile]["shared-popup-hover-delay.native.test.tsx"] ?? []),
  {
    line: 694,
    title: tooltipOpacityTitle,
    nativeTitle: tooltipOpacityTitle.replace("$name", "%s"),
    parameterTitles: () =>
      ["contained triggers", "detached triggers", "multiple detached triggers"].map((name) =>
        tooltipOpacityTitle.replace("$name", name),
      ),
  },
];
behaviorResiduals.push({
  file: `src/${tooltipOpacityFile}`,
  line: 694,
  title: tooltipOpacityTitle,
  remaining:
    "A mounted Android window sees effective opacity zero while anchor measurement is pending and one at the first positioned commit and subsequent frames. The same stock Popup stays mounted. Browser computed CSS opacity and enumeration of CSS transitions remain browser-specific.",
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "shared-popup-hover-delay.native.test.tsx",
    receipt: "android-drawer-text-selection/tooltip-opacity-observations.json",
  },
});

nativeContracts["hover-overlay-window-focus.native.test.tsx"] = {
  "native hover overlay window focus › %s preserves dismissal when iOS app state changes before the host blur": 2,
  "native hover overlay window focus › %s accepts fresh focus after returning without a restored host event": 2,
  "native hover overlay window focus › %s accepts focus from another host and cleans up Android lifecycle listeners": 2,
};

nativeContracts["toast-hardware.native.test.tsx"] = {
  "native Toast keyboard scope › routes Escape from the registered host and requests focus on the next toast": 1,
  "native Toast keyboard scope › honors %s on the delivered host Escape event": 2,
};

nativeContracts["toast-public-contracts.native.test.tsx"] = {
  "<Toast.Root /> › restores a height measured during a retained exit without another layout event": 1,
  "native Toast announcement requests › queues a normal toast and requests an immediate announcement when its priority changes": 1,
};

nativeContracts["overlay-menu-hover-regression.native.test.tsx"] = {
  "native controlled Menu hover coordination › respects the request when delayed hover leaves with cancellation=%s": 2,
};

nativeContracts["menu-accepted-focus.native.test.tsx"] = {
  "keeps a standalone Menu open across a portaled submenu handoff and closes both on outside focus": 1,
  "requests a filtered Menu close once when outside focus is accepted and the close is vetoed": 1,
  "returns focus to the trigger when an explicitly delivered Shift+Tab closes the Menu": 1,
  "preserves explicit editor focus requested during a delivered Shift+Tab close": 1,
  "keeps the menu open when its item hands focus to its own popup after reverse traversal": 1,
  "keeps the explicit outside editor focused when the Menu close is $name": 2,
};

const dialogDefaultPopoverFocus =
  "<Dialog.Popup /> › does not return focus to the trigger of a popover that opened by default";
const dialogNestedConfirmationFocus =
  "<Dialog.Root /> › returns focus into the dialog when a close confirmation opened by an outside press closes";
const dialogUnrelatedNonmodalFocus =
  "<Dialog.Root /> › does not leak a non-modal popup field into an unrelated dialog return focus";
dedicatedCases["dialog/popup/DialogPopup.test.tsx"]["dialog-focus-return.native.test.tsx"] = [
  dialogDefaultPopoverFocus,
];
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-focus-return.native.test.tsx"] = [
  dialogNestedConfirmationFocus,
  dialogUnrelatedNonmodalFocus,
];
behaviorResiduals.push(
  {
    file: "src/dialog/popup/DialogPopup.test.tsx",
    title: dialogDefaultPopoverFocus,
    remaining:
      "In the packed Android API 35 Window, a stock Popover Close click and real native blur precede programmatic Dialog open. Its default manager focuses Close and stock Escape dismisses it. The package issues no input or accessibility focus request to the default-open Tip trigger. Android selects Tip when it is the sole remaining eligible View and an unrelated View when one precedes it. The browser body-focus outcome and installed delivery remain separate.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "dialog-programmatic-focus-window.native.test.tsx",
      receipt: "android-focus-scope/dialog-programmatic-focus.md",
      scene: "399 and 399-neutral, package focus ownership",
    },
  },
  {
    file: "src/dialog/root/DialogRoot.test.tsx",
    title: dialogNestedConfirmationFocus,
    remaining:
      "The packed Android API 35 window types into the parent draft and sends the backdrop press. The veto keeps the parent mounted, the triggerless AlertDialog focuses Go back by default, and Enter returns focus to the same draft. An additional native blur trial proves the parent return when no View was focused at opening. Installed Fabric delivery, UIKit focus and the browser body-blur sequence remain separate.",
  },
  {
    file: "src/dialog/root/DialogRoot.test.tsx",
    title: dialogUnrelatedNonmodalFocus,
    remaining:
      "The packed Android API 35 window focuses Go back by default and Enter dismisses the unrelated alert. A stock click on the nonfocusable surface keeps editor focus until the alert takes over. After a separately established native blur, default dismissal issues no request for the unrelated editor. Android assigns the only available editor on unmount, or a neutral button when present. Explicit finalFocus overrides that choice. Installed delivery, iOS and the original body-focus sequence remain open.",
  },
);

const popoverImpatientHover =
  "<Popover.Root /> › when using $name › prop: modal › with openOnHover › reopens on hover after an impatient click is followed by a close button press";
const popoverPressInLaterDialog =
  "<Popover.Root /> › outside press in a dialog outside its React tree › stays open when $name inside a modal dialog opened after it";
dedicatedCases["popover/root/PopoverRoot.test.tsx"]["popover-interactions.native.test.tsx"].push(
  popoverImpatientHover,
  popoverPressInLaterDialog,
);
behaviorResiduals.push(
  {
    file: "src/popover/root/PopoverRoot.test.tsx",
    title: popoverImpatientHover,
    remaining:
      "The native fixture preserves the 100 ms hover delay and click at 499 ms in all trigger arrangements. It supplies Fabric pointer enter for the second hover. Probe real mouse reentry after Close to determine whether Fabric delivers it when the browser would deliver only mouse events.",
  },
  {
    file: "src/popover/root/PopoverRoot.test.tsx",
    title: popoverPressInLaterDialog,
    remaining:
      "The renderer delivers native touch and press events and the public Input submitEditing event through Form. The fixture passes an explicit initialFocus ref. Verify default first-control focus, hardware Enter delivery, and physical press routing across the two portals.",
  },
);

const popoverCloseFocusTitle =
  "<Popover.Close /> › enables modal focus management when `modal=%s` and close is rendered";
const popoverWithoutCloseFocusTitle =
  "<Popover.Close /> › does not enable modal focus management when close is not rendered";
dedicatedCases["popover/close/PopoverClose.test.tsx"] ??= {};
dedicatedCases["popover/close/PopoverClose.test.tsx"]["popover-close-focus.native.test.tsx"] = [
  popoverCloseFocusTitle,
  popoverWithoutCloseFocusTitle,
];
for (const title of [popoverCloseFocusTitle, popoverWithoutCloseFocusTitle]) {
  behaviorResiduals.push({
    file: "src/popover/close/PopoverClose.test.tsx",
    title,
    remaining:
      "The renderer checks the mounted PortalHost accessibility underlay and the popup's modal accessibility prop. Verify VoiceOver and TalkBack exclusion and hardware focus with and without the Close part on device. The standalone native Modal has its own system focus boundary.",
  });
}

const dialogPopupItemFocus =
  "<Dialog.Popup /> › return focus when opened from a popup item › returns focus to the $name trigger";
const dialogDetachedItemFocus =
  "<Dialog.Root /> › returns focus to the menu trigger when a detached dialog trigger unmounts";
dedicatedCases["dialog/popup/DialogPopup.test.tsx"]["dialog-item-focus-return.native.test.tsx"] = [
  dialogPopupItemFocus,
];
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-item-focus-return.native.test.tsx"] = [
  {
    title: dialogDetachedItemFocus,
    line: 2066,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "dialog-programmatic-focus-window.native.test.tsx",
      receipt: "android-focus-scope/dialog-programmatic-focus.md",
      scene: "2066",
    },
  },
];
nativeContracts["dialog-item-focus-return.native.test.tsx"] = {
  "<Dialog.Popup /> › return focus when opened from a popup item › preserves %s trigger cancellation independently of focus": 2,
};
behaviorResiduals.push({
  file: "src/dialog/popup/DialogPopup.test.tsx",
  title: dialogPopupItemFocus,
  remaining:
    "All four source and retention variants replay stock mouse activation, default Dialog Close focus and Escape through the packed Android API 35 Window. The unfocused Menu variant observes no trigger focus during either press phase. Native Menu and Select controls with an unrelated default stop distinguish the scoped return request from automatic Window focus. Browser mouse-down default prevention and installed delivery remain separate.",
  platformEvidence: {
    platform: "android-jvm-api-35",
    status: "passed",
    nativeFile: "dialog-programmatic-focus-window.native.test.tsx",
    receipt: "android-focus-scope/dialog-programmatic-focus.md",
    scene: "four 367 variants and two competing Window focus controls",
  },
});

const dialogTouchDragTitle =
  "<Dialog.Root /> › touch outside press › closes as soon as a single touch moves past the drag dismissal threshold";
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-touch-dismissal.native.test.tsx"].push(
  dialogTouchDragTitle,
);
nativeContracts["dialog-touch-dismissal.native.test.tsx"] = {
  "<Dialog.Root /> › touch outside press › keeps a nonmodal dialog open when an inside-origin contact ends outside": 1,
  "<Dialog.Root /> › touch outside press › drops a touch from the earlier opening before processing a new contact (%s points)": 2,
};
const dialogInsideOriginTitle =
  "<Dialog.Root /> › when using $name › outside press event with backdrops › suppresses only the click of a press that starts inside and ends on the document";
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-exit-backdrop.native.test.tsx"].push(
  dialogInsideOriginTitle,
);
const dialogOpeningContact =
  "<Dialog.Root /> › ignores a native click whose pointerdown opened the dialog";
const dialogPresslessOutside =
  "<Dialog.Root /> › when using $name › outside press event with backdrops › closes when the outside press targets the document";
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-exit-backdrop.native.test.tsx"].push(
  dialogOpeningContact,
  dialogPresslessOutside,
);
behaviorResiduals.push({
  file: "src/dialog/root/DialogRoot.test.tsx",
  title: dialogPresslessOutside,
  remaining:
    "All three arrangements dispatch a pressless activation to the native modal backdrop and check one outside-press close with the original event identity. A Document event target is browser-specific.",
});
behaviorResiduals.push({
  file: "src/dialog/root/DialogRoot.test.tsx",
  title: dialogOpeningContact,
  remaining:
    "The hosted contact begins before opening, the original pointer-down opens the controlled Dialog, and release over its backdrop leaves it open. A fresh backdrop press dismisses once. Blink's trusted Document click and target retargeting require a browser surface.",
});
behaviorResiduals.push({
  file: "src/dialog/root/DialogRoot.test.tsx",
  title: dialogInsideOriginTitle,
  remaining:
    "All three trigger arrangements deliver the inside start and outside release through the native popup and internal backdrop, followed by a new backdrop press. Native has no document-target click. An installed Android API 36 app kept the Dialog open through a mouse drag from the popup to the backdrop in all three arrangements, then closed on the next click, and a package that dismisses on any release failed that check (../device/dialog-toast/dialog-toast.json). The same drag by touch on an installed iPhone remains unshown.",
});

const toolbarPopupKeys = "<Popover.Popup /> › inside a toolbar";
const toolbarPopupKeyChecks = {
  "does not relay composite keys from the popup to the toolbar": {
    line: 210,
    remaining:
      "The packed Android API 35 Window replay uses stock Tab, ArrowRight, and Enter through a public Toolbar and PortalHost in all three key configurations. Inside receives default focus and retains the same Window host through ArrowRight, while Last never takes focus. React DOM portal propagation and installed keyboard transport remain outside this replay. An installed Android app behaves the same, but also did so with the port's toolbar shields removed, so that run closes nothing.",
  },
  "keeps composite keys working inside the popup content": {
    line: 242,
    remaining:
      "A verified primary mouse contact opens the packed Popover in all three Android API 35 configurations. The focused ReactEditText keeps the same host and text, advances its caret from zero to one on ArrowRight, and leaves Last unfocused. The browser selection API, React DOM portal propagation, and installed keyboard transport remain outside this replay. An installed Android app behaves the same, but also did so with the port's toolbar shields removed, so that run closes nothing.",
  },
};
dedicatedCases["popover/popup/PopoverPopup.test.tsx"]["popover-toolbar.native.test.tsx"] = cases(
  toolbarPopupKeys,
  ...Object.keys(toolbarPopupKeyChecks),
);
for (const [title, { line, remaining }] of Object.entries(toolbarPopupKeyChecks)) {
  behaviorResiduals.push({
    file: "src/popover/popup/PopoverPopup.test.tsx",
    line,
    title: `${toolbarPopupKeys} › ${title}`,
    remaining,
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "popover-toolbar-window.native.test.tsx",
      receipt: "android-focus-scope/popover-toolbar-arrows.md",
      scene: String(line),
    },
  });
}

const dialogEnterSuite = "<Dialog.Root /> › when using $name › prop: onOpenChangeComplete";
const dialogEnterChecks = {
  "waits for a restarted enter animation to finish":
    "All three Dialog arrangements start and replace real 50 ms RN Animated runs and compare exact completion and cancellation callbacks. Native enters through Popup onEnter and the swap control is inside the modal. Automatic style-animation discovery is browser-specific.",
  "does not get called on open when dismissed during the enter animation":
    "All three Dialog arrangements press the native backdrop during a real 200 ms entry and verify the interrupted entry and completed exit. Native registers entry through Popup onEnter and retains exit with preventUnmountOnClose and the public unmount action.",
};
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["overlay-entry-animations.native.test.tsx"] =
  cases(dialogEnterSuite, ...Object.keys(dialogEnterChecks));
for (const [title, remaining] of Object.entries(dialogEnterChecks)) {
  behaviorResiduals.push({
    file: "src/dialog/root/DialogRoot.test.tsx",
    title: `${dialogEnterSuite} › ${title}`,
    remaining,
  });
}
const retainedPopoverOpening =
  "Popover popup transition state › starts each opening once when the popup is kept mounted";
dedicatedCases["popover/popup/PopoverPopupTransitionState.test.tsx"] = {
  "overlay-entry-animations.native.test.tsx": [retainedPopoverOpening],
};
behaviorResiduals.push({
  file: "src/popover/popup/PopoverPopupTransitionState.test.tsx",
  title: retainedPopoverOpening,
  remaining:
    "Native runs two actual 10 second Animated entries and a retained exit, checks every original open state and completion, and verifies the same mounted popup. Entry uses Popup onEnter and exit uses the public retention and unmount actions. Style-animation discovery remains specific to web.",
});

nativeContracts["overlay-item-focus-ownership.native.test.tsx"] = {
  "native focus after a popup item opens a Dialog › preserves $source focus ownership when item close cancellation is $canceled": 4,
  "native focus after a popup item opens a Dialog › settles initial AlertDialog focus after $name": 3,
};
nativeContracts["overlay-android-reachability.native.test.tsx"] = Object.fromEntries(
  cases(
    "Android overlay focus replay setup",
    "exposes the short Dialog viewport and restores the underlay on close",
    "keeps the same Popover host while removing and restoring accessible content",
    "reopens the nested Combobox with the two original options",
  ).map((title) => [title, 1]),
);
nativeContracts["overlay-android-reachability.native.test.tsx"][
  "Android overlay focus replay setup › preserves outside focus when a hosted Popover's focus-out cancellation is %s"
] = 2;
nativeContracts["dialog-default-focus.native.test.tsx"] = {
  "Dialog default native initial focus › settles $method activation on the correct native host": 4,
  "Dialog default native initial focus › preserves an explicit ref and explicit focus suppression": 1,
  "Dialog default native initial focus › leaves initial focus with a nested Dialog that is already open": 1,
};
const propDrivenPopoverClose =
  "<Popover.Root /> › multiple detached triggers › does not apply the trigger-change instant to a prop-driven close after a switch";
dedicatedCases["popover/root/PopoverRoot.detached-triggers.test.tsx"][
  "popover-retained-exit.native.test.tsx"
].push(propDrivenPopoverClose);
behaviorResiduals.push({
  file: "src/popover/root/PopoverRoot.detached-triggers.test.tsx",
  title: propDrivenPopoverClose,
  remaining:
    "The second registered trigger becomes the controlled anchor, every native ending state excludes trigger-change, and a prop-driven re-open on that trigger clears the old instant without any open-change callback. CSS positioner and exit animation durations remain web-specific.",
});
const pointerRemovalMethod =
  "moves focus to the popup when a focused child is removed on pointerdown and outside press still dismisses";
for (const [family, root] of [
  ["dialog", "Dialog"],
  ["popover", "Popover"],
]) {
  const file = `${family}/root/${root}Root.test.tsx`;
  const title = `<${root}.Root /> › when using $name › pointerdown removal › ${pointerRemovalMethod}`;
  dedicatedCases[file]["overlay-pointer-focus-removal.native.test.tsx"] = [title];
  behaviorResiduals.push({
    file: "src/" + file,
    title,
    remaining:
      family === "dialog"
        ? "In all three trigger arrangements, a stock Android API 35 mouse down blurs and removes the focused button. The same Dialog popup View takes window focus before release and a fresh outside press dismisses exactly once. The iPhone touch run recorded a focus request. Installed Android delivery and actual UIKit fallback focus remain unverified."
        : "In all three trigger arrangements, stock Android API 35 blurs and detaches the original button on mouse down. The same Popover popup View receives active input focus before release and an independent outside press dismisses once. On an installed Android app outside touch mode, the original's first assertion, initial focus on that button, did not hold in every launch: Android's own default focus sometimes reached the trigger first. See ../device/popover-focus/popover-focus.json.",
  });
}

const dialogScrubDismiss =
  "<Dialog.Root /> › when using $name › pointerdown removal › dismisses on first outside click after NumberField scrub interaction (pointer lock path)";
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-scrub-dismiss.native.test.tsx"] = [
  dialogScrubDismiss,
];
behaviorResiduals.push({
  file: "src/dialog/root/DialogRoot.test.tsx",
  title: dialogScrubDismiss,
  remaining:
    "The mounted ReactFabric scrubber acquires the responder, commits the original value on release outside, and the first independent outside click dismisses the nonmodal Dialog. DOM pointer lock acquisition, browser mousedown and mouseup dispatch, and OS pointer delivery remain open.",
});
nativeContracts["dialog-scrub-dismiss.native.test.tsx"] = {
  "commits the scrub across host boundaries and ignores its pointer-backed compatibility click": 1,
};

const popoverRootFile = "popover/root/PopoverRoot.test.tsx";
const popoverAttachment = cases(
  "<Popover.Root /> › closing before the popup attaches",
  "waits for the closing animation once the popup attaches",
);
const popoverTriggerRaces = cases(
  "<Popover.Root /> › multiple detached triggers",
  "does not restore the trigger-change instant after a reopen on the same trigger",
  "does not restore the trigger-change instant when a controlled close commits late",
  "does not restore the trigger-change instant after a hover close has started",
);
const popoverHoverSessions = [
  "<Popover.Root /> › hover intent across opens › closes a later hover open on leave after a press inside an earlier one",
  "<Popover.Root /> › when using $name › controlled open › cleans up the safe polygon handler after a hover-opened popup becomes click-sticky",
  "<Popover.Root /> › nested popups from other families › currently closes the popover along with a hover-opened preview card inside it on Escape from the popover",
];
const popoverFocusOut =
  "<Popover.Root /> › when using $name › non-modal focus transitions › closes as soon as focus leaves the popup on pointer down outside";
const popoverNestedMenu =
  "<Popover.Root /> › when using $name › nested menu interactions › keeps the popover content tabbable after closing a nested menu with $name using a shared container";
const popoverRetainedFocus =
  "<Popover.Root /> › when using $name › focus management › restores temporarily disabled focus before focusing a reopened keepMounted popover";
const popoverComboFocus = cases(
  "<Popover.Root /> › when using $name › focus management › with the popup following immediately the only trigger",
  "closes a nested combobox popup when tabbing out of the popover",
  "closes a nested combobox popup when tabbing backward to the trigger",
);
const popoverMenuFocus =
  "<Popover.Root /> › when using $name › non-modal focus transitions › moves focus to the next element when tabbing out of a nested menu inside the popover";
const popoverExitTab =
  "<Popover.Root /> › when using $name › non-modal focus transitions › during the exit animation › moves focus to the element following the trigger when tabbing forward from the trigger";
const popoverModalFocus = cases(
  "<Popover.Root /> › when using $name › prop: modal",
  "should only render focus guards inside the popup when `true`",
  "should keep trigger focus guards when `true` without a close part",
);
const popoverDetachedGuards =
  "<Popover.Root /> › multiple detached triggers › renders focus guards around the active detached trigger and reports it on close";
const popoverTraversalFixture = "popover-keyboard-traversal.native.test.tsx";
const popoverFocusManagement = "<Popover.Root /> › when using $name › focus management";
const popoverAdjacentFocus =
  popoverFocusManagement + " › with the popup following immediately the only trigger";
const popoverSeparatedFocus =
  popoverFocusManagement + " › with focusable elements between the trigger and the popup";
const popoverPrecedingFocus =
  popoverFocusManagement + " › with the popup preceding immediately the only trigger";
const popoverLeaveForward =
  "moves focus to the element following the trigger, excluding the popup, when tabbing forward from the open popup";
const popoverReturnIntoPopup =
  "moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward";
const popoverForwardTraversal = [
  ...cases(popoverAdjacentFocus, popoverLeaveForward),
  ...cases(
    popoverSeparatedFocus,
    "moves focus to the element following the trigger when tabbing forward from the open popup",
  ),
];
const popoverReverseReentry = [
  ...cases(popoverAdjacentFocus, popoverReturnIntoPopup),
  ...cases(popoverSeparatedFocus, popoverReturnIntoPopup),
];
const popoverPrecedingTraversal = cases(
  popoverPrecedingFocus,
  popoverLeaveForward,
  popoverReturnIntoPopup,
);
const popoverReverseExit = cases(
  popoverSeparatedFocus,
  "closes and moves focus before the trigger when tabbing backward from the focused trigger",
  "moves focus to the element preceding the trigger when tabbing backward from the trigger while open",
);
const popoverEmptyFocusGroup =
  "non-modal focus transitions › with no other tabbable element on the page";
const popoverEmptyFocus = cases(
  "<Popover.Root /> › when using $name › " + popoverEmptyFocusGroup,
  "does not loop focus between guards when tabbing out of the popup",
  "does not loop focus between guards when shift-tabbing out of the trigger",
);
const popoverTriggerFile = "popover/trigger/PopoverTrigger.test.tsx";
const popoverHoverTraversal = cases(
  "<Popover.Trigger /> › opened by hover",
  "tabs $direction from the trigger in native order",
  "tabs $result",
);
dedicatedCases[popoverTriggerFile][popoverTraversalFixture] = [
  popoverHoverTraversal[0],
  {
    title: popoverHoverTraversal[1],
    parameterTitles: () =>
      cases(
        "<Popover.Trigger /> › opened by hover",
        "tabs onto the trigger",
        "tabs past an untabbable trigger",
      ),
  },
];
Object.assign(dedicatedCases[popoverRootFile], {
  "popover-empty-tab.native.test.tsx": popoverEmptyFocus.map((title, index) => ({
    title,
    line: index === 0 ? 1800 : 1823,
    parameterTitles: () =>
      ["contained triggers", "detached triggers"].map((name) => title.replace("$name", name)),
  })),
  [popoverTraversalFixture]: [
    ...popoverForwardTraversal,
    ...popoverReverseReentry,
    ...popoverPrecedingTraversal,
    ...popoverReverseExit,
  ],
  "popover-subtree-focus.native.test.tsx": [
    ...popoverComboFocus,
    popoverMenuFocus,
    popoverExitTab,
    ...popoverModalFocus,
  ],
  "popover-attachment-races.native.test.tsx": popoverAttachment,
  "popover-hover-sessions.native.test.tsx": popoverHoverSessions,
  "popover-focus-boundaries.native.test.tsx": [
    popoverFocusOut,
    popoverNestedMenu,
    { title: popoverRetainedFocus, line: 1058, platformEvidence: retainedPopoverEvidence(1058) },
  ],
});
nativeContracts[popoverTraversalFixture] = {
  "<Popover.Root /> › when using $name › accepted trigger focus › keeps the popup open when the outside focus dismissal is canceled": 3,
  "<Popover.Root /> › when using $name › accepted trigger focus › does not close when focus moves entirely within the underlay": 3,
  "native Popover with no other focusable host › $name › leaves Tab unconsumed at $origin without a destination": 4,
};
nativeContracts["popover-empty-tab.native.test.tsx"] = {
  "native Popover empty keyboard boundary › honors a veto for Tab from the %s": 2,
  "native Popover empty keyboard boundary › waits for a controlled close before returning focus": 1,
};
nativeContracts["popover-subtree-focus.native.test.tsx"] = {
  "<Popover.Root /> › when using $name › nested focus vetoes › keeps the popover open when it vetoes an accepted transition out of both popups": 3,
  "<Popover.Root /> › when using $name › nested focus vetoes › keeps the nested list open when it vetoes accepting focus on the popover trigger": 3,
  "<Popover.Root /> › when using $name › nested focus vetoes › keeps the nested menu open when it vetoes an accepted focus transition inside the popover": 3,
  "<Popover.Root /> › when using $name › nested focus vetoes › keeps the popover open when it vetoes leaving a portaled menu for the underlay": 3,
  "<Popover.Root /> › when using $name › closes both popups when focus leaves a portaled menu for the underlay": 3,
};
Object.assign(dedicatedCases[popoverDetachedRootFile], {
  "popover-attachment-races.native.test.tsx": popoverTriggerRaces,
  "popover-focus-boundaries.native.test.tsx": [popoverDetachedGuards],
});
nativeContracts["popover-hover-sessions.native.test.tsx"] = {
  "<Popover.Root /> › when using $name › controlled open › keeps hover dismissal after the sticky press is canceled": 3,
};
for (const { file, titles, remaining } of [
  {
    file: popoverRootFile,
    titles: popoverAttachment,
    remaining:
      "The controlled layout-effect close precedes the host ref attachment. A fixture-supplied finite animation promise holds the native ending host until completion. CSS keyframe discovery and timing remain browser-only.",
  },
  {
    file: popoverRootFile,
    titles: popoverForwardTraversal,
    remaining:
      "All three trigger arrangements reach the input immediately after the trigger in the mounted stock Android API 35 window and close without stealing focus. The installed Android transport, iOS traversal and DOM focus guards remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: popoverReverseReentry,
    remaining:
      "All three trigger arrangements initially focus the editor in the mounted stock Android API 35 window. Shift+Tab moves to the active trigger and the following Tab returns to the same editor without closing. The installed Android transport, iOS traversal and DOM focus guards remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: popoverPrecedingTraversal,
    remaining:
      "With the portal declared before the trigger, the mounted stock Android API 35 window moves forward Tab to the following editor and dismisses. In the reverse case Shift+Tab returns to the active trigger and Tab reenters the same popup editor while the popup stays open. Both cases use all three trigger arrangements. The retained installed Android app predates the bridge. Installed delivery, iOS traversal and browser focus guards remain open.",
  },
  {
    file: popoverRootFile,
    titles: popoverReverseExit,
    remaining:
      "All three arrangements close on the preceding input's accepted focus after the pinned one- or two-step reverse sequence. They preserve that input focus, and the one-step exit has an independent veto. Physical reverse traversal and the browser focus-guard checkpoint remain open.",
  },
  {
    file: popoverRootFile,
    titles: popoverEmptyFocus,
    remaining:
      "Both applicable arrangements close through the mounted hardware callback with the expected trigger focus and without a repeated request during exit. The API 35 JVM replays ordinary Tab and Shift+Tab from the two focused hosts. The source skips multiple detached triggers. Physical delivery with the new Android bridge, automatic Android input focus on open, hosts outside PortalHost, and DOM guard behavior remain unverified.",
  },
  {
    file: popoverDetachedRootFile,
    titles: popoverTriggerRaces,
    remaining:
      "Independent fixture animation promises hold the native positioner switch and popup exit. The tests observe their effect on the same hosts and controlled open cycle. Browser CSS animation discovery, duration, and painting remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: [popoverHoverSessions[0]],
    remaining:
      "Native pointer events land on an adapted popup-trigger button and the first leave, scoped Escape, and second leave are checked. Browser document mousemove dispatch and native device pointer delivery remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: [popoverHoverSessions[1]],
    remaining:
      "All three trigger arrangements replay the hover handoff and accepted sticky press. The popup survives the subsequent leave without a close request. Document mousemove listener registration and removal are browser-only.",
  },
  {
    file: popoverRootFile,
    titles: [popoverHoverSessions[2]],
    remaining:
      "Escape originates from the focused native input inside the Popover while the PreviewCard is hover open. Both public popup hosts disappear. The renderer supplies native ancestry and dispatches the key, so physical focus and keyboard delivery remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: [popoverFocusOut],
    remaining:
      "All three trigger arrangements receive Android underlay focus while the outside pointer is still down. The fixture asserts the focus-out reason and the exact outside input host. Physical pointer and focus routing remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: [popoverNestedMenu],
    remaining:
      "All three trigger arrangements and both dismissal keys use a shared PortalHost, explicitly focus the item, and verify dismissal, focus return to the nested trigger, and the visible Save control. Automatic initial item focus and physical Tab to Save remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: [popoverRetainedFocus],
    remaining:
      "The Android Window tabs from the focused button to the editor after the active trigger, hides the retained popup, and focuses the identical button on a second mouse click. The literal HTML data-open assertion and installed input delivery remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: [popoverComboFocus[0]],
    remaining:
      "All three trigger arrangements initially focus the Combobox editor in the mounted stock Android API 35 window. Tab moves to the input after the trigger, hides the kept-mounted Popover and removes the nested options. The installed Android transport, iOS traversal and browser guard behavior remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: [popoverComboFocus[1]],
    remaining:
      "All three trigger arrangements initially focus the Combobox editor in the mounted stock Android API 35 window. Shift+Tab focuses the original trigger and removes only the nested options. The installed Android transport, iOS traversal and browser guard behavior remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: [popoverMenuFocus],
    remaining:
      "All three trigger arrangements deliver Tab, blur, and accepted focus on the following button. The nested Menu closes without returning focus, while the Popover stays visible. The Android replay focuses the native menu item on opening and separately records the physical Tab destination.",
  },
  {
    file: popoverRootFile,
    titles: [popoverExitTab],
    remaining:
      "All three arrangements retain the same ending popup while a delivered Tab on the trigger remains unconsumed. Delivered focus on the original following input survives animation completion and popup unmount. Physical Tab selection during the exit and browser CSS timing remain unverified.",
  },
  {
    file: popoverRootFile,
    titles: popoverModalFocus,
    remaining:
      "All three arrangements check the native accessibility boundary with a Close part and the open underlay without one. Without Close, delivered Tab leaves navigation to the platform and the following input's focus closes the popup. DOM guard nodes and physical Tab behavior remain unverified.",
  },
  {
    file: popoverDetachedRootFile,
    titles: [popoverDetachedGuards],
    remaining:
      "The native close callback reports the second trigger's exact public host and its expanded state clears. DOM focus-guard siblings and their attributes have no native host equivalent.",
  },
]) {
  behaviorResiduals.push(...titles.map((title) => ({ file: `src/${file}`, title, remaining })));
}

for (const [index, title] of popoverHoverTraversal.entries()) {
  behaviorResiduals.push({
    file: `src/${popoverTriggerFile}`,
    line: index === 0 ? 460 : 474,
    title,
    remaining:
      "Android API 35 delivers mouse hover to Fabric with pointer events enabled. Stock pointer dispatch has no public enter event. Browser DOM focus and installed mouse and keyboard delivery remain unverified.",
    platformEvidence: {
      platform: "android-jvm-api-35",
      status: "passed",
      nativeFile: "popover-tab-window.native.test.tsx",
      receipt: "android-focus-scope/popover-editor-tab.md",
      scene: index === 0 ? "460-forward, 460-backward" : "474-eligible, 474-excluded",
    },
  });
}

const popoverDetachedVirtualActivation =
  "<Popover.Root /> › dismisses a keyboard-reopened popup on a virtual outside click after a touch session";
dedicatedCases[popoverDetachedRootFile]["popover-detached-virtual-activation.native.test.tsx"] = [
  { title: popoverDetachedVirtualActivation, line: 468 },
];
behaviorResiduals.push({
  file: `src/${popoverDetachedRootFile}`,
  line: 468,
  title: popoverDetachedVirtualActivation,
  remaining:
    "The packed native fixture completes an inside touch, dismisses on Escape, reopens from Enter on the same detached trigger, rejects a late outside touch release from the old session, and dismisses on one pointerless activation with the original native event and outside-press reason. Browser detail-zero MouseEvent dispatch and OS keyboard and assistive-technology delivery remain unverified.",
});

const dialogShortScrollTrap =
  "<Dialog.Root /> › keeps focus trapped when dialog content contains a non-scrollable scroll area";
const retainedDialogClose =
  "<Dialog.Close /> › does not request another close when clicked after the dialog has closed";
const [dialogContentsInitialFocus, dialogContentsTrapFocus] = cases(
  "<Dialog.Popup /> › display: contents ancestors",
  "keeps initial focus working when the popup is wrapped by a display: contents ancestor",
  "keeps trap-focus tab cycling inside the popup when wrapped by a display: contents ancestor",
);
dedicatedCases["dialog/close/DialogClose.test.tsx"] = {
  "dialog-close-activation.native.test.tsx": [retainedDialogClose],
};
dedicatedCases["dialog/popup/DialogPopup.test.tsx"]["dialog-keyboard-bridge.native.test.tsx"] = [
  dialogContentsInitialFocus,
  dialogContentsTrapFocus,
];
behaviorResiduals.push(
  {
    file: "src/dialog/close/DialogClose.test.tsx",
    title: retainedDialogClose,
    remaining:
      "The renderer delivers the native host's click listener directly and checks one consumer activation with no close request. The retained iPhone Fabric popup and Close hosts stayed connected, disappeared from the accessibility snapshot, and let a tap at Close's former bounds activate the underlay. The original direct hidden DOM click remains browser-specific.",
  },
  {
    file: "src/dialog/popup/DialogPopup.test.tsx",
    title: dialogContentsInitialFocus,
    remaining:
      "The packed renderer delivers a mouse activation and observes the first editor focus request through a stock display: contents View. On iPhone Fabric, a trigger touch requested popup focus. An editor tap then acquired focus and accepted text. Browser form layout and mouse-triggered editor focus on iOS remain open.",
  },
  {
    file: "src/dialog/popup/DialogPopup.test.tsx",
    title: dialogContentsTrapFocus,
    remaining:
      "The packed renderer observes first-editor focus and Android trap registration through a stock display: contents View. DialogContentsTabTest cycles the Android scope in a mounted window. On the retained iPhone the editor received initial focus. Two Tabs and two Shift+Tabs inserted four literal tabs with Full Keyboard Access off. With the default commands on, the text stayed unchanged and both UIKit focus measurements stayed on the editor. An installed Android API 36 app cycled Tab and Shift+Tab among the popup's controls, and a package without the trap mode failed that check (../device/dialog-toast/dialog-toast.json). The iOS button cycle and the browser form layout and focus guards remain open.",
  },
);
nativeContracts["dialog-close-activation.native.test.tsx"] = {
  "<Dialog.Close /> › delivers each activation on the same Close host across a real close and reopen": 1,
};
nativeContracts["dialog-keyboard-bridge.native.test.tsx"] = {
  "Android Popover focus bridge › registers the popup and requests Android input focus for its initially selected button": 1,
  "Android Dialog keyboard bridge › requests the mounted popup fallback and disarms the retained scope when closed": 1,
  "Android Dialog keyboard bridge › retains explicit editor focus and suppresses platform focus when requested": 1,
  "Android Dialog keyboard bridge › requests the eligible button after native keyboard activation": 1,
  "Android Dialog keyboard bridge › marks a nested modal boundary and preserves the Popover keyboard policy": 1,
  "Android Dialog keyboard bridge › keeps modal dialog backdrops non-focusable so hardware Tab skips them": 1,
  "Android Dialog keyboard bridge › arms a modal Drawer scope with the matching Tab policy": 1,
  "Android Dialog keyboard bridge › arms a trap-focus Drawer scope with the matching Tab policy": 1,
  "Android Dialog keyboard bridge › arms a non-modal Drawer scope with the matching Tab policy": 1,
  "Android Dialog keyboard bridge › recovers trap-focus popup focus when Android pointerdown hits a Text child of a removed focused button": 1,
  "Android Dialog keyboard bridge › recovers modal popup focus when Android pointerdown hits a Text child of a removed focused button": 1,
  "<Dialog.Popup /> › display: contents ancestors › keeps first editor focus inside a native layout-only ancestor": 1,
  "<Dialog.Popup /> › display: contents ancestors › does not reapply initially open editor focus on a programmatic reopen": 1,
};
dedicatedCases["dialog/root/DialogRoot.test.tsx"]["dialog-scroll-trap.native.test.tsx"] = [
  dialogShortScrollTrap,
];
behaviorResiduals.push({
  file: "src/dialog/root/DialogRoot.test.tsx",
  title: dialogShortScrollTrap,
  remaining:
    "The packed default-open fixture has no trigger or editor. In the stock Android API 35 window, the popup receives input focus at open and Tab, Tab and Shift+Tab keep focus on its native horizontal ScrollView. The 200 by 200 viewport with 100 by 100 content does not overflow. The 7be2f4b installed APK let focus escape. Installed delivery on a build with the current Android bridge, iOS focus, and the browser's DOM focus assertions remain open.",
});

const dialogPortalFixture = "dialog-portal-containers.native.test.tsx";
const dialogPortalRoot = "dialog/root/DialogRoot.test.tsx";
const dialogPortalTitles = [
  ...cases(
    "<Dialog.Root /> › when using $name › outside press event with backdrops",
    "closing via intentional outside press with user backdrop (modal=true): works when portaled into a shadow DOM",
    "closing via outside press: works when clicking another element inside the same shadow root",
    "closing via outside press: works when clicking outside the shadow root",
    "closing via outside press: works for a modal dialog when clicking outside the shadow root",
  ),
  ...cases(
    "<Dialog.Root /> › closed shadow root",
    "nested $name › keeps the parent open on close (outer: $outer, nested: $nested)",
    "still dismisses on a press outside the popup",
  ),
];

// Expand the pinned describe.for and it.for tables independently of the native fixture.
function portalRowTitles(node, title) {
  const keys = [...title.matchAll(/\$(\w+)/g)].map(([, name]) => name);
  let rows = [title];
  for (let call = node; call; call = call.parent) {
    if (
      !ts.isCallExpression(call) ||
      !["it.for", "describe.for"].includes(callName(call.expression))
    ) {
      continue;
    }
    const table = arrayLiteralOf(call.expression.arguments[0], node.getSourceFile());
    if (!table?.elements.every(ts.isObjectLiteralExpression)) {
      throw new Error(`Expected a literal Dialog portal table for ${title}`);
    }
    rows = table.elements.flatMap(({ properties }) => {
      const values = new Map();
      for (const property of properties) {
        if (!ts.isPropertyAssignment(property) || !keys.includes(property.name.getText())) continue;
        const value = property.initializer;
        if (!ts.isStringLiteral(value) && value.getText() !== "undefined") {
          throw new Error(`Expected a Dialog portal label for ${property.getText()}`);
        }
        values.set(property.name.getText(), ts.isStringLiteral(value) ? value.text : "undefined");
      }
      return rows.map((row) => row.replace(/\$(\w+)/g, (match, key) => values.get(key) ?? match));
    });
  }
  if (rows.some((row) => /\$\w+/.test(row))) {
    throw new Error(`Unresolved portal label in ${title}`);
  }
  return rows;
}

dedicatedCases[dialogPortalRoot][dialogPortalFixture] = dialogPortalTitles.map((title) => ({
  title,
  parameterTitles: (node) => portalRowTitles(node, title),
}));
behaviorResiduals.push(
  ...dialogPortalTitles.map((title) => ({
    file: `src/${dialogPortalRoot}`,
    title,
    remaining: title.includes("keeps the parent open")
      ? "All three nested kinds and five destination pairs route through independent native PortalHosts. The public Trigger and Close preserve their native payloads, the parent host and a sibling overlay. The closed DOM ShadowRoot's composed path, post-commit retargeting and physical input remain outside renderer coverage."
      : "The renderer routes the delivered press to a stock native target at the explicit destination and verifies one dismissal with the original native payload. DOM shadow retargeting and physical hit testing remain outside renderer coverage.",
  })),
);
nativeContracts[dialogPortalFixture] = {
  "native Dialog portal destinations › keeps the parent open when the nested %s uses a sibling host": 3,
  "native Dialog portal destinations › leaves a Dialog open after another host receives background input (modal: %s)": 2,
};

const popoverPortalGroup =
  "<Popover.Root /> › when using $name › outside press event with backdrops";
const popoverPortalCases = cases(
  popoverPortalGroup,
  "closing via outside press: works when clicking another element inside the same shadow root",
  "closing via outside press: works when clicking outside the shadow root",
);
dedicatedCases[popoverRootFile]["popover-interactions.native.test.tsx"].push(
  ...popoverPortalCases.map((title) => ({
    title,
    parameterTitles: (node) => portalRowTitles(node, title),
  })),
);
behaviorResiduals.push(
  ...popoverPortalCases.map((title) => ({
    file: `src/${popoverRootFile}`,
    title,
    remaining:
      "An untyped native activation at the explicit portal destination or its enclosing app host dismisses once with the original event and expanded trigger. Native siblings stay isolated. DOM ShadowRoot retargeting, physical hit testing and OS dispatch remain open.",
  })),
);
nativeContracts["popover-interactions.native.test.tsx"] = {
  ...nativeContracts["popover-interactions.native.test.tsx"],
  [popoverPortalGroup +
  " › preserves an open native popup after a vetoed activation on the enclosing host"]: 3,
};

dedicatedCases[anchoredTouchScroll.popoverFile][anchoredTouchScroll.nativeFile] =
  anchoredTouchScroll.popoverRows;
behaviorResiduals.push(
  ...anchoredTouchScroll.residuals(
    anchoredTouchScroll.popoverFile,
    anchoredTouchScroll.popoverRows,
  ),
);

// Rows whose pinned assertions are all focus destinations and popup presence, replayed on an installed Android app. See ../device/popover-focus/README.md.
for (const [path, titles, scene, receipt = "popover-focus"] of [
  [popoverRootFile, popoverForwardTraversal, "after-target"],
  [popoverRootFile, popoverReverseReentry, "after-plain, after-between"],
  [popoverRootFile, popoverReverseExit, "before-trigger, before-between"],
  [popoverRootFile, popoverPrecedingTraversal, "preceding-target, preceding-plain"],
  [
    popoverRootFile,
    [
      "<Popover.Root /> › when using $name › nested menu interactions › keeps the popover open when a nested menu opens via Enter using a shared container",
    ],
    "nested-menu-keys",
  ],
  [
    "popover/popup/PopoverPopup.test.tsx",
    ["<Popover.Popup /> › focuses the popup when the active element becomes display:none"],
    "hidden-button",
    "default-focus",
  ],
  [
    popoverRootFile,
    [`<Popover.Root /> › when using $name › pointerdown removal › ${pointerRemovalMethod}`],
    "pointer-removal",
    "default-focus",
  ],
  [popoverRootFile, [popoverFocusOut], "outside-focus"],
  [popoverRootFile, [popoverMenuFocus], "menu-tab-out"],
]) {
  for (const title of titles) {
    for (let index = behaviorResiduals.length - 1; index >= 0; index -= 1) {
      const residual = behaviorResiduals[index];
      if (residual.file === `src/${String(path)}` && residual.title === title) {
        behaviorResiduals.splice(index, 1);
      }
    }
    const platformEvidence = {
      platform: "androidFabric",
      status: "passed",
      receipt: `../device/popover-focus/${String(receipt)}.json`,
      scene,
    };
    let registered = false;
    for (const entries of Object.values(dedicatedCases[path])) {
      const index = entries.findIndex((entry) => (entry.title ?? entry) === title);
      if (index < 0) continue;
      const entry = typeof entries[index] === "string" ? { title } : entries[index];
      entries[index] = { ...entry, platformEvidence };
      registered = true;
    }
    if (!registered) throw new Error(`Missing Popover row for installed evidence: ${title}`);
  }
}
for (const title of popoverEmptyFocus) {
  const residual = behaviorResiduals.find(
    (entry) => entry.file === `src/${popoverRootFile}` && entry.title === title,
  );
  residual.remaining =
    "An installed Android app focuses the mouse-opened popup, closes it on Tab or Shift+Tab and leaves the trigger focused. The original also asserts that no element carrying data-base-ui-focus-guard receives focus twice. Native renders no DOM focus guards.";
}

{
  // 3781 is generated, so its installed evidence is keyed by line.
  const popupTree = "<Popover.Root /> › popup tree membership › ";
  const closesAfterPortal = `${popupTree}closes on Escape after a nested popover closes once its portal unmounted while open`;
  const index = behaviorResiduals.findIndex(
    (entry) => entry.file === `src/${popoverRootFile}` && entry.title === closesAfterPortal,
  );
  if (index < 0) throw new Error("Missing Popover popup tree residual");
  behaviorResiduals.splice(index, 1);
  behaviorCases[popoverRootFile] = {
    ...behaviorCases[popoverRootFile],
    platformEvidenceByLine: {
      ...behaviorCases[popoverRootFile].platformEvidenceByLine,
      3781: {
        platform: "androidFabric",
        status: "passed",
        receipt: "../device/popover-focus/popover-focus.json",
        scene: "portal-gone",
      },
    },
  };
}

// Hover, Escape and nested popup rows replayed on an installed Android app. See ../device/popover-focus/README.md.
for (const [path, line, title, scene] of [
  [
    "popover/popup/PopoverPopup.test.tsx",
    152,
    "<Popover.Popup /> › openOnHover: delay + click › returns focus to the trigger if opened by click before the hover delay completes",
    "hover-click",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    192,
    "<Popover.Root /> › hover intent across opens › closes a later hover open on leave after a press inside an earlier one",
    "hover-press-inside",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    1093,
    "<Popover.Root /> › when using $name › focus management › does not move focus to the popover when opened with hover",
    "hover-no-focus",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    1114,
    "<Popover.Root /> › when using $name › focus management › does not change focus when opened with hover and closed",
    "hover-keeps-focus",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    2507,
    "<Popover.Root /> › when using $name › prop: modal › with openOnHover › reopens on hover after an impatient click is followed by a close button press",
    "hover-reopen",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    2915,
    "<Popover.Root /> › outside press in a dialog outside its React tree › stays open when $name inside a modal dialog opened after it",
    "dialog-after",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    3478,
    "<Popover.Root /> › nested popups from other families › currently closes the popover along with a hover-opened preview card inside it on Escape from the popover",
    "popover-card",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    3527,
    "<Popover.Root /> › nested popups from other families › currently closes a hover-opened popover when the pointer leaves it for a tooltip popup opened inside it",
    "popover-tooltip",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    3910,
    "<Popover.Root /> › popup tree membership › closes only a kept-mounted nested popover on Escape from the parent while it is open, then the parent",
    "focus-parent",
  ],
  [
    "tooltip/root/TooltipRoot.test.tsx",
    1688,
    "<Tooltip.Root /> › close requests › reports the active trigger for an Escape close",
    "tooltip-escape",
  ],
  [
    "tooltip/root/TooltipRoot.test.tsx",
    3037,
    "nested tooltips › should suppress the safePolygon-driven open while a nested trigger is hovered",
    "nested-tooltip",
  ],
  [
    "popover/root/PopoverRoot.detached-triggers.test.tsx",
    468,
    "<Popover.Root /> › dismisses a keyboard-reopened popup on a virtual outside click after a touch session",
    "virtual-click",
  ],
]) {
  for (let index = behaviorResiduals.length - 1; index >= 0; index -= 1) {
    const residual = behaviorResiduals[index];
    if (residual.file === `src/${String(path)}` && residual.title === title) {
      behaviorResiduals.splice(index, 1);
    }
  }
  const platformEvidence = {
    platform: "androidFabric",
    status: "passed",
    receipt: "../device/popover-focus/hover.json",
    scene,
  };
  let registered = false;
  for (const entries of Object.values(dedicatedCases[path] ?? {})) {
    const index = entries.findIndex((entry) => (entry.title ?? entry) === title);
    if (index < 0) continue;
    const entry = typeof entries[index] === "string" ? { title } : entries[index];
    entries[index] = { ...entry, platformEvidence };
    registered = true;
  }
  // The rest are generated, so their installed evidence is keyed by line.
  if (!registered) {
    behaviorCases[path] = {
      ...behaviorCases[path],
      platformEvidenceByLine: {
        ...behaviorCases[path]?.platformEvidenceByLine,
        [String(line)]: platformEvidence,
      },
    };
  }
}
// What each of these rows still leaves unproven.
for (const [path, title, remaining] of [
  [
    "popover/trigger/PopoverTrigger.test.tsx",
    "<Popover.Trigger /> › prop: disabled › disables the popover",
    "Android API 35 skips the disabled trigger in both Tab directions and focuses its enabled counterpart, and an iPhone touch leaves the disabled trigger closed. Browser-only: the HTML disabled and data-disabled attributes. Unproven: the click and Tab on an installed Android app.",
  ],
  [
    "popover/trigger/PopoverTrigger.test.tsx",
    "<Popover.Trigger /> › prop: disabled › custom element",
    "Android API 35 skips the disabled trigger in both Tab directions and focuses its enabled counterpart, and an iPhone touch leaves the disabled trigger closed. Browser-only: no disabled attribute, data-disabled and aria-disabled. Unproven: the click and Tab on an installed Android app.",
  ],
  [
    "popover/trigger/PopoverTrigger.test.tsx",
    "<Popover.Trigger /> › opened by hover › tabs $direction from the trigger in native order",
    "Android API 35 delivers mouse hover to Fabric with pointer events enabled. Browser-only: aria-expanded on the hover-opened trigger. Unproven: the Tab destination from that trigger on an installed app.",
  ],
  [
    "popover/trigger/PopoverTrigger.test.tsx",
    "<Popover.Trigger /> › opened by hover › tabs $result",
    "Android API 35 delivers mouse hover to Fabric with pointer events enabled. Browser-only: aria-expanded on the hover-opened trigger. Unproven: Tab onto, or past, that trigger on an installed app.",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    "<Popover.Root /> › when using $name › controlled open › cleans up the safe polygon handler after a hover-opened popup becomes click-sticky",
    "All three trigger arrangements replay the hover handoff and accepted sticky press, and the popup survives the later leave without a close request. Browser-only: spies on document mousemove listener registration and removal. Unproven: that hover, press and leave on an installed app.",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    "<Popover.Root /> › when using $name › nested menu interactions › keeps the popover content tabbable after closing a nested menu with $name using a shared container",
    "All three trigger arrangements and both dismissal keys use a shared PortalHost and verify dismissal, focus return to the nested trigger and the visible Save control. Browser-only: no tabindex attribute of -1 on the nested trigger. Unproven: automatic focus of the first menu item and Tab to Save on an installed app.",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    "<Popover.Root /> › when using $name › focus management › restores temporarily disabled focus before focusing a reopened keepMounted popover",
    "The Android Window tabs to the editor after the active trigger, hides the retained popup and focuses the same button on a second mouse click. Browser-only: the popup losing its data-open attribute. Unproven: that Tab and second click on an installed app.",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    "<Popover.Root /> › when using $name › focus management › with the popup following immediately the only trigger › closes a nested combobox popup when tabbing out of the popover",
    "All three trigger arrangements focus the Combobox editor in a stock Android API 35 window, and Tab moves to the input after the trigger, hides the kept-mounted Popover and removes the options. Browser-only: the data-closed attribute. Unproven: that Tab on an installed app.",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    "<Popover.Root /> › when using $name › focus management › with the popup following immediately the only trigger › closes a nested combobox popup when tabbing backward to the trigger",
    "All three trigger arrangements focus the Combobox editor in a stock Android API 35 window, and Shift+Tab focuses the trigger and removes only the options. Browser-only: no aria-hidden attribute on the trigger. Unproven: that Shift+Tab on an installed app.",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    "<Popover.Root /> › when using $name › non-modal focus transitions › during the exit animation › moves focus to the element following the trigger when tabbing forward from the trigger",
    "All three arrangements keep the ending popup while a Tab on the trigger stays unconsumed, and focus on the following input survives the unmount. Browser-only: the data-ending-style attribute during a CSS transition. Unproven: a Tab pressed during the exit on an installed app.",
  ],
  [
    "popover/root/PopoverRoot.test.tsx",
    "<Popover.Root /> › keeps the popover open when Escape closes a nested dialog after a backdrop press",
    "Native opens the nested dialog, vetoes the backdrop dismissal and replays BackHandler. Browser-only: document.activeElement being document.body after the backdrop press. Unproven: mouse-open focus of the nested input and the Escape after that press on an installed app.",
  ],
  [
    "popover/root/PopoverRoot.detached-triggers.test.tsx",
    "<Popover.Root /> › multiple triggers within Root › returns focus to the previous element when the trigger unmounts while open",
    "An installed Android app focuses the previous Button with Tab, removes the trigger on open and returns focus there on Close (../device/popover-focus/hover.json, trigger-unmount). Unproven: the original also asserts that a click on that button focuses it, and an Android mouse click focuses no Button.",
  ],
  [
    "tooltip/root/TooltipRoot.test.tsx",
    "<Tooltip.Root /> › when using $name › animations › unmounts an exiting tooltip when another tooltip opens",
    "Across the three trigger arrangements the popup unmounts, the adjacent popup opens and the first reports only its open and hover close. Browser-only: one running CSS animation read through getAnimations. Unproven: the hover sequence on an installed app.",
  ],
  [
    "tooltip/root/TooltipRoot.test.tsx",
    "<Tooltip.Root /> › cursor anchor after a close › keeps following the cursor while a kept-mounted tooltip is closed",
    "A stock Android mouse move over a sibling in the PortalHost updates the same hidden positioner on reopen. Browser-only: the positioner data-open attribute and a mousemove on document.body. Unproven: the cursor-following positioner measured on an installed app.",
  ],
  [
    "tooltip/root/TooltipRoot.test.tsx",
    "<Tooltip.Root /> › keeps the tooltip open when moving across spaced triggers without a closeDelay",
    "Native pointer movements preserve the same mounted tooltip and update each detached trigger's payload without a close. Unproven: the three hovers on an installed app, and the last assertion, which keeps the tooltip after a mousemove on document.body that no mouseleave precedes. A native pointer cannot produce that.",
  ],
  [
    "tooltip/root/TooltipRoot.test.tsx",
    "<Tooltip.Root /> › hover changes › reopens immediately when re-hovering the trigger during its close transition",
    "The public close-retention callback holds the native exit and the same trigger reopens it before its delay without remounting. Browser-only: data-open, data-ending-style and data-closed over a CSS keyframe exit. Unproven: the reopen on an installed app.",
  ],
  [
    "tooltip/root/TooltipRoot.detached-triggers.test.tsx",
    "<Tooltip.Root /> › multiple detached triggers › should close when focusing a disabled trigger while another trigger is open",
    "Stock Android API 35 focus moves to the disabled second trigger and the first popup closes once. Browser-only: no data-popup-open attribute on the second trigger. Unproven: that focus move on an installed app.",
  ],
  [
    "tooltip/root/TooltipRoot.detached-triggers.test.tsx",
    "<Tooltip.Root /> › multiple detached triggers › should switch to a rendered disabled button trigger when trigger hover is enabled",
    "A stock Android API 35 mouse move reaches the disabled button and the same popup shows payload 2. Browser-only: the data-popup-open attribute and events scripted past pointer-events none. Unproven: that hover on an installed app.",
  ],
  [
    "tooltip/trigger/TooltipTrigger.test.tsx",
    "<Tooltip.Trigger /> › opens on delayed hover when rendered as a disabled toolbar button",
    "A stock Android API 35 window hits the accessibility-disabled Toolbar.Button and opens its tooltip once at 20 ms. Browser-only: no disabled attribute and aria-disabled. Unproven: that hover on an installed app.",
  ],
  [
    "tooltip/arrow/TooltipArrow.test.tsx",
    "<Tooltip.Arrow /> › is marked uncentered when it cannot point at the anchor",
    "Measured native rectangles force arrow padding to clamp the position, and the renderer checks the uncentered state. Browser-only: the data-uncentered attribute. Unproven: the arrow position measured on an installed app.",
  ],
  [
    "tooltip/arrow/TooltipArrow.test.tsx",
    "<Tooltip.Arrow /> › is not marked uncentered when it can point at the anchor",
    "Measured native rectangles let the arrow center on the anchor and clear the uncentered state. Browser-only: absence of the data-uncentered attribute. Unproven: the arrow position measured on an installed app.",
  ],
]) {
  const matches = behaviorResiduals.filter(
    (entry) => entry.file === `src/${String(path)}` && entry.title === title,
  );
  if (matches.length === 0) throw new Error(`Missing popup residual: ${String(title)}`);
  for (const entry of matches) entry.remaining = remaining;
}

module.exports = {
  behaviorCases,
  behaviorGaps: [...behaviorGaps, ...drawerPlatformGaps],
  behaviorResiduals,
  dedicatedCases,
  nativeContracts,
};
