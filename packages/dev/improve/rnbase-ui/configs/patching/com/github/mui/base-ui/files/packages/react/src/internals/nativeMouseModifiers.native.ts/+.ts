import { createModule } from "#patch";

export default createModule(
  "Read modifier keys from the Android mouse release that activated a native choice.",
  `import { TurboModuleRegistry, type TurboModule } from "react-native";

interface MouseModifiers extends TurboModule {
  consumeReleaseModifiers(surface: number, target: number, pointer: number, time: number): number;
}

let mouse: MouseModifiers | null | undefined;

export function getNativeMouseModifiers() {
  if (mouse === undefined) {
    mouse = TurboModuleRegistry.get<MouseModifiers>("RnbaseMouseModifiers");
  }
  return mouse;
}

export function applyNativeMouseModifiers(mouse: MouseModifiers, event: React.SyntheticEvent) {
  const native = event.nativeEvent as {
    changedTouches?: unknown[];
    targetSurface?: number;
    target?: number;
    identifier?: number;
    timestamp?: number;
    shiftKey?: boolean;
  };
  if (!native.changedTouches?.length || native.shiftKey !== undefined ||
      typeof native.targetSurface !== "number" || typeof native.target !== "number" ||
      typeof native.identifier !== "number" || typeof native.timestamp !== "number") return;
  const mask = mouse.consumeReleaseModifiers(native.targetSurface, native.target, native.identifier, native.timestamp);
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
