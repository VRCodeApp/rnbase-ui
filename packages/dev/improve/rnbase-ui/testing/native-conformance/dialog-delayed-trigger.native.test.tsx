import * as React from "react";
import { renderToString } from "react-dom/server";
import { Text, type View } from "react-native";
import { act, render } from "@testing-library/react-native";
import { Dialog } from "@rnbase-ui/react/dialog";
import { nativePublicHost } from "#overlay-fixture";

function createDetachedDialog() {
  const handle = Dialog.createHandle();
  const triggerRef = React.createRef<React.ComponentRef<typeof View>>();
  const onOpenChange = jest.fn();
  const capture = jest.fn();
  const renderTrigger: Dialog.Trigger.Props["render"] = (props, state) => {
    capture(
      props.role,
      props.nativeID,
      props.accessibilityState?.expanded,
      state.open,
      Reflect.get(props, "data-popup-open"),
    );
    return <>{props.children}</>;
  };

  function Trigger({ server = false }) {
    return (
      <Dialog.Trigger
        handle={handle}
        id="trigger"
        ref={triggerRef}
        render={server ? renderTrigger : undefined}
      >
        Trigger
      </Dialog.Trigger>
    );
  }

  function Root() {
    return (
      <Dialog.Root
        handle={handle}
        defaultOpen
        defaultTriggerId="trigger"
        onOpenChange={onOpenChange}
      />
    );
  }

  function expectClosedServerTrigger(tree: React.ReactElement) {
    capture.mockClear();
    expect(renderToString(tree)).toContain("Trigger");
    expect(capture.mock.calls).toEqual([["button", "trigger", false, false, undefined]]);
  }

  return { handle, onOpenChange, triggerRef, Trigger, Root, expectClosedServerTrigger };
}

describe("<Dialog.Root />", () => {
  describe("handle-backed root ownership", () => {
    it("moves the mounted detached trigger from its stable fallback store to the default-open root", async () => {
      const { handle, onOpenChange, triggerRef, Trigger, Root, expectClosedServerTrigger } =
        createDetachedDialog();
      const fallbackStore = handle.serverStore;

      function App({ server = false, withRoot = true }) {
        return (
          <>
            {withRoot && <Root />}
            <Trigger server={server} />
          </>
        );
      }

      expectClosedServerTrigger(<App server />);
      expect(handle.isOpen).toBe(false);
      expect(handle.store).toBe(fallbackStore);
      expect(triggerRef.current).toBeNull();

      // The native tree starts fresh. Its trigger commits before the root attaches.
      const scene = await render(<App withRoot={false} />);
      const closed = scene.getByRole("button", { name: "Trigger", expanded: false });
      const host = nativePublicHost(closed);
      expect(triggerRef.current).toBe(host);
      expect(closed).toHaveProp("nativeID", "trigger");
      expect(closed).not.toHaveProp("data-popup-open");
      expect(fallbackStore.context.triggerElements.getById("trigger")).toBe(host);

      await scene.rerender(<App />);
      const open = scene.getByRole("button", { name: "Trigger", expanded: true });
      expect(nativePublicHost(open)).toBe(host);
      expect(triggerRef.current).toBe(host);
      expect(open).toHaveProp("nativeID", "trigger");
      expect(open).toHaveProp("data-popup-open", "");
      expect(handle.isOpen).toBe(true);
      expect(handle.store).not.toBe(fallbackStore);
      expect(handle.store.context.triggerElements.getById("trigger")).toBe(host);
      expect(fallbackStore.context.triggerElements.getById("trigger")).toBeUndefined();
      expect(handle.serverStore).toBe(fallbackStore);
      expectClosedServerTrigger(<App server />);

      await scene.rerender(<App withRoot={false} />);
      const detached = scene.getByRole("button", { name: "Trigger", expanded: false });
      expect(nativePublicHost(detached)).toBe(host);
      expect(detached).not.toHaveProp("data-popup-open");
      expect(handle.isOpen).toBe(false);
      expect(handle.store).toBe(fallbackStore);
      expect(fallbackStore.context.triggerElements.getById("trigger")).toBe(host);
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("keeps the detached server snapshot closed while the root closes before the delayed native trigger mounts", async () => {
      const { handle, onOpenChange, triggerRef, Trigger, Root, expectClosedServerTrigger } =
        createDetachedDialog();
      const fallbackStore = handle.serverStore;
      let suspend = false;
      let resume!: () => void;
      const gate = new Promise<void>((resolve) => {
        resume = resolve;
      });

      function DelayedTrigger({ server }: { server: boolean }) {
        if (suspend && !server) throw gate;
        return <Trigger server={server} />;
      }

      function App({ server = false }) {
        return (
          <>
            <Root />
            <React.Suspense fallback={server ? "Loading" : <Text>Loading</Text>}>
              <DelayedTrigger server={server} />
            </React.Suspense>
          </>
        );
      }

      expectClosedServerTrigger(<App server />);
      expect(handle.isOpen).toBe(false);
      expect(handle.store).toBe(fallbackStore);
      expect(triggerRef.current).toBeNull();

      suspend = true;
      const scene = await render(<App />);
      try {
        expect(scene.getByText("Loading")).toBeVisible();
        expect(scene.queryByRole("button", { name: "Trigger" })).toBeNull();
        expect(triggerRef.current).toBeNull();
        await act(async () => {});
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(handle.isOpen).toBe(true);
        const liveStore = handle.store;
        expect(liveStore).not.toBe(fallbackStore);
        expectClosedServerTrigger(<App server />);
        expect(handle.isOpen).toBe(true);

        await act(() => handle.close());
        expect(handle.isOpen).toBe(false);
        expect(handle.store).toBe(liveStore);
        expect(handle.serverStore).toBe(fallbackStore);
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "imperative-action" }),
        );
        expectClosedServerTrigger(<App server />);
        expect(scene.getByText("Loading")).toBeVisible();
        expect(scene.queryByRole("button", { name: "Trigger" })).toBeNull();
        expect(triggerRef.current).toBeNull();
      } finally {
        suspend = false;
        await act(async () => {
          resume();
          await gate;
        });
      }

      expect(scene.queryByText("Loading")).toBeNull();
      const revealed = scene.getByRole("button", { name: "Trigger", expanded: false });
      const host = nativePublicHost(revealed);
      expect(triggerRef.current).toBe(host);
      expect(revealed).toHaveProp("nativeID", "trigger");
      expect(revealed).not.toHaveProp("data-popup-open");
      expect(handle.isOpen).toBe(false);
      expect(onOpenChange).toHaveBeenCalledTimes(1);

      await act(() => handle.open("trigger"));
      const open = scene.getByRole("button", { name: "Trigger", expanded: true });
      expect(nativePublicHost(open)).toBe(host);
      expect(open).toHaveProp("data-popup-open", "");
      expect(handle.isOpen).toBe(true);
      expect(onOpenChange).toHaveBeenNthCalledWith(
        2,
        true,
        expect.objectContaining({ reason: "imperative-action", trigger: host }),
      );

      await act(() => handle.close());
      const closed = scene.getByRole("button", { name: "Trigger", expanded: false });
      expect(nativePublicHost(closed)).toBe(host);
      expect(triggerRef.current).toBe(host);
      expect(closed).not.toHaveProp("data-popup-open");
      expect(handle.isOpen).toBe(false);
      expect(onOpenChange).toHaveBeenCalledTimes(3);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "imperative-action" }),
      );
    });
  });
});
