import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
import { flushOverlayCloseFocus, layoutDrawer, nativeDrawerPointer } from "#overlay-fixture";

const retained = { includeHiddenElements: true };
type Host = ReturnType<typeof screen.getByTestId>;

function layout(node: Host, width: number, height: number) {
  return fireEvent.layout(node, { x: 0, y: 0, width, height });
}

async function nestedGesture() {
  await render(
    <Drawer.Root open swipeDirection="down">
      <Drawer.Portal>
        <Drawer.Viewport testID="parent-viewport">
          <Drawer.Popup
            testID="parent-popup"
            style={({ swipeProgress }) => ({ opacity: 1 - swipeProgress })}
          >
            <Drawer.Root open swipeDirection="down">
              <Drawer.Portal>
                <Drawer.Viewport testID="child-viewport">
                  <Drawer.Popup testID="child-popup">
                    <Pressable testID="child-button">
                      <Text>Action</Text>
                    </Pressable>
                  </Drawer.Popup>
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>,
  );
  const parentPopup = screen.getByTestId("parent-popup", retained);
  const childPopup = screen.getByTestId("child-popup");
  const childViewport = screen.getByTestId("child-viewport");
  const button = screen.getByTestId("child-button");
  await layoutDrawer(button, childViewport);
  await layout(childPopup, 320, 200);
  const start = () => nativeDrawerPointer(childViewport, "down", { clientX: 0, clientY: 0 });
  const move = (y: number) =>
    nativeDrawerPointer(childViewport, "move", { clientX: 0, clientY: y });
  const progress = () => 1 - (StyleSheet.flatten(parentPopup.props.style)?.opacity ?? 1);
  return { parentPopup, childPopup, childViewport, start, move, progress };
}

