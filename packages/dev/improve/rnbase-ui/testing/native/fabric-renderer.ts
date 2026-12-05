import * as React from "react";
import type {
  MeasureInWindowOnSuccessCallback,
  MeasureOnSuccessCallback,
  View,
  ViewProps,
  ViewStyle,
} from "react-native";

type FabricNode = {
  readonly firstChild: FabricNode | null;
  readonly isConnected: boolean;
  readonly nodeType: number;
  readonly nodeValue: string | null;
  readonly ownerDocument: FabricDocument | null;
  readonly parentNode: FabricNode | null;
  getRootNode(): FabricNode;
};
export type FabricHost = React.ComponentRef<typeof View> &
  FabricNode & { readonly id: string; readonly tagName: string };
export type FabricDocument = FabricNode & {
  readonly documentElement: FabricHost;
  getElementById(id: string): FabricHost | null;
};
type ShadowNode = {
  tag: number;
  surface: number;
  name: string;
  props: {
    nativeID?: string;
    testID?: string;
    onLayout?: boolean;
    text?: string;
    accessibilityState?: ViewProps["accessibilityState"];
    focusable?: ViewProps["focusable"];
    opacity?: number;
    borderWidth?: number;
    borderTopWidth?: number;
    borderRightWidth?: number;
    borderBottomWidth?: number;
    borderLeftWidth?: number;
    transform?: ViewStyle["transform"];
  } | null;
  handle: object;
  children: ShadowNode[];
};

const { dirname, join } = require("node:path") as {
  dirname: (path: string) => string;
  join: (...paths: string[]) => string;
};
const nativeRequire = require as typeof require & { resolve(name: string): string };
const nativePackage = dirname(nativeRequire.resolve("react-native/package.json"));

function findNode<Match>(
  node: ShadowNode,
  match: (candidate: ShadowNode, parent: ShadowNode | null) => Match | undefined,
  parent: ShadowNode | null = null,
): Match | undefined {
  const found = match(node, parent);
  if (found !== undefined) return found;
  for (const child of node.children) {
    const nested = findNode(child, match, node);
    if (nested !== undefined) return nested;
  }
  return undefined;
}

