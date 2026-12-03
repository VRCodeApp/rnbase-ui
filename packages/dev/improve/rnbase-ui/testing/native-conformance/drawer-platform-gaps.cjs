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
    "does not prevent a non-cancelable pointer start": [
      browser,
      "The browser dispatch return value depends on the DOM cancelable flag. React Native's gesture responder negotiation has no equivalent non-cancelable pointerdown contract.",
    ],
    "suppresses a trusted release click that arrives without a preceding pointerdown": [
      browser,
      "The test suppresses pointerdown at window capture and depends on trusted browser microtask checkpoints between click listeners. Android Fabric dispatches a click at the intersection of the down and up hit paths. iOS Fabric checks the initial pointer tree.",
    ],
    "re-enables outside press dismissal after a context menu interrupts swipe-open": [
      browser,
      "The original interrupts an active mouse swipe with a secondary-button move and a DOM contextmenu event. Native responder termination and later outside dismissal have a dedicated test. The right-button contextmenu event has no matching native Drawer input.",
    ],
  }),
  ...gaps(["viewport", "Viewport"], {
    "clears text selection on swipe start": [
      browser,
      "The original clears a document Range on mouse pointerdown. In the mounted Android API 35 replay a primary mouse drag on Popup retains the focused stock Text range inside it through down, movement and release, even as the packed Drawer claims the drag. A direct mouse click on the selected Text collapses its native range.",
    ],
    "preserves text selection outside the popup when a swipe starts": [
      browser,
      "The original checks an external document Range and its selected string. The mounted Android API 35 replay preserves the exact range and focus of stock Text outside Drawer during a real primary mouse drag on Popup. This covers stock Text ownership in the offline replay. The browser document Selection assertion remains browser-only.",
    ],
    "does not clear text selection on touch swipe start": [
      native,
      "The API 36 device replay preserves the highlighted word in stock selectable Text before, during and after a native contact on the Drawer surface, and Android Copy returns that word. Stock Text exposes no renderer selection API. The browser document Range assertion and an iOS regular-text range remain open.",
    ],
    "does not block touchmove on native range inputs": [
      browser,
      "The original uses the browser's standalone input type=range and its touchmove default action. React Native provides no stock range host. The separately mapped packed Slider test checks actual native drag and value commit.",
    ],
    "does not start swiping when adjusting contenteditable selection handles": [
      browser,
      "The original adjusts a selection in a DOM contenteditable host. Native TextInput provides a distinct single-line or multiline control, without the DOM editable region and nested range endpoints under test.",
    ],
    "does not start swiping when adjusting regular text selection handles": [
      native,
      "The API 36 device replay extends a stock selectable Text range across two lines through Android's native handle window, with zero Drawer translation or swiping. The native window owns the contact and emits no renderer touchmove. The browser dispatch-return assertion and iOS regular-text handle route remain open.",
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
