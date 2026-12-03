import * as React from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost, portalContextBridge, type PortalHostHandle } from "@rnbase-ui/react/host";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { Popover } from "@rnbase-ui/react/popover";
import { Toast } from "@rnbase-ui/react/toast";
import { cancellablePressEvent, nativeKeyEvent } from "#events";
import { createNativeTouchDispatcher } from "#touch-dispatch";

const AppContext = React.createContext("default");

function useAppContextBridge() {
  const value = React.useContext(AppContext);
  return portalContextBridge((children) => (
    <AppContext.Provider value={value}>{children}</AppContext.Provider>
  ));
}

function ContextValue() {
  return <Text>{React.useContext(AppContext)}</Text>;
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it.each(["nearest", "explicit"] as const)(
  "leaves both navigation triggers in the native hit area for the %s portal host",
  async (host) => {
    const destination = React.createRef<PortalHostHandle>();
    const root = React.createRef<React.ComponentRef<typeof View>>();
    const backdrop = React.createRef<React.ComponentRef<typeof View>>();
    const navigationChange = jest.fn();
    const triggerPress = jest.fn();
    const rootTouch = jest.fn();
    const hostTouch = jest.fn();
    const example = (
      <NavigationMenu.Root
        ref={root}
        defaultValue="one"
        onValueChange={navigationChange}
        onTouchStart={rootTouch}
        testID="navigation-root"
      >
        <NavigationMenu.List>
          <NavigationMenu.Item value="one">
            <NavigationMenu.Trigger>One</NavigationMenu.Trigger>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="two">
            <NavigationMenu.Trigger onPress={triggerPress}>Two</NavigationMenu.Trigger>
            <NavigationMenu.Content>Two content</NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal container={host === "explicit" ? destination : undefined}>
          <NavigationMenu.Backdrop ref={backdrop} testID="navigation-backdrop" />
          <NavigationMenu.Viewport />
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    );
    await render(
      <View>
        <PortalHost ref={destination} testID="navigation-host" onTouchStart={hostTouch}>
          {host === "nearest" ? example : null}
        </PortalHost>
        {host === "explicit" ? example : null}
      </View>,
    );

    Object.defineProperty(root.current, "measureInWindow", {
      value: (receive: (x: number, y: number, w: number, h: number) => void) =>
        receive(35, 70, 160, 30),
    });
    Object.defineProperty(backdrop.current, "measureInWindow", {
      value: (receive: (x: number, y: number, w: number, h: number) => void) =>
        receive(15, 30, 270, 350),
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 75));
    });
    const backdropView = screen.getByTestId("navigation-backdrop", {
      includeHiddenElements: true,
    });
    expect(backdropView.props.pointerEvents).toBe("box-none");
    const hitRegions = backdropView.children
      .filter((child) => typeof child !== "string")
      .map((child) => StyleSheet.flatten(child.props.style));
    expect(hitRegions).toEqual([
      expect.objectContaining({ top: 0, height: 40 }),
      expect.objectContaining({ top: 70, bottom: 0 }),
      expect.objectContaining({ top: 40, height: 30, width: 20 }),
      expect.objectContaining({ top: 40, height: 30, left: 180 }),
    ]);

    const start = { nativeEvent: { pageX: 150, pageY: 85, timestamp: 0 } };
    const end = { nativeEvent: { pageX: 150, pageY: 85, timestamp: 100 } };
    const hostView = screen.getByTestId("navigation-host");
    const rootView = screen.getByTestId("navigation-root");
    // The test renderer delivers one handler at a time. Dispatch the native bubble order.
    await fireEvent(rootView, "touchStart", start);
    if (host === "nearest") {
      await fireEvent(hostView, "touchStart", start);
    }
    await userEvent.setup().press(screen.getByRole("button", { name: "Two" }));
    await fireEvent(rootView, "touchEnd", end);
    if (host === "nearest") {
      await fireEvent(hostView, "touchEnd", end);
    }
    expect(rootTouch).toHaveBeenCalledTimes(1);
    expect(hostTouch).toHaveBeenCalledTimes(host === "nearest" ? 1 : 0);
    expect(triggerPress).toHaveBeenCalledTimes(1);
    expect(navigationChange).toHaveBeenCalledTimes(1);
    expect(navigationChange).toHaveBeenCalledWith(
      "two",
      expect.objectContaining({ reason: "trigger-press" }),
    );
    expect(screen.getByText("Two content")).toBeVisible();
  },
);

