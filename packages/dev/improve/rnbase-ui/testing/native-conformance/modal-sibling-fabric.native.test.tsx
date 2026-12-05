import * as React from "react";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Components/View/ViewNativeComponent", () => ({
  __esModule: true,
  default: "RCTView",
}));

type NativeProps = {
  testID?: string;
  accessibilityElementsHidden?: boolean | null;
  importantForAccessibility?: string | null;
};
type ShadowNode = {
  tag: number;
  instanceHandle: unknown;
  props: NativeProps;
  children: ShadowNode[];
};

const surface = 1;
let committed: ShadowNode[] = [];

function clone(node: ShadowNode, props: NativeProps, children: ShadowNode[]): ShadowNode {
  return { ...node, props: { ...node.props, ...props }, children };
}

// Keep ReactFabric's committed native payloads. The bridge stub substitutes for
// the C++ commit endpoint, while View and the platform prop filtering are real.
Object.assign(globalThis, {
  __turboModuleProxy: (name: string) =>
    name === "NativeDOMCxx"
      ? {
          linkRootNode: () => ({}),
          getParentNode: (node: ShadowNode) =>
            findPath((current) => current.tag === node.tag)?.[1]?.instanceHandle ?? null,
          isConnected: (node: ShadowNode) => !!findPath((current) => current.tag === node.tag),
        }
      : null,
  nativeFabricUIManager: {
    createNode: (
      tag: number,
      _name: string,
      _surface: number,
      props: NativeProps,
      instanceHandle: unknown,
    ) => ({ tag, props, instanceHandle, children: [] }) satisfies ShadowNode,
    cloneNodeWithNewChildren: (node: ShadowNode) => clone(node, {}, []),
    cloneNodeWithNewChildrenAndProps: (node: ShadowNode, props: NativeProps) =>
      clone(node, props, []),
    cloneNodeWithNewProps: (node: ShadowNode, props: NativeProps) =>
      clone(node, props, node.children),
    appendChild(parent: ShadowNode, child: ShadowNode) {
      parent.children.push(child);
    },
    createChildSet: () => [],
    appendChildToSet(set: ShadowNode[], child: ShadowNode) {
      set.push(child);
    },
    completeRoot(_surface: number, children: ShadowNode[]) {
      committed = children;
    },
  },
});

const android = process.env.RNBASE_MODAL_FABRIC_PLATFORM === "android";
const registry = jest.requireActual(
  "react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry",
);
const { default: viewConfig } = android
  ? jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android")
  : jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.ios");
registry.register("RCTView", () => viewConfig);

const { default: renderer } = jest.requireActual(
  "react-native/Libraries/Renderer/shims/ReactFabric",
) as {
  default: {
    render(element: React.ReactNode, tag: number, callback: null, concurrent: boolean): void;
    stopSurface(tag: number): void;
  };
};
const { AlertDialog } =
  require("@rnbase-ui/react/alert-dialog") as typeof import("@rnbase-ui/react/alert-dialog");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { View } = require("react-native") as typeof import("react-native");

function findPath(
  matches: (node: ShadowNode) => boolean,
  siblings = committed,
): ShadowNode[] | undefined {
  for (const node of siblings) {
    if (matches(node)) return [node];
    const path = findPath(matches, node.children);
    if (path) return [...path, node];
  }
  return undefined;
}

const pathTo = (id: string) => findPath((node) => node.props?.testID === id);

function hides(node: ShadowNode) {
  return android
    ? node.props?.importantForAccessibility === "no-hide-descendants"
    : node.props?.accessibilityElementsHidden === true;
}

function expectPathHidden(id: string, hidden: boolean) {
  const path = pathTo(id);
  expect(path).toBeDefined();
  expect(path?.some(hides)).toBe(hidden);
}

async function commit(first: boolean, second: boolean) {
  await React.act(async () => {
    renderer.render(
      <PortalHost>
        <View testID="outside" accessible />
        <View testID="caller" aria-hidden>
          <View testID="caller-child" accessible />
        </View>
        <Dialog.Root open={first}>
          <Dialog.Portal>
            <Dialog.Popup testID="first" initialFocus={false} finalFocus={false} />
          </Dialog.Portal>
        </Dialog.Root>
        <AlertDialog.Root open={second}>
          <AlertDialog.Portal>
            <AlertDialog.Popup testID="second" initialFocus={false} finalFocus={false} />
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </PortalHost>,
      surface,
      null,
      true,
    );
  });
  // Allow the stock exit's animation-frame completion and the portal update to commit.
  await React.act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

afterEach(async () => {
  await React.act(async () => renderer.stopSurface(surface));
});

it("commits managed modal hiding and preserves the caller's independent Fabric prop", async () => {
  await commit(true, false);
  expectPathHidden("outside", true);
  expectPathHidden("first", false);
  await commit(true, true);
  expectPathHidden("first", true);
  expectPathHidden("second", false);
  await commit(false, true);
  expect(pathTo("first")).toBeUndefined();
  expectPathHidden("outside", true);
  expectPathHidden("second", false);
  await commit(false, false);
  expect(pathTo("second")).toBeUndefined();
  expectPathHidden("outside", false);
  expectPathHidden("caller-child", true);
  expect(
    pathTo("caller")
      ?.filter(hides)
      .map((node) => node.props.testID),
  ).toEqual(["caller"]);
});
