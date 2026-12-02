import { act } from "@testing-library/react-native";
import { Platform } from "react-native";
import type { TestInstance } from "test-renderer";

type TouchType = "topTouchStart" | "topTouchMove" | "topTouchEnd" | "topTouchCancel";
type Instance = {
  contains(other: Instance): boolean;
  [key: symbol]: () => Instance | null;
  measure(receive: (...layout: number[]) => void): void;
};
type Touch = {
  identifier: number;
  timestamp: number;
  target: Instance;
  pageX: number;
  pageY: number;
  locationX: number;
  locationY: number;
};

/**
 * Send bridge touch payloads through React Native's stock dispatch and PanResponder.
 * The adapter supplies Fabric public instances, committed host props and their parent tree.
 */
export function createNativeTouchDispatcher() {
  const { createPublicInstance, dispatchNativeEvent } = jest.requireActual(
    "react-native/react-private-interface",
  ) as {
    createPublicInstance(tag: number, viewConfig: object, handle: object, document: null): Instance;
    dispatchNativeEvent(instance: Instance, type: TouchType, payload: object): void;
  };
  const resolve = (require as typeof require & { resolve(name: string): string }).resolve;
  const reactNativeManifest = resolve("react-native/package.json");
  const { EVENT_TARGET_GET_THE_PARENT_KEY: parentKey } = jest.requireActual(
    reactNativeManifest.replace(
      /package\.json$/,
      "src/private/webapis/dom/events/internals/EventTargetInternals.js",
    ),
  ) as { EVENT_TARGET_GET_THE_PARENT_KEY: symbol };
  const registry = jest.requireActual(
    "react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry",
  );
  const { default: viewConfig } = jest.requireActual(
    Platform.OS === "android"
      ? "react-native/Libraries/NativeComponent/BaseViewConfig.android"
      : "react-native/Libraries/NativeComponent/BaseViewConfig.ios",
  );
  const eventTypes = ["topTouchStart", "topTouchMove", "topTouchEnd", "topTouchCancel"] as const;
  for (const type of eventTypes) {
    registry.customBubblingEventTypes[type] ??= viewConfig.bubblingEventTypes[type];
  }
  const instances = new WeakMap<TestInstance, Instance>();
  const touches = new Map<number, Touch>();
  let timestamp = 100;
  let tag = 1;

  function instance(node: TestInstance): Instance {
    const existing = instances.get(node);
    if (existing) return existing;

    const parent = node.parent ? instance(node.parent) : null;
    const handle = {
      stateNode: {
        node: null,
        canonical: {
          get currentProps() {
            return node.props;
          },
        },
      },
    };
    const host = createPublicInstance(tag++, viewConfig, handle, null);
    host[parentKey] = () => parent;
    host.contains = (other) => {
      for (let ancestor: Instance | null = other; ancestor; ancestor = ancestor[parentKey]()) {
        if (ancestor === host) return true;
      }
      return false;
    };
    host.measure = (receive) => receive(0, 0, 200, 200, 0, 0);
    instances.set(node, host);
    return host;
  }

  return async (node: TestInstance, type: TouchType, x: number, y: number, identifier = 0) => {
    const target = instance(node);
    const touch = {
      identifier,
      timestamp: (timestamp += 16),
      target,
      pageX: x,
      pageY: y,
      locationX: x,
      locationY: y,
    };
    if (type === "topTouchEnd" || type === "topTouchCancel") {
      touches.delete(identifier);
    } else {
      touches.set(identifier, touch);
    }
    await act(() =>
      dispatchNativeEvent(target, type, {
        ...touch,
        touches: [...touches.values()],
        changedTouches: [touch],
      }),
    );
  };
}