it("routes one backdrop gesture to the top popup, including when its dismissal is canceled", async () => {
  let cancel = true;
  const navigationChange = jest.fn();
  const nestedChange = jest.fn((open: boolean, details: Popover.Root.ChangeEventDetails) => {
    if (!open && cancel) {
      details.cancel();
    }
  });
  const consumerTouchStart = jest.fn();
  const consumerTouchEnd = jest.fn();
  const consumerPress = jest.fn();
  const backgroundPress = jest.fn();

  await render(
    <PortalHost testID="gesture-host" onTouchEnd={consumerTouchEnd}>
      <Pressable onPress={backgroundPress}>
        <Text>Background control</Text>
      </Pressable>
      <NavigationMenu.Root defaultValue="one" onValueChange={navigationChange}>
        <NavigationMenu.List>
          <NavigationMenu.Item value="one">
            <NavigationMenu.Trigger>One</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <Popover.Root onOpenChange={nestedChange}>
                <Popover.Trigger>Open details</Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner
                    testID="gesture-positioner"
                    anchor={{
                      getBoundingClientRect: () => ({ x: 40, y: 70, width: 110, height: 30 }),
                    }}
                  >
                    <Popover.Popup>Nested content</Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Backdrop
            testID="gesture-backdrop"
            onTouchStart={consumerTouchStart}
            onPress={consumerPress}
          />
          <NavigationMenu.Viewport />
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    </PortalHost>,
  );

  const user = userEvent.setup();
  await user.press(screen.getByRole("button", { name: "Open details" }));
  await fireEvent(screen.getByTestId("gesture-positioner"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 40 } },
  });
  expect(screen.getByText("Nested content")).toBeVisible();
  expect(nestedChange).toHaveBeenCalledTimes(1);
  const host = screen.getByTestId("gesture-host");
  const backdrop = screen.getByTestId("gesture-backdrop", { includeHiddenElements: true });
  async function tapBackdrop(timestamp: number) {
    const start = { nativeEvent: { pageX: 210, pageY: 300, timestamp } };
    const end = { nativeEvent: { pageX: 210, pageY: 300, timestamp: timestamp + 100 } };
    await fireEvent(backdrop, "touchStart", start);
    await fireEvent(host, "touchStart", start);
    await fireEvent(backdrop, "click", cancellablePressEvent());
    await fireEvent(host, "touchEnd", end);
  }

  await tapBackdrop(0);
  expect(nestedChange).toHaveBeenCalledTimes(2);
  expect(nestedChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "outside-press", isCanceled: true }),
  );
  expect(screen.getByText("Nested content")).toBeVisible();
  expect(navigationChange).not.toHaveBeenCalled();

  cancel = false;
  await tapBackdrop(200);
  expect(nestedChange).toHaveBeenCalledTimes(3);
  expect(nestedChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "outside-press", isCanceled: false }),
  );
  expect(screen.queryByText("Nested content")).toBeNull();
  expect(screen.getByRole("button", { name: "Open details" })).toBeVisible();
  expect(navigationChange).not.toHaveBeenCalled();

  await tapBackdrop(400);
  expect(navigationChange).toHaveBeenCalledTimes(1);
  expect(navigationChange).toHaveBeenCalledWith(
    null,
    expect.objectContaining({ reason: "outside-press" }),
  );
  expect(screen.queryByRole("button", { name: "Open details" })).toBeNull();
  expect(consumerTouchStart).toHaveBeenCalledTimes(3);
  expect(consumerTouchEnd).toHaveBeenCalledTimes(3);
  expect(consumerPress).toHaveBeenCalledTimes(3);
  expect(backgroundPress).not.toHaveBeenCalled();
  await user.press(screen.getByText("Background control"));
  expect(backgroundPress).toHaveBeenCalledTimes(1);
});

