import * as React from "react";
import { dirname, join } from "node:path";
import { createFabricHarness, type FabricHost } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness({ viewFocus: true });
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));

const { Pressable } = require("react-native") as typeof import("react-native");
const { CompositeItem, CompositeRoot, isListIndexDisabled } =
  require("@rnbase-ui/react/internals/composite") as typeof import("@rnbase-ui/react/internals/composite");
const { Toolbar } =
  require("@rnbase-ui/react/toolbar") as typeof import("@rnbase-ui/react/toolbar");

const surface = 1;
const allowAll = () => false;
const mount = (tree: React.ReactNode) =>
  React.act(async () => fabric.renderer.render(tree, surface, null, true));
const dispose = () => React.act(async () => fabric.renderer.stopSurface(surface));

afterEach(async () => {
  await dispose();
  fabric.reset();
  fabric.dispatchCommand.mockClear();
});

function committedHost(ref: React.RefObject<FabricHost | null>, id: string) {
  const host = ref.current;
  if (!host) throw new Error(`Missing Fabric ref for ${id}`);
  expect(host.isConnected).toBe(true);
  expect(fabric.renderer.getPublicInstanceFromRootTag(surface).getElementById(id) === host).toBe(
    true,
  );
  expect(host).not.toHaveProperty("matches");
  expect(host).not.toHaveProperty("disabled");
  return host;
}

it("uses CSS visibility fallbacks when checkVisibility is unavailable", async () => {
  const isElementVisible = jest.requireActual<{
    isElementVisible(host: FabricHost): boolean;
  }>(
    join(
      dirname(require.resolve("@rnbase-ui/react/package.json")),
      "dist/native/internals/composite/listIndex.native.js",
    ),
  ).isElementVisible;
  const visible = React.createRef<FabricHost>();
  const hidden = React.createRef<FabricHost>();
  const contents = React.createRef<FabricHost>();
  const child = React.createRef<FabricHost>();
  const update = (reveal: boolean) =>
    mount(
      <Toolbar.Root>
        <Toolbar.Button ref={visible} nativeID="visible" />
        <Toolbar.Button
          ref={hidden}
          nativeID="hidden"
          style={{ display: reveal ? "flex" : "none" }}
        />
        <Toolbar.Group ref={contents} nativeID="contents" style={{ display: "contents" }}>
          <Toolbar.Button ref={child} nativeID="child" />
        </Toolbar.Group>
      </Toolbar.Root>,
    );

  await update(false);
  const regular = committedHost(visible, "visible");
  const toggled = committedHost(hidden, "hidden");
  expect(regular).not.toHaveProperty("checkVisibility");
  expect(isElementVisible(regular)).toBe(true);
  expect(isElementVisible(toggled)).toBe(false);
  expect(isElementVisible(committedHost(contents, "contents"))).toBe(false);
  expect(isElementVisible(committedHost(child, "child"))).toBe(true);

  await update(true);
  expect(hidden.current === toggled).toBe(true);
  expect(isElementVisible(toggled)).toBe(true);
});

it("always treats natively disabled elements as disabled, unlike aria-disabled ones", async () => {
  const native = React.createRef<FabricHost>();
  const accessibility = React.createRef<FabricHost>();
  await mount(
    <Toolbar.Root>
      <Toolbar.Button
        ref={native}
        nativeID="native"
        testID="native"
        disabled
        focusableWhenDisabled={false}
      />
      <Toolbar.Button
        ref={accessibility}
        nativeID="accessibility"
        testID="accessibility"
        disabled
      />
    </Toolbar.Root>,
  );

  const list = [committedHost(native, "native"), committedHost(accessibility, "accessibility")];
  expect(fabric.find(surface, "native")?.props).toMatchObject({
    accessibilityState: { disabled: true },
    focusable: false,
  });
  expect(fabric.find(surface, "accessibility")?.props).toMatchObject({
    accessibilityState: { disabled: true },
    focusable: true,
  });

  expect(isListIndexDisabled(list, 0)).toBe(true);
  expect(isListIndexDisabled(list, 1)).toBe(true);
  expect(isListIndexDisabled(list, 0, [])).toBe(true);
  expect(isListIndexDisabled(list, 1, [])).toBe(false);
  expect(isListIndexDisabled(list, 0, allowAll)).toBe(true);
  expect(isListIndexDisabled(list, 1, allowAll)).toBe(false);
});

