import * as React from "react";
import { dirname, join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.ios"),
);

const fabric = createFabricHarness({ imperativeEvents: true });
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));

const { View } = require("react-native") as typeof import("react-native");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { FloatingPortal } = require("#private-floating-portal");
const { useFloatingRootStore, useDismiss } =
  require("#popup-focus-dismiss-fixture") as typeof import("#popup-focus-dismiss-fixture");
type OnChange = import("#popup-focus-dismiss-fixture").OnChange;
const NativeEvent = jest.requireActual(
  join(
    dirname(require.resolve("react-native/package.json")),
    "src/private/webapis/dom/events/Event.js",
  ),
).default;
const surface = 1;
const mount = (tree: React.ReactElement) =>
  React.act(async () => {
    fabric.renderer.render(tree, surface, null, true);
  });

function Layer({
  id,
  open,
  onOpenChange,
  mode,
}: {
  id: string;
  open: boolean;
  onOpenChange: OnChange;
  mode: "intentional" | "sloppy";
}) {
  const store = useFloatingRootStore({ open, onOpenChange });
  const interaction = useDismiss(store, { outsidePressEvent: mode });
  const attach = React.useCallback(
    (node: React.ComponentRef<typeof View> | null) => {
      store.update({ positionerElement: node });
    },
    [store],
  );
  return open ? (
    <FloatingPortal store={store}>
      <View ref={attach} nativeID={id} testID={id} {...interaction.floating} />
    </FloatingPortal>
  ) : null;
}

function fixture(
  older: OnChange,
  target: OnChange,
  targetIsLater: boolean,
  mode: "sloppy" | "intentional" = "sloppy",
) {
  return (bothOpen: boolean) =>
    mount(
      <PortalHost>
        <Layer id="older" open={bothOpen || targetIsLater} onOpenChange={older} mode={mode} />
        <Layer id="target" open={bothOpen || !targetIsLater} onOpenChange={target} mode={mode} />
      </PortalHost>,
    );
}

function host(id: string) {
  const host = fabric.renderer.getPublicInstanceFromRootTag(surface).getElementById(id);
  if (!host?.isConnected) throw new Error("Missing mounted " + id);
  return host as unknown as EventTarget;
}

async function press(target: EventTarget, type = "mousedown", button = 0) {
  const event = Object.assign(new NativeEvent(type, { bubbles: true, cancelable: true }), {
    button,
  });
  await React.act(async () => {
    target.dispatchEvent(event);
  });
  return event;
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

describe("press ownership across independent non-modal layers", () => {
  describe.each([
    { name: "later-opened", targetIsLater: true, expectedCloses: 0 },
    { name: "earlier-opened", targetIsLater: false, expectedCloses: 1 },
  ])("$name layer", ({ targetIsLater, expectedCloses }) => {
    it("sloppy mousedown respects opening order", async () => {
      const older = jest.fn();
      const target = jest.fn();
      const update = fixture(older, target, targetIsLater);
      await update(false);
      await update(true);
      host("older");
      const node = host("target");
      expect(older).not.toHaveBeenCalled();
      expect(target).not.toHaveBeenCalled();
      const event = await press(node);
      expect(older).toHaveBeenCalledTimes(expectedCloses);
      if (expectedCloses) {
        const [open, details] = older.mock.calls[0];
        expect(open).toBe(false);
        expect(details.reason).toBe("outside-press");
        expect(details.event === event).toBe(true);
      }
      expect(target).not.toHaveBeenCalled();
    });
  });
});

describe("standalone Fabric mouse events", () => {
  it("honors cancellation, secondary buttons and the intentional phase", async () => {
    const other = jest.fn();
    const target = jest.fn();
    const update = fixture(other, target, false);
    await update(false);
    await update(true);
    const node = host("target");
    function veto(event: Event) {
      event.preventDefault();
    }
    node.addEventListener("mousedown", veto);
    await press(node);
    node.removeEventListener("mousedown", veto);
    await press(node, "mousedown", 2);
    expect(other).not.toHaveBeenCalled();
    await press(node);
    expect(other).toHaveBeenCalledTimes(1);
    await fixture(other, target, false, "intentional")(true);
    await press(node);
    expect(other).toHaveBeenCalledTimes(1);
    expect(target).not.toHaveBeenCalled();
  });

  it("keeps a separate PortalHost outside the mouse dismissal scope", async () => {
    const close = jest.fn();
    await mount(
      <>
        <PortalHost>
          <View nativeID="unrelated" />
        </PortalHost>
        <PortalHost>
          <View nativeID="outside" />
          <Layer id="popup" open onOpenChange={close} mode="sloppy" />
        </PortalHost>
      </>,
    );
    await press(host("unrelated"));
    expect(close).not.toHaveBeenCalled();
    await press(host("outside"));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("ignores the paired mouse event through release or cancellation", async () => {
    const other = jest.fn();
    const target = jest.fn();
    const update = fixture(other, target, false);
    await update(false);
    await update(true);
    const node = host("target");
    for (const end of ["pointerup", "pointercancel"]) {
      other.mockClear();
      const pointer = { pointerType: "mouse", pointerId: 7, isPrimary: true, button: 0 };
      await fabric.dispatch(surface, "target", "topPointerDown", { ...pointer, buttons: 1 });
      expect(other).toHaveBeenCalledTimes(1);
      await press(node);
      expect(other).toHaveBeenCalledTimes(1);
      await fabric.dispatch(
        surface,
        "target",
        end === "pointerup" ? "topPointerUp" : "topPointerCancel",
        { ...pointer, buttons: 0 },
      );
      await press(node);
      expect(other).toHaveBeenCalledTimes(2);
    }
    expect(target).not.toHaveBeenCalled();
  });
});
