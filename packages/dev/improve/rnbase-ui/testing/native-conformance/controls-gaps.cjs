const { join } = require("node:path");
const { findAll, isTest, readSource, testName, upstreamReact } = require("#upstream");

function gaps(file, titles, reason, status = "browser-only") {
  const source = readSource(join(upstreamReact, "src", file));
  const matches = findAll(source, isTest)
    .map(testName)
    .filter((title) => titles.test(title));
  if (!matches.length) throw new Error(`No matching conformance gaps in ${file}: ${titles}`);
  return matches.map((title) => ({ file: `src/${file}`, title, status, reason }));
}

const hiddenInput = "Requires the browser-only hidden HTML input and its native DOM events.";
const scrubCaptureReceipt = "See android-drawer-text-selection/number-field-capture.md.";
const unported = "unported-behavior";

const behaviorGaps = [
  ...gaps(
    "number-field/root/NumberFieldRoot.test.tsx",
    / › hidden input › (forwards focus|places the caret|keeps a selection)/,
    "Relies on focus delegation and caret selection from a hidden HTML input to a separate visible control.",
  ),
  ...gaps(
    "otp-field/root/OTPFieldRoot.test.tsx",
    / › hidden validation input › (renders|omits) | › Form › (renders the hidden|redirects hidden)/,
    hiddenInput,
  ),
  ...gaps(
    "otp-field/root/OTPFieldRoot.test.tsx",
    / › server-side rendering › renders a hidden validation input with the provided length$/,
    "Server output must contain input[name=otp] with minlength=6, maxlength=6, and pattern=\\d{6}. Native OTP registers a value and length constraint with Form and renders only visible TextInputs.",
  ),
  ...gaps(
    "number-field/input/NumberFieldInput.test.tsx",
    /warns in development when clipboard text cannot be read/,
    "Throws SecurityError from the DOM clipboard getter and requires visible 12, an uncanceled paste, and exactly one development warning. Core TextInput receives the text after the system edit and exposes no DOM clipboard getter.",
  ),
  ...gaps(
    "number-field/input/NumberFieldInput.test.tsx",
    /warns without an owner stack when React cannot provide one/,
    "Throws from the DOM clipboard getter with React's captureOwnerStack returning null. Requires one exact development warning with its trailing space. Core TextInput exposes no callback for this failure.",
  ),
  ...gaps(
    "number-field/input/NumberFieldInput.test.tsx",
    /reports an unchanged value once when a paste event carries no clipboard data/,
    "Dispatches a DOM paste event with clipboardData set to null. Requires visible 12 and one input-paste callback with 12. Core TextInput exposes the result of an edit and has no null-clipboard event.",
  ),
  ...gaps(
    "number-field/scrub-area-cursor/NumberFieldScrubAreaCursor.test.tsx",
    /handles pointer lock denial/,
    "Requires a throwing Element.requestPointerLock spy and no cursor. An unacknowledged Android window capture request leaves the public absolute-pointer scrub and decorative cursor active until ordinary release. " +
      scrubCaptureReceipt,
  ),
  ...gaps(
    "number-field/scrub-area-cursor/NumberFieldScrubAreaCursor.test.tsx",
    /does not render after a quick tap when pointer lock resolves later/,
    "Requires the delayed browser Pointer Lock promise and a window pointerup. A stock Android quick mouse click clears the cursor, and a later modeled window capture notice and relative packet leave it absent. " +
      scrubCaptureReceipt,
  ),
  ...gaps(
    "number-field/scrub-area/NumberFieldScrubArea.gecko.test.tsx",
    /delays releasing the pointer lock/,
    "Requires Gecko pointer-lock timing, retained scrubbing immediately after pointer-up, then one commit and cleanup after 20 ms. The separate packed Android mouse replay checks contact and drag release ownership and callbacks in android-drawer-text-selection/number-field-scrub-window.md.",
  ),
  ...gaps(
    "number-field/scrub-area/NumberFieldScrubArea.test.tsx",
    /visual viewport scale.*pointer lock/,
    "Requires changing VisualViewport scale and removing the exact browser window listeners. A modeled Android capture loss produces no React Native lost-capture callback, and a subsequent stock pointer cancel clears the cursor and scrub state. " +
      scrubCaptureReceipt,
  ),
  ...gaps(
    "number-field/utils/getViewportRect.test.ts",
    /uses the visual viewport/,
    "Uses the browser VisualViewport after pinch zoom with an offset origin and independently reduced dimensions.",
  ),
  ...gaps(
    "scroll-area/viewport/ScrollAreaViewport.test.tsx",
    /releases a completed animation target while another animation is paused/,
    "Requires a Blink subtree animation lookup, a paused DOM target and garbage collection through the browser debugging protocol.",
  ),
  ...gaps(
    "form/Form.test.tsx",
    / › prop: noValidate › /,
    "Asserts the native HTML form noValidate attribute and browser constraint validation setting.",
  ),
  ...gaps(
    "otp-field/input/OTPFieldInput.test.tsx",
    /clipboard text cannot be read|clipboard text is unavailable/,
    "Exercises ClipboardEvent.clipboardData availability and exceptions during DOM paste.",
  ),
  ...gaps(
    "field/root/FieldRoot.test.tsx",
    /custom validity ownership › (keeps|restores|does not restore|ignores|does not write)/,
    "Uses HTML constraint validation to set, read, or restore custom messages on an individual DOM input. TextInput has no setCustomValidity or validationMessage API.",
  ),
  ...gaps(
    "field/root/FieldRoot.react17.test.tsx",
    /with the React 17 id fallback › reports .*label mismatches without the owner-stack API/,
    "The original diagnostics compare actual HTML tags with the owner-stack API removed. Native Field.Label uses its registered control to activate or focus and accepts both native hosts.",
  ),
  ...gaps(
    "checkbox-group/CheckboxGroup.test.tsx",
    /ignores a checkbox portaled into another form without a form attribute/,
    "HTML assigns the checkbox to the form containing the portal destination. In the packed React Native Popover.Portal replay, a second Form hosts the checkbox, the source CheckboxGroup still validates and submits its selected value, and the destination Form submits an empty object.",
  ),
  ...gaps(
    "field/validity/FieldValidity.test.tsx",
    /defers badInput during required change revalidation/,
    "The HTML number input exposes transient validity.badInput and valueMissing while its rendered value is empty. A React Native TextInput does not expose that browser number-input state.",
  ),
  ...gaps(
    "checkbox/root/CheckboxRoot.test.tsx",
    /ignores a hidden input click canceled before React handles it/,
    hiddenInput,
  ),
  ...gaps(
    "switch/root/SwitchRoot.test.tsx",
    /underlying input is toggled|canceled via a hidden input click/,
    hiddenInput,
  ),
  ...gaps(
    "otp-field/root/OTPFieldRoot.test.tsx",
    /renders a fallback hidden input id/,
    hiddenInput,
  ),
  ...gaps(
    "otp-field/input/OTPFieldInput.test.tsx",
    /applies a native label to every slot$/,
    "The original associates a raw HTML label through for. The packed Android replay verifies six active Field.Label relationships by exact node identity and verifies that an unrelated stock Text node does not create an implicit association. See android-focus-scope/otp-slot-labels.md.",
  ),
  ...gaps(
    "otp-field/input/OTPFieldInput.test.tsx",
    /does not warn for a first-slot aria-label when a native label is associated$/,
    "The original suppresses the warning through the browser's HTML label association. The native replay verifies warning suppression when Field.Label is registered and one warning when that label is removed while the first-slot aria-label remains. See android-focus-scope/otp-slot-labels.md.",
  ),
  ...gaps(
    "slider/root/SliderRoot.test.tsx",
    /does not set the orientation via appearance for WebKit browsers|shows :focus-visible after keyboard interaction following a pointer press/,
    "Inspects a browser CSS appearance or :focus-visible pseudo-class on a hidden range input.",
  ),
  ...gaps(
    "slider/root/SliderRoot.test.tsx",
    /removes the document touchend listener/,
    "Inspects the removal of a browser document touchend listener.",
  ),
];

module.exports = { behaviorGaps };
