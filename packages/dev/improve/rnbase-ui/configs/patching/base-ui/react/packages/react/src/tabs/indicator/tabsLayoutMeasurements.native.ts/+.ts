import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Measure tab transforms relative to native layout and scrolling ancestors.",
  `import { StyleSheet, type LayoutRectangle, type StyleProp, type ViewStyle } from "react-native";

export interface TabTranslation {
  x: number;
  y: number;
  widthRatio: number;
  heightRatio: number;
}

export function getTabTranslation(style: StyleProp<ViewStyle> | undefined): TabTranslation {
  const none = { x: 0, y: 0, widthRatio: 0, heightRatio: 0 };
  const transform = StyleSheet.flatten(style)?.transform;
  if (!Array.isArray(transform)) return none;

  // Array translations are expressed in the tab's own layout units. Other
  // transforms can change the tab's shape and use its untransformed slot.
  const result = { ...none };
  for (const operation of transform) {
    if ("translateX" in operation && typeof operation.translateX === "number") {
      result.x += operation.translateX;
    } else if ("translateY" in operation && typeof operation.translateY === "number") {
      result.y += operation.translateY;
    } else if (
      "translateX" in operation &&
      typeof operation.translateX === "string" &&
      operation.translateX.endsWith("%")
    ) {
      result.widthRatio += Number.parseFloat(operation.translateX) / 100;
    } else if (
      "translateY" in operation &&
      typeof operation.translateY === "string" &&
      operation.translateY.endsWith("%")
    ) {
      result.heightRatio += Number.parseFloat(operation.translateY) / 100;
    } else {
      return none;
    }
  }
  return Object.values(result).every(Number.isFinite) ? result : none;
}

export interface LayoutHost {
  getBoundingClientRect?: () => LayoutRectangle;
  getNativeScrollRef?: () => LayoutHost | null;
  isConnected?: boolean;
  offsetParent?: LayoutHost | null;
  parentElement?: LayoutHost | null;
  clientLeft?: number;
  clientTop?: number;
  scrollLeft?: number;
  scrollTop?: number;
  scrollWidth?: number;
  scrollHeight?: number;
  tagName?: string;
  measureLayout?: (
    relativeTo: LayoutHost,
    onSuccess: (x: number, y: number, width: number, height: number) => void,
    onFail: () => void,
  ) => void;
}

type LayoutCallback = (rectangle: LayoutRectangle | null) => void;
type ReadLayout = (host: LayoutHost, ancestor: LayoutHost, callback: LayoutCallback) => void;
type SubscribeLayout = (callback: LayoutCallback) => void;
type LayoutUpdate = (read: ReadLayout) => void;

const pendingUpdates = new Set<LayoutUpdate>();
let frame: number | undefined;

function flushLayouts() {
  frame = undefined;
  const updates = [...pendingUpdates];
  pendingUpdates.clear();
  const reads = new Map<LayoutHost, Map<LayoutHost, SubscribeLayout>>();
  const read: ReadLayout = (host, ancestor, callback) => {
    let ancestors = reads.get(host);
    if (!ancestors) {
      ancestors = new Map();
      reads.set(host, ancestors);
    }
    const previous = ancestors.get(ancestor);
    if (previous) {
      previous(callback);
      return;
    }
    const callbacks = [callback];
    let result: LayoutRectangle | null | undefined;
    ancestors.set(ancestor, (listener) => {
      if (result === undefined) callbacks.push(listener);
      else listener(result);
    });
    const finish: LayoutCallback = (rectangle) => {
      result = rectangle;
      callbacks.forEach((listener) => listener(rectangle));
    };
    if (host.measureLayout) {
      host.measureLayout(
        ancestor,
        (x, y, width, height) => {
          finish({ x, y, width, height });
        },
        () => finish(null),
      );
    } else {
      finish(null);
    }
  };
  updates.forEach((update) => update(read));
}

export function requestTabsLayout(update: LayoutUpdate) {
  pendingUpdates.add(update);
  frame ??= requestAnimationFrame(flushLayouts);
}

export function cancelTabsLayout(update: LayoutUpdate) {
  pendingUpdates.delete(update);
  if (!pendingUpdates.size && frame !== undefined) {
    cancelAnimationFrame(frame);
    frame = undefined;
  }
}

function scrollPosition(host: LayoutHost) {
  return { x: host.scrollLeft ?? 0, y: host.scrollTop ?? 0 };
}

const scrollHosts = new Map<LayoutHost, { x: number; y: number; listeners: Set<() => void> }>();
let scrollTimer: ReturnType<typeof setInterval> | undefined;

function sampleScroll() {
  for (const [host, tracked] of scrollHosts) {
    const { x, y } = scrollPosition(host);
    if (tracked.x !== x || tracked.y !== y) {
      tracked.x = x;
      tracked.y = y;
      tracked.listeners.forEach((listener) => listener());
    }
  }
}

export function isScrollHost(host: LayoutHost) {
  return /ScrollView$/i.test(host.tagName ?? "");
}

export function getTabsScrollPosition(host: LayoutHost) {
  return scrollHosts.get(host) ?? scrollPosition(host);
}

export function subscribeToTabsScroll(host: LayoutHost, listener: () => void) {
  let tracked = scrollHosts.get(host);
  if (!tracked) {
    tracked = { ...scrollPosition(host), listeners: new Set() };
    scrollHosts.set(host, tracked);
  }
  tracked.listeners.add(listener);
  // Stock Fabric does not expose imperative native listeners on these refs.
  // Read each real scroll host once per tick, regardless of indicator count.
  scrollTimer ??= setInterval(sampleScroll, 40);
  return () => {
    tracked.listeners.delete(listener);
    if (!tracked.listeners.size) scrollHosts.delete(host);
    if (!scrollHosts.size) {
      clearInterval(scrollTimer);
      scrollTimer = undefined;
    }
  };
}
`,
);
