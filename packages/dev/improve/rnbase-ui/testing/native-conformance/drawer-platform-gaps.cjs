function gaps(part, tests) {
  return Object.entries(tests).map(([title, [status, reason]]) => ({
    file: `src/drawer/${part[0]}/Drawer${part[1]}.test.tsx`,
    title: `<Drawer.${part[1]} /> › ${title}`,
    status,
    reason,
  }));
}

const browser = "browser-only";
const native = "unported-behavior";

const drawerPlatformGaps = [
  ...gaps(["swipe-area", "SwipeArea"], {
    "prevents default pointer down for non-touch swipes": [
      browser,
      "The original requires canceling a cancelable mouse pointerdown's browser default. The native opening gesture negotiates from contact samples and does not cancel a browser pointer event.",
    ],
    "synchronizes overshoot styles across the popup, backdrop, and provider indent": [
      native,
      "The original expects the opening gesture to drive a measured presentation before release, including overshoot and same-frame cleanup across three mounted surfaces. Native SwipeArea only publishes its swiping state before release. Existing public renderer tests measure this synchronization for a dismissal on an open drawer.",
    ],
    "opens from the rendered transform distance in either horizontal direction": [
      native,
      "The original reads a live presentation transform in both horizontal directions before ending the gesture. Native verifies 70 points below and 120 points above a measured 100-point release threshold for both directions, while SwipeArea still does not render a moving popup before release.",
    ],
    "does not prevent a non-cancelable pointer start": [
      browser,
      "The browser dispatch return value depends on the DOM cancelable flag. React Native's gesture responder negotiation has no equivalent non-cancelable pointerdown contract.",
    ],
    "suppresses a trusted release click that arrives without a preceding pointerdown": [
      browser,
      "The test suppresses pointerdown at window capture and depends on trusted browser microtask checkpoints between click listeners. Android Fabric dispatches a click at the intersection of the down and up hit paths. iOS Fabric checks the initial pointer tree.",
    ],
    "allows a later click-only activation to dismiss after a swipe": [
      native,
      "A nonmodal Drawer mounted through PortalHost dismisses from a fresh outside contact sequence. A focusable outside control activated solely through an OS keyboard needs its native focus and activation verified and a dismissal path that does not depend on onTouchStart or onTouchEnd.",
    ],
    "allows a later pointerless virtual click to dismiss when the release has no click": [
      native,
      "The browser classifies a pointerless MouseEvent as virtual. The native equivalent is an accessibility activation of an outside control without a touch sequence. Its delivery and nonmodal dismissal have not been verified.",
    ],
    "re-enables outside press dismissal after a context menu interrupts swipe-open": [
      browser,
      "The original interrupts an active mouse swipe with a secondary-button move and a DOM contextmenu event. Native responder termination and later outside dismissal have a dedicated test. The right-button contextmenu event has no matching native Drawer input.",
    ],
  }),
  ...gaps(["viewport", "Viewport"], {
    "clears text selection on swipe start": [
      browser,
      "The original clears a document Range on mouse pointerdown. Native controls own selection separately, and there is no document selection or Range API in Fabric.",
    ],
    "preserves text selection outside the popup when a swipe starts": [
      browser,
      "The original checks that an external DOM range and its selected string survive a mouse swipe start. Native selection belongs to individual controls and lacks a cross-tree selection range.",
    ],
    "does not clear text selection on touch swipe start": [
      native,
      "The browser checks an existing DOM range after touch start. A native selectable Text can own an OS selection, whose retained range and handles need to be observed during the real swipe start. Text's renderer does not expose that selection.",
    ],
    "dismisses when touch starts outside the popup, then continues swiping down inside it": [
      native,
      "The original retargets the same contact by point, then moves another 50 pixels after rebasing at the popup boundary. A native Drawer Viewport accepts contacts marked by the popup at touch start and cannot reassign that contact from the outside surface. A new contact inside is separately covered.",
    ],
    "treats pen interactions on Drawer.Content as non-touch swipes": [
      native,
      "A native pointer-only sequence and a finger responder sequence are independently covered. The original associates a pen pointerdown with the following compatibility touch events from the same physical contact. Native stylus delivery and that association remain unverified.",
    ],
    "does not block touchmove on native range inputs": [
      browser,
      "The original uses the browser's standalone input type=range and its touchmove default action. React Native provides no stock range host. The separately mapped packed Slider test checks actual native drag and value commit.",
    ],
    "does not start swiping when adjusting input selection handles": [
      native,
      "A real single-line TextInput selection-handle drag must produce a changed native selection and no Drawer movement. Injected onSelectionChange or finger samples alone do not exercise OS handle ownership.",
    ],
    "does not start swiping when adjusting textarea selection handles": [
      native,
      "A real multiline TextInput must keep its selection handles and receive native selection changes without moving or dismissing the Drawer. The renderer cannot drive the OS handles or their scroll arbitration.",
    ],
    "does not start swiping when adjusting contenteditable selection handles": [
      browser,
      "The original adjusts a selection in a DOM contenteditable host. Native TextInput provides a distinct single-line or multiline control, without the DOM editable region and nested range endpoints under test.",
    ],
    "does not start swiping when adjusting regular text selection handles": [
      native,
      "The native counterpart uses selectable Text and OS selection handles. It needs a real drag and a selection or menu receipt with no Drawer translation, which the renderer cannot supply.",
    ],
    "clears a selection whose endpoints are popup elements": [
      browser,
      "The original creates a DOM selection whose endpoints are Elements in the popup. React Native has no document-wide selection, Element endpoints, or DOM Range removal.",
    ],
    "preserves an expanded touch selection whose focus endpoint is in the popup": [
      browser,
      "The scenario depends on DOM selection focus and anchor endpoints in different locations. Native editable and selectable controls keep selection local and expose no equivalent cross-host range.",
    ],
  }),
  ...gaps(["virtual-keyboard-provider", "VirtualKeyboardProvider"], {
    "preserves native taps on picker inputs": [
      browser,
      "The original exercises the browser default picker interaction of an HTML input type. The React Native public fixture has no stock equivalent picker host and does not synthesize that interaction.",
    ],
    "preserves native taps that lift over a neighboring interactive element": [
      native,
      "The neighboring native Pressable receives clean taps without unwanted field focus. A real contact that begins on the TextInput and lifts on the neighboring control needs a native touch-start, screen-coordinate lift and absence-of-focus receipt. The web test independently resolves the lift point through elementFromPoint.",
    ],
    "refocuses an already-focused keyboard input when the keyboard viewport is closed": [
      native,
      "The original closes the iOS browser VisualViewport and verifies one blur, two focus calls, final preventScroll, and retained focus. Native Gboard evidence covers a retap with the IME visible and hide with blur. A native same-field retap while the IME is dismissed and focus is retained still needs a physical receipt.",
    ],
    "does not focus a lift-point target outside the drawer": [
      native,
      "The web keeps touchend on the inside field and resolves its lift point to an outside input. Native needs a genuine boundary crossing with both inputs available and measured focus before and after. A renderer cannot get a hit-test result from screen coordinates.",
    ],
    "ignores a keyboard tap whose native target is not an element": [
      browser,
      "The original sends a DOM event whose native target is not an Element and checks that the fallback does not focus. Native event targets are host tags and the provider follows delivered TextInput focus instead of resolving DOM event targets.",
    ],
    "ignores touchend without a lift coordinate": [
      browser,
      "The original delivers a malformed DOM touchend with no lift coordinate, which the web focus code rejects. The native keyboard provider reacts to TextInput focus and keyboard frame delivery and has no touchend coordinate-to-focus path.",
    ],
  }),
];

module.exports = { drawerPlatformGaps };