describe("<Drawer.Viewport />", () => {
  it("keeps the parent still until a measured child swipe dismisses the child", async () => {
    const parentChange = jest.fn();
    const childChange = jest.fn();
    await render(
      <Drawer.Root defaultOpen modal={false} onOpenChange={parentChange}>
        <Drawer.Portal keepMounted>
          <Drawer.Viewport testID="parent-viewport">
            <Drawer.Popup
              testID="parent-popup"
              style={({ swipeProgress }) => ({ opacity: 1 - swipeProgress })}
            >
              <Drawer.Root modal={false} onOpenChange={childChange}>
                <Drawer.Trigger>Open child</Drawer.Trigger>
                <Drawer.Portal keepMounted>
                  <Drawer.Viewport testID="child-viewport">
                    <Drawer.Popup testID="child-popup">Child drawer</Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const parent = screen.getByTestId("parent-popup", retained);
    const child = screen.getByTestId("child-popup", retained);
    const parentViewport = screen.getByTestId("parent-viewport", retained);
    const childViewport = screen.getByTestId("child-viewport", retained);
    await layoutDrawer(parent, parentViewport);
    await layoutDrawer(child, childViewport);
    await layout(parent, 390, 480);
    await layout(child, 390, 300);
    expect(parent).not.toHaveProp("data-nested-drawer-open");

    async function moveWithRelease(viewport: Host, y: number, distance: number, start: number) {
      await nativeDrawerPointer(viewport, "down", { clientX: 350, clientY: y, timeStamp: start });
      await nativeDrawerPointer(viewport, "move", {
        clientX: 350,
        clientY: y + distance,
        timeStamp: start + 790,
      });
      return () =>
        nativeDrawerPointer(viewport, "up", {
          clientX: 350,
          clientY: y + distance,
          timeStamp: start + 950,
        });
    }
    const releaseInterruptedParent = await moveWithRelease(parentViewport, 399, 260, 1000);
    expect(parent).toHaveProp("data-swiping", "");
    expect(parent).toHaveStyle({ transform: [{ translateY: 260 }] });
    await fireEvent.press(screen.getByRole("button", { name: "Open child" }));
    expect(childChange).toHaveBeenCalledTimes(1);
    expect(childChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "trigger-press" }),
    );
    childChange.mockClear();
    expect(parent).toHaveProp("data-nested-drawer-open", "");
    expect(parent).not.toHaveProp("data-swiping");
    expect(parent).toHaveStyle({ transform: [{ translateY: 0 }] });
    await releaseInterruptedParent();
    expect(parentChange).not.toHaveBeenCalled();
    await flushOverlayCloseFocus();

    const releaseBlockedParent = await moveWithRelease(parentViewport, 399, 260, 2000);
    expect(parent).not.toHaveProp("data-swiping");
    await releaseBlockedParent();
    expect(parentChange).not.toHaveBeenCalled();
    expect(childChange).not.toHaveBeenCalled();

    const releaseShortChild = await moveWithRelease(childViewport, 575, 75, 3000);
    expect(child).toHaveProp("data-swiping", "");
    expect(parent).toHaveStyle({ opacity: 0.75 });
    await releaseShortChild();
    expect(childChange).not.toHaveBeenCalled();
    expect(parent).toHaveStyle({ opacity: 1 });

    const releaseChild = await moveWithRelease(childViewport, 575, 180, 4000);
    await releaseChild();
    expect(childChange).toHaveBeenCalledTimes(1);
    expect(childChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "swipe" }));
    expect(parentChange).not.toHaveBeenCalled();
    expect(parent).toHaveProp("data-open", "");
    expect(parent).not.toHaveProp("data-nested-drawer-open");
    expect(parent).toHaveStyle({ opacity: 1 });

    const releaseParent = await moveWithRelease(parentViewport, 399, 260, 5000);
    expect(parent).toHaveProp("data-swiping", "");
    await releaseParent();
    expect(parentChange).toHaveBeenCalledTimes(1);
    expect(parentChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "swipe" }));
    await flushOverlayCloseFocus();
  });

  it("does not mark nested drawers as swiping until movement passes the threshold", async () => {
    const { parentPopup, childPopup, childViewport, start, move, progress } = await nestedGesture();
    await start();
    expect(screen.getByTestId("parent-viewport", retained)).not.toHaveProp(
      "data-nested-dialog-open",
    );
    expect(childViewport).not.toHaveProp("data-nested-dialog-open");
    expect(parentPopup).not.toHaveProp("data-nested-drawer-swiping");
    expect(progress()).toBe(0);
    await move(5);
    expect(parentPopup).not.toHaveProp("data-nested-drawer-swiping");
    expect(childPopup).not.toHaveProp("data-swiping");
    await move(20);
    expect(childPopup).toHaveProp("data-swiping", "");
    expect(parentPopup).toHaveProp("data-nested-drawer-swiping", "");
    expect(progress()).toBeCloseTo(0.1);
  });

  it("clears nested swiping when a nested drawer swipe is reversed before release", async () => {
    const { parentPopup, childPopup, start, move, progress } = await nestedGesture();
    await start();
    await move(5);
    await move(20);
    expect(parentPopup).toHaveProp("data-nested-drawer-swiping", "");
    expect(progress()).toBeGreaterThan(0);
    await move(0);
    expect(childPopup).toHaveProp("data-swiping", "");
    expect(parentPopup).not.toHaveProp("data-nested-drawer-swiping");
    expect(progress()).toBe(0);
  });

  it("does not start swipe dismissal when closing the snap point is canceled", async () => {
    const onOpenChange = jest.fn();
    const onSnapPointChange = jest.fn(
      (point: Drawer.Root.SnapPoint | null, details: Drawer.Root.SnapPointChangeEventDetails) => {
        if (point === null) details.cancel();
      },
    );
    const closingCommits: string[] = [];
    function RecordPopup({ hostProps }: { hostProps: React.ComponentProps<typeof View> }) {
      React.useLayoutEffect(() => {
        for (const attribute of ["data-ending-style", "data-swipe-dismiss"]) {
          if (
            Object.entries(hostProps).some(([name, value]) => name === attribute && value != null)
          ) {
            closingCommits.push(attribute);
          }
        }
      });
      return <View {...hostProps} />;
    }
    await render(
      <Drawer.Root
        open
        defaultSnapPoint="100px"
        snapPoints={["100px", "200px"]}
        snapToSequentialPoints
        onOpenChange={onOpenChange}
        onSnapPointChange={onSnapPointChange}
      >
        <Drawer.Portal>
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup
              testID="popup"
              render={(hostProps) => <RecordPopup hostProps={hostProps} />}
            >
              <Text>Drawer</Text>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const popup = screen.getByTestId("popup");
    const viewport = screen.getByTestId("viewport");
    await layoutDrawer(popup, viewport);
    await layout(popup, 320, 300);
    await nativeDrawerPointer(viewport, "down", { clientX: 100, clientY: 10, timeStamp: 1000 });
    await nativeDrawerPointer(viewport, "move", { clientX: 100, clientY: 30, timeStamp: 1050 });
    await nativeDrawerPointer(viewport, "move", { clientX: 100, clientY: 80, timeStamp: 1100 });
    await nativeDrawerPointer(viewport, "up", { clientX: 100, clientY: 100, timeStamp: 1120 });
    expect(onSnapPointChange).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ isCanceled: true }),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(closingCommits).toEqual([]);
    expect(popup).not.toHaveProp("data-ending-style");
    expect(popup).not.toHaveProp("data-swipe-dismiss");
  });

  it("clears kept-mounted swipe state before descendant layout effects on reopen", async () => {
    const commits: Array<{
      transform: unknown;
      dismissed: unknown;
      ending: unknown;
      passive: boolean;
    }> = [];
    let passive = false;
    let requestOpen: React.Dispatch<React.SetStateAction<boolean>>;
    function PopupHost({
      open,
      hostProps,
    }: {
      open: boolean;
      hostProps: React.ComponentProps<typeof View> & {
        "data-swipe-dismiss"?: string;
        "data-ending-style"?: string;
      };
    }) {
      React.useLayoutEffect(() => {
        if (open) {
          commits.push({
            transform: StyleSheet.flatten(hostProps.style)?.transform,
            dismissed: hostProps["data-swipe-dismiss"],
            ending: hostProps["data-ending-style"],
            passive,
          });
        }
      });
      React.useEffect(() => {
        passive = open;
      }, [open]);
      return <View {...hostProps} />;
    }
    function Sheet() {
      const [open, setOpen] = React.useState(true);
      requestOpen = setOpen;
      return (
        <Drawer.Root
          open={open}
          modal={false}
          onOpenChange={(next, details) => {
            if (!next) details.preventUnmountOnClose();
            setOpen(next);
          }}
        >
          <Drawer.Portal keepMounted>
            <Drawer.Viewport testID="viewport">
              <Drawer.Popup
                testID="popup"
                render={(hostProps, state) => <PopupHost open={state.open} hostProps={hostProps} />}
              >
                <Text>Drawer</Text>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      );
    }
    await render(<Sheet />);
    const popup = screen.getByTestId("popup");
    const viewport = screen.getByTestId("viewport");
    await layoutDrawer(popup, viewport);
    await layout(popup, 320, 200);
    await nativeDrawerPointer(viewport, "down", { clientX: 30, clientY: 10, timeStamp: 1000 });
    await nativeDrawerPointer(viewport, "move", { clientX: 30, clientY: 30, timeStamp: 1050 });
    await nativeDrawerPointer(viewport, "move", { clientX: 30, clientY: 150, timeStamp: 1100 });
    await nativeDrawerPointer(viewport, "up", { clientX: 30, clientY: 150, timeStamp: 1120 });
    expect(screen.getByTestId("popup", retained)).toBe(popup);
    expect(popup).toHaveProp("data-ending-style", "");
    expect(popup).toHaveProp("data-swipe-dismiss", "");
    expect(StyleSheet.flatten(popup.props.style)?.transform).toEqual([{ translateY: 200 }]);
    commits.length = 0;
    await act(() => requestOpen(true));
    expect(commits[0]).toEqual({
      transform: [{ translateY: 0 }],
      dismissed: undefined,
      ending: undefined,
      passive: false,
    });
    expect(screen.getByTestId("popup")).toBe(popup);
    expect(popup).not.toHaveProp("data-ending-style");
    expect(popup).not.toHaveProp("data-swipe-dismiss");
  });
});

