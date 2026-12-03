import * as React from "react";
import type { Text, View } from "react-native";
import { closest } from "@rnbase-ui/utils/shadowDom";

jest.unmock("react-native/Libraries/ReactNative/RendererProxy");

type FabricNode = {
  readonly firstChild: FabricNode | null;
  readonly isConnected: boolean;
  readonly nodeType: number;
  readonly nodeValue: string | null;
  readonly ownerDocument: FabricDocument | null;
  readonly parentNode: FabricNode | null;
  getRootNode(): FabricNode;
};
type FabricHost = React.ComponentRef<typeof View> &
  FabricNode & { readonly id: string; readonly tagName: string };
type FabricDocument = FabricNode & {
  readonly documentElement: FabricHost;
  getElementById(id: string): FabricHost | null;
};
type ShadowNode = {
  tag: number;
  surface: number;
  name: string;
  props: { nativeID?: string; text?: string } | null;
  handle: object;
  children: ShadowNode[];
};

const { realpathSync } = require("node:fs") as { realpathSync: (path: string) => string };
const { dirname, join, resolve } = require("node:path") as {
  dirname: (path: string) => string;
  join: (...paths: string[]) => string;
  resolve: (...paths: string[]) => string;
};
const nativeRequire = require as typeof require & { resolve(name: string): string };
const nativePackage = dirname(nativeRequire.resolve("react-native/package.json"));
const surfaceTag = 1;
const roots = new Map<number, ShadowNode>();
const FabricView = "RCTView" as unknown as typeof View;
const FabricText = "RCTText" as unknown as typeof Text;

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

function currentNode(reference: ShadowNode) {
  const root = roots.get(reference.surface);
  return root && findNode(root, (node) => (node.tag === reference.tag ? node : undefined));
}

function clone(node: ShadowNode, props: ShadowNode["props"], children: ShadowNode[]): ShadowNode {
  return { ...node, props: { ...node.props, ...props }, children };
}

// Retain the commits from ReactFabric and supply the NativeDOMCxx responses
// from that tree. All public instances, getters and instance-handle resolution
// come from the installed React Native modules.
const nativeDOM = {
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
    return findNode(root, (node, parent) =>
      node.tag === reference.tag ? parent?.handle : undefined,
    );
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
  getElementById(surface: number, id: string) {
    const root = roots.get(surface);
    return (
      root && findNode(root, (node) => (node.props?.nativeID === id ? node.handle : undefined))
    );
  },
  getTagName(node: ShadowNode) {
    return `RN:${node.name}`;
  },
  getTextContent(node: ShadowNode) {
    return node.props?.text ?? "";
  },
};

Object.assign(globalThis, {
  __turboModuleProxy: (name: string) => (name === "NativeDOMCxx" ? nativeDOM : null),
  nativeFabricUIManager: {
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
    },
  },
});

jest.requireActual(join(nativePackage, "src/private/setup/setUpDOM.js")).default();
const constructors = globalThis as unknown as {
  Document: new () => FabricDocument;
  Element: new () => FabricHost;
  Node: { prototype: FabricNode };
  Text: new () => FabricNode;
};

const registry = jest.requireActual(
  "react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry",
);
const { default: viewConfig } = jest.requireActual(
  "react-native/Libraries/NativeComponent/BaseViewConfig.ios",
);
for (const name of ["RCTView", "RCTText"]) {
  registry.register(name, () => ({ ...viewConfig, uiViewClassName: name }));
}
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

async function mount() {
  const parent = React.createRef<FabricHost>();
  const sibling = React.createRef<FabricHost>();
  const child = React.createRef<FabricHost>();
  const paragraph = React.createRef<FabricHost>();
  async function render(showChild: boolean) {
    await React.act(async () => {
      renderer.render(
        <FabricView nativeID="match" collapsable={false} ref={parent}>
          {showChild && (
            <FabricView nativeID="child" collapsable={false} ref={child}>
              <FabricText ref={paragraph}>target</FabricText>
            </FabricView>
          )}
          <FabricView nativeID="sibling" collapsable={false} ref={sibling} />
        </FabricView>,
        surfaceTag,
        null,
        true,
      );
    });
  }
  await render(true);
  return {
    parent: parent.current!,
    sibling: sibling.current!,
    child: child.current!,
    paragraph: paragraph.current!,
    document: renderer.getPublicInstanceFromRootTag(surfaceTag),
    detachChild: () => render(false),
  };
}