it("moves NavigationMenu into an explicit native host and updates the Content source context without remounting", async () => {
  const destination = React.createRef<PortalHostHandle>();
  const portal = React.createRef<React.ComponentRef<typeof View>>();
  const viewport = React.createRef<React.ComponentRef<typeof View>>();
  const content = React.createRef<React.ComponentRef<typeof View>>();
  const mounted = jest.fn();

  function ContentValue() {
    React.useEffect(mounted, []);
    return <ContextValue />;
  }

  function SourceContent() {
    const bridge = useAppContextBridge();
    return (
      <NavigationMenu.Content ref={content} testID="moved-content" {...bridge}>
        <ContentValue />
      </NavigationMenu.Content>
    );
  }

  function Example({ context }: { context: string }) {
    const bridge = useAppContextBridge();
    return (
      <NavigationMenu.Root defaultValue="one" testID="source">
        <NavigationMenu.List>
          <NavigationMenu.Item value="one">
            <NavigationMenu.Trigger>One</NavigationMenu.Trigger>
            <AppContext.Provider value={context}>
              <SourceContent />
            </AppContext.Provider>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal ref={portal} container={destination} {...bridge}>
          <ContextValue />
          <NavigationMenu.Viewport ref={viewport} testID="destination-viewport" />
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    );
  }

  const tree = (context: string) => (
    <View>
      <PortalHost ref={destination} testID="host" />
      <AppContext.Provider value="portal context">
        <Example context={context} />
      </AppContext.Provider>
    </View>
  );
  const { rerender } = await render(tree("content context"));
  const host = within(screen.getByTestId("host"));
  expect(host.getByText("portal context")).toBeVisible();
  expect(
    within(host.getByTestId("destination-viewport")).getByText("content context"),
  ).toBeVisible();
  expect(within(screen.getByTestId("source")).queryByTestId("moved-content")).toBeNull();
  expect(portal.current).toBeTruthy();
  expect(viewport.current).toBeTruthy();
  const contentNode = content.current;
  expect(contentNode).toBeTruthy();
  const mountsBeforeUpdate = mounted.mock.calls.length;

  await rerender(tree("updated context"));
  expect(
    within(host.getByTestId("destination-viewport")).getByText("updated context"),
  ).toBeVisible();
  expect(content.current).toBe(contentNode);
  expect(mounted).toHaveBeenCalledTimes(mountsBeforeUpdate);
});

it("dismisses a nested hosted overlay first and returns focus to the navigation trigger", async () => {
  jest.useFakeTimers();
  const trigger = React.createRef<React.ComponentRef<typeof View>>();
  const navigationChange = jest.fn();
  const dialogChange = jest.fn();
  await render(
    <PortalHost testID="host">
      <NavigationMenu.Root defaultValue="one" onValueChange={navigationChange}>
        <NavigationMenu.List>
          <NavigationMenu.Item value="one">
            <NavigationMenu.Trigger ref={trigger}>One</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <Dialog.Root modal={false} onOpenChange={dialogChange}>
                <Dialog.Trigger>Open nested details</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Popup testID="nested-dialog">Nested details</Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal testID="navigation-portal">
          <NavigationMenu.Viewport testID="navigation-viewport" />
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    </PortalHost>,
  );
  const focus = jest.fn();
  Object.defineProperty(trigger.current, "focus", { value: focus });
  await userEvent
    .setup({ advanceTimers: jest.advanceTimersByTime })
    .press(screen.getByRole("button", { name: "Open nested details" }));
  expect(screen.getByTestId("nested-dialog")).toBeVisible();
  await fireEvent(screen.getByTestId("navigation-viewport"), "pointerLeave", {
    nativeEvent: { pointerType: "mouse" },
  });
  await act(() => jest.advanceTimersByTime(50));
  expect(screen.getByTestId("nested-dialog")).toBeVisible();
  expect(navigationChange).not.toHaveBeenCalled();

  await fireEvent(screen.getByTestId("navigation-viewport"), "keyDown", nativeKeyEvent("Escape"));
  expect(dialogChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "escape-key" }),
  );
  expect(screen.queryByTestId("nested-dialog")).toBeNull();
  expect(navigationChange).not.toHaveBeenCalled();
  expect(focus).not.toHaveBeenCalled();

  await fireEvent(screen.getByTestId("navigation-viewport"), "keyDown", nativeKeyEvent("Escape"));
  expect(navigationChange).toHaveBeenLastCalledWith(
    null,
    expect.objectContaining({ reason: "escape-key" }),
  );
  expect(focus).toHaveBeenCalledTimes(1);
});

