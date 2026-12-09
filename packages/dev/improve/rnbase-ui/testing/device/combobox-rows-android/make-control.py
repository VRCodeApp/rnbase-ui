"""Pack a React tarball with one behavior deliberately broken."""
import argparse
import io
import tarfile
from pathlib import Path

NATIVE = "package/dist/native/"
AUTOCOMPLETE = NATIVE + "autocomplete/root/AutocompleteRoot.native.js"
DISMISS = NATIVE + "combobox/utils/ComboboxInternalDismissButton.native.js"
INPUT = NATIVE + "combobox/input/ComboboxInput.native.js"
REMOVE = NATIVE + "combobox/chip-remove/ComboboxChipRemove.native.js"
ROOT = NATIVE + "combobox/root/AriaCombobox.native.js"
ITEM = NATIVE + "combobox/item/ComboboxItem.native.js"
UTILS = NATIVE + "combobox/utils/nativeCombobox.native.js"
STORE = NATIVE + "utils/popups/value-popup/ValuePopupStore.js"
TRIGGER = NATIVE + "combobox/trigger/ComboboxTrigger.native.js"
CHOICE_LABEL = NATIVE + "internals/labelable-provider/resolveNativeChoiceLabel.native.js"
KEY_SCOPE = NATIVE + "internals/NativeHardwareKeyScope.native.js"
PORTAL = NATIVE + "utils/popups/portal/NativePortalHost.native.js"
CHECKBOX = NATIVE + "checkbox/root/CheckboxRoot.native.js"
SWITCH = NATIVE + "switch/root/SwitchRoot.native.js"
RADIO = NATIVE + "radio/root/RadioRoot.native.js"
GROUP = NATIVE + "radio-group/RadioGroup.native.js"
COMPOSITE = NATIVE + "internals/composite/root/useCompositeRoot.native.js"
COMPOSITE_ITEM = NATIVE + "internals/composite/item/useCompositeItem.native.js"
DIALOG = "package/android/src/main/java/com/rnbaseui/keyboard/RnbaseDialogKeyboard.java"

