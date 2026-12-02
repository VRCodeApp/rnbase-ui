import * as React from "react";
import { View } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Select } from "@rnbase-ui/react/select";

type Host = React.ComponentRef<typeof View>;

function measureAnchor(host: Host | null) {
  if (!host) return;
  Object.defineProperty(host, "measureInWindow", {
    configurable: true,
    value: (receive: (x: number, y: number, width: number, height: number) => void) =>
      receive(24, 60, 56, 36),
  });
}

describe("native controlled popup close", () => {
  it.each(["PreviewCard", "Select"] as const)(
    "reports both Escape requests while the first %s close waits",
    async (family) => {
      let releaseClose = () => {};
      const pendingClose = new Promise<void>((resolve) => {
        releaseClose = resolve;
      });
      const requests = jest.fn();
      const onOpenChangeComplete = jest.fn();
      const popupRef = React.createRef<Host>();

      function App() {
        const [open, setOpen] = React.useState(true);
        async function onOpenChange(
          nextOpen: boolean,
          details: { reason: string; preventUnmountOnClose: () => void },
        ) {
          if (nextOpen) return;
          requests(details.reason);
          if (requests.mock.calls.length !== 1) return;

          if (family === "PreviewCard") details.preventUnmountOnClose();
          await pendingClose;
          if (family === "Select") details.preventUnmountOnClose();
          setOpen(false);
        }

        if (family === "PreviewCard") {
          return (
            <PreviewCard.Root
              open={open}
              onOpenChange={onOpenChange}
              onOpenChangeComplete={onOpenChangeComplete}
            >
              <PreviewCard.Trigger ref={measureAnchor} testID="trigger">
                Link
              </PreviewCard.Trigger>
              <PreviewCard.Portal>
                <PreviewCard.Positioner testID="positioner">
                  <PreviewCard.Popup ref={popupRef} testID="popup">
                    Content
                  </PreviewCard.Popup>
                </PreviewCard.Positioner>
              </PreviewCard.Portal>
            </PreviewCard.Root>
          );
        }

        return (
          <Select.Root
            open={open}
            onOpenChange={onOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
          >
            <Select.Trigger ref={measureAnchor} testID="trigger">
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner testID="positioner" alignItemWithTrigger={false}>
                <Select.Popup ref={popupRef} testID="popup">
                  <Select.Item value="item">Item</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }

      await render(<App />);
      await fireEvent(screen.getByTestId("positioner", { includeHiddenElements: true }), "layout", {
        nativeEvent: { layout: { x: 0, y: 0, width: 90, height: 50 } },
      });
      await waitFor(() => expect(screen.getByTestId("popup")).toBeVisible());

      async function escape() {
        await fireEvent(screen.getByTestId("popup"), "keyDown", {
          key: "Escape",
          type: "keydown",
          nativeEvent: { key: "Escape", type: "keydown" },
          target: popupRef.current,
          currentTarget: popupRef.current,
          preventDefault() {},
          stopPropagation() {},
        });
      }

      await escape();
      expect(requests.mock.calls).toEqual([["escape-key"]]);
      expect(screen.getByTestId("trigger")).toHaveProp("data-popup-open", "");
      await escape();
      expect(requests.mock.calls).toEqual([["escape-key"], ["escape-key"]]);
      expect(screen.getByTestId("trigger")).toHaveProp("data-popup-open", "");

      await act(() => releaseClose());
      await waitFor(() => expect(screen.getByTestId("trigger")).not.toHaveProp("data-popup-open"));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));
      });
      expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);
      expect(screen.getByTestId("popup", { includeHiddenElements: true })).toBeOnTheScreen();
    },
  );
});
