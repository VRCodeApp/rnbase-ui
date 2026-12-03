import { createModule } from "#patch";

export default createModule(
  "Measure keyboard and field frames and scroll the owning native view to expose the field.",
  `import * as React from "react";
import { Keyboard, Platform, TextInput, type KeyboardMetrics, type ScrollView } from "react-native";
import { useAnimationFrame } from "@base-ui/utils/useAnimationFrame";
import { useStableCallback } from "@base-ui/utils/useStableCallback";

const VISIBILITY_MARGIN = 8;
const ROUNDING_TOLERANCE = 1;
const scrollHosts = new WeakSet<object>();

export function useNativeDrawerKeyboardScroll(
  enabled: boolean,
  nativeInsets: boolean,
  paddingBottom: number,
) {
  const ref = React.useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const offset = React.useRef(0);
  const keyboard = React.useRef<KeyboardMetrics | undefined>(undefined);
  const manual = React.useRef(false);
  const dragging = React.useRef(false);
  const revision = React.useRef(0);
  const frame = useAnimationFrame();
  const [slack, setSlack] = React.useState(0);

  const cancel = useStableCallback(() => {
    frame.cancel();
    revision.current += 1;
  });

  const align = useStableCallback((version: number, beforeScroll?: number) => {
    if (!enabled || version !== revision.current) return;
    const scroll = ref.current;
    const container = scroll?.getNativeScrollRef();
    const field = TextInput.State.currentlyFocusedInput();
    const ime = keyboard.current;
    const inner = scroll?.getInnerViewRef();
    if (!scroll || !container || !field || !ime || !inner?.contains?.(field)) {
      setSlack(0);
      return;
    }
    for (
      let parent = field.parentElement;
      parent && parent !== inner;
      parent = parent.parentElement
    ) {
      if (scrollHosts.has(parent)) {
        setSlack(0);
        return;
      }
    }

    container.measureInWindow((x, y, width, height) => {
      field.measureInWindow((fieldX, fieldY, fieldWidth, fieldHeight) => {
        if (
          version !== revision.current ||
          TextInput.State.currentlyFocusedInput() !== field ||
          ref.current !== scroll
        ) {
          return;
        }
        const overlapsHorizontally =
          fieldX < ime.screenX + ime.width && fieldX + fieldWidth > ime.screenX;
        if (!width || !height || !fieldHeight || !overlapsHorizontally) {
          setSlack(0);
          return;
        }

        const bottom = y + height;
        const visibleBottom = Math.min(bottom, ime.screenY);
        if (visibleBottom <= y) {
          setSlack(0);
          return;
        }
        // The measured overlap is zero when the host window or the stock ScrollView has
        // already moved above the keyboard. A covered tail needs enough content to scroll.
        const overlap = bottom - visibleBottom;
        const nextSlack =
          !nativeInsets && overlap > ROUNDING_TOLERANCE
            ? Math.ceil(overlap) + Math.max(0, VISIBILITY_MARGIN - paddingBottom)
            : 0;
        if (slack !== nextSlack) {
          setSlack(nextSlack);
          return;
        }

        const fieldBottom = fieldY + fieldHeight;
        let delta = 0;
        const margin = Math.min(
          VISIBILITY_MARGIN,
          Math.max(0, (visibleBottom - y - fieldHeight) / 2),
        );
        if (fieldY < y - ROUNDING_TOLERANCE) {
          delta = fieldY - y - margin;
        } else if (fieldBottom > visibleBottom + ROUNDING_TOLERANCE) {
          delta = Math.min(fieldBottom - visibleBottom + margin, fieldY - y);
        }
        if (!manual.current && Math.abs(delta) > ROUNDING_TOLERANCE) {
          const scrollTop = container.scrollTop ?? offset.current;
          const target = Math.max(0, scrollTop + delta);
          if (
            Math.abs(target - scrollTop) <= ROUNDING_TOLERANCE ||
            (beforeScroll != null && Math.abs(scrollTop - beforeScroll) > ROUNDING_TOLERANCE)
          ) {
            return;
          }
          scroll.scrollTo({ y: target, animated: false });
          if (beforeScroll == null) {
            // A native focus reveal can cancel a simultaneous scroll command. Re-measure
            // once after giving the host a chance to report scroll progress.
            frame.request(() => frame.request(() => align(version, scrollTop)));
          }
        }
      });
    });
  });

  const schedule = useStableCallback(() => {
    cancel();
    if (enabled) {
      const version = revision.current;
      // Read the final screen geometry after the native focus/keyboard layout has committed.
      frame.request(() => frame.request(() => align(version)));
    }
  });

  const onFocusChange = useStableCallback(() => {
    manual.current = dragging.current;
    schedule();
  });

  const onScrollBeginDrag = useStableCallback(() => {
    dragging.current = true;
    manual.current = true;
    cancel();
  });
  const onScrollEndDrag = useStableCallback(() => {
    dragging.current = false;
  });

  React.useLayoutEffect(() => {
    if (!enabled) {
      setSlack(0);
      return undefined;
    }
    const host = ref.current?.getNativeScrollRef();
    if (host) scrollHosts.add(host);
    keyboard.current = Keyboard.metrics() ?? undefined;
    const update = (coordinates?: KeyboardMetrics) => {
      keyboard.current = coordinates;
      if (!coordinates) setSlack(0);
      schedule();
    };
    const show = Keyboard.addListener("keyboardDidShow", (event) => update(event.endCoordinates));
    const hide = Keyboard.addListener("keyboardDidHide", () => update());
    const change =
      Platform.OS === "ios"
        ? Keyboard.addListener("keyboardDidChangeFrame", (event) => {
            if (Keyboard.isVisible()) update(event.endCoordinates);
          })
        : null;
    schedule();
    return () => {
      cancel();
      show.remove();
      hide.remove();
      change?.remove();
      if (host) scrollHosts.delete(host);
      keyboard.current = undefined;
      manual.current = false;
      dragging.current = false;
    };
  }, [cancel, enabled, schedule]);

  React.useLayoutEffect(() => {
    schedule();
  }, [schedule, slack]);

  return {
    ref,
    offset,
    slack: enabled ? slack : 0,
    schedule,
    onFocusChange,
    onScrollBeginDrag,
    onScrollEndDrag,
  };
}
`,
);