export function createFabricHarness({
  viewFocus = false,
  imperativeEvents = false,
  getBoundingClientRect = () => [0, 0, 0, 0],
  getMeasureRect = getBoundingClientRect,
  measureInWindow = (node, callback) => callback(...getBoundingClientRect(node)),
  getInnerSize,
  onCommit,
}: {
  viewFocus?: boolean;
  imperativeEvents?: boolean;
  getBoundingClientRect?: (node: ShadowNode) => [number, number, number, number];
  getMeasureRect?: (node: ShadowNode) => [number, number, number, number];
  measureInWindow?: (node: ShadowNode, callback: MeasureInWindowOnSuccessCallback) => void;
  getInnerSize?: (node: ShadowNode) => [number, number];
  onCommit?: (surface: number) => void;
} = {}) {
  // React Native's componentNameByReactViewName and DOM::getTagName use renderer
  // names even when JavaScript creates the host through a legacy view manager.
  const componentNames: Record<string, string> = {
    Text: "Paragraph",
    SelectableText: "SelectableParagraph",
    VirtualText: "Text",
    ImageView: "Image",
    AndroidHorizontalScrollView: "ScrollView",
    RKShimmeringView: "ShimmeringView",
    RefreshControl: "PullToRefreshView",
    ScrollContentView: "View",
    MultilineTextInputView: "TextInput",
    SinglelineTextInputView: "TextInput",
    AndroidTextInput: "TextInput",
    AndroidSwitch: "Switch",
  };
  const roots = new Map<number, ShadowNode>();
  const capturedPointers = new Map<number, number>();
  let dispatchEvent: (target: object, type: string, event: object) => void;
  const dispatchCommand = jest.fn<void, [node: ShadowNode, name: string, args: unknown[]]>();
  const setIsJSResponder = jest.fn<void, [ShadowNode, boolean, boolean]>();

  function currentNode(reference: ShadowNode) {
    const root = roots.get(reference.surface);
    return root && findNode(root, (node) => (node.tag === reference.tag ? node : undefined));
  }

  function descendantText(node: ShadowNode): string {
    if (node.name === "RCTRawText") return node.props?.text ?? "";
    return node.children.map(descendantText).join("");
  }

  function parentNode(reference: ShadowNode) {
    const root = roots.get(reference.surface);
    return (
      root && findNode(root, (node, parent) => (node.tag === reference.tag ? parent : undefined))
    );
  }

  // The document has an empty path. Its root element is child zero.
  function documentPath(reference: ShadowNode | number): number[] | undefined {
    const surface = typeof reference === "number" ? reference : reference.surface;
    const root = roots.get(surface);
    if (!root) return undefined;
    if (typeof reference === "number") return [];

    function search(node: ShadowNode, path: number[]): number[] | undefined {
      if (node.tag === referenceTag) return path;
      for (const [index, child] of node.children.entries()) {
        const found = search(child, [...path, index]);
        if (found) return found;
      }
      return undefined;
    }
    const referenceTag = reference.tag;
    return search(root, [0]);
  }

  function clone(node: ShadowNode, props: ShadowNode["props"], children: ShadowNode[]): ShadowNode {
    return { ...node, props: { ...node.props, ...props }, children };
  }

  // Retain the commits from ReactFabric and supply the NativeDOMCxx responses
  // from that tree. All public instances, getters and instance-handle resolution
  // come from the installed React Native modules.
  const nativeDOM = {
    getInnerSize,
    getBoundingClientRect,
    measure(node: ShadowNode, callback: MeasureOnSuccessCallback) {
      const [x, y, width, height] = getMeasureRect(node);
      const parent = parentNode(node);
      const [parentX = 0, parentY = 0] = parent ? getMeasureRect(parent) : [];
      callback(x - parentX, y - parentY, width, height, x, y);
    },
    measureInWindow,
    getOffset(node: ShadowNode) {
      const [x, y] = getBoundingClientRect(node);
      const parent = parentNode(node);
      const [originX = 0, originY = 0] = parent ? getBoundingClientRect(parent) : [];
      return [parent?.handle ?? null, y - originY, x - originX];
    },
    getBorderWidth(node: ShadowNode) {
      const {
        borderWidth = 0,
        borderTopWidth,
        borderRightWidth,
        borderBottomWidth,
        borderLeftWidth,
      } = currentNode(node)?.props ?? {};
      return [
        borderTopWidth ?? borderWidth,
        borderRightWidth ?? borderWidth,
        borderBottomWidth ?? borderWidth,
        borderLeftWidth ?? borderWidth,
      ];
    },
    getScrollSize(node: ShadowNode) {
      const [, , width, height] = getBoundingClientRect(node);
      return [width, height];
    },
    getScrollPosition() {
      return [0, 0];
    },
    measureLayout(
      node: ShadowNode,
      relativeTo: ShadowNode,
      onFail: () => void,
      onSuccess: MeasureInWindowOnSuccessCallback,
    ) {
      const path = documentPath(node);
      const ancestor = documentPath(relativeTo);
      if (
        node.surface !== relativeTo.surface ||
        !path ||
        !ancestor ||
        !ancestor.every((index, depth) => path[depth] === index)
      ) {
        onFail();
        return;
      }
      const [x, y, width, height] = getBoundingClientRect(node);
      const [originX, originY] = getBoundingClientRect(relativeTo);
      onSuccess(x - originX, y - originY, width, height);
    },
    setPointerCapture: jest.fn((node: ShadowNode, pointerId: number) => {
      capturedPointers.set(pointerId, node.tag);
    }),
    hasPointerCapture: jest.fn((node: ShadowNode, pointerId: number) => {
      return capturedPointers.get(pointerId) === node.tag;
    }),
    releasePointerCapture: jest.fn((node: ShadowNode, pointerId: number) => {
      if (capturedPointers.get(pointerId) === node.tag) capturedPointers.delete(pointerId);
    }),
    linkRootNode(tag: number, handle: object) {
      const root = { tag, surface: tag, name: "Root", props: {}, handle, children: [] };
      roots.set(tag, root);
      return root;
    },
    getParentNode(reference: ShadowNode | number) {
      if (typeof reference === "number") return undefined;
      const root = roots.get(reference.surface);
      if (!root) return undefined;
      if (root.tag === reference.tag) return root.surface;
      return parentNode(reference)?.handle;
    },
    getChildNodes(reference: ShadowNode | number) {
      if (typeof reference === "number") {
        const root = roots.get(reference);
        return root ? [root.handle] : [];
      }
      return currentNode(reference)?.children.map((node) => node.handle) ?? [];
    },
    isConnected(reference: ShadowNode | number) {
      return typeof reference === "number" ? roots.has(reference) : Boolean(currentNode(reference));
    },
    compareDocumentPosition(reference: ShadowNode | number, other: ShadowNode | number) {
      const surface = (node: ShadowNode | number) =>
        typeof node === "number" ? node : node.surface;
      const first = documentPath(reference);
      const second = documentPath(other);
      if (!first || !second || surface(reference) !== surface(other)) {
        return Node.DOCUMENT_POSITION_DISCONNECTED;
      }
      for (let index = 0; index < Math.min(first.length, second.length); index++) {
        if (first[index] !== second[index]) {
          return first[index]! < second[index]!
            ? Node.DOCUMENT_POSITION_FOLLOWING
            : Node.DOCUMENT_POSITION_PRECEDING;
        }
      }
      if (first.length < second.length)
        return Node.DOCUMENT_POSITION_CONTAINED_BY | Node.DOCUMENT_POSITION_FOLLOWING;
      if (first.length > second.length)
        return Node.DOCUMENT_POSITION_CONTAINS | Node.DOCUMENT_POSITION_PRECEDING;
      return 0;
    },
    getElementById(surface: number, id: string) {
      const root = roots.get(surface);
      return (
        root && findNode(root, (node) => (node.props?.nativeID === id ? node.handle : undefined))
      );
    },
    getTagName(node: ShadowNode) {
      const name = node.name.replace(/^RCT/, "");
      return `RN:${componentNames[name] ?? name}`;
    },
    getTextContent(node: ShadowNode) {
      const current = currentNode(node);
      return current ? descendantText(current) : "";
    },
  };

  Object.assign(globalThis, {
    __turboModuleProxy(name: string) {
      if (name === "NativeDOMCxx") return nativeDOM;
      if (name === "NativeReactNativeFeatureFlagsCxx")
        return {
          enableImperativeFocus: () => viewFocus,
          enableImperativeEvents: () => imperativeEvents,
        };
      return null;
    },
    nativeFabricUIManager: {
      dispatchCommand,
      setIsJSResponder,
      findShadowNodeByTag_DEPRECATED(tag: number) {
        for (const root of roots.values()) {
          const match = findNode(root, (node) => (node.tag === tag ? node : undefined));
          if (match) return match;
        }
        return null;
      },
      registerEventHandler(handler: typeof dispatchEvent) {
        dispatchEvent = handler;
      },
      createNode(
        tag: number,
        name: string,
        surface: number,
        props: ShadowNode["props"],
        handle: object,
      ): ShadowNode {
        return { tag, name, surface, props, handle, children: [] };
      },
      cloneNodeWithNewChildren: (node: ShadowNode) => clone(node, {}, []),
      cloneNodeWithNewChildrenAndProps: (node: ShadowNode, props: ShadowNode["props"]) =>
        clone(node, props, []),
      cloneNodeWithNewProps: (node: ShadowNode, props: ShadowNode["props"]) =>
        clone(node, props, [...node.children]),
      appendChild(parent: ShadowNode, child: ShadowNode) {
        parent.children.push(child);
      },
      createChildSet: () => [],
      appendChildToSet(set: ShadowNode[], node: ShadowNode) {
        set.push(node);
      },
      completeRoot(surface: number, children: ShadowNode[]) {
        roots.get(surface)!.children = children;
        onCommit?.(surface);
      },
    },
  });

  jest.requireActual(join(nativePackage, "src/private/setup/setUpDOM.js")).default();
  const { default: renderer } = jest.requireActual(
    "react-native/Libraries/Renderer/shims/ReactFabric",
  ) as {
    default: {
      render(element: React.ReactNode, surface: number, callback: null, concurrent: boolean): void;
      stopSurface(surface: number): void;
      getPublicInstanceFromRootTag(surface: number): FabricDocument;
      isChildPublicInstance(parent: FabricHost, child: FabricHost): boolean;
    };
  };

  function nodeByTestID(surface: number, testID: string) {
    const root = roots.get(surface);
    return root && findNode(root, (node) => (node.props?.testID === testID ? node : undefined));
  }

  function dispatchNode(node: ShadowNode, type: string, payload: object = {}) {
    return dispatchBatch([{ node, type, payload }]);
  }

  function dispatchBatch(events: { node: ShadowNode; type: string; payload: object }[]) {
    return React.act(async () => {
      for (const { node, type, payload } of events) {
        dispatchEvent(node.handle, type, { target: node.tag, ...payload });
      }
    });
  }

  return {
    renderer,
    dispatchCommand,
    setIsJSResponder,
    pointerCapture: {
      set: nativeDOM.setPointerCapture,
      has: nativeDOM.hasPointerCapture,
      release: nativeDOM.releasePointerCapture,
    },
    reset() {
      roots.clear();
      capturedPointers.clear();
      setIsJSResponder.mockClear();
      nativeDOM.setPointerCapture.mockClear();
      nativeDOM.hasPointerCapture.mockClear();
      nativeDOM.releasePointerCapture.mockClear();
    },
    find: nodeByTestID,
    dispatchNode,
    dispatchBatch,
    dispatch(surface: number, testID: string, type: string, payload: object = {}) {
      const node = nodeByTestID(surface, testID);
      if (!node)
        throw new Error(`No mounted Fabric node with testID ${testID} on surface ${surface}`);
      return dispatchNode(node, type, payload);
    },
  };
}
