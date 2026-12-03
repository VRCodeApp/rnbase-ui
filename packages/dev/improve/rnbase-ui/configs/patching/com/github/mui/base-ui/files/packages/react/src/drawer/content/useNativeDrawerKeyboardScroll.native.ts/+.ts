import { createModule } from "#patch";

export default createModule(
  "Measure keyboard and field frames and scroll the owning native view to expose the field.",
  `import * as React from "react";
import { Keyboard, Platform, TextInput, type KeyboardMetrics, type ScrollView } from "react-native";
import { useAnimationFrame } from "@base-ui/utils/useAnimationFrame";
import { useStableCallback } from "@base-ui/utils/useStableCallback";

const VISIBILITY_MARGIN = 8;
const ROUNDING_TOLERANCE = 1;
const MAX_LAYOUT_SAMPLES = 4;
const IOS_KEYBOARD_FRAME_SETTLE_MS = 80;
const scrollHosts = new WeakSet<object>();

type LayoutCheck = { previous?: number[]; remaining: number };

export function useNativeDrawerKeyboardScroll(
  enabled: boolean,
  nativeInsets: boolean,
  paddingBottom: number,
) {
  const ref = React.useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const offset = React.useRef(0);
  const keyboard = React.useRef<KeyboardMetrics | undefined>(undefined);
  const keyboardFrameReadyAt = React.useRef(0);
  const manual = React.useRef(false);
  const dragging = React.useRef(false);
  const alignAfterDrag = React.useRef(false);
  const revision = React.useRef(0);
  const alignAfterSlack = React.useRef<number | null>(null);
  const frame = useAnimationFrame();
  const [slack, setSlack] = React.useState(0);

  const cancel = useStableCallback(() => {
    frame.cancel();
    alignAfterSlack.current = null;
    revision.current += 1;
  });

  const align = useStableCallback((version: number, layout?: LayoutCheck, beforeScroll?: number) => {
    if (!enabled || version !== revision.current) return;
    if (Date.now() < keyboardFrameReadyAt.current) {
      frame.request(() => align(version, layout, beforeScroll));
      return;
    }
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
        if (layout && layout.remaining > 1) {
          const bounds = [y, visibleBottom, overlap, fieldY, fieldHeight];
          const previous = layout.previous;
          if (!previous || bounds.some((value, i) => Math.abs(value - previous[i]) > ROUNDING_TOLERANCE)) {
            frame.request(() => align(version, { previous: bounds, remaining: layout.remaining - 1 }));
            return;
          }
        }

        const nextSlack =
          !nativeInsets && overlap > ROUNDING_TOLERANCE
            ? Math.ceil(overlap) + Math.max(0, VISIBILITY_MARGIN - paddingBottom)
            : 0;
        if (layout && slack !== nextSlack) {
          alignAfterSlack.current = version;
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
            frame.request(() => frame.request(() => align(version, undefined, scrollTop)));
          }
        }
      });
    });
  });

  const schedule = useStableCallback(() => {
    cancel();
    if (enabled) {
      const version = revision.current;
      frame.request(() => {
        if (keyboard.current) {
          // Sample the native focus and keyboard layout until the destination settles.
          align(version, { remaining: MAX_LAYOUT_SAMPLES });
        } else {
          // Let the next native layout deliver focus/keyboard changes before probing.
          frame.request(() => align(version));
        }
      });
    }
  });

  const onFocusChange = useStableCallback(() => {
    manual.current = dragging.current;
    alignAfterDrag.current = dragging.current;
    schedule();
  });

  const onScrollBeginDrag = useStableCallback(() => {
    dragging.current = true;
    manual.current = true;
    alignAfterDrag.current = false;
    cancel();
  });
  const onScrollEndDrag = useStableCallback(() => {
    dragging.current = false;
    if (alignAfterDrag.current) {
      alignAfterDrag.current = false;
      manual.current = false;
      schedule();
    }
  });

  React.useLayoutEffect(() => {
    if (!enabled) {
      setSlack(0);
      return undefined;
    }
    const host = ref.current?.getNativeScrollRef();
    if (host) scrollHosts.add(host);
    const update = (coordinates?: KeyboardMetrics) => {
      // Android can report a visible, undocked IME whose inset minus the navigation bar
      // has zero or negative height. Its screenY does not describe a covered scroll area.
      const next = coordinates && coordinates.height > 0 ? coordinates : undefined;
      const previous = keyboard.current;
      if (next && !previous) {
        // A new keyboard session can reveal the focused field again. Let any
        // active drag finish before moving its ScrollView.
        manual.current = dragging.current;
        alignAfterDrag.current = dragging.current;
      }
      if (!previous || !next) {
        keyboardFrameReadyAt.current = 0;
      } else if (
        Platform.OS === "ios" &&
        (next.screenY !== previous.screenY ||
          next.screenX !== previous.screenX ||
          next.width !== previous.width)
      ) {
        // UIKit can briefly report an intermediate frame when a visible keyboard changes
        // type. Keep the current slack and offset while those frame events arrive.
        keyboardFrameReadyAt.current = Date.now() + IOS_KEYBOARD_FRAME_SETTLE_MS;
      }
      keyboard.current = next;
      if (!next) setSlack(0);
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
    update(Keyboard.metrics());
    return () => {
      cancel();
      show.remove();
      hide.remove();
      change?.remove();
      if (host) scrollHosts.delete(host);
      keyboard.current = undefined;
      keyboardFrameReadyAt.current = 0;
      manual.current = false;
      dragging.current = false;
      alignAfterDrag.current = false;
    };
  }, [cancel, enabled, schedule]);

  React.useLayoutEffect(() => {
    const version = alignAfterSlack.current;
    if (version === null) return;
    alignAfterSlack.current = null;
    // Give the native scrollbar its new content size before sending the command.
    frame.request(() => frame.request(() => align(version)));
  }, [align, frame, slack]);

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