it("hands mouse hover from a navigation trigger to its hosted viewport before delayed dismissal", async () => {
  jest.useFakeTimers();
  const change = jest.fn();
  await render(
    <PortalHost>
      <NavigationMenu.Root delay={20} closeDelay={30} onValueChange={change}>
        <NavigationMenu.List>
          <NavigationMenu.Item value="one">
            <NavigationMenu.Trigger>One</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <Text>Hovered content</Text>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Viewport testID="navigation-viewport" />
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    </PortalHost>,
  );
  const trigger = screen.getByRole("button", { name: "One" });
  const event = { nativeEvent: { pointerType: "mouse" } };
  await fireEvent(trigger, "hoverIn", event);
  await act(() => jest.advanceTimersByTime(20));
  expect(screen.getByText("Hovered content")).toBeVisible();
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(trigger);
  expect(change).toHaveBeenCalledTimes(1);

  await fireEvent(trigger, "hoverOut", event);
  await fireEvent(screen.getByTestId("navigation-viewport"), "pointerEnter", event);
  await act(() => jest.advanceTimersByTime(30));
  expect(screen.getByText("Hovered content")).toBeVisible();

  await fireEvent(screen.getByTestId("navigation-viewport"), "pointerLeave", event);
  await act(() => jest.advanceTimersByTime(30));
  expect(change).toHaveBeenLastCalledWith(
    null,
    expect.objectContaining({ reason: "trigger-hover" }),
  );
  expect(screen.queryByText("Hovered content")).toBeNull();
});

