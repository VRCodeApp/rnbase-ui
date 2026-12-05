import { createModule } from "#patch";

export default createModule(
  "Read modifier keys and button ownership from Android mouse responder releases.",
  `import { TurboModuleRegistry, type TurboModule } from "react-native";

interface MouseModifiers extends TurboModule {
  consumeReleaseModifiers(surface: number, target: number, pointer: number, time: number): number;
  isNonPrimaryRelease?(surface: number, target: number, pointer: number, time: number): boolean;
}

let mouse: MouseModifiers | null | undefined;

export function getNativeMouseModifiers() {
  if (mouse === undefined) {
    mouse = TurboModuleRegistry.get<MouseModifiers>("RnbaseMouseModifiers");
  }
  return mouse;
}

type Release = {
  button?: number;
  pointerType?: string;
  changedTouches?: unknown[];
  targetSurface?: number;
  target?: number;
  identifier?: number;
  timestamp?: number;
  shiftKey?: boolean;
};

function releaseIdentity(native: Release) {
  if (!native.changedTouches?.length ||
      typeof native.targetSurface !== "number" || typeof native.target !== "number" ||
      typeof native.identifier !== "number" || typeof native.timestamp !== "number") return undefined;
  return [native.targetSurface, native.target, native.identifier, native.timestamp] as const;
}

export function isNativeNonPrimaryMouseRelease(mouse: MouseModifiers | null, event: React.SyntheticEvent) {
  const native = event.nativeEvent as Release;
  if (native.pointerType === "mouse" && typeof native.button === "number") return native.button > 0;
  if (!mouse?.isNonPrimaryRelease) return false;
  const identity = releaseIdentity(native);
  return identity ? mouse.isNonPrimaryRelease(...identity) : false;
}

export function applyNativeMouseModifiers(mouse: MouseModifiers, event: React.SyntheticEvent) {
  const native = event.nativeEvent as Release;
  const identity = releaseIdentity(native);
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
