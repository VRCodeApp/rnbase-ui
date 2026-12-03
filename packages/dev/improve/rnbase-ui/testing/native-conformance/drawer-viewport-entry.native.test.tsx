import * as React from "react";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, ScrollView, TextInput, View, type GestureResponderEvent } from "react-native";
import {
  flushOverlayCloseFocus,
  layoutDrawer,
  nativeDrawerPointer,
  nativePublicHost,
} from "#overlay-fixture";

type Phase = Parameters<typeof nativeDrawerPointer>[1];

afterAll(flushOverlayCloseFocus);

async function captureViewport({
  neighbor,
  onTouchStart,
  popupTop = 375,
  popupHeight = 375,
}: {
  neighbor?: React.ReactNode;
  onTouchStart?: (event: GestureResponderEvent) => void;
  popupTop?: number;
  popupHeight?: number;
} = {}) {
  const onOpenChange = jest.fn();
  const onOutsidePress = jest.fn();
  const onScrollTouchMove = jest.fn();
  await render(
    <PortalHost>
      <Drawer.Root open modal={false} onOpenChange={onOpenChange}>
        <Drawer.Portal>
          <Drawer.Backdrop testID="backdrop" />
          <Drawer.Viewport
            testID="viewport"
            render={(props) => <View {...props} pointerEvents="auto" />}
            onTouchStart={onTouchStart}
          >
            <Pressable testID="outside-action" onPress={onOutsidePress} />
            <Drawer.Content>
              <ScrollView style={{ height: 40 }}>
                <ScrollView testID="outside-scroll" horizontal onTouchMove={onScrollTouchMove}>
                  <View style={{ height: 160, width: 400 }} />
                </ScrollView>
              </ScrollView>
            </Drawer.Content>
            <Drawer.Popup testID="popup">
              <TextInput testID="editor" defaultValue="alpha bravo charlie" />
              <Drawer.Content testID="plain" />
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>
      {neighbor}
    </PortalHost>,
  );
  const viewport = screen.getByTestId("viewport");
  const popup = screen.getByTestId("popup");
  const backdrop = screen.getByTestId("backdrop", { includeHiddenElements: true });
  const origin = { x: 38, y: 57 };
  const viewHeight = 844;
  const popupPosition = { x: 16, y: popupTop, width: 358, height: popupHeight };
  await fireEvent.layout(viewport, { x: 0, y: 0, width: 390, height: viewHeight });
  await fireEvent.layout(popup, popupPosition);
  Object.defineProperty(nativePublicHost(viewport), "measureInWindow", {
    configurable: true,
    value: (receive: (x: number, y: number, width: number, height: number) => void) =>
      receive(origin.x, origin.y, 390, viewHeight),
  });
  Object.defineProperty(nativePublicHost(popup), "measureInWindow", {
    configurable: true,
    value: (receive: (x: number, y: number, width: number, height: number) => void) =>
      receive(
        origin.x + popupPosition.x,
        origin.y + popupPosition.y,
        popupPosition.width,
        popupPosition.height,
      ),
  });

  function sample(phase: Phase, y: number, timeStamp: number, x = 210) {
    return nativeDrawerPointer(viewport, phase, {
      clientX: origin.x + x,
      clientY: origin.y + y,
      locationX: x,
      locationY: y,
      bubbleTouches: true,
      timeStamp,
    });
  }

  function expectResting() {
    expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });
    expect(backdrop).not.toHaveProp("data-swiping");
  }

  function expectDismissal() {
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.objectContaining({ reason: "swipe" }));
  }

  return {
    viewport,
    popup,
    backdrop,
    sample,
    expectResting,
    onOpenChange,
    onOutsidePress,
    onScrollTouchMove,
    expectDismissal,
  };
}