describe("explicit native portal destinations", () => {
  function PortalContent({
    container,
    publicRef,
  }: {
    container: React.ComponentProps<typeof Toast.Portal>["container"];
    publicRef?: React.Ref<React.ComponentRef<typeof View>>;
  }) {
    const bridge = useAppContextBridge();
    return (
      <Toast.Provider timeout={0}>
        <Toast.Portal container={container} ref={publicRef} {...bridge}>
          <ContextValue />
        </Toast.Portal>
      </Toast.Provider>
    );
  }

  it.each(["before", "after"] as const)(
    "attaches a sibling host committed %s the portal without a frame",
    async (order) => {
      jest.useFakeTimers();
      const destination = React.createRef<PortalHostHandle>();
      const publicRef = React.createRef<React.ComponentRef<typeof View>>();
      const host = <PortalHost ref={destination} testID="commit-host" />;
      const source = (
        <AppContext.Provider value="sibling portal">
          <PortalContent container={destination} publicRef={publicRef} />
        </AppContext.Provider>
      );

      await render(
        <>
          {order === "before" ? host : source}
          {order === "before" ? source : host}
        </>,
      );

      expect(publicRef.current).toBeTruthy();
      expect(within(screen.getByTestId("commit-host")).getByText("sibling portal")).toBeVisible();
    },
  );

  it.each([false, true])(
    "attaches to a later callback-ref host and reconnects after its removal (nearest=%s)",
    async (nearest) => {
      jest.useFakeTimers();
      const destination = React.createRef<PortalHostHandle>();
      const publicRef = React.createRef<React.ComponentRef<typeof View>>();

      function HostSwitch() {
        const [visible, setVisible] = React.useState(false);
        const attach = React.useCallback((handle: PortalHostHandle | null) => {
          destination.current = handle;
        }, []);

        return (
          <>
            <Pressable testID="toggle-destination" onPress={() => setVisible(!visible)} />
            {visible && <PortalHost ref={attach} testID="later-host" />}
          </>
        );
      }

      const tree = (
        <>
          <HostSwitch />
          <AppContext.Provider value="detached portal">
            <PortalContent container={destination} publicRef={publicRef} />
          </AppContext.Provider>
        </>
      );
      await render(nearest ? <PortalHost>{tree}</PortalHost> : tree);

      const toggle = screen.getByTestId("toggle-destination");
      expect(publicRef.current).toBeNull();
      expect(screen.queryByText("detached portal")).toBeNull();
      await fireEvent.press(toggle);
      const firstDestination = destination.current;
      const firstPortal = publicRef.current;
      expect(firstDestination).toBeTruthy();
      expect(firstPortal).toBeTruthy();
      expect(within(screen.getByTestId("later-host")).getByText("detached portal")).toBeVisible();

      await fireEvent.press(toggle);
      expect(destination.current).toBeNull();
      expect(publicRef.current).toBeNull();
      expect(screen.queryByText("detached portal")).toBeNull();
      expect(firstDestination!.destination.snapshot()).toHaveLength(0);

      await fireEvent.press(toggle);
      expect(destination.current).not.toBe(firstDestination);
      expect(publicRef.current).not.toBe(firstPortal);
      expect(within(screen.getByTestId("later-host")).getByText("detached portal")).toBeVisible();
    },
  );

  it("does not schedule frame checks while an explicit host stays absent", async () => {
    jest.useFakeTimers();
    const requestFrame = jest.spyOn(globalThis, "requestAnimationFrame");
    const destination = React.createRef<PortalHostHandle>();
    const publicRef = React.createRef<React.ComponentRef<typeof View>>();
    const { unmount } = await render(
      <PortalContent container={destination} publicRef={publicRef} />,
    );

    await act(() => jest.advanceTimersByTime(64));
    expect(publicRef.current).toBeNull();
    await unmount();
    expect(requestFrame).not.toHaveBeenCalled();
  });

  it("keeps direct handles attached to their own hosts and cleans up when switching handles", async () => {
    const first = React.createRef<PortalHostHandle>();
    const second = React.createRef<PortalHostHandle>();
    const hosts = (
      <React.Fragment key="hosts">
        <PortalHost ref={first} testID="direct-first" />
        <PortalHost ref={second} testID="direct-second" />
      </React.Fragment>
    );
    const withContainer = (container: PortalHostHandle | null) => (
      <View>
        {hosts}
        {container && <PortalContent container={container} />}
      </View>
    );
    const { rerender } = await render(withContainer(null));

    await rerender(withContainer(first.current));
    expect(within(screen.getByTestId("direct-first")).getByText("default")).toBeVisible();
    await rerender(withContainer(second.current));
    expect(within(screen.getByTestId("direct-first")).queryByText("default")).toBeNull();
    expect(within(screen.getByTestId("direct-second")).getByText("default")).toBeVisible();
  });
});

