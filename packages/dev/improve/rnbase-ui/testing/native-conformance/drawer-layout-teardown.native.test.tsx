import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";
import { layoutDrawer, nativeDrawerPointer } from "#overlay-fixture";

interface Observable<T> {
  getSnapshot(): T;
  subscribe(listener: () => void): () => void;
}

// Observe the packed stores so a public host rerender cannot obscure layout-effect timing.
const { useDrawerRootContext } = jest.requireActual<{
  useDrawerRootContext: () => {
    nestedSwipeProgressStore: Observable<number>;
    frontmostHeight: number;
    notifyParentFrontmostHeight?: (height: number) => void;
    notifyParentHasNestedDrawer?: (present: boolean) => void;
  };
}>("../../../../../../npm/@rnbase-ui/react/dist/native/drawer/root/DrawerRootContext.js");
const { useDrawerProviderContext } = jest.requireActual<{
  useDrawerProviderContext: () => {
    visualStateStore: Observable<Pick<Drawer.Indent.State, "swipeProgress" | "frontmostHeight">>;
  };
}>("../../../../../../npm/@rnbase-ui/react/dist/native/drawer/provider/DrawerProviderContext.js");
const { useDialogRootContext } = jest.requireActual<{
  useDialogRootContext: () => {
    useState: {
      (key: "open"): boolean;
      (key: "nestedOpenDrawerCount"): number;
    };
  };
}>("../../../../../../npm/@rnbase-ui/react/dist/native/dialog/root/DialogRootContext.js");
const { getNativeDrawerBackdropState } = jest.requireActual<{
  getNativeDrawerBackdropState: (dialog: object) => Observable<{ swiping: boolean }>;
}>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/drawer/viewport/nativeDrawerBackdropState.native.js",
);

const retained = { includeHiddenElements: true };

describe("<Drawer.Popup />", () => {
  it("reports nested presence and frontmost height before passive effects", async () => {
    let passiveEffectFlushed = false;
    const heightPhases: boolean[] = [];
    const presencePhases: boolean[] = [];
    const instrumented = new WeakSet<object>();
    const parentState = jest.fn();

    function ParentPhase({ childOpen }: { childOpen: boolean }) {
      const { frontmostHeight } = useDrawerRootContext();
      const count = useDialogRootContext().useState("nestedOpenDrawerCount");
      React.useLayoutEffect(() => {
        parentState(count, frontmostHeight);
      }, [count, frontmostHeight]);
      React.useEffect(() => {
        if (childOpen) passiveEffectFlushed = true;
      }, [childOpen]);
      return null;
    }
    function ChildProbe() {
      const context = useDrawerRootContext();
      if (!instrumented.has(context)) {
        instrumented.add(context);
        const { notifyParentFrontmostHeight, notifyParentHasNestedDrawer } = context;
        context.notifyParentFrontmostHeight = (height) => {
          if (height > 0) heightPhases.push(passiveEffectFlushed);
          notifyParentFrontmostHeight?.(height);
        };
        context.notifyParentHasNestedDrawer = (present) => {
          if (present) presencePhases.push(passiveEffectFlushed);
          notifyParentHasNestedDrawer?.(present);
        };
      }
      return null;
    }
    function PopupPhase() {
      useDialogRootContext().useState("open");
      useDrawerRootContext();
      passiveEffectFlushed = false;
      React.useLayoutEffect(() => {
        passiveEffectFlushed = false;
      });
      React.useEffect(() => {
        passiveEffectFlushed = true;
      });
      return null;
    }
    function Sheet({ childOpen }: { childOpen: boolean }) {
      return (
        <React.StrictMode>
          <Drawer.Root defaultOpen modal={false}>
            <Drawer.Portal>
              <Drawer.Viewport>
                <Drawer.Popup testID="parent-popup">
                  <ParentPhase childOpen={childOpen} />
                  <Drawer.Root open={childOpen} modal={false}>
                    <ChildProbe />
                    <Drawer.Portal keepMounted>
                      <Drawer.Viewport>
                        <Drawer.Popup testID="child-popup" initialFocus={false}>
                          <PopupPhase />
                          <Text>Child drawer</Text>
                        </Drawer.Popup>
                      </Drawer.Viewport>
                    </Drawer.Portal>
                  </Drawer.Root>
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>
        </React.StrictMode>
      );
    }

    const sheet = await render(<Sheet childOpen={false} />);
    const parent = screen.getByTestId("parent-popup");
    const child = screen.getByTestId("child-popup", retained);
    await fireEvent.layout(parent, { x: 0, y: 0, width: 320, height: 200 });
    await fireEvent.layout(child, { x: 0, y: 0, width: 320, height: 100 });
    expect(parent).not.toHaveProp("data-nested-drawer-open");
    expect(parentState).toHaveBeenLastCalledWith(0, 200);
    expect(heightPhases).toEqual([]);
    expect(presencePhases).toEqual([]);

    await sheet.rerender(<Sheet childOpen />);
    expect(heightPhases[0]).toBe(false);
    expect(presencePhases[0]).toBe(false);
    expect(parent).toHaveProp("data-nested-drawer-open", "");
    expect(parentState).toHaveBeenLastCalledWith(1, 100);
  });
});

async function halfSwipe(popupId: string, viewportId: string) {
  const viewport = screen.getByTestId(viewportId);
  const popup = screen.getByTestId(popupId);
  await layoutDrawer(popup, viewport);
  await fireEvent.layout(popup, { x: 0, y: 0, width: 320, height: 100 });
  await nativeDrawerPointer(viewport, "down", { clientX: 20, clientY: 10, timeStamp: 1000 });
  await nativeDrawerPointer(viewport, "move", { clientX: 20, clientY: 60, timeStamp: 1050 });
  expect(popup).toHaveProp("data-swiping", "");
}

