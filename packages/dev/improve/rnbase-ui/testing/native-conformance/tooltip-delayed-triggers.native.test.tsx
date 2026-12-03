import * as React from "react";
import { renderToString } from "react-dom/server";
import { Pressable, Text, type View } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { nativePublicHost } from "#overlay-fixture";

function captureServerTrigger() {
  const capture = jest.fn();
  const renderTrigger: Tooltip.Trigger.Props["render"] = (props, state) => {
    capture(props.nativeID, state.open, Reflect.get(props, "data-popup-open"));
    return <>{props.children}</>;
  };
  return { capture, renderTrigger };
}

describe("<Tooltip.Root />", () => {
  it("keeps a default-open root open until its detached trigger mounts after Suspense", async () => {
    const handle = Tooltip.createHandle();
    const onOpenChange = jest.fn();
    const serverRoot = jest.fn(() => null);
    const { capture, renderTrigger } = captureServerTrigger();
    const triggerRef = React.createRef<React.ComponentRef<typeof View>>();
    let suspend = false;
    let resume!: () => void;
    const gate = new Promise<void>((resolve) => {
      resume = resolve;
    });

    function DelayedTrigger({ server }: { server: boolean }) {
      if (suspend) throw gate;
      return (
        <Tooltip.Trigger
          handle={handle}
          id="trigger"
          ref={triggerRef}
          render={server ? renderTrigger : undefined}
        >
          Trigger
        </Tooltip.Trigger>
      );
    }

    function App({ server = false, showTrigger = true }) {
      return (
        <>
          <Tooltip.Root
            handle={handle}
            defaultOpen
            defaultTriggerId="trigger"
            onOpenChange={onOpenChange}
          >
            {server ? serverRoot : null}
          </Tooltip.Root>
          <React.Suspense fallback={server ? "Loading" : <Text>Loading</Text>}>
            {showTrigger && <DelayedTrigger server={server} />}
          </React.Suspense>
        </>
      );
    }

    expect(renderToString(<App server />)).toContain("Trigger");
    expect(serverRoot).toHaveBeenCalledTimes(1);
    expect(capture.mock.calls).toEqual([["trigger", false, undefined]]);
    expect(handle.isOpen).toBe(false);
    expect(triggerRef.current).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();

    suspend = true;
    // This is a fresh native commit with the same handle. The server output is never mounted.
    const scene = await render(<App />);
    try {
      expect(scene.getByText("Loading")).toBeVisible();
      expect(scene.queryByRole("button", { name: "Trigger" })).toBeNull();
      expect(triggerRef.current).toBeNull();
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(handle.isOpen).toBe(true);
      // Let queued active-trigger removal checks run while the gate is still closed.
      await act(async () => {});
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(handle.isOpen).toBe(true);
    } finally {
      suspend = false;
      await act(async () => {
        resume();
        await gate;
      });
    }

    const trigger = scene.getByRole("button", { name: "Trigger" });
    expect(scene.queryByText("Loading")).toBeNull();
    expect(triggerRef.current).toBe(nativePublicHost(trigger));
    expect(trigger).toHaveProp("nativeID", "trigger");
    expect(trigger).toHaveProp("data-popup-open", "");
    expect(handle.isOpen).toBe(true);
    expect(onOpenChange).not.toHaveBeenCalled();

    await scene.rerender(<App showTrigger={false} />);
    expect(triggerRef.current).toBeNull();
    expect(scene.queryByRole("button", { name: "Trigger" })).toBeNull();
    expect(handle.isOpen).toBe(false);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "none" }));
    await scene.unmount();
  });

  it("keeps a controlled root open while ownership moves to a trigger awaiting a second native root", async () => {
    const handle = Tooltip.createHandle();
    const onOpenChange = jest.fn();
    const { capture, renderTrigger } = captureServerTrigger();
    const triggerARef = React.createRef<React.ComponentRef<typeof View>>();
    const triggerBRef = React.createRef<React.ComponentRef<typeof View>>();

    function TriggerB({ server = false }) {
      return (
        <Tooltip.Trigger
          handle={handle}
          id="trigger-b"
          ref={triggerBRef}
          render={server ? renderTrigger : undefined}
        >
          Trigger B
        </Tooltip.Trigger>
      );
    }

    function App({ server = false }) {
      const [open, setOpen] = React.useState(true);
      const [activeTriggerId, setActiveTriggerId] = React.useState("trigger-a");
      return (
        <>
          {!server && (
            <Pressable accessibilityRole="button" onPress={() => setActiveTriggerId("trigger-b")}>
              <Text>Switch to B</Text>
            </Pressable>
          )}
          <Tooltip.Root
            handle={handle}
            open={open}
            triggerId={activeTriggerId}
            onOpenChange={(nextOpen, details) => {
              onOpenChange(nextOpen, details);
              setOpen(nextOpen);
            }}
          />
          {activeTriggerId === "trigger-a" && (
            <Tooltip.Trigger
              handle={handle}
              id="trigger-a"
              ref={triggerARef}
              render={server ? renderTrigger : undefined}
            >
              Trigger A
            </Tooltip.Trigger>
          )}
        </>
      );
    }

    expect(renderToString(<App server />)).toContain("Trigger A");
    expect(renderToString(<TriggerB server />)).toBe("Trigger B");
    expect(capture.mock.calls).toEqual([
      ["trigger-a", false, undefined],
      ["trigger-b", false, undefined],
    ]);
    expect(handle.isOpen).toBe(false);
    expect(triggerARef.current).toBeNull();
    expect(triggerBRef.current).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();

    const owner = await render(<App />);
    const switchButton = owner.getByRole("button", { name: "Switch to B" });
    const switchHost = nativePublicHost(switchButton);
    const triggerA = owner.getByRole("button", { name: "Trigger A" });
    const hostA = nativePublicHost(triggerA);
    expect(triggerARef.current).toBe(hostA);
    expect(triggerA).toHaveProp("nativeID", "trigger-a");
    expect(triggerA).toHaveProp("data-popup-open", "");
    expect(handle.isOpen).toBe(true);

    await fireEvent.press(switchButton);
    expect(triggerARef.current).toBeNull();
    expect(owner.queryByRole("button", { name: "Trigger A" })).toBeNull();
    expect(owner.queryByRole("button", { name: "Trigger B" })).toBeNull();
    expect(triggerBRef.current).toBeNull();
    await act(async () => {});
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(handle.isOpen).toBe(true);

    // A server render must still read the detached snapshot while the live root selects B.
    capture.mockClear();
    expect(renderToString(<TriggerB server />)).toBe("Trigger B");
    expect(capture.mock.calls).toEqual([["trigger-b", false, undefined]]);
    expect(triggerBRef.current).toBeNull();
    expect(handle.isOpen).toBe(true);

    const secondRoot = await render(<TriggerB />);
    const triggerB = secondRoot.getByRole("button", { name: "Trigger B" });
    const hostB = nativePublicHost(triggerB);
    expect(triggerBRef.current).toBe(hostB);
    expect(hostB).not.toBe(hostA);
    expect(triggerB).toHaveProp("nativeID", "trigger-b");
    expect(triggerB).toHaveProp("data-popup-open", "");
    expect(owner.queryByRole("button", { name: "Trigger B" })).toBeNull();
    expect(secondRoot.queryByRole("button", { name: "Switch to B" })).toBeNull();
    expect(nativePublicHost(owner.getByRole("button", { name: "Switch to B" }))).toBe(switchHost);
    expect(handle.isOpen).toBe(true);
    expect(onOpenChange).not.toHaveBeenCalled();

    await secondRoot.unmount();
    expect(triggerBRef.current).toBeNull();
    expect(handle.isOpen).toBe(false);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "none" }));
    expect(nativePublicHost(owner.getByRole("button", { name: "Switch to B" }))).toBe(switchHost);
    await owner.unmount();
  });
});
