import { createModule } from "#patch";

export default createModule(
  "Locate and measure the owning ScrollView to reveal a registered native list item.",
  `import * as React from "react";
import { findNodeHandle, Platform, StyleSheet, UIManager, type ViewStyle } from "react-native";
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { measureNativeRect } from "../../../internals/useNativeAnchoredLayout.native";
import { getMaxScrollOffset, normalizeScrollOffset } from "../../scrollEdges";

interface Metrics {
  x: number;
  offset: number;
  height: number;
  content: number;
}

interface Viewport {
  node: unknown;
  metrics(): Metrics;
  scrollTo(offset: number): void;
}

interface ScrollHost {
  scrollTo?: (position: { x: number; y: number; animated: boolean }) => void;
  getNativeScrollRef?: () => object | null;
}

const mountedViewports = new WeakMap<object, { owner: object; viewport: Viewport }>();
const pending = new WeakMap<object, (invalidate?: boolean) => void>();

export function nativeListHost(style: unknown) {
  const layout = StyleSheet.flatten(style as ViewStyle);
  return typeof layout?.height === "number" || typeof layout?.maxHeight === "number"
    ? ("rn-scroll-view" as "div")
    : "div";
}

export function useNativeListViewport(
  owner: object,
  enabled: boolean,
  onMetrics?: (metrics: Metrics) => void,
) {
  const host = React.useRef<ScrollHost | null>(null);
  const nativeHost = React.useRef<object | null>(null);
  const measuredHost = React.useRef<ScrollHost | null>(null);
  const metrics = React.useRef<Metrics>({ x: 0, offset: 0, height: 0, content: 0 });
  const reportedSize = React.useRef({ height: false, content: false });
  const requestedOffset = React.useRef<number | null>(null);
  const retriedOffset = React.useRef<number | null>(null);
  const reset = React.useCallback(() => {
    metrics.current = { x: 0, offset: 0, height: 0, content: 0 };
    reportedSize.current = { height: false, content: false };
    requestedOffset.current = null;
    retriedOffset.current = null;
  }, []);
  const publish = useStableCallback(() => {
    if (enabled) onMetrics?.(metrics.current);
  });
  const scrollTo = useStableCallback((offset: number) => {
    const node = host.current;
    const { x, height, content } = metrics.current;
    if (!node?.scrollTo || height <= 0) return;
    const y = normalizeScrollOffset(offset, Math.max(0, content - height));
    if (y === metrics.current.offset) return;
    requestedOffset.current = y;
    node.scrollTo({ x, y, animated: false });
    metrics.current.offset = y;
    publish();
  });
  // Asks the host to return to the top even before it has reported a size again.
  const rewind = useStableCallback(() => {
    metrics.current.offset = 0;
    requestedOffset.current = null;
    host.current?.scrollTo?.({ x: 0, y: 0, animated: false });
  });
  const viewport: Viewport = React.useMemo(
    () => ({
      get node() {
        return nativeHost.current ?? host.current;
      },
      metrics: () => metrics.current,
      scrollTo,
    }),
    [scrollTo],
  );
  const ref = React.useCallback(
    (element: HTMLElement | null) => {
      const previous = host.current;
      if (previous) {
        mountedViewports.delete(previous);
        const native = nativeHost.current;
        if (native) mountedViewports.delete(native);
      }
      const node = element as unknown as ScrollHost | null;
      host.current = node?.scrollTo ? node : null;
      nativeHost.current = host.current?.getNativeScrollRef?.() ?? null;
      // A render override can replace its ref callback while the measured host stays mounted.
      if (host.current && measuredHost.current !== host.current) {
        measuredHost.current = host.current;
        reset();
      }
      if (enabled && node?.scrollTo) {
        const entry = { owner, viewport };
        mountedViewports.set(node, entry);
        const native = nativeHost.current;
        if (native) mountedViewports.set(native, entry);
        pending.get(owner)?.();
      }
    },
    [enabled, owner, reset, viewport],
  );

  return {
    ref,
    reset,
    rewind,
    viewport,
    publish,
    props: {
      nestedScrollEnabled: true,
      // The list reveals keyboard highlights itself. Android's automatic focus scroll also
      // runs on hovered rows and can move a partially visible item out from under the pointer.
      scrollsChildToFocus: enabled && Platform.OS === "android" ? false : undefined,
      // Selecting a result should not dismiss the keyboard before its press handler runs.
      keyboardShouldPersistTaps: "handled" as const,
      scrollEventThrottle: 16,
      onLayout(event: LayoutChangeEvent) {
        const { height } = event.nativeEvent.layout;
        const changed = height !== metrics.current.height;
        reportedSize.current.height = true;
        metrics.current.height = height;
        publish();
        pending.get(owner)?.(changed);
      },
      onContentSizeChange(_width: number, height: number) {
        const changed = height !== metrics.current.content;
        reportedSize.current.content = true;
        metrics.current.content = height;
        if (changed) retriedOffset.current = null;
        publish();
        pending.get(owner)?.(changed);
      },
      onScrollBeginDrag() {
        requestedOffset.current = null;
        retriedOffset.current = null;
      },
      onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        const { x, y } = contentOffset;
        metrics.current.x = x;
        metrics.current.offset = y;
        // Scroll events queued before a content-size change can still carry the old bounds.
        if (!reportedSize.current.height && layoutMeasurement) {
          metrics.current.height = layoutMeasurement.height;
        }
        if (!reportedSize.current.content && contentSize) {
          metrics.current.content = contentSize.height;
        }
        publish();
        const requested = requestedOffset.current;
        if (requested === null) return;
        requestedOffset.current = null;
        if (Math.abs(y - requested) <= 1) {
          retriedOffset.current = null;
        } else if (requested !== retriedOffset.current) {
          // Android can clamp a command before its matching Fabric content layout reaches the view.
          retriedOffset.current = requested;
          pending.get(owner)?.(true);
        }
      },
    },
  };
}

function scrollViewAncestor(element: HTMLElement): Viewport | undefined {
  if (!/^(?:RN:)?(?:RCT)?ScrollView$/.test(element.tagName ?? "")) return undefined;
  return {
    node: element,
    metrics: () => ({
      x: element.scrollLeft,
      offset: element.scrollTop,
      height: element.clientHeight,
      content: element.scrollHeight,
    }),
    scrollTo(y) {
      const nativeTag = findNodeHandle(element as unknown as React.Component);
      if (nativeTag != null) {
        UIManager.dispatchViewManagerCommand(nativeTag, "scrollTo", [element.scrollLeft, y, false]);
      }
    },
  };
}

export function findNativeListViewport(
  owner: object,
  start: HTMLElement | null,
  boundary: HTMLElement | null,
  input: HTMLElement | null,
) {
  for (let node = start; node; node = node.parentElement) {
    const managed = mountedViewports.get(node);
    if (managed) return managed.owner === owner ? managed.viewport : undefined;
    if (!boundary && (!input || node.contains?.(input))) break;
    const viewport = scrollViewAncestor(node);
    if (viewport) return viewport;
    if (node === boundary) break;
  }
  return undefined;
}

export function revealNativeListItem(
  viewport: Viewport,
  item: HTMLElement,
  isCurrent: () => boolean,
  onComplete?: () => void,
) {
  measureNativeRect(viewport.node, (bounds) => {
    if (!bounds || bounds.height <= 0 || !isCurrent()) return;
    const { offset } = viewport.metrics();
    measureNativeRect(item, (target) => {
      if (!target || target.height <= 0 || !isCurrent() || viewport.metrics().offset !== offset)
        return;
      const top = target.y - bounds.y;
      const bottom = top + target.height - bounds.height;
      if (top < 0 || bottom > 0) {
        const { content, height } = viewport.metrics();
        if (content < offset + top + target.height - 1) return;
        const max = getMaxScrollOffset(content, height);
        viewport.scrollTo(normalizeScrollOffset(offset + (top < 0 ? top : bottom), max));
      }
      onComplete?.();
    });
  });
}

export function refreshNativeListViewport(owner: object) {
  pending.get(owner)?.();
}

export function registerNativeListViewportRefresh(
  owner: object,
  refresh: (invalidate?: boolean) => void,
) {
  pending.set(owner, refresh);
  return () => {
    if (pending.get(owner) === refresh) pending.delete(owner);
  };
}
`,
);
