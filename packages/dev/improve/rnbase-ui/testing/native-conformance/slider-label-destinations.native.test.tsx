import * as React from "react";
import { createFabricHarness, type FabricHost } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.unmock("react-native/Libraries/Text/Text");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness({ viewFocus: true });
const { renderer, dispatchCommand } = fabric;
const nativeRegistry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
nativeRegistry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));

const { View } = require("react-native") as typeof import("react-native");
const { Field } = require("@rnbase-ui/react/field") as typeof import("@rnbase-ui/react/field");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { Slider } = require("@rnbase-ui/react/slider") as typeof import("@rnbase-ui/react/slider");

const source = 1;
const destination = 11;
const thumbId = "volume-thumb";
type Portal = React.RefObject<React.ComponentRef<typeof PortalHost> | null>;

function mount(surface: number, tree: React.ReactNode) {
  return React.act(async () => renderer.render(tree, surface, null, true));
}

function dispose(surface: number) {
  return React.act(async () => renderer.stopSurface(surface));
}

function Portal({ container, children }: { container: Portal; children: React.ReactNode }) {
  return (
    <Popover.Root open modal={false}>
      <Popover.Portal container={container}>{children}</Popover.Portal>
    </Popover.Root>
  );
}

function volumeName(surface: number) {
  const id = fabric.find(surface, "label")?.props?.nativeID;
  expect(id).toEqual(expect.any(String));
  return [id];
}

function expectFocusRequest(surface: number, thumb: FabricHost | null) {
  const host = fabric.find(surface, "thumb");
  expect(host).toBeDefined();
  expect(thumb?.isConnected).toBe(true);
  const document = renderer.getPublicInstanceFromRootTag(surface);
  expect(document.getElementById(thumbId) === thumb).toBe(true);
  expect(
    dispatchCommand.mock.calls.map(([target, command]) => [target.surface, target.tag, command]),
  ).toEqual([[surface, host?.tag, "focus"]]);
}

afterEach(async () => {
  await dispose(source);
  await dispose(destination);
  fabric.reset();
  dispatchCommand.mockClear();
});