describe("<Drawer.Popup />", () => {
  async function nestedLifecycle() {
    const actionsRef = React.createRef<Drawer.Root.Actions>();
    const commits: Array<{ nested: boolean; transform: unknown }> = [];
    function ParentHost({
      nested,
      hostProps,
    }: {
      nested: boolean;
      hostProps: React.ComponentProps<typeof View>;
    }) {
      React.useLayoutEffect(() => {
        commits.push({ nested, transform: StyleSheet.flatten(hostProps.style)?.transform });
      });
      return <View {...hostProps} />;
    }
    await render(
      <Drawer.Root open modal={false} snapPoints={["100px", "160px"]}>
        <Drawer.Portal>
          <Drawer.Backdrop
            testID="parent-backdrop"
            style={({ frontmostHeight }) => ({ height: frontmostHeight })}
          />
          <Drawer.Viewport testID="parent-viewport">
            <Drawer.Popup
              testID="parent-popup"
              render={(hostProps, state) => (
                <ParentHost nested={state.nestedDrawerOpen} hostProps={hostProps} />
              )}
            >
              <Drawer.Root
                modal={false}
                actionsRef={actionsRef}
                onOpenChange={(open, details) => {
                  if (!open) details.preventUnmountOnClose();
                }}
              >
                <Drawer.Trigger>Open nested</Drawer.Trigger>
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup testID="child-popup">
                      <Drawer.Close>Close nested</Drawer.Close>
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const parent = screen.getByTestId("parent-popup");
    await layout(screen.getByTestId("parent-viewport"), 320, 400);
    await layout(parent, 320, 160);
    const open = () => fireEvent.press(screen.getByRole("button", { name: "Open nested" }));
    const close = () => fireEvent.press(screen.getByRole("button", { name: "Close nested" }));
    const finish = () => act(() => actionsRef.current?.unmount());
    const frontmostHeight = () =>
      StyleSheet.flatten(screen.getByTestId("parent-backdrop", retained).props.style)?.height;
    await open();
    const child = screen.getByTestId("child-popup");
    await layout(child, 320, 64);
    expect(parent).toHaveProp("data-nested-drawer-open", "");
    expect(frontmostHeight()).toBe(64);
    return { parent, child, open, close, finish, commits, frontmostHeight };
  }

  it("keeps a fixed height applied while a nested drawer closes", async () => {
    const { parent, child, close, finish, commits, frontmostHeight } = await nestedLifecycle();
    commits.length = 0;
    await close();
    expect(child).toHaveProp("data-ending-style", "");
    expect(parent).not.toHaveProp("data-nested-drawer-open");
    expect(frontmostHeight()).toBe(160);
    expect(commits.find((commit) => !commit.nested)?.transform).toEqual([{ translateY: 60 }]);
    expect(StyleSheet.flatten(parent.props.style)?.transform).toEqual([{ translateY: 60 }]);
    await finish();
    expect(screen.queryByTestId("child-popup", retained)).toBeNull();
  });

  it("restores a fixed height before nested state when reopening a nested drawer", async () => {
    const { parent, open, close, finish, commits, frontmostHeight } = await nestedLifecycle();
    await close();
    expect(parent).not.toHaveProp("data-nested-drawer-open");
    await finish();
    expect(screen.queryByTestId("child-popup", retained)).toBeNull();
    commits.length = 0;
    await open();
    expect(parent).toHaveProp("data-nested-drawer-open", "");
    expect(commits.find((commit) => commit.nested)?.transform).toEqual([{ translateY: 60 }]);
    await layout(screen.getByTestId("child-popup"), 320, 64);
    expect(frontmostHeight()).toBe(64);
  });

  it("keeps the last measured popup height while nested content stretches it", async () => {
    function NestedDrawer({ childOpen }: { childOpen: boolean }) {
      return (
        <Drawer.Root open modal={false} snapPoints={["50px", "100px"]}>
          <Drawer.Portal>
            <Drawer.Viewport testID="parent-viewport">
              <Drawer.Popup testID="parent-popup">
                <Drawer.Root open={childOpen} modal={false}>
                  <Drawer.Portal>
                    <Drawer.Viewport>
                      <Drawer.Popup testID="child-popup">Child drawer</Drawer.Popup>
                    </Drawer.Viewport>
                  </Drawer.Portal>
                </Drawer.Root>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      );
    }
    const { rerender } = await render(<NestedDrawer childOpen={false} />);
    const parent = screen.getByTestId("parent-popup");
    await layout(screen.getByTestId("parent-viewport"), 320, 400);
    await layout(parent, 320, 100);
    const expectParentPosition = (translateY: number) =>
      expect(StyleSheet.flatten(parent.props.style)?.transform).toEqual([{ translateY }]);
    expectParentPosition(50);

    await rerender(<NestedDrawer childOpen />);
    await layout(screen.getByTestId("child-popup"), 320, 150);
    expect(parent).toHaveProp("data-nested-drawer-open", "");
    await layout(parent, 320, 150);
    expectParentPosition(50);

    await rerender(<NestedDrawer childOpen={false} />);
    await layout(parent, 320, 120);
    expect(parent).not.toHaveProp("data-nested-drawer-open");
    expectParentPosition(70);
  });

  it("includes border size in frontmost height CSS variable for nested drawers", async () => {
    await render(
      <Drawer.Root open snapPoints={["100px", "200px"]}>
        <Drawer.Portal>
          <Drawer.Backdrop
            testID="parent-backdrop"
            style={({ frontmostHeight }) => ({ height: frontmostHeight })}
          />
          <Drawer.Viewport testID="parent-viewport">
            <Drawer.Popup testID="parent-popup">
              <Drawer.Root open>
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup
                      testID="child-popup"
                      style={{ height: 104, borderTopWidth: 2, borderBottomWidth: 2 }}
                    >
                      <View testID="child-content" style={{ height: 10 }} />
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const parent = screen.getByTestId("parent-popup", retained);
    const child = screen.getByTestId("child-popup");
    const childStyle = StyleSheet.flatten(child.props.style);
    const contentHeight = StyleSheet.flatten(
      screen.getByTestId("child-content").props.style,
    ).height;
    const measuredHeight = 100 + childStyle.borderTopWidth + childStyle.borderBottomWidth;
    await layout(screen.getByTestId("parent-viewport", retained), 320, 400);
    await layout(parent, 320, 300);
    await layout(child, 320, measuredHeight);
    expect(parent).toHaveProp("data-nested-drawer-open", "");
    expect(
      StyleSheet.flatten(screen.getByTestId("parent-backdrop", retained).props.style).height,
    ).toBe(measuredHeight);
    expect(measuredHeight).toBeGreaterThan(contentHeight);
  });

  it("clears parent nested drawer state when a nested drawer starts closing before unmount", async () => {
    const actionsRef = React.createRef<Drawer.Root.Actions>();
    await render(
      <Drawer.Root open modal={false}>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup testID="parent-popup">
              <Drawer.Root
                defaultOpen
                modal={false}
                actionsRef={actionsRef}
                onOpenChange={(open, details) => {
                  if (!open) details.preventUnmountOnClose();
                }}
              >
                <Drawer.Portal>
                  <Drawer.Viewport>
                    <Drawer.Popup testID="child-popup">
                      <Drawer.Close>Close nested drawer</Drawer.Close>
                    </Drawer.Popup>
                  </Drawer.Viewport>
                </Drawer.Portal>
              </Drawer.Root>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    const parent = screen.getByTestId("parent-popup");
    expect(parent).toHaveProp("data-nested-drawer-open", "");
    await fireEvent.press(screen.getByRole("button", { name: "Close nested drawer" }));
    const child = screen.getByTestId("child-popup", retained);
    expect(child).toHaveProp("data-ending-style", "");
    expect(parent).not.toHaveProp("data-nested-drawer-open");
    await act(() => actionsRef.current?.unmount());
    expect(screen.queryByTestId("child-popup", retained)).toBeNull();
  });

  it("leaves focus on the trigger when initial focus is disabled", async () => {
    const trigger = React.createRef<React.ComponentRef<typeof View>>();
    const popup = React.createRef<React.ComponentRef<typeof View>>();
    const sendFocus = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation(() => {});
    const popupFocus = jest.fn();
    await render(
      <Drawer.Root modal={false}>
        <Drawer.Trigger ref={trigger}>Open</Drawer.Trigger>
        <Drawer.Portal>
          <Drawer.Viewport>
            <Drawer.Popup
              testID="popup"
              initialFocus={false}
              ref={(node) => {
                popup.current = node;
                if (node)
                  Object.defineProperty(node, "focus", { configurable: true, value: popupFocus });
              }}
            >
              Drawer
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    await act(() => trigger.current?.focus());
    await fireEvent.press(screen.getByRole("button", { name: "Open" }));
    await waitFor(() => expect(screen.getByTestId("popup")).toBeVisible());
    await act(async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
    expect(popupFocus).not.toHaveBeenCalled();
    expect(
      sendFocus.mock.calls.some(([node, event]) => node === popup.current && event === "focus"),
    ).toBe(false);
  });
});
