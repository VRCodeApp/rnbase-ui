import { createModule } from "#patch";

export default createModule(
  "Read modifier keys and button ownership from Android mouse responder events.",
  `import * as React from "react";
import { Platform, TurboModuleRegistry, type TurboModule } from "react-native";

interface MouseModifiers extends TurboModule {
  consumeReleaseModifiers(surface: number, target: number, pointer: number, time: number): number;
  isNonPrimaryPress?(surface: number, target: number, pointer: number, time: number): boolean;
  getPrimaryPressRoute?(surface: number, target: number, pointer: number, time: number): number;
  beginPrimaryMouseDrag?(surface: number, target: number, pointer: number, time: number): boolean;
  getPrimaryMouseDragPath?(surface: number, target: number, pointer: number, time: number, release: boolean): number[];
  beginMenuMouseDrag?(surface: number, target: number, pointer: number, time: number): boolean;
  getMenuMouseReleasePath?(surface: number, target: number, pointer: number, time: number): number[];
  isPrimaryResponderClick?(surface: number, target: number, pointer: number, time: number): boolean;
  isNonPrimaryRelease?(surface: number, target: number, pointer: number, time: number): boolean;
}

let mouse: MouseModifiers | null | undefined;

export function getNativeMouseModifiers() {
  if (mouse === undefined) {
    mouse = TurboModuleRegistry.get<MouseModifiers>("RnbaseMouseModifiers");
  }
  return mouse;
}

type MouseEventData = {
  button?: number;
  pointerType?: string;
  changedTouches?: unknown[];
  targetSurface?: number;
  target?: number;
  identifier?: number;
  timestamp?: number;
  shiftKey?: boolean;
};

export function responderIdentity(value: unknown) {
  const native = value as MouseEventData | null;
  if (!native?.changedTouches?.length ||
      typeof native.targetSurface !== "number" || typeof native.target !== "number" ||
      typeof native.identifier !== "number" || typeof native.timestamp !== "number") return undefined;
  return [native.targetSurface, native.target, native.identifier, native.timestamp] as const;
}

export function isNativeNonPrimaryMousePress(mouse: MouseModifiers | null, event: React.SyntheticEvent) {
  if (!mouse?.isNonPrimaryPress) return false;
  const identity = responderIdentity(event.nativeEvent as MouseEventData);
  return identity ? mouse.isNonPrimaryPress(...identity) : false;
}

export function getNativePrimaryPressRoute(mouse: MouseModifiers | null, event: React.SyntheticEvent) {
  if (!mouse?.getPrimaryPressRoute) return undefined;
  const identity = responderIdentity(event.nativeEvent as MouseEventData);
  const route = identity && mouse.getPrimaryPressRoute(...identity);
  if (route === 1) return "responder";
  if (route === 2) return "pointer";
  return undefined;
}

export function isNativePrimaryResponderClick(mouse: MouseModifiers | null, event: React.SyntheticEvent) {
  if (!mouse?.isPrimaryResponderClick) return false;
  const identity = responderIdentity(event.nativeEvent as MouseEventData);
  return identity ? mouse.isPrimaryResponderClick(...identity) : false;
}

// With the pointer dispatcher off, Pressability delivers a mouse click as a responder release.
export function useResponderMousePress(enabled = true) {
  const mouse = enabled && Platform.OS === "android" ? getNativeMouseModifiers() : null;
  const press = React.useRef<ReturnType<typeof responderIdentity>>(undefined);
  const onTouchStart = React.useCallback((event: React.SyntheticEvent) => {
    press.current = getNativePrimaryPressRoute(mouse, event) === "responder"
      ? responderIdentity(event.nativeEvent as MouseEventData) : undefined;
  }, [mouse]);
  const onTouchCancel = React.useCallback(() => { press.current = undefined; }, []);
  const takeMouse = React.useCallback((event: React.SyntheticEvent) => {
    const start = press.current;
    press.current = undefined;
    const release = responderIdentity(event.nativeEvent as MouseEventData);
    if (!start || !release) return undefined;
    const [surface, target, pointer, downTime] = start;
    const [endSurface, endTarget, endPointer, upTime] = release;
    if (endSurface === surface && endTarget === target && endPointer === pointer && upTime >= downTime) {
      return "mouse";
    }
    return undefined;
  }, []);
  return React.useMemo(() => ({
    touchProps: mouse?.getPrimaryPressRoute ? { onTouchStart, onTouchCancel } : {},
    takeMouse,
  }), [mouse, onTouchStart, onTouchCancel, takeMouse]);
}

export function isNativeNonPrimaryMouseRelease(mouse: MouseModifiers | null, event: React.SyntheticEvent) {
  const native = event.nativeEvent as MouseEventData;
  if (native.pointerType === "mouse" && typeof native.button === "number") return native.button > 0;
  if (!mouse?.isNonPrimaryRelease) return false;
  const identity = responderIdentity(native);
  return identity ? mouse.isNonPrimaryRelease(...identity) : false;
}

export function applyNativeMouseModifiers(mouse: MouseModifiers, event: React.SyntheticEvent) {
  const native = event.nativeEvent as MouseEventData;
  const identity = responderIdentity(native);
  if (!identity || native.shiftKey !== undefined) return;
  const mask = mouse.consumeReleaseModifiers(...identity);
  if (mask < 0) return;
  // Keep the responder event and its cancellation methods. Fabric exposes nativeEvent through a getter.
  Object.defineProperty(event, "nativeEvent", {
    configurable: true,
    enumerable: true,
    writable: true,
    value: { ...native, shiftKey: !!(mask & 1), ctrlKey: !!(mask & 2), altKey: !!(mask & 4), metaKey: !!(mask & 8) },
  });
}
`,
);
