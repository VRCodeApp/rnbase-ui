function gap(status, file, reason, ...titles) {
  return titles.map((title) => ({ file: `src/${file}`, title, status, reason }));
}

const browser = (file, reason, ...titles) => gap("browser-only", file, reason, ...titles);
const native = (file, reason, ...titles) => gap("unported-behavior", file, reason, ...titles);
const inSuite = (suite, ...titles) => titles.map((title) => `${suite} › ${title}`);

const behaviorGaps = [
  ...browser(
    "dialog/root/DialogRoot.detached-triggers.test.tsx",
    "Requires React DOM server markup and delayed hydrateRoot ownership.",
    ...inSuite(
      "<Dialog.Root /> › handle-backed root ownership",
      "hydrates a detached trigger from the stable fallback store",
      "keeps the server snapshot stable when the root closes before a delayed trigger hydrates",
    ),
  ),
  ...browser(
    "dialog/root/DialogRoot.test.tsx",
    "Uses a DOM ShadowRoot and retargeted composed pointer paths across its boundary.",
    ...inSuite(
      "<Dialog.Root /> › when using $name › outside press event with backdrops",
      "closing via intentional outside press with user backdrop (modal=true): works when portaled into a shadow DOM",
      "closing via outside press: works when clicking another element inside the same shadow root",
      "closing via outside press: works when clicking outside the shadow root",
      "closing via outside press: works for a modal dialog when clicking outside the shadow root",
    ),
    "<Dialog.Root /> › closed shadow root › nested $name › keeps the parent open on close (outer: $outer, nested: $nested)",
    "<Dialog.Root /> › closed shadow root › still dismisses on a press outside the popup",
  ),
  ...browser(
    "dialog/root/DialogRoot.test.tsx",
    "Asserts ownership and release of documentElement and body CSS overflow locks.",
    ...inSuite(
      "<Dialog.Root /> › external scroll lock handoff",
      "when a third-party overlay is still unlocking › $name › keeps the page locked until it takes over, and unlocks on close",
      "locks immediately when an external <body> lock cannot affect the page",
    ),
  ),
  ...browser(
    "dialog/root/DialogRoot.test.tsx",
    "Exercises the DOM Pointer Lock API during interaction with NumberField.ScrubArea.",
    "<Dialog.Root /> › when using $name › pointerdown removal › dismisses on first outside click after NumberField scrub interaction (pointer lock path)",
  ),
  ...browser(
    "dialog/popup/DialogPopup.test.tsx",
    "Requires CSS display: contents and the browser's handling of a boxless focus ancestor.",
    ...inSuite(
      "<Dialog.Popup /> › display: contents ancestors",
      "keeps initial focus working when the popup is wrapped by a display: contents ancestor",
      "keeps trap-focus tab cycling inside the popup when wrapped by a display: contents ancestor",
    ),
  ),
  ...browser(
    "dialog/close/DialogClose.test.tsx",
    "Simulates a DOM click dispatched directly to an intentionally hidden control. The RN responder excludes that host from press dispatch.",
    "<Dialog.Close /> › does not request another close when clicked after the dialog has closed",
  ),
  ...browser(
    "drawer/root/DrawerRoot.test.tsx",
    "Browser CloseWatcher forces the close once history-action activation is gone, overriding the cancel callback and reporting a noncancelable DOM Event.",
    ...inSuite(
      "<Drawer.Root /> › CloseWatcher",
      "closes on a close request that cannot be prevented even if onOpenChange cancels it",
    ),
  ),
  ...browser(
    "drawer/viewport/DrawerViewport.test.tsx",
    "Depends on DOM ShadowRoot.elementFromPoint and event-target retargeting.",
    ...inSuite(
      "<Drawer.Viewport />",
      "uses shadow-root hit testing for touch swipe targets",
      "starts a swipe inside a shadow root using real hit testing",
    ),
  ),
  ...browser(
    "drawer/viewport/DrawerViewport.test.tsx",
    "Checks a document-level touchmove listener with the browser's passive-listener flag.",
    "<Drawer.Viewport /> › registers the non-passive document touchmove listener only while open",
  ),
  ...browser(
    "drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx",
    "Asserts browser focusin and composed-tree traversal across a DOM ShadowRoot.",
    ...inSuite(
      "<Drawer.VirtualKeyboardProvider />",
      "adds scroll slack to a light-DOM scroller for an input inside a shadow root",
      "captures focusin targets through a shadow root",
      "resolves the lift point through the shadow root when the drawer renders in one",
    ),
  ),
  ...browser(
    "drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx",
    "Reads VisualViewport scale, offset and resize heuristics or the browser CSS custom property. React Native receives a keyboard frame from the platform.",
    ...inSuite(
      "<Drawer.VirtualKeyboardProvider />",
      "sets the keyboard inset CSS variable for a focused input without a scroll target",
      "does not add keyboard scroll slack while pinch-zoomed",
      "does not treat a small visual viewport reduction as the software keyboard",
      "computes the keyboard inset from a non-zero visual viewport offset",
      "preserves native taps on keyboard inputs while pinch-zoomed",
      "does not align inputs when visualViewport is unavailable",
    ),
  ),
  ...browser(
    "drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx",
    "Uses DOM document scroll offsets and HTML focus or hit-testing behavior specific to the browser.",
    ...inSuite(
      "<Drawer.VirtualKeyboardProvider />",
      "overrides the incoming field geometry when focus moves without a tap while the keyboard is open",
      "restores the page scroll position when a modal drawer page scrolls while the keyboard is open",
      "does not restore the page scroll position for a non-modal drawer",
      "preserves preventScroll after activating an %s label with no input focused",
      "focuses a contentEditable element on touchend",
      "focuses the editing host when tapping a nested element inside a contentEditable",
      "probes nearby points to resolve a keyboard input retargeted on touchend",
      "falls back to the touch target when point lookup misses",
      "uses the remaining touch and MouseEvent fallback for keyboard taps",
    ),
  ),
  ...browser(
    "drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx",
    "Models iOS Chrome's separate DOM layout and visual viewport resize sequences. React Native receives keyboard and host layout events.",
    ...inSuite(
      "<Drawer.VirtualKeyboardProvider /> › layout viewport resized for the keyboard (Chrome on iOS)",
      "applies no keyboard inset or slack when the small viewport follows the keyboard",
      "aligns the focused field once the layout viewport has shrunk to the visual viewport",
      "scrolls the focused field once the layout viewport reaches the visual viewport",
      "waits for the layout viewport to grow to a shorter keyboard before scrolling",
      "does not treat a plain resize of both viewports as the software keyboard",
      "clears the keyboard inset and slack once the layout viewport catches up with the visual viewport",
      "preserves native taps while the keyboard is open and refocuses once it closes",
    ),
  ),
  ...browser(
    "navigation-menu/content/NavigationMenuContent.test.tsx",
    "Asserts post-hydration mounting of content after React DOM has hydrated server markup.",
    ...inSuite(
      "<NavigationMenu.Content />",
      "keeps the content mounted (hidden) post-hydration when keepMounted is true",
      "does not keep the content mounted post-hydration when keepMounted is false",
    ),
  ),
  ...browser(
    "navigation-menu/root/NavigationMenuRoot.test.tsx",
    "Mocks Element.getAnimations() and a Web Animations completion promise to keep a DOM exit pending.",
    "<NavigationMenu.Root /> › prop: actionsRef › unmounts immediately when called while the popup is closing",
  ),
  ...browser(
    "navigation-menu/root/NavigationMenuRoot.webkit.test.tsx",
    "Exercises WebKit hit testing after safePolygon mutates the DOM pointer-events style.",
    ...inSuite(
      "<NavigationMenu.Root /> (Safari)",
      "blocks top-level pointer events for hover-open menus",
      "keeps nested safePolygon pointer events scoped on WebKit",
    ),
  ),
  ...browser(
    "popover/root/PopoverRoot.test.tsx",
    "Uses a DOM ShadowRoot and retargeted composed pointer paths across its boundary.",
    ...inSuite(
      "<Popover.Root /> › when using $name › outside press event with backdrops",
      "closing via outside press: works when clicking another element inside the same shadow root",
      "closing via outside press: works when clicking outside the shadow root",
    ),
  ),
  ...browser(
    "popover/positioner/PopoverPositioner.test.tsx",
    "The only outcome asserted is the serialized --transform-origin CSS variable. The native positioner publishes placement and arrow coordinates without a CSS animation origin.",
    ...inSuite(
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
      "points to the arrow when present regardless of alignment",
    ),
  ),
  ...browser(
    "navigation-menu/root/NavigationMenuRoot.test.tsx",
    "The assertions compare the inline CSS transition property on Popup and Arrow before and after the first web animation frame.",
    "<NavigationMenu.Root /> › prop: defaultValue › disables popup and arrow transitions while a kept portal opens",
  ),
  ...native(
    "navigation-menu/root/NavigationMenuRootContext.test.ts",
    "The native replacement context currently omits the upstream development displayName assignment. The production omission is separate from the development metadata behavior.",
    "NavigationMenuRootContext › sets a development display name",
  ),
  ...browser(
    "navigation-menu/positioner/NavigationMenuPositioner.test.tsx",
    "The assertion inspects the browser useAnchorPositioning shift middleware argument rootBoundary: layoutViewport. Native uses the window measurement and keyboard bounds in useNativeAnchoredLayout.",
    "<NavigationMenu.Positioner /> › uses the layout viewport",
  ),
  ...native(
    "navigation-menu/positioner/NavigationMenuPositioner.test.tsx",
    "Native supports an inline Positioner under NavigationMenu.Root without a Portal. That public native configuration renders successfully instead of throwing the web portal-context diagnostic.",
    "<NavigationMenu.Positioner /> › throws a descriptive error when rendered outside <NavigationMenu.Portal>",
  ),
  ...native(
    "navigation-menu/root/NavigationMenuRoot.test.tsx",
    "The native Navigation Menu does not publish data-activation-direction for trigger switches. The source checks both horizontal or vertical directions before asserting that the direction clears on an external controlled close.",
    "<NavigationMenu.Root /> › interactions › reports %s activation direction when switching in either direction",
    "<NavigationMenu.Root /> › prop: onValueChange › clears activation direction when controlled value closes externally after switching triggers",
  ),
  ...native(
    "navigation-menu/content/NavigationMenuContent.test.tsx",
    "The portable requirement is that the first content moves from List into Viewport and stays there when the second joins it. It still needs native host-tree containment assertions after both presses. The upstream fixture registers a skipped DOM conformance suite in the same file.",
    "<NavigationMenu.Content /> › moves content into the popup and keeps it there when switching triggers",
  ),
  ...native(
    "navigation-menu/root/NavigationMenuRoot.test.tsx",
    "Each LTR or RTL side row asserts a side hook and pins Popup with CSS absolute top and right at 0px. An equivalent native measurement must show that expanding Popup keeps its right edge fixed, alongside the corresponding native side state.",
    "<NavigationMenu.Root /> › prop: side › pins the popup to the right edge when side is %s so it grows leftward",
  ),
  ...native(
    "navigation-menu/root/NavigationMenuRoot.test.tsx",
    "The nested default popup must mount while the Positioner measures 250 by 220, with Popup sizing automatic. The native fixture needs to supply and observe that nested measurement without relying on CSS size variables.",
    "<NavigationMenu.Root /> › nested menus › inline nested viewport › does not animate popup sizing when nested default content mounts during opening",
  ),
  ...native(
    "navigation-menu/root/NavigationMenuRoot.test.tsx",
    "The kept nested content must become visible when portaled and every intermediate fixed Popup height write must already be 220px. Native needs a commit-level measured style observer for the visibility and no-intermediate-size assertions.",
    "<NavigationMenu.Root /> › nested menus › inline nested viewport › does not animate popup sizing when kept nested default content first moves into the portal",
  ),
  ...native(
    "navigation-menu/root/NavigationMenuRoot.test.tsx",
    "The portable outcome is that the second content mutation becomes visible and placement advances from the 190px target to 260px during an interrupted resize. The original also observes CSS setProperty and automatic final Popup height.",
    "<NavigationMenu.Root /> › nested menus › inline nested viewport › keeps inline mutation resize interruptible when content updates again mid-transition",
  ),
  ...native(
    "navigation-menu/root/NavigationMenuRoot.test.tsx",
    "The original checks data-instant on the first default-open frame and clears it on the next tick. The native positioner does not expose that initial transition hook.",
    "initial open › suppresses the positioner transition for the first frame while initially open",
  ),
  ...native(
    "popover/root/PopoverRoot.test.tsx",
    "This requires a real native press in an already-open modal sibling to close the newer detached Popover with outside-press while keeping Dialog mounted. The original suppresses browser mousedown focus, and a native fixture needs both modal-layer routing and press delivery.",
    "<Popover.Root /> › outside press in a dialog outside its React tree › closes when pressing inside a modal dialog opened before it",
  ),
  ...native(
    "popover/root/PopoverRoot.test.tsx",
    "The two native Menu trigger presses must select their respective items and leave the outer Popover visible without a close callback. The outer popup still needs real native placement to establish the visible precondition while exercising nested native press routing.",
    "<Popover.Root /> › nested popups from other families › keeps the popover open while pressing between the triggers of a nested menu",
  ),
  ...browser(
    "popover/root/PopoverRoot.test.tsx",
    "Checks document-level DOM scroll locks according to CSS viewport sizing and touch input.",
    ...inSuite(
      "<Popover.Root /> › when using $name › scroll locking › touch scroll lock",
      "applies scroll lock when a touch-opened popup $name covers the viewport width",
      "does not apply scroll lock when a touch-opened popup $name is narrower than the viewport",
    ),
  ),
  ...browser(
    "preview-card/positioner/PreviewCardPositioner.test.tsx",
    "Measures individual CSS inline line boxes with HTMLElement.getClientRects() and anchors to them across browser layout changes.",
    ...inSuite(
      "<PreviewCard.Positioner /> › multiline inline trigger",
      "positions the popup relative to the hovered line of a multiline trigger",
      "with delayed opening › uses the latest hovered line",
      "keeps the popup aligned after page scroll",
      "stays anchored to the opened line while already open",
      "re-anchors to a newly entered line while reopening during close transition",
      "positions the popup relative to the side-aligned rect when open is controlled",
      "clears hovered-line coords after close before controlled reopen of the same trigger",
      "ignores stale hovered coords when a controlled trigger switch reuses the popup",
      "uses the hovered line with a custom anchor in a clipped keepMounted portal",
      "positions the popup relative to the side-aligned rect when opened via focus",
      "clears hovered-line coords when opened via focus",
    ),
  ),
  ...browser(
    "tooltip/root/TooltipRoot.detached-triggers.test.tsx",
    "Requires detached trigger ownership across deferred React DOM hydration.",
    ...inSuite(
      "<Tooltip.Root />",
      "keeps a default-open root open until its detached trigger hydrates",
      "keeps an open root open when ownership moves to a trigger that has not hydrated",
    ),
  ),
  ...browser(
    "tooltip/root/TooltipRoot.test.tsx",
    "Asserts DOM hit testing and event retargeting for a tooltip trigger within a ShadowRoot.",
    "nested tooltips › should not open the outer tooltip when hovering over a nested trigger inside a shadow root",
  ),
  ...browser(
    "toast/viewport/ToastViewport.test.tsx",
    "Explicitly tests whether the browser gets to run its default F6 or Tab focus traversal.",
    ...inSuite(
      "<Toast.Viewport />",
      "leaves F6 to the browser when the viewport was entered without F6",
      "leaves F6 to the browser when the viewport was entered without F6 after an earlier F6 visit",
      "leaves F6 to the browser when the element focused before F6 was removed",
      "leaves shift+Tab to the browser on a viewport focused without F6 after an earlier F6 visit",
      "real browser input › leaves F6 to the browser when its origin becomes $name",
    ),
  ),
  ...browser(
    "toast/root/ToastRoot.test.tsx",
    "The sole assertion reads the --toast-offset-y CSS variable. Native stack layout is managed by Yoga, and the native ToastStore offset calculations have their own executed cases.",
    "<Toast.Root /> › sets the vertical offset CSS variable",
  ),
  ...browser(
    "toast/root/ToastRoot.test.tsx",
    "Imports the browser swipe-direction data attribute mapper directly. Public native responder cases assert the direction during the real gesture.",
    "<Toast.Root /> › maps the active swipe direction to its data attribute",
  ),
  ...browser(
    "toast/root/ToastRoot.test.tsx",
    "Asserts that a secondary browser mouse button does not start the primary PointerEvent swipe. Native Toast negotiates single-touch responders.",
    "<Toast.Root /> › swipe behavior › does not start a swipe from a non-primary pointer button",
  ),
  ...native(
    "toast/root/ToastRoot.test.tsx",
    "The browser reads defaultPrevented from three DOM touchmove events. Native needs a ScrollView ownership replay before, during, and after the toast responder owns or loses the touch.",
    "<Toast.Root /> › swipe behavior › prevents native touchmove only during an active touch swipe",
  ),
  ...native(
    "toast/root/ToastRoot.test.tsx",
    "Browser closest() honors the swipe-ignore marker on an arbitrary ancestor. Native Toast.Action and Toast.Close already mark their own contacts. A host-level opt-out for other consumer-defined descendants still needs an adapter and a native arbitration replay.",
    ...inSuite(
      "<Toast.Root /> › swipe behavior",
      "does not start swiping from elements with the data-base-ui-swipe-ignore attribute",
      "does not start swiping from elements with the legacy data-swipe-ignore attribute",
    ),
  ),
  ...native(
    "toast/useToastManager.test.tsx",
    "Web hides the toast root and exposes a separate alert live region. Native marks the toast itself as an alert and uses the platform announcement path. A native accessibility fixture must assert exactly one urgent announcement surface while the dialog is open.",
    "useToast › in dialog › high priority toasts in dialogs have correct accessibility structure",
  ),
];

module.exports = { behaviorGaps };
