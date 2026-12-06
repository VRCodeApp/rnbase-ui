import * as React from "react";
import type { Text, View } from "react-native";
import { closest, registerNativeHostSelectors } from "@rnbase-ui/utils/shadowDom";
import { createFabricHarness, type FabricHost, type FabricDocument } from "#fabric-renderer";

jest.unmock("react-native/Libraries/ReactNative/RendererProxy");

const fabric = createFabricHarness();
const { renderer } = fabric;
type FabricNode = NonNullable<FabricHost["firstChild"]>;

const { realpathSync } = require("node:fs") as { realpathSync: (path: string) => string };
const { dirname, resolve } = require("node:path") as {
  dirname: (path: string) => string;
  resolve: (...paths: string[]) => string;
};
const nativeRequire = require as typeof require & { resolve(name: string): string };
const surfaceTag = 1;
const FabricView = "RCTView" as unknown as typeof View;
const FabricText = "RCTText" as unknown as typeof Text;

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
  fabric.reset();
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
  expect(parent.tagName).toBe("RN:View");
  expect(paragraph.tagName).toBe("RN:Paragraph");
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

it("reads borders from the current host and limits relative layout to its own surface", async () => {
  const otherSurface = 11;
  const parent = React.createRef<FabricHost>();
  const child = React.createRef<FabricHost & { readonly clientLeft: number }>();
  const other = React.createRef<FabricHost>();
  async function draw(borderWidth: number) {
    await React.act(async () => {
      renderer.render(
        <FabricView ref={parent}>
          <FabricView ref={child} style={{ borderWidth }} />
        </FabricView>,
        surfaceTag,
        null,
        true,
      );
    });
  }
  try {
    await draw(2);
    await React.act(async () => {
      renderer.render(<FabricView ref={other} />, otherSurface, null, true);
    });
    const host = child.current!;
    expect(host.clientLeft).toBe(2);
    await draw(5);
    expect(child.current).toBe(host);
    expect(host.clientLeft).toBe(5);
    const success = jest.fn();
    const failure = jest.fn();
    host.measureLayout(parent.current!, success, failure);
    expect(success).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
    host.measureLayout(other.current!, success, failure);
    expect(success).toHaveBeenCalledTimes(1);
    expect(failure).toHaveBeenCalledTimes(1);
  } finally {
    await React.act(async () => {
      renderer.stopSurface(otherSurface);
    });
  }
});

it("matches native IDs and tag names through connected Fabric text ancestry", async () => {
  const { document, parent, child, paragraph } = await mount();
  const text = paragraph.firstChild!;
  const parents = jest.spyOn(constructors.Node.prototype, "parentNode", "get");

  expect(closest(text, "#match")).toBe(parent);
  expect(parents.mock.contexts).toEqual([text, paragraph, child]);
  parents.mockClear();
  expect(closest(text, "rn\\:view")).toBe(child);
  expect(parents.mock.contexts).toEqual([text, paragraph]);
  parents.mockClear();
  expect(closest(text, "button")).toBeNull();
  expect(parents.mock.contexts).toEqual([
    text,
    paragraph,
    child,
    parent,
    document.documentElement,
    document,
  ]);
  expect(() => closest(child, "[")).toThrow(SyntaxError);
});

it("matches whole native class tokens through nested selectors and escaped identifiers", async () => {
  const { parent, child, paragraph } = await mount();
  registerNativeHostSelectors(parent, "div", new Map([["class", "Left"]]));
  registerNativeHostSelectors(child, "div", new Map([["class", "Left\u00a0Right É 雪😀"]]));
  const target = paragraph.firstChild!;
  expect(closest(target, ".Left")).toBe(parent);
  expect(closest(target, ".Right")).toBeNull();
  expect(closest(target, "div.Left:has(> .Left\\a0 Right)")).toBe(parent);
  expect(closest(target, '.missing, :is([CLASS~="left\u00a0right" i]):not(.Left)')).toBe(child);
  expect(closest(target, '[class~="left\u00a0right" s]')).toBeNull();
  expect(closest(target, '[class~="é" i]')).toBeNull();
  expect(closest(target, ".雪😀")).toBe(child);
  expect(closest(target, ".\\96ea\\1f600")).toBe(child);
  expect(() => closest(target, ":nativeClass(Left)")).toThrow(SyntaxError);

  registerNativeHostSelectors(child, "div", new Map([["class", "a\tb\nc\fd\re f mid\u2003word"]]));
  for (const token of ["a", "b", "c", "d", "e", "f", "mid\u2003word"]) {
    expect(closest(target, "." + token)).toBe(child);
  }
  expect(closest(target, ".word")).toBeNull();
});

it("ends the traversal at a detached Fabric host while its document still contains other nodes", async () => {
  const { child, parent, sibling, document, detachChild } = await mount();
  expect(child.isConnected).toBe(true);
  expect(document.getElementById("child")).toBe(child);
  expect(closest(child, "#match")).toBe(parent);
  expect(closest(child, "rn\\:root")).toBe(document.documentElement);
  await detachChild();

  expect(child.isConnected).toBe(false);
  expect(child.ownerDocument).toBe(document);
  expect(child.parentNode).toBeNull();
  expect(child.getRootNode()).toBe(child);
  expect(document.getElementById("child")).toBeNull();
  expect(document.getElementById("match")).toBe(parent);
  expect(document.getElementById("sibling")).toBe(sibling);

  const parents = jest.spyOn(constructors.Node.prototype, "parentNode", "get");
  expect(closest(child, "#match")).toBeNull();
  expect(closest(child, "rn\\:root")).toBeNull();
  expect(parents.mock.contexts).toEqual([child, child]);
});