CONTROLS = {
    # The trigger loses its relation to the label.
    "no-label-relation": {TRIGGER: [("'aria-labelledby': ariaLabelledBy,", "")]},
    # A press that is not a pointer press no longer focuses the input.
    "no-reader-focus": {TRIGGER: [(
        "store.context.forceMount();\n                        if (!inputInsidePopup) {\n"
        "                            store.context.inputRef.current?.focus();\n                        }",
        "store.context.forceMount();")]},
    # A resolved or changed selection takes the highlight, focused or not.
    "restore-selected": {ROOT: [(
        "if (open && (!closeQueryReleased || !hasItems)) {",
        "if (open && hasItems && flatFilteredValues.includes(selectedValue)) {\n"
        "            setIndices({ activeIndex: flatFilteredValues.indexOf(selectedValue) });\n"
        "        }\n"
        "        if (open && (!closeQueryReleased || !hasItems)) {")]},
    # A single selection leaves the popup open.
    "keep-dialog-open": {ROOT: [(
        "return;\n            }\n            store.setOpen(false, eventDetails);\n        }\n    });",
        "return;\n            }\n        }\n    });")]},
    # Opening and positioner changes no longer restore a cleared anchor.
    "no-anchor-restore": {STORE: [(
        "this.getAnchorElement(previous) ||\n"
        "            popupStoreSelectors.open(newState) !== popupStoreSelectors.open(previous) ||\n"
        "            newState.positionerElement !== previous.positionerElement) {",
        "this.getAnchorElement(previous)) {")]},
    # Every item release commits, with or without a drag.
    "release-commits": {UTILS: [("if (!drag)\n        return false;\n    const startedOnItem",
                                 "if (!drag)\n        return true;\n    const startedOnItem")]},
    # A release after the popup closed under the press still commits.
    "commit-after-close": {ITEM: [("if (closedUnderPress) {", "if (false) {")]},
    # A drag released on an item never commits.
    "no-drag-commit": {UTILS: [("if (startedOnItem)\n        return false;", "return false;")]},
    # A close keeps the item whose press never released.
    "stale-press": {ROOT: [("pointerDownItemRef.current = null;\n            clearNativeComboboxOpeningDrag(store);",
                            "clearNativeComboboxOpeningDrag(store);")]},
    # Android takes no scroll hold.
    "no-scroll-hold": {PORTAL: [("module.hold(tag);", "")]},
    # The scroll hold is never released.
    "keep-scroll-hold": {PORTAL: [("return () => module.release(tag);", "return () => { };")]},
    # A popup of any width takes the scroll hold.
    "lock-any-width": {PORTAL: [("popupWidth >= viewportWidth - VIEWPORT_WIDTH_TOLERANCE))", "popupWidth > 0))")]},
    # Inline completion ignores readOnly.
    "readonly-fill": {AUTOCOMPLETE: [("&& !props.readOnly;", ";")]},
    # The key scope claims Home and End from the editor.
    "claim-home-end": {INPUT: [("const hardwareKeys = [];", "const hardwareKeys = ['Home', 'End'];")]},
    # Removing the highlighted chip item keeps the highlight.
    "keep-highlight": {REMOVE: [("if (removedIndex !== -1 && activeIndex === removedIndex) {", "if (false) {")]},
    # The modal Tab loop visits controls registered as excluded from keyboard traversal. Needs a new APK.
    "visit-excluded": {DIALOG: [("&& !RnbaseHardwareKeyScope.skipsKeyboardTab(next) && requestFocus", "&& requestFocus")]},
    # Dismiss buttons lose their accessibility traversal hints, falling back to position order.
    "no-dismiss-traversal": {DISMISS: [(
        "const { registration } = useNativeButtonKeyboard(dismissRef, false, true, false, traversal);",
        "const { registration } = useNativeButtonKeyboard(dismissRef, false, true);")]},
    # Choice controls lose their label associations.
    "no-choice-label": {
        CHECKBOX: [
            ("accessibilityLabel: explicitLabel.accessibilityLabel,", "accessibilityLabel: undefined,"),
            ('"aria-labelledby": ownsControlId && !explicitLabel.label ? labelId : undefined,', '"aria-labelledby": undefined,'),
        ],
        SWITCH: [
            ("accessibilityLabel: explicitLabel.accessibilityLabel,", "accessibilityLabel: undefined,"),
            ('"aria-labelledby": explicitLabel.label ? undefined : labelId,', '"aria-labelledby": undefined,'),
        ],
        RADIO: [
            ("accessibilityLabel: explicitLabel.accessibilityLabel,", "accessibilityLabel: undefined,"),
            ('"aria-labelledby": ownsControlId && !explicitLabel.label ? labelId : undefined,', '"aria-labelledby": undefined,'),
        ],
    },
    # Enter on a Checkbox no longer submits its form.
    "no-enter-submit": {CHECKBOX: [("nativeForm?.submitDefault(event);", "")]},
    # The key activation of Checkbox and Switch dispatches nothing.
    "dead-choice-activation": {KEY_SCOPE: [(
        "export function useNativeChoiceKeyboard(targetRef, enabled) {\n"
        "    const scopeRef = React.useRef(null);\n"
        "    const activate = React.useCallback((event) => {\n"
        "        dispatchLinkedButtonActivation(scopeRef.current, nativeHardwareMenuTag(targetRef.current), event);",
        "export function useNativeChoiceKeyboard(targetRef, enabled) {\n"
        "    const scopeRef = React.useRef(null);\n"
        "    const activate = React.useCallback((event) => {")]},
    # Radio stops routing arrow keys through the hardware key scope.
    "no-radio-arrows": {
        RADIO: [(
            'const radioArrowKeys = [\n'
            '    "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight",\n'
            '    "Shift+ArrowDown", "Shift+ArrowUp", "Shift+ArrowLeft", "Shift+ArrowRight",\n'
            '];',
            "const radioArrowKeys = [];",
        )],
    },
    # Composite navigation ignores Ctrl/Alt/Meta modifiers.
    "allow-ignored-radio-arrow": {
        COMPOSITE: [(
            "if (Object.entries(modifiers).some(([modifier, prop]) => keyEvent[prop] && !modifierKeys.includes(modifier))) {",
            "if (false) {",
        )],
    },
    # Arrow keys can move to a disabled radio.
    "navigate-disabled": {COMPOSITE: [(
        "const eligible = elements.flatMap((element, index) => canNavigate(element, index) ? [index] : []);",
        "const eligible = elements.flatMap((element, index) => element ? [index] : []);")]},
    # The checked radio is not preferred when the group picks its tab stop.
    "ignore-checked-stop": {COMPOSITE: [(
        "const next = active?.index ?? Math.max(fallback, 0);",
        "const next = Math.max(fallback, 0);")]},
    # Removing the highlighted radio falls back past the checked one.
    "removal-ignores-checked": {COMPOSITE: [(
        "const next = active?.index ?? Math.max(fallback, 0);",
        "const next = highlightedElement.current && trackedIndex === -1\n"
        "            ? Math.max(fallback, 0)\n"
        "            : active?.index ?? Math.max(fallback, 0);")]},
    # An associated label wins over an explicit name.
    "label-over-aria": {CHOICE_LABEL: [("label: label?.trim() ? label : undefined,", "label: undefined,")]},
    # Blank explicit names override the associated label instead of being ignored.
    "keep-blank-aria-label": {CHOICE_LABEL: [("label: label?.trim() ? label : undefined,", "label,")]},
    # Android retains the stale content description after the associated label unmounts.
    "stale-android-label": {CHOICE_LABEL: [(
        'accessibilityLabel: associatedLabel ?? (Platform.OS === "android" ? "" : undefined),',
        "accessibilityLabel: associatedLabel,",
    )]},
    # Disabled group items remain focusable on Tab traversal.
    "disabled-group-tabbable": {COMPOSITE_ITEM: [(
        "(!metadata?.disabled || metadata.focusableWhenDisabled === true ||",
        "(true || metadata.focusableWhenDisabled === true ||",
    )]},
    # Disabled radio excludes explicit tabIndex from Tab traversal.
    "ignore-disabled-tabindex": {RADIO: [(
        ": componentProps.tabIndex < 0)",
        ": true)",
    )]},
    # Disabled checked radio does not keep focusableWhenActive.
    "skip-disabled-checked-stop": {RADIO: [(
        "const focusableWhenActive = Boolean(checked && group && !group.disabled);",
        "const focusableWhenActive = false;",
    )]},
    # Re-enabling a focused disabled radio no longer restores Field focus.
    "no-reenable-field-focus": {RADIO: [(
        "if (!disabled && control && isFocusedControl?.(control)) {\n            setFocused(true);\n        }",
        "if (false) {\n            setFocused(true);\n        }",
    )]},
    # The radio group stops taking Field.Description text as its hint.
    "no-group-description-hint": {GROUP: [(
        "field.validation.getValidationProps(disabled, props)", "props")]},
    # A radio stops taking Field.Description text as its hint, from both of its sources.
    "no-radio-description-hint": {RADIO: [
        ("...(hint && { accessibilityHint: hint }),", ""),
        ("(props) => field.validation.getValidationProps(disabled, props)", "(props) => props")]},
}

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("control", choices=CONTROLS)
parser.add_argument("source", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
edits = dict(CONTROLS[args.control])
with tarfile.open(args.source) as source, tarfile.open(args.output, "w:gz") as output:
    for member in source.getmembers():
        data = source.extractfile(member).read() if member.isfile() else None
        for before, after in edits.pop(member.name, ()):
            text = data.decode()
            if text.count(before) != 1:
                raise SystemExit(f"Expected one {before!r} in {member.name}")
            data = text.replace(before, after).encode()
            member.size = len(data)
        output.addfile(member, None if data is None else io.BytesIO(data))
if edits:
    raise SystemExit(f"Members not found: {list(edits)}")