describe("<Slider.Label />", () => {
  it("focuses the thumb in its shadow root when the outer document has a matching ID", async () => {
    const portal = React.createRef<React.ComponentRef<typeof PortalHost>>();
    const thumb = React.createRef<FabricHost>();
    const peer = React.createRef<FabricHost>();
    const changed = jest.fn();
    await mount(destination, <PortalHost ref={portal} />);
    await mount(
      source,
      <>
        <View nativeID={thumbId} ref={peer} testID="peer" focusable />
        <Portal container={portal}>
          <Field.Root>
            <Slider.Root defaultValue={50} onValueChange={changed}>
              <Slider.Label testID="label">Volume</Slider.Label>
              <Slider.Control>
                <Slider.Thumb id={thumbId} testID="thumb" inputRef={thumb} />
              </Slider.Control>
            </Slider.Root>
          </Field.Root>
        </Portal>
      </>,
    );

    const sourceDocument = renderer.getPublicInstanceFromRootTag(source);
    const destinationDocument = renderer.getPublicInstanceFromRootTag(destination);
    expect(thumb.current?.id).toBe(thumbId);
    expect(peer.current?.id).toBe(thumbId);
    expect(sourceDocument.getElementById(thumbId) === peer.current).toBe(true);
    expect(destinationDocument.getElementById(thumbId) === thumb.current).toBe(true);
    expect(fabric.find(source, "label")).toBeUndefined();
    expect(fabric.find(destination, "thumb")?.props).toMatchObject({
      accessibilityLabelledBy: volumeName(destination),
      accessibilityRole: "adjustable",
    });
    expect(dispatchCommand).not.toHaveBeenCalled();

    await fabric.dispatch(destination, "label", "topClick");
    expectFocusRequest(destination, thumb.current);
    expect(sourceDocument.getElementById(thumbId) === peer.current).toBe(true);
    expect(changed).not.toHaveBeenCalled();
  });

  it("focuses a thumb in the light DOM from a label in a shadow root", async () => {
    const portal = React.createRef<React.ComponentRef<typeof PortalHost>>();
    const thumb = React.createRef<FabricHost>();
    const pressed = jest.fn();
    await mount(
      destination,
      <Field.Root>
        <Field.Label testID="destination-label">Unrelated control</Field.Label>
        <Field.Control id={thumbId} render={<View focusable />} testID="destination-peer" />
        <PortalHost ref={portal} />
      </Field.Root>,
    );
    const destinationLabelId = fabric.find(destination, "destination-label")?.props?.nativeID;
    expect(destinationLabelId).toEqual(expect.any(String));
    await mount(
      source,
      <Field.Root>
        <Slider.Root defaultValue={50}>
          <Portal container={portal}>
            <Slider.Label testID="label" onPress={pressed}>
              Volume
            </Slider.Label>
          </Portal>
          <Slider.Control>
            <View
              accessibilityRole="adjustable"
              accessibilityLabel="Unrelated range"
              focusable
              testID="peer"
            />
            <Slider.Thumb id={thumbId} testID="thumb" inputRef={thumb} />
          </Slider.Control>
        </Slider.Root>
      </Field.Root>,
    );

    const peer = fabric.find(source, "peer")?.tag;
    expect(peer).toEqual(expect.any(Number));
    const destinationPeer = fabric.find(destination, "destination-peer");
    expect(destinationPeer?.props).toMatchObject({
      nativeID: thumbId,
      accessibilityLabelledBy: [destinationLabelId],
    });
    expect(thumb.current?.ownerDocument === renderer.getPublicInstanceFromRootTag(source)).toBe(
      true,
    );
    expect(fabric.find(source, "label")).toBeUndefined();
    expect(fabric.find(destination, "thumb")).toBeUndefined();
    expect(fabric.find(source, "thumb")?.props).toMatchObject({
      accessibilityLabelledBy: volumeName(destination),
    });
    expect(dispatchCommand).not.toHaveBeenCalled();

    await fabric.dispatch(destination, "label", "topClick");
    expect(pressed).toHaveBeenCalledTimes(1);
    expectFocusRequest(source, thumb.current);
    expect(fabric.find(source, "peer")?.tag).toBe(peer);
    expect(fabric.find(destination, "destination-peer")?.tag).toBe(destinationPeer?.tag);
  });

  it("does not throw when the label is clicked in a detached React root", async () => {
    const thumb = React.createRef<FabricHost>();
    const pressed = jest.fn();
    function update(target?: string) {
      return mount(
        destination,
        <Field.Root>
          <Slider.Root defaultValue={50}>
            <Slider.Label testID="label" onPress={pressed}>
              Volume
            </Slider.Label>
            <Slider.Control>
              {target && <Slider.Thumb key={target} id={thumbId} testID="thumb" inputRef={thumb} />}
            </Slider.Control>
          </Slider.Root>
        </Field.Root>,
      );
    }
    await mount(source, <View nativeID={thumbId} focusable testID="peer" />);
    const peer = fabric.find(source, "peer")?.tag;
    expect(peer).toEqual(expect.any(Number));
    await update("initial");
    const initialThumb = thumb.current;
    const initialTag = fabric.find(destination, "thumb")?.tag;
    expect(initialThumb?.isConnected).toBe(true);
    expect(dispatchCommand).not.toHaveBeenCalled();
    await fabric.dispatch(destination, "label", "topClick");
    expectFocusRequest(destination, thumb.current);
    dispatchCommand.mockClear();

    await update();
    expect(thumb.current).toBeNull();
    expect(initialThumb?.isConnected).toBe(false);
    await fabric.dispatch(destination, "label", "topClick");
    expect(pressed).toHaveBeenCalledTimes(2);
    expect(dispatchCommand).not.toHaveBeenCalled();

    await update("replacement");
    expect(thumb.current?.isConnected).toBe(true);
    expect(thumb.current === initialThumb).toBe(false);
    expect(fabric.find(destination, "thumb")?.tag).not.toBe(initialTag);
    const replacementThumb = thumb.current;
    await fabric.dispatch(destination, "label", "topClick");
    expect(pressed).toHaveBeenCalledTimes(3);
    expectFocusRequest(destination, thumb.current);

    await dispose(destination);
    expect(thumb.current).toBeNull();
    expect(replacementThumb?.isConnected).toBe(false);
    expect(fabric.find(destination, "label")).toBeUndefined();
    expect(fabric.find(source, "peer")?.tag).toBe(peer);
  });
});

describe("<Slider.Root />", () => {
  describe("prop: onValueChange", () => {
    it("should handle keyboard changes inside a shadow root", async () => {
      const portal = React.createRef<React.ComponentRef<typeof PortalHost>>();
      const thumb = React.createRef<FabricHost>();
      const changed = jest.fn();
      const focused = jest.fn();
      const unrelatedKey = jest.fn();
      await mount(destination, <PortalHost ref={portal} />);
      await mount(
        source,
        <>
          <View nativeID={thumbId} focusable testID="peer" onKeyDown={unrelatedKey} />
          <Portal container={portal}>
            <Slider.Root name="shadow" value={3} onValueChange={changed}>
              <Slider.Control>
                <Slider.Thumb id={thumbId} inputRef={thumb} testID="thumb" onFocus={focused} />
              </Slider.Control>
            </Slider.Root>
          </Portal>
        </>,
      );

      expect(fabric.find(source, "thumb")).toBeUndefined();
      expect(thumb.current?.isConnected).toBe(true);
      expect(
        thumb.current?.ownerDocument === renderer.getPublicInstanceFromRootTag(destination),
      ).toBe(true);
      expect(dispatchCommand).not.toHaveBeenCalled();
      await React.act(async () => thumb.current?.focus());
      expectFocusRequest(destination, thumb.current);
      expect(focused).not.toHaveBeenCalled();
      await fabric.dispatch(destination, "thumb", "topFocus");
      expect(focused).toHaveBeenCalledTimes(1);
      expect(focused.mock.calls[0]?.[0].target === thumb.current).toBe(true);

      expect(changed).not.toHaveBeenCalled();
      await fabric.dispatch(destination, "thumb", "topKeyDown", { key: "ArrowRight" });
      expect(changed).toHaveBeenCalledTimes(1);
      expect(changed).toHaveBeenCalledWith(4, expect.objectContaining({ reason: "keyboard" }));
      expect(unrelatedKey).not.toHaveBeenCalled();
    });
  });
});
