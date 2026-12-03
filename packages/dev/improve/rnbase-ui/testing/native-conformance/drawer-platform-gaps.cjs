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
      "A 245-point iPhone opening drag on a 200-point panel swiped the area and opened on release. The popup did not move during the gesture, and the backdrop and Indent did not report opening progress or height. The source's three-surface overshoot preview and cleanup remain open.",
    ],
    "opens from the rendered transform distance in either horizontal direction": [
      native,
      "Both iPhone directions already had an open popup after the 70-point release, before the first reported 200-point layout. The longer follow-up contact did not issue another open. The fixture and renderer separately verify threshold behavior after measurement. The source's live transform before release remains open.",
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
      "Drawer dismisses from a fresh outside contact sequence in the native PortalHost renderer. The iPhone runner's Return command operates on a focused input, so an outside button's hardware-keyboard activation without a touch sequence was not delivered.",
    ],
    "allows a later pointerless virtual click to dismiss when the release has no click": [
      native,
      "The browser classifies a pointerless MouseEvent as virtual. The iPhone readily exposes the outside button in AX, but the available selector activation injects a physical touch. A pointerless UIKit accessibility activation and the ensuing nonmodal dismissal remain open.",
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
      "Long-press on plain selectable Text in this iPhone Fabric app showed only a Copy menu. The native paragraph implementation copies the whole string and exposes no selected range to compare before and after the swipe start.",
    ],
    "dismisses when touch starts outside the popup, then continues swiping down inside it": [
      native,
      "On iPhone a real contact reached the native Viewport above the popup at y=320 and ended inside it at y=608 without translation or dismissal. A new drag starting inside produced one swipe close. The original late retargeting and dismissal remain open.",
    ],
    "treats pen interactions on Drawer.Content as non-touch swipes": [
      native,
      "Pointer-only and finger-responder sequences have separate renderer controls. The simulator gesture tool supplies finger contacts and exposes no pen or Pencil source to verify the paired native pen and touch delivery.",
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
      "The iPhone Fabric selectable paragraph displayed a native Copy menu without any paragraph selection handle. Extending the range of an editable TextInput is separately verified and leaves the regular-text handle assertion open.",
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
