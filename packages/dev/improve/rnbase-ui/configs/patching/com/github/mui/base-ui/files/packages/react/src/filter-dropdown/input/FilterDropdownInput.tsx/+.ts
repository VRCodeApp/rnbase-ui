import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, replace, prop, method, kind, after, importFrom, removeProperty } =
      createMenusEdits(root, file);
    after(
      importFrom("react"),
      `
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { makeEventPreventable } from '../../merge-props';
import { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';
import type { BaseUIEvent } from '../../internals/types';
import type { NativeOtpCompositionEvent } from '../../internals/NativeHardwareKeyScope.native';
export interface NativeFilterComposition {
  isActive(): boolean;
  handle(event: NativeOtpCompositionEvent): void;
}`,
    );
    replace(
      "const { render, className, style, id: idProp, disabled, activeItemId, navigationProps, ...elementProps } = componentProps;",
      "const { render, className, style, id: idProp, disabled, activeItemId, navigationProps, onChange: onNativeChange, nativeCompositionRef, ...elementProps } = componentProps;",
    );
    replace(
      "const isComposingRef = React.useRef(false);",
      `const composition = React.useRef<{ accepted: string | null; rejected: boolean } | null>(null);
  const canCompose = context.open && !context.disabled && !disabled &&
    !componentProps.readOnly && componentProps.editable !== false;
  const clearComposition = React.useCallback(() => {
    composition.current = null;
    setComposingValue(null);
  }, []);

  // The existing Android editor scope sends start ahead of the first marked change,
  // and finish even when clearing the composing span leaves the text unchanged.
  const handleNativeComposition = useStableCallback((event: NativeOtpCompositionEvent) => {
    const { phase, text } = event.nativeEvent;
    if (phase === 'start') {
      if (canCompose) composition.current = { accepted: null, rejected: false };
      return;
    }
    const pending = composition.current;
    clearComposition();
    if (phase === 'finish' && canCompose && pending?.accepted === text && !pending.rejected) {
      commitValue(text, event.nativeEvent as unknown as Event);
    }
  });
  useIsoLayoutEffect(() => {
    if (!nativeCompositionRef) return undefined;
    nativeCompositionRef.current = { isActive: () => composition.current !== null, handle: handleNativeComposition };
    return () => { nativeCompositionRef.current = null; };
  }, [nativeCompositionRef, handleNativeComposition]);
  useIsoLayoutEffect(() => {
    if (!canCompose) clearComposition();
  }, [canCompose, clearComposition]);`,
    );
    const hostType = kind(
      "interface_declaration",
      (node) => node.field("name").text() === "FilterDropdownInputHostProps",
      "filter input host props",
    );
    const hostTypeStart = hostType.field("body").range().start.index + 1;
    edits.push({
      startPos: hostTypeStart,
      endPos: hostTypeStart,
      insertedText:
        "\n  nativeCompositionRef?: React.RefObject<NativeFilterComposition | null> | undefined;",
    });
    edits.push(prop("autoCorrect", "'off'").replace("autoCorrect: false"));
    edits.push(prop("spellCheck", "'false'").replace("spellCheck: false"));
    replace(
      "event.key.startsWith('Arrow')",
      "(event.key ?? event.nativeEvent?.key ?? '').startsWith('Arrow')",
    );
    removeProperty(method("onCompositionStart", "isComposingRef.current = true"));
    removeProperty(method("onCompositionEnd", "isComposingRef.current = false"));
    const change = method("onChange", "commitValue($$$ARGS)");
    edits.push(
      change.replace(`onChange(event: React.ChangeEvent<HTMLInputElement>) {
          const baseEvent = event as BaseUIEvent<typeof event>;
          onNativeChange?.(makeEventPreventable(baseEvent));
          const text = (event.nativeEvent as Event & { text?: string }).text;
          if (text === undefined) return;
          const pending = composition.current;
          if (pending) {
            pending.rejected = isNativeEventPrevented(baseEvent);
            if (canCompose && !pending.rejected) {
              pending.accepted = text;
              setComposingValue(text);
            }
          } else if (!baseEvent.baseUIHandlerPrevented) {
            commitValue(text, event.nativeEvent);
          }
        }`),
    );
    return root.commitEdits(edits);
  },
});