describe("<Drawer.Viewport />", () => {
  it("does not jump when touch starts outside the popup and then enters it", async () => {
    const { sample, popup, backdrop, expectResting, onOpenChange } = await captureViewport({
      popupTop: 100,
      popupHeight: 200,
    });
    await sample("down", 0, 100);
    await sample("move", 99, 300);
    expectResting();

    await sample("move", 120, 340);
    expect(backdrop).toHaveProp("data-swiping", "");
    expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });

    await sample("move", 170, 750);
    expect(popup).toHaveStyle({ transform: [{ translateY: 50 }] });
    await sample("up", 170, 900);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("dismisses when touch starts outside the popup, then continues swiping down inside it", async () => {
    const { sample, popup, expectDismissal } = await captureViewport({
      popupTop: 100,
      popupHeight: 200,
    });
    await sample("down", 0, 1000);
    await sample("move", 120, 1050);
    expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });
    await sample("move", 170, 1120);
    expect(popup).toHaveStyle({ transform: [{ translateY: 50 }] });
    await sample("up", 170, 1130);
    expectDismissal();
  });

  it("dismisses after the measured iPhone crossing with a slow continuation", async () => {
    const { sample, popup, expectDismissal } = await captureViewport();
    await sample("down", 320, 1000);
    await sample("move", 376, 1260);
    expect(popup).toHaveStyle({ transform: [{ translateY: 0 }] });
    await sample("move", 608, 1900);
    expect(popup).toHaveStyle({ transform: [{ translateY: 232 }] });
    await sample("up", 608, 2000);
    expectDismissal();
  });

  it("keeps outside taps and incomplete or reversed crossing contacts out of dismissal", async () => {
    const { viewport, popup, sample, expectResting, onOpenChange, onOutsidePress } =
      await captureViewport();
    const outsideAction = screen.getByTestId("outside-action");
    await layoutDrawer(outsideAction, viewport);
    await sample("down", 320, 100);
    await sample("up", 320, 400);
    await fireEvent.press(outsideAction);
    expect(onOutsidePress).toHaveBeenCalledTimes(1);

    await layoutDrawer(viewport, viewport);
    await sample("down", 320, 500);
    await sample("move", 362, 700);
    await sample("move", 310, 900);
    await sample("up", 310, 950);
    expectResting();

    await sample("down", 320, 1000);
    await sample("move", 376, 1220);
    await sample("move", 440, 1440);
    expect(popup).toHaveStyle({ transform: [{ translateY: 64 }] });
    await sample("move", 340, 1640);
    await sample("up", 340, 1690);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("leaves an outside control's drag and a neighboring ScrollView with their origin", async () => {
    const { viewport, sample, expectResting, onOpenChange, onScrollTouchMove } =
      await captureViewport();
    const control = screen.getByTestId("outside-action");
    const scroll = screen.getByTestId("outside-scroll");
    for (const origin of [control, scroll]) {
      await layoutDrawer(origin, viewport);
      await sample("down", 320, 1000);
      await sample("move", 376, 1300);
      await sample("move", 608, 1900);
      await sample("up", 608, 2000);
      expectResting();
    }
    expect(onScrollTouchMove).toHaveBeenCalledTimes(2);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("keeps viewport capture local to its own drawer", async () => {
    const onOtherOpenChange = jest.fn();
    const { sample, expectResting, expectDismissal, onOpenChange } = await captureViewport({
      neighbor: (
        <Drawer.Root open modal={false} onOpenChange={onOtherOpenChange}>
          <Drawer.Portal>
            <Drawer.Viewport testID="neighbor-viewport">
              <Drawer.Popup testID="neighbor-popup" />
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      ),
    });
    const otherViewport = screen.getByTestId("neighbor-viewport");
    const otherPopup = screen.getByTestId("neighbor-popup");
    await layoutDrawer(otherPopup, otherViewport);

    await nativeDrawerPointer(otherViewport, "down", {
      clientX: 210,
      clientY: 320,
      timeStamp: 100,
    });
    await nativeDrawerPointer(otherViewport, "move", {
      clientX: 210,
      clientY: 608,
      timeStamp: 700,
    });
    await nativeDrawerPointer(otherViewport, "up", { clientX: 210, clientY: 608, timeStamp: 800 });
    expect(onOtherOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "swipe" }),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    expectResting();

    await sample("down", 320, 1000);
    await sample("move", 376, 1300);
    await sample("move", 608, 1900);
    await sample("up", 608, 2000);
    expectDismissal();
    expect(onOtherOpenChange).toHaveBeenCalledTimes(1);
  });

  it("keeps an expanded native selection and cancels a neighboring contact independently", async () => {
    const { sample, expectResting, expectDismissal, onOpenChange } = await captureViewport();
    const editor = screen.getByTestId("editor");
    await fireEvent(editor, "focus", { nativeEvent: { target: 1 } });
    await fireEvent(editor, "selectionChange", {
      nativeEvent: { selection: { start: 6, end: 11 } },
    });
    await sample("down", 320, 1000);
    await sample("move", 376, 1300);
    await sample("move", 608, 1900);
    await sample("up", 608, 2000);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();

    await fireEvent(editor, "selectionChange", {
      nativeEvent: { selection: { start: 11, end: 11 } },
    });
    await sample("down", 320, 3000);
    await sample("move", 376, 3300);
    await sample("move", 460, 3800);
    await sample("cancel", 460, 3820);
    await sample("up", 610, 3900);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();

    await sample("down", 320, 4000);
    await sample("move", 376, 4260);
    await sample("move", 608, 4900);
    await sample("up", 608, 5000);
    expectDismissal();
  });

  it("does not arm a prevented outside contact", async () => {
    const { sample, expectResting, onOpenChange } = await captureViewport({
      onTouchStart: (event) => event.preventDefault(),
    });
    await sample("down", 320, 1000);
    await sample("move", 376, 1300);
    await sample("move", 608, 1900);
    await sample("up", 608, 2000);
    expectResting();
    expect(onOpenChange).not.toHaveBeenCalled();
    await flushOverlayCloseFocus();
  });
});
