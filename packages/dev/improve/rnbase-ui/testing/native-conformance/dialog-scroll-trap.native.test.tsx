import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { ScrollArea } from "@rnbase-ui/react/scroll-area";
import {
  fireEvent,
  isHiddenFromAccessibility,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { AccessibilityInfo, Platform, Pressable, Text, View } from "react-native";
import { nativeBubble, nativePublicHost, renderUnderPortalHost } from "#overlay-fixture";

const hidden = { includeHiddenElements: true };

describe("<Dialog.Root />", () => {
  it("keeps focus trapped when dialog content contains a non-scrollable scroll area", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    const onOpenChange = jest.fn();
    await renderUnderPortalHost(
      <View>
        <Pressable testID="outside-before" accessibilityRole="button" onPress={() => {}}>
          <Text>Outside before</Text>
        </Pressable>
        <Dialog.Root defaultOpen modal="trap-focus" onOpenChange={onOpenChange}>
          <Dialog.Portal>
            <Dialog.Popup testID="dialog-popup">
              <ScrollArea.Root testID="scroll-area" style={{ width: 200, height: 200 }}>
                <ScrollArea.Viewport testID="viewport" style={{ width: "100%", height: "100%" }}>
                  <View testID="short-content" style={{ width: 100, height: 100 }}>
                    <Text>Non-scrollable content</Text>
                  </View>
                </ScrollArea.Viewport>
              </ScrollArea.Root>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
        <Pressable testID="outside-after" accessibilityRole="button" onPress={() => {}}>
          <Text>Outside after</Text>
        </Pressable>
      </View>,
    );
    const popup = screen.getByTestId("dialog-popup");
    expect(popup).toHaveProp("role", "dialog");
    const popupHost = nativePublicHost(popup);
    const viewport = screen.getByTestId("viewport");
    const short = screen.getByTestId("short-content");
    const horizontal = viewport.queryAll((node) => node.props.horizontal === true)[0]!;
    const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 200 } } };

    for (const scrollView of [viewport, horizontal]) {
      await fireEvent(scrollView, "layout", layout);
      await fireEvent(scrollView, "contentSizeChange", 100, 100);
    }
    expect(screen.getByTestId("scroll-area")).toHaveStyle({ width: 200, height: 200 });
    expect(viewport).toHaveStyle({ width: "100%", height: "100%" });
    expect(short).toHaveStyle({ width: 100, height: 100 });
    const descendants = popup.queryAll(() => true);
    expect(descendants.includes(viewport)).toBe(true);
    expect(descendants.includes(short)).toBe(true);
    await waitFor(() => {
      const [target, event] = requests.mock.calls.at(-1) ?? [];
      expect(event).toBe("focus");
      expect(target === popupHost).toBe(true);
    });

    const before = screen.getByTestId("outside-before", hidden);
    const after = screen.getByTestId("outside-after", hidden);
    for (const shiftKey of [false, false, true]) {
      const nativeEvent = { key: "Tab", shiftKey };
      const event = { key: "Tab", shiftKey, nativeEvent, target: popupHost };
      await nativeBubble(popup, "onKeyDown", event);
      expect(nativePublicHost(screen.getByTestId("dialog-popup")) === popupHost).toBe(true);
      expect(isHiddenFromAccessibility(before)).toBe(true);
      expect(isHiddenFromAccessibility(after)).toBe(true);
      expect(
        requests.mock.calls.some(
          ([host]) => host === nativePublicHost(before) || host === nativePublicHost(after),
        ),
      ).toBe(false);
    }
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