beforeAll(() => {
  const entry = "@rnbase-ui/utils/shadowDom";
  const manifestPath = nativeRequire.resolve("@rnbase-ui/utils/package.json");
  const manifest = require(manifestPath);
  const target = manifest.exports["./shadowDom"]["react-native"].default;
  expect(realpathSync(nativeRequire.resolve(entry))).toBe(
    realpathSync(resolve(dirname(manifestPath), target)),
  );
});

afterEach(async () => {
  jest.restoreAllMocks();
  await React.act(async () => {
    renderer.stopSurface(surfaceTag);
  });
  roots.clear();
});

it("exposes Fabric host ancestry and exact native IDs independently of CSS selectors", async () => {
  const { document, parent, child, paragraph, sibling } = await mount();
  const text = paragraph.firstChild!;

  expect(document).toBeInstanceOf(constructors.Document);
  expect(parent).toBeInstanceOf(constructors.Element);
  expect(text).toBeInstanceOf(constructors.Text);
  expect(text.nodeValue).toBe("target");
  expect(text.parentNode).toBe(paragraph);
  expect(child.parentNode).toBe(parent);
  expect(parent.parentNode).toBe(document.documentElement);
  expect(child.getRootNode()).toBe(document);
  expect(renderer.isChildPublicInstance(parent, child)).toBe(true);
  expect(renderer.isChildPublicInstance(sibling, child)).toBe(false);

  expect(parent.id).toBe("match");
  expect(parent.tagName).toBe("RN:RCTView");
  expect(document.getElementById("match")).toBe(parent);
  expect(document.getElementById("child")).toBe(child);
  expect(document.getElementById("sibling")).toBe(sibling);
  expect(document.getElementById(".match")).toBeNull();
  expect(document.getElementById("missing")).toBeNull();

  for (const method of [
    "matches",
    "closest",
    "attachShadow",
    "shadowRoot",
    "assignedSlot",
    "classList",
  ]) {
    expect(method in parent).toBe(false);
  }
  for (const method of ["createElement", "createTextNode", "querySelector"]) {
    expect(method in document).toBe(false);
  }
  expect("ShadowRoot" in globalThis).toBe(false);
  expect(() => new constructors.Element()).toThrow("Illegal constructor");
});

it("walks connected Fabric text and host ancestors without a selector matcher", async () => {
  const { document, parent, child, paragraph } = await mount();
  const text = paragraph.firstChild!;
  const parents = jest.spyOn(constructors.Node.prototype, "parentNode", "get");

  expect(Reflect.apply(closest, undefined, [text, "button"])).toBeNull();
  expect(parents.mock.contexts).toEqual([
    text,
    paragraph,
    child,
    parent,
    document.documentElement,
    document,
  ]);
  expect(closest(child, "[")).toBeNull();
});

it("ends the traversal at a detached Fabric host while its document still contains other nodes", async () => {
  const { child, parent, sibling, document, detachChild } = await mount();
  expect(child.isConnected).toBe(true);
  expect(document.getElementById("child")).toBe(child);
  await detachChild();

  expect(child.isConnected).toBe(false);
  expect(child.ownerDocument).toBe(document);
  expect(child.parentNode).toBeNull();
  expect(child.getRootNode()).toBe(child);
  expect(document.getElementById("child")).toBeNull();
  expect(document.getElementById("match")).toBe(parent);
  expect(document.getElementById("sibling")).toBe(sibling);

  const parents = jest.spyOn(constructors.Node.prototype, "parentNode", "get");
  expect(closest(child, ".match")).toBeNull();
  expect(parents.mock.contexts).toEqual([child]);
});