describe("<Drawer.Viewport />", () => {
  it("clears the backdrop data-swiping attribute when the drawer unmounts mid-swipe", async () => {
    let read: (() => { swiping: boolean }) | undefined;
    function BackdropProbe() {
      const dialog = useDialogRootContext();
      React.useLayoutEffect(() => {
        const state = getNativeDrawerBackdropState(dialog);
        read = () => state.getSnapshot();
      }, [dialog]);
      return null;
    }
    const drawer = await render(
      <Drawer.Root open modal={false}>
        <Drawer.Portal>
          <Drawer.Backdrop testID="backdrop" />
          <Drawer.Viewport testID="viewport">
            <Drawer.Popup testID="popup">
              <BackdropProbe />
              <Text>Drawer</Text>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>,
    );
    await halfSwipe("popup", "viewport");
    expect(screen.getByTestId("backdrop", retained)).toHaveProp("data-swiping", "");
    expect(read?.().swiping).toBe(true);
    await drawer.unmount();
    expect(screen.queryByTestId("backdrop", retained)).toBeNull();
    expect(read?.().swiping).toBe(false);
  });

  it("clears nested progress before descendant layout effects when the child closes", async () => {
    let passiveCleanup = false;
    const phase: boolean[] = [];
    function ParentProgressProbe() {
      const { nestedSwipeProgressStore: progress } = useDrawerRootContext();
      React.useLayoutEffect(
        () =>
          progress.subscribe(() => {
            if (progress.getSnapshot() === 0) phase.push(passiveCleanup);
          }),
        [progress],
      );
      return null;
    }
    function ChildPhase({ open }: { open: boolean }) {
      React.useEffect(
        () => () => {
          if (open) passiveCleanup = true;
        },
        [open],
      );
      return null;
    }
    function Sheet({ childOpen }: { childOpen: boolean }) {
      return (
        <Drawer.Root open modal={false}>
          <Drawer.Portal>
            <Drawer.Viewport>
              <Drawer.Popup
                testID="parent"
                style={({ swipeProgress }) => ({ opacity: 1 - swipeProgress })}
              >
                <ParentProgressProbe />
                <Drawer.Root open={childOpen} modal={false}>
                  <Drawer.Portal keepMounted>
                    <Drawer.Viewport testID="child-viewport">
                      <Drawer.Popup testID="child">
                        <ChildPhase open={childOpen} />
                        <Text>Child</Text>
                      </Drawer.Popup>
                    </Drawer.Viewport>
                  </Drawer.Portal>
                </Drawer.Root>
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      );
    }
    const result = await render(<Sheet childOpen />);
    await halfSwipe("child", "child-viewport");
    const parent = screen.getByTestId("parent", retained);
    expect(parent).toHaveStyle({ opacity: 0.5 });
    expect(parent).toHaveProp("data-nested-drawer-swiping", "");
    await result.rerender(<Sheet childOpen={false} />);
    expect(phase).toEqual([false]);
    expect(passiveCleanup).toBe(true);
    expect(parent).toHaveStyle({ opacity: 1 });
    expect(parent).not.toHaveProp("data-nested-drawer-swiping");
  });

  it("clears provider and backdrop swipe state during layout teardown", async () => {
    let passiveCleanup = false;
    const phase: boolean[] = [];
    function ProviderProgressProbe() {
      const { visualStateStore } = useDrawerProviderContext();
      React.useLayoutEffect(
        () =>
          visualStateStore.subscribe(() => {
            const { swipeProgress, frontmostHeight } = visualStateStore.getSnapshot();
            if (swipeProgress === 0 && frontmostHeight === 0) phase.push(passiveCleanup);
          }),
        [visualStateStore],
      );
      return null;
    }
    function ExitPhase() {
      React.useEffect(
        () => () => {
          passiveCleanup = true;
        },
        [],
      );
      return null;
    }
    function Sheet({ viewport }: { viewport: boolean }) {
      return (
        <Drawer.Provider>
          <Drawer.Indent
            testID="indent"
            style={({ swipeProgress, frontmostHeight }) => ({
              opacity: swipeProgress,
              height: frontmostHeight,
            })}
          />
          <ProviderProgressProbe />
          <Drawer.Root open modal={false}>
            <Drawer.Portal>
              <Drawer.Backdrop
                testID="backdrop"
                style={({ swipeProgress, frontmostHeight }) => ({
                  opacity: swipeProgress,
                  height: frontmostHeight,
                })}
              />
              {viewport && (
                <Drawer.Viewport testID="viewport">
                  <Drawer.Popup testID="popup">
                    <ExitPhase />
                    <Text>Drawer</Text>
                  </Drawer.Popup>
                </Drawer.Viewport>
              )}
            </Drawer.Portal>
          </Drawer.Root>
        </Drawer.Provider>
      );
    }
    const result = await render(<Sheet viewport />);
    await halfSwipe("popup", "viewport");
    const indent = screen.getByTestId("indent", retained);
    const backdrop = screen.getByTestId("backdrop", retained);
    expect(indent).toHaveStyle({ height: 100, opacity: 0.5 });
    expect(backdrop).toHaveProp("data-swiping", "");
    expect(backdrop).toHaveStyle({ height: 100, opacity: 0.5 });
    await result.rerender(<Sheet viewport={false} />);
    expect(phase).toEqual([false]);
    expect(passiveCleanup).toBe(true);
    expect(StyleSheet.flatten(indent.props.style)).toMatchObject({ height: 0, opacity: 0 });
    expect(backdrop).toHaveStyle({ height: 0, opacity: 0 });
    expect(backdrop).not.toHaveProp("data-swiping");
  });
});
