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

const cssAnimation = "Requires a CSS animation or transition lifecycle on DOM elements.";
const nativeLabel = "Requires an HTML label's for/implicit association with a browser input.";
const hiddenInput = "Requires the browser-only hidden HTML input and its native DOM events.";
const pointerLock = "Requires the browser Pointer Lock API and a software cursor coupled to it.";
const domHydration =
  "Asserts markup before or after React DOM hydration, including DOM ID linkage.";
const domPointerCapture = "Asserts the DOM Pointer Capture API or its lost-capture lifecycle.";
const unported = "unported-behavior";

const behaviorGaps = [
  ...gaps("checkbox/indicator/CheckboxIndicator.test.tsx", / › animations › /, cssAnimation),
  ...gaps(
    "radio/indicator/RadioIndicator.test.tsx",
    / › animations › |animation finishes/,
    cssAnimation,
  ),
  ...gaps("field/error/FieldError.test.tsx", / › animations › /, cssAnimation),
  ...gaps(
    "checkbox/root/CheckboxRoot.test.tsx",
    / › with native <label> › (should toggle|assigns an input id)/,
    nativeLabel,
  ),
  ...gaps("switch/root/SwitchRoot.test.tsx", / › with native <label> › should toggle/, nativeLabel),
  ...gaps(
    "number-field/root/NumberFieldRoot.test.tsx",
    / › hidden input › (forwards focus|places the caret|keeps a selection)/,
    "Relies on focus delegation and caret selection from a hidden HTML input to a separate visible control.",
  ),
  ...gaps(
    "otp-field/root/OTPFieldRoot.test.tsx",
    / › hidden validation input › | › Form › (renders the hidden|redirects hidden)/,
    hiddenInput,
  ),
  ...gaps(
    "number-field/root/NumberFieldRoot.test.tsx",
    / › hidden input › validates the autofilled value even when the change is canceled$/,
    "Native input edits deliver text without a distinct autofill event; numeric normalization, cancellation and validation from autofill still need a platform-level check.",
    "unported-behavior",
  ),
  ...gaps(
    "number-field/input/NumberFieldInput.test.tsx",
    /warns in development when clipboard text cannot be read|warns without an owner stack when React cannot provide one|reports an unchanged value once when a paste event carries no clipboard data/,
    "Requires clipboard provenance or clipboard-read errors. Core React Native TextInput receives the resulting text after a platform clipboard operation.",
    unported,
  ),
  ...gaps(
    "number-field/root/NumberFieldRoot.test.tsx",
    /includes the reason for wheel scrubbing/,
    "Requires a wheel event on TextInput and a way to prevent native wheel scrolling.",
    unported,
  ),
  ...gaps(
    "number-field/root/NumberFieldRoot.test.tsx",
    /keeps the caret just after the pasted text/,
    "Requires a platform clipboard selection replacement and verification of the resulting native selection range.",
    unported,
  ),
  ...gaps(
    "checkbox/root/CheckboxRoot.test.tsx",
    /sets the native input state when indeterminate|keeps the native input state when checked changes|sets grouped parent native input state/,
    hiddenInput,
  ),
  ...gaps(
    "number-field/scrub-area-cursor/NumberFieldScrubAreaCursor.test.tsx",
    /renders when using mouse input|only renders a cursor for the active scrub area|handles pointer lock denial|does not render after a quick tap when pointer lock resolves later/,
    pointerLock,
  ),
  ...gaps(
    "number-field/scrub-area/NumberFieldScrubArea.gecko.test.tsx",
    /delays releasing the pointer lock/,
    "Requires Gecko pointer-lock release timing and browser mouse clicks.",
  ),
  ...gaps(
    "number-field/scrub-area/NumberFieldScrubArea.test.tsx",
    /visual viewport scale.*pointer lock/,
    pointerLock,
  ),
  ...gaps(
    "number-field/utils/getViewportRect.test.ts",
    /pads the element rect|collapses to the element rect/,
    "Checks a DOM rectangle used by the browser pointer-lock cursor teleportation path.",
  ),
  ...gaps(
    "number-field/utils/getViewportRect.test.ts",
    /uses the visual viewport|falls back to the document element/,
    "Reads browser VisualViewport and document viewport geometry.",
  ),
  ...gaps(
    "number-field/root/NumberFieldRoot.test.tsx",
    / › prop: allowWheelScrub › /,
    "Requires browser WheelEvent axes, modifiers, cancellation or default scrolling.",
  ),
  ...gaps(
    "scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    / › wheel › /,
    "Requires browser wheel dispatch, scroll chaining and cancellation at a DOM scroll boundary.",
  ),
  ...gaps(
    "scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    / › track mouse down › /,
    "Requires canceling a browser mousedown default action to retain document focus.",
  ),
  ...gaps(
    "scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    / › track pointer down › ignores non-primary pointer presses$/,
    "Asserts a secondary mouse button on the DOM pointer event and the unchanged CSS scroll-snap style. The native track uses touch responder events that do not expose a mouse-button field.",
  ),
  ...gaps(
    "scroll-area/thumb/ScrollAreaThumb.test.tsx",
    / › scroll snap › ignores non-primary pointer presses$/,
    "Asserts that a secondary DOM mouse button does not capture a pointer or modify the CSS scroll-snap style. Native touch responders do not expose a button field or DOM capture.",
  ),
  ...gaps(
    "scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    / › scroll snap on track press › /,
    "Requires temporarily disabling CSS scroll-snap during a DOM track press.",
  ),
  ...gaps(
    "scroll-area/thumb/ScrollAreaThumb.test.tsx",
    / › scroll snap › .*viewport scroll snap/,
    "Requires reading and restoring a viewport's CSS scroll-snap-type during pointer capture.",
  ),
  ...gaps(
    "scroll-area/viewport/ScrollAreaViewport.test.tsx",
    / › subtree animations › | › without the Web Animations API › /,
    "Requires DOM subtree animations and the Web Animations API.",
  ),
  ...gaps(
    "scroll-area/root/ScrollAreaRoot.test.tsx",
    /sizing › should not add padding for overlay scrollbars|sizing › accounts for (scrollbar padding|scrollbar margin|thumb margin)/,
    "Requires computed CSS box-model measurements of DOM scrollbars and thumbs.",
  ),
  ...gaps(
    "form/Form.test.tsx",
    / › prop: noValidate › /,
    "Asserts the native HTML form noValidate attribute and browser constraint validation setting.",
  ),
  ...gaps(
    "form/Form.test.tsx",
    /registration-order focus fallback stable across disconnected trees/,
    "Creates disconnected DOM shadow roots and uses their document focus ordering.",
  ),
  ...gaps(
    "otp-field/input/OTPFieldInput.test.tsx",
    /clipboard text cannot be read|clipboard text is unavailable/,
    "Exercises ClipboardEvent.clipboardData availability and exceptions during DOM paste.",
  ),
  ...gaps(
    "field/root/FieldRoot.test.tsx",
    / › .*typeMismatch| › .*type mismatch/,
    "Native TextInput does not provide the HTML email validity flag needed for this constraint combination.",
  ),
  ...gaps(
    "field/root/FieldRoot.test.tsx",
    /custom validity ownership › (keeps|restores|does not restore|does not adopt|ignores|does not write)/,
    "Uses HTML constraint validation to set, read, or restore custom messages on an individual DOM input. TextInput has no setCustomValidity or validationMessage API.",
  ),
  ...gaps(
    "field/root/FieldRoot.test.tsx",
    /should not reset to defaultValue when input value is programmatically changed/,
    "Writes directly to an HTML input's mutable value property before focus. React Native TextInput exposes value through its props or user change events.",
  ),
  ...gaps(
    "field/root/FieldRoot.react17.test.tsx",
    /with the React 17 id fallback › (falls back|allows mount-time)/,
    "The fixture removes React.useId to reach the global-ID branch. Both shipped packages require React 18 or 19, and pinned React Native 0.88.1 requires React ^19.3.0.",
    unported,
  ),
  ...gaps(
    "field/root/FieldRoot.react17.test.tsx",
    /with the React 17 id fallback › reports .*label mismatches without the owner-stack API/,
    "These diagnostics check HTML label tags with the owner-stack API removed. The native Field.Label path uses a registered ID and registered control activation.",
    unported,
  ),
  ...gaps(
    "field/control/FieldControl.test.tsx",
    /validates when Enter does not implicitly submit the form|validates when a disabled submit button blocks implicit submission|validates the latest value when Enter does not submit the form/,
    "Depends on browser Enter keydown and the HTML form's implicit-submission algorithm. Native TextInput submits through submitEditing and its owning Form.",
  ),
  ...gaps(
    "checkbox/root/CheckboxRoot.test.tsx",
    /defers an explicit id until hydration/,
    domHydration,
  ),
  ...gaps(
    "checkbox-group/CheckboxGroup.test.tsx",
    /keeps checkbox ids unique in a shared Field.Root during SSR/,
    domHydration,
  ),
  ...gaps(
    "checkbox-group/CheckboxGroup.test.tsx",
    /ignores a checkbox portaled into another form without a form attribute/,
    "A different HTML form physically contains the portal host and takes ownership of its descendants. A native Modal preserves React form context independently of its presentation host.",
  ),
  ...gaps(
    "field/validity/FieldValidity.test.tsx",
    /defers badInput during required change revalidation/,
    "The HTML number input exposes transient validity.badInput and valueMissing while its rendered value is empty. A React Native TextInput does not expose that browser number-input state.",
  ),
  ...gaps("field/root/FieldRoot.test.tsx", /during SSR|after hydration/, domHydration),
  ...gaps("fieldset/legend/FieldsetLegend.test.tsx", /during SSR|after hydration/, domHydration),
  ...gaps(
    "fieldset/root/FieldsetRoot.test.tsx",
    /sets the native disabled attribute/,
    "Asserts that a disabled HTML fieldset automatically disables an arbitrary raw HTML input descendant.",
  ),
  ...gaps("field/control/FieldControl.test.tsx", /autoFocus is used with SSR/, domHydration),
  ...gaps("otp-field/root/OTPFieldRoot.react17.test.tsx", /during SSR/, domHydration),
  ...gaps(
    "checkbox/root/CheckboxRoot.test.tsx",
    /ignores a hidden input click canceled before React handles it/,
    hiddenInput,
  ),
  ...gaps(
    "switch/root/SwitchRoot.test.tsx",
    /underlying input is toggled|canceled via a hidden input click|able to access the native input/,
    hiddenInput,
  ),
  ...gaps(
    "otp-field/root/OTPFieldRoot.test.tsx",
    /renders a fallback hidden input id/,
    hiddenInput,
  ),
  ...gaps(
    "otp-field/input/OTPFieldInput.test.tsx",
    /applies a native label|when a native label is associated|keeps the shared label on the first slot even if an aria-label is provided/,
    nativeLabel,
  ),
  ...gaps(
    "otp-field/input/OTPFieldInput.test.tsx",
    /commits an IME composition once on compositionend/,
    "The original buffers Safari's accumulating d, dd and ddd changes and commits once at compositionend. React Native TextInput exposes changed text and event count without composition boundaries.",
    unported,
  ),
  ...gaps(
    "otp-field/input/OTPFieldInput.test.tsx",
    /ignores keyboard commands while a composition is buffered/,
    "The original suppresses an iOS Safari Backspace during an active composition and then ends with empty composing text. React Native exposes key and text events without identifying an active composition.",
    unported,
  ),
  ...gaps(
    "number-field/utils/parse.test.ts",
    /returns the number locale details/,
    "Directly inspects private locale metadata that the public TextInput does not expose.",
    unported,
  ),
  ...gaps(
    "slider/utils/getPushedThumbValues.test.ts",
    /allows fractional minimum distances/,
    "Calls the private push helper with an off-grid 1.4 candidate and a fractional step count at step 1. The public native fractional-range test covers an on-grid gesture, while public input still rounds to its configured step.",
    unported,
  ),
  ...gaps(
    "slider/utils/getPushedThumbValues.test.ts",
    /restores pushed thumbs towards their initial value/,
    "Calls the private push helper with an explicit initial-value baseline. The public Slider push interaction intentionally leaves the displaced neighbour where the gesture moved it.",
    unported,
  ),
  ...gaps(
    "slider/utils/resolveThumbCollision.test.ts",
    /uses current values when a controlled range grows/,
    "The private collision call swaps against a new three-value range mid-call and returns index 2. Public Slider invalidates the two-thumb gesture when its controlled range grows.",
    unported,
  ),
  ...gaps(
    "slider/utils/resolveThumbCollision.test.ts",
    /returns a scalar when the live values shrink/,
    "The private collision call receives a one-value intermediate array and returns scalar 30. Public Slider clears the old two-thumb gesture, and the caller's scalar or array value shape remains authoritative.",
    unported,
  ),
  ...gaps(
    "slider/thumb/SliderThumb.test.tsx",
    /disconnects its ResizeObserver when the slider unmounts during the mount measurement/,
    "The original records every DOM ResizeObserver registered for the control and checks cancellation during synchronous mount measurement. Native Slider measures through mounted View onLayout callbacks and creates no ResizeObserver to disconnect.",
    unported,
  ),
  ...gaps(
    "number-field/root/NumberFieldRoot.test.tsx",
    /should set the inputMode to numeric/,
    "The iOS native fixture uses the text keyboard when the default range permits negative values. The equivalent Android keyboard mode is still unverified.",
    unported,
  ),
  ...gaps(
    "slider/control/SliderControl.test.tsx",
    /releases pointer capture when the interaction ends/,
    domPointerCapture,
  ),
  ...gaps(
    "slider/root/SliderRoot.test.tsx",
    /does not set the orientation via appearance for WebKit browsers|shows :focus-visible after keyboard interaction following a pointer press/,
    "Inspects a browser CSS appearance or :focus-visible pseudo-class on a hidden range input.",
  ),
  ...gaps(
    "slider/root/SliderRoot.test.tsx",
    /removes the document touchend listener|should hedge against a dropped mouseup event/,
    "Inspects browser document listeners or synthesizes a mouse event with cleared buttons after an undelivered mouseup.",
  ),
  ...gaps(
    "scroll-area/scrollbar/ScrollAreaScrollbar.test.tsx",
    /synthetic pointer target differs from the native path|native path differs from the synthetic target/,
    "Constructs a DOM event with a composedPath that disagrees with React DOM's synthetic target.",
  ),
  ...gaps(
    "scroll-area/thumb/ScrollAreaThumb.test.tsx",
    /capture was silently dropped|without releasing stale capture/,
    domPointerCapture,
  ),
];

module.exports = { behaviorGaps };
