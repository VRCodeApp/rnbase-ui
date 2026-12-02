import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Coordinate native number-step presses and value commits.",
  `import { useStableCallback } from "@base-ui/utils/useStableCallback";
import {
  createChangeEventDetails,
  createGenericEventDetails,
} from "../../internals/createBaseUIEventDetails";
import { parseNumber } from "../utils/parse";
import type { IncrementValueParameters } from "../utils/types";
import { useNumberFieldRootContext } from "./NumberFieldRootContext";

export function useNativeNumberFieldStep(syncDirtyText = false) {
  const root = useNumberFieldRootContext();

  return useStableCallback(
    (
      event: Event,
      reason: IncrementValueParameters["reason"],
      direction: IncrementValueParameters["direction"],
      multiplier = 1,
      previous?: number | null,
    ) => {
      const { allowInputSyncRef, formatOptionsRef, state, locale } = root;
      if (state.disabled || state.readOnly) return false;
      const dirty = !allowInputSyncRef.current;
      let currentValue =
        previous ??
        (dirty ? parseNumber(state.inputValue, locale, formatOptionsRef.current) : null);
      allowInputSyncRef.current = true;
      let preserveDirty = dirty;
      if (syncDirtyText && dirty && previous == null && currentValue !== null) {
        // A canceled synchronization leaves the stored value as the base for the step.
        const details = createChangeEventDetails(reason, event as MouseEvent);
        root.setValue(currentValue, details);
        if (details.isCanceled) {
          currentValue = root.valueRef.current;
        } else {
          preserveDirty = false;
        }
      }
      const amount = root.getStepAmount(event as KeyboardEvent) * multiplier;
      const changed = root.incrementValue(amount, { direction, currentValue, event, reason });
      if (!changed && preserveDirty) {
        // Keep dirty text authoritative when a consumer cancels a step.
        allowInputSyncRef.current = false;
      }
      return changed;
    },
  );
}

export function commitNativeNumberFieldStep(
  root: ReturnType<typeof useNumberFieldRootContext>,
  reason: IncrementValueParameters["reason"],
  event: Event,
) {
  root.onValueCommitted(
    root.lastChangedValueRef.current,
    createGenericEventDetails(
      reason,
      event as MouseEvent & KeyboardEvent & PointerEvent & WheelEvent,
    ),
  );
}
`,
);