it("hosts Toast outside its provider subtree and lets a root own its exit lifetime", async () => {
  const destination = React.createRef<PortalHostHandle>();
  const portalRef = React.createRef<React.ComponentRef<typeof View>>();
  const manager = Toast.createToastManager();
  const onClose = jest.fn();
  const onRemove = jest.fn();
  const cancel = jest.fn();
  const onExit = jest.fn((_complete: () => void) => cancel);

  function ToastList() {
    const { toasts } = Toast.useToastManager();
    const bridge = useAppContextBridge();
    return (
      <Toast.Portal container={destination} ref={portalRef} {...bridge}>
        <Toast.Viewport>
          <ContextValue />
          {toasts.map((toast) => (
            <Toast.Root key={toast.id} toast={toast} testID={toast.id} onExit={onExit}>
              <Toast.Title />
              <Toast.Close aria-label="Dismiss" />
            </Toast.Root>
          ))}
        </Toast.Viewport>
      </Toast.Portal>
    );
  }

  await render(
    <View>
      <PortalHost ref={destination} testID="toast-host" />
      <View testID="toast-source">
        <Toast.Provider timeout={0} toastManager={manager}>
          <AppContext.Provider value="notification context">
            <ToastList />
          </AppContext.Provider>
        </Toast.Provider>
      </View>
    </View>,
  );
  expect(portalRef.current).toBeTruthy();
  const host = within(screen.getByTestId("toast-host"));
  expect(host.getByText("notification context")).toBeVisible();
  expect(within(screen.getByTestId("toast-source")).queryByText("notification context")).toBeNull();
  await act(() => manager.add({ id: "sync", title: "Sync complete", onClose, onRemove }));
  expect(host.getByText("Sync complete")).toBeVisible();

  await userEvent.setup().press(host.getByRole("button", { name: "Dismiss" }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onExit).toHaveBeenCalledTimes(1);
  expect(host.getByTestId("sync", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(host.queryByRole("button", { name: "Dismiss" })).toBeNull();
  expect(onRemove).not.toHaveBeenCalled();
  const complete = onExit.mock.calls[0][0];

  await act(() => manager.close("sync"));
  await act(() => {
    complete();
    complete();
  });
  expect(onExit).toHaveBeenCalledTimes(1);
  expect(onRemove).toHaveBeenCalledTimes(1);
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(host.queryByTestId("sync", { includeHiddenElements: true })).toBeNull();

  await act(() => manager.add({ id: "sync", title: "Retry" }));
  await act(() => manager.close("sync"));
  const completeRetry = onExit.mock.calls[1][0];
  await act(() => {
    manager.add({ id: "sync", title: "Retry finished" });
    completeRetry();
  });
  expect(host.getByText("Retry finished")).toBeVisible();
});

async function renderSwipeToast(controls?: React.ReactNode) {
  const manager = Toast.createToastManager();
  const onClose = jest.fn();
  function ToastList() {
    const { toasts } = Toast.useToastManager();
    return (
      <Toast.Portal>
        <Toast.Viewport>
          {toasts.map((toast) => (
            <Toast.Root key={toast.id} toast={toast} swipeDirection="down" testID="swipe-toast">
              <Toast.Title />
              {controls}
            </Toast.Root>
          ))}
        </Toast.Viewport>
      </Toast.Portal>
    );
  }
  await render(
    <PortalHost>
      <Toast.Provider toastManager={manager} timeout={0}>
        <ToastList />
      </Toast.Provider>
    </PortalHost>,
  );
  await act(() => {
    manager.add({ title: "Swipe down to dismiss", onClose });
  });
  await act(async () => {
    await new Promise(requestAnimationFrame);
  });
  return {
    toast: screen.getByTestId("swipe-toast"),
    onClose,
    touch: createNativeTouchDispatcher(),
  };
}

it("rejects an ineligible or short toast swipe and dismisses a qualifying one", async () => {
  const { toast, onClose, touch } = await renderSwipeToast();

  await touch(toast, "topTouchStart", 100, 100);
  await touch(toast, "topTouchMove", 101, 100);
  await touch(toast, "topTouchMove", 160, 100);
  const horizontalSwipe = toast.props["data-swiping"];
  await touch(toast, "topTouchEnd", 160, 100);
  expect(horizontalSwipe).toBeUndefined();

  await touch(toast, "topTouchStart", 100, 100);
  await touch(toast, "topTouchStart", 110, 110, 1);
  await touch(toast, "topTouchMove", 100, 160);
  const multiTouchSwipe = toast.props["data-swiping"];
  await touch(toast, "topTouchEnd", 100, 160);
  await touch(toast, "topTouchEnd", 110, 110, 1);
  expect(multiTouchSwipe).toBeUndefined();

  async function swipeDown(distance: number) {
    await touch(toast, "topTouchStart", 100, 100);
    await touch(toast, "topTouchMove", 100, 101);
    await touch(toast, "topTouchMove", 100, 112);
    expect(toast.props["data-swiping"]).toBe("");
    await touch(toast, "topTouchMove", 100, 100 + distance);
    await touch(toast, "topTouchEnd", 100, 100 + distance);
  }

  for (const distance of [25, 39, 40]) {
    await swipeDown(distance);
    expect(screen.getByText("Swipe down to dismiss")).toBeVisible();
    expect(toast.props["data-swiping"]).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
  }

  await swipeDown(41);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Swipe down to dismiss")).toBeNull();
});

it("dismisses a toast after a fast touch with a single move", async () => {
  const { toast, onClose, touch } = await renderSwipeToast();
  await touch(toast, "topTouchStart", 100, 100);
  const startSwiping = toast.props["data-swiping"];
  await touch(toast, "topTouchMove", 100, 160);
  const direction = toast.props["data-swipe-direction"];
  await touch(toast, "topTouchEnd", 100, 160);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(startSwiping).toBeUndefined();
  expect(direction).toBe("down");
  expect(screen.queryByTestId("swipe-toast", { includeHiddenElements: true })).toBeNull();
});

it("keeps a nested Toast.Action in control of its touch", async () => {
  const pressed = jest.fn();
  const { toast, onClose, touch } = await renderSwipeToast(
    <Toast.Action testID="toast-action" onPress={pressed}>
      Retry
    </Toast.Action>,
  );
  const action = screen.getByTestId("toast-action");
  await touch(action, "topTouchStart", 80, 70);
  await touch(action, "topTouchMove", 80, 71);
  await touch(action, "topTouchMove", 80, 130);
  const swiping = toast.props["data-swiping"];
  await touch(action, "topTouchEnd", 80, 130);
  expect(swiping).toBeUndefined();
  expect(pressed).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();
  expect(toast).toBeVisible();
});

it("clears a proposed toast swipe when a nested native responder keeps its touch", async () => {
  const released = jest.fn();
  const retainResponder = jest.fn(() => false);
  const { toast, onClose, touch } = await renderSwipeToast(
    <View
      testID="owned-control"
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={retainResponder}
      onResponderRelease={released}
    />,
  );
  const control = screen.getByTestId("owned-control");
  await touch(control, "topTouchStart", 100, 100);
  await touch(control, "topTouchMove", 100, 101);
  await touch(control, "topTouchMove", 100, 160);
  const swiping = toast.props["data-swiping"];
  const direction = toast.props["data-swipe-direction"];
  await touch(control, "topTouchEnd", 100, 160);
  expect(retainResponder).toHaveBeenCalledTimes(1);
  expect(released).toHaveBeenCalledTimes(1);
  expect(swiping).toBeUndefined();
  expect(direction).toBeUndefined();
  expect(onClose).not.toHaveBeenCalled();

  await touch(toast, "topTouchStart", 100, 100);
  await touch(toast, "topTouchMove", 100, 160);
  await touch(toast, "topTouchEnd", 100, 160);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("announces rendered Toast label text with the iOS priority queue setting", async () => {
  jest.useFakeTimers();
  const os = Platform.OS;
  Platform.OS = "ios";
  const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
  announce.mockClear();
  const manager = Toast.createToastManager();
  function ToastList() {
    const { toasts } = Toast.useToastManager();
    return (
      <Toast.Portal>
        <Toast.Viewport>
          {toasts.map((toast) => (
            <Toast.Root key={toast.id} toast={toast}>
              <Toast.Title>Rendered title</Toast.Title>
              <Toast.Description />
            </Toast.Root>
          ))}
        </Toast.Viewport>
      </Toast.Portal>
    );
  }
  try {
    await render(
      <PortalHost>
        <Toast.Provider toastManager={manager} timeout={0}>
          <ToastList />
        </Toast.Provider>
      </PortalHost>,
    );
    await act(() =>
      manager.add({ title: "Default title", description: "Details", priority: "high" }),
    );
    await act(() => jest.advanceTimersByTime(20));
    expect(announce.mock.calls).toEqual([["Rendered title. Details", { queue: false }]]);
  } finally {
    Platform.OS = os;
  }
});