it("updates disabled eligibility on the same host and clears registration on removal", async () => {
  const ref = React.createRef<FabricHost>();
  const update = (disabled: boolean, focusableWhenDisabled = false) =>
    mount(
      <Toolbar.Root>
        <Toolbar.Button
          ref={ref}
          nativeID="item"
          disabled={disabled}
          focusableWhenDisabled={focusableWhenDisabled}
        />
      </Toolbar.Root>,
    );
  await update(false);
  const host = committedHost(ref, "item");
  const list = [host];
  expect(isListIndexDisabled(list, 0)).toBe(false);

  await update(true);
  expect(ref.current === host).toBe(true);
  expect(isListIndexDisabled(list, 0, allowAll)).toBe(true);

  await update(true, true);
  expect(ref.current === host).toBe(true);
  expect(isListIndexDisabled(list, 0)).toBe(true);
  expect(isListIndexDisabled(list, 0, [])).toBe(false);
  expect(isListIndexDisabled(list, 0, [0])).toBe(true);
  expect(isListIndexDisabled(list, 0, (index) => index === 0)).toBe(true);

  await update(false);
  expect(ref.current === host).toBe(true);
  expect(isListIndexDisabled(list, 0)).toBe(false);
  expect(isListIndexDisabled(list, 0, allowAll)).toBe(false);

  await update(true);
  const { getNativeHostDisabledState } = jest.requireActual<{
    getNativeHostDisabledState: (candidate: FabricHost) => string | undefined;
  }>(
    join(
      dirname(require.resolve("@rnbase-ui/react/package.json")),
      "dist/native/rn-host.native.js",
    ),
  );
  expect(getNativeHostDisabledState(host)).toBe("native");
  await mount(<Toolbar.Root />);
  expect(ref.current).toBeNull();
  expect(host.isConnected).toBe(false);
  expect(getNativeHostDisabledState(host)).toBeUndefined();
});

describe("Composite › prop: disabledIndices", () => {
  function setup() {
    const refs = [1, 2, 3].map(() => React.createRef<FabricHost>());
    const onHighlight = jest.fn();
    function Fixture({ hardDisabled = false }: { hardDisabled?: boolean }) {
      const [highlightedIndex, setHighlightedIndex] = React.useState(0);
      return (
        <CompositeRoot
          highlightedIndex={highlightedIndex}
          onHighlightedIndexChange={(index) => {
            onHighlight(index);
            setHighlightedIndex(index);
          }}
          disabledIndices={[]}
        >
          {refs.map((ref, index) => {
            const id = String(index + 1);
            const hard = hardDisabled && id === "2";
            return (
              <CompositeItem
                key={id}
                refs={[ref]}
                render={
                  <Pressable
                    nativeID={id}
                    testID={id}
                    accessibilityState={{ disabled: true }}
                    disabled={hard}
                    focusable={!hard}
                  />
                }
              />
            );
          })}
        </CompositeRoot>
      );
    }

    async function enter() {
      await React.act(async () => committedHost(refs[0]!, "1").focus());
      await fabric.dispatch(surface, "1", "topFocus");
    }

    async function step(from: string, key: string, to: string) {
      const index = Number(to) - 1;
      const target = committedHost(refs[index]!, to);
      fabric.dispatchCommand.mockClear();
      onHighlight.mockClear();
      await fabric.dispatch(surface, from, "topKeyDown", { key });
      expect(onHighlight.mock.calls).toEqual([[index]]);
      expect(
        fabric.dispatchCommand.mock.calls.map(([node, command]) => [node.tag, command]),
      ).toEqual([[fabric.find(surface, to)?.tag, "focus"]]);
      await fabric.dispatch(surface, to, "topFocus");
      expect(refs[index]!.current === target).toBe(true);
      expect(onHighlight.mock.calls).toEqual([[index]]);
    }

    return { Fixture, refs, enter, step };
  }

  it("allows navigating items disabled in the DOM when their index is excluded", async () => {
    const { Fixture, refs, enter, step } = setup();
    await mount(<Fixture />);
    refs.forEach((ref, index) => committedHost(ref, String(index + 1)));
    await enter();
    await step("1", "ArrowDown", "2");
    await step("2", "ArrowDown", "3");
    await step("3", "ArrowDown", "1");
    await step("1", "ArrowUp", "3");
  });

  it("skips a natively disabled stock control even when every index is allowed", async () => {
    const { Fixture, refs, enter, step } = setup();
    await mount(<Fixture hardDisabled />);
    const middle = committedHost(refs[1]!, "2");
    expect(fabric.find(surface, "2")?.props).toMatchObject({
      accessibilityState: { disabled: true },
      focusable: false,
    });
    await enter();
    await step("1", "ArrowDown", "3");
    await step("3", "ArrowUp", "1");
    await mount(<Fixture />);
    expect(refs[1]!.current === middle).toBe(true);
    await step("1", "ArrowDown", "2");
  });
});
