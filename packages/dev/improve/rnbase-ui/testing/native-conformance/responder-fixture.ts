import { act } from "@testing-library/react-native";
import type { MeasureOnSuccessCallback } from "react-native";

const { dirname, join } = jest.requireActual<{
  dirname: (path: string) => string;
  join: (...paths: string[]) => string;
}>("node:path");
const jestRequire = require as typeof require & { resolve(name: string): string };
const renderer = join(dirname(jestRequire.resolve("react-native/package.json")), "src/private");
const eventTargetInternals = join(renderer, "webapis/dom/events/internals/EventTargetInternals.js");

export class Target {
  constructor(
    readonly tag: number,
    readonly host: { props: Record<string, unknown> },
    readonly parent: Target | null = null,
  ) {}

  measure(callback: MeasureOnSuccessCallback) {
    // Pressability measures its host to calculate the responder's hit region.
    callback(0, 0, 100, 40, 0, 0);
  }

  contains(candidate: Target) {
    for (let node: Target | null = candidate; node; node = node.parent) {
      if (node === this) return true;
    }
    return false;
  }
}

// Supply host props and ancestry from the test renderer. RN still negotiates and dispatches
// the responder events, including branch-specific responderEnd/Release/Terminate ordering.
export function createResponderDispatcher() {
  jest.doMock(join(renderer, "webapis/dom/nodes/ReadOnlyElement.js"), () => ({
    __esModule: true,
    default: Target,
  }));
  jest.doMock(join(renderer, "webapis/dom/nodes/internals/NodeInternals.js"), () => ({
    getCurrentProps: (target: Target) => target.host.props,
    getNativeElementReference: () => null,
  }));
  jest.doMock(eventTargetInternals, () => ({
    ...jest.requireActual(eventTargetInternals),
    getEventTargetParent: (target: Target) => target.parent,
  }));
  let responder!: {
    processResponderEvent(type: string, target: Target, payload: Record<string, unknown>): void;
    rethrowCaughtError(): void;
  };
  jest.isolateModules(() => {
    responder = jest.requireActual(join(renderer, "renderer/events/ReactNativeResponder.js"));
  });
  return async (
    type: string,
    target: Target,
    changed: Contact[] = [],
    active = changed,
    pointerType?: string,
  ) => {
    await act(() => {
      responder.processResponderEvent(type, target, {
        ...changed[0],
        ...(pointerType && { pointerType }),
        changedTouches: changed,
        touches: active,
      });
      responder.rethrowCaughtError();
    });
  };
}

export function touch(target: Target, identifier: number, x: number) {
  return {
    identifier,
    target: target.tag,
    pageX: x,
    pageY: 0,
    locationX: x,
    locationY: 0,
    timestamp: x,
  };
}

type Contact = ReturnType<typeof touch>;
