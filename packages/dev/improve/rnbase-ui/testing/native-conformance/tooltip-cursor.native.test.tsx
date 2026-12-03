import * as React from "react";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";

const firstCursor = 280;
const secondCursor = 100;
const triggerCenter = 190;
const positionerWidth = 40;
const triggerY = 120;
const hidden = { includeHiddenElements: true };

function App({
  controlled = false,
  keepMounted = false,
}: {
  controlled?: boolean;
  keepMounted?: boolean;
}) {
  const [tracking, setTracking] = React.useState<"none" | "x">("x");
  const [open, setOpen] = React.useState(false);
  const measureTrigger = React.useCallback((host: React.ComponentRef<typeof Pressable> | null) => {
    if (host) {
      jest
        .spyOn(host, "measureInWindow")
        .mockImplementation((callback) => callback(40, 100, 300, 40));
    }
  }, []);
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setTracking("none")}>
        <Text>Disable tracking</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => setOpen(false)}>
        <Text>Close</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)}>
        <Text>Open</Text>
      </Pressable>
      <Tooltip.Root
        trackCursorAxis={tracking}
        open={controlled ? open : undefined}
        onOpenChange={controlled ? setOpen : undefined}
      >
        <Tooltip.Trigger
          ref={measureTrigger}
          delay={controlled ? 0 : 100}
          style={{ width: 300, height: 40 }}
        >
          Trigger
        </Tooltip.Trigger>
        <Tooltip.Portal keepMounted={keepMounted}>
          <Tooltip.Positioner side="bottom" testID="positioner">
            <Tooltip.Popup style={{ width: positionerWidth, height: 20 }}>Tooltip</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </>
  );
}

function pointer(type: string, x?: number, y?: number) {
  return fireEvent(screen.getByRole("button", { name: "Trigger" }), type, {
    nativeEvent: { pointerType: "mouse", type: type.toLowerCase(), pageX: x, pageY: y },
  });
}

async function hover(x: number) {
  await pointer("pointerEnter", x, triggerY);
  await pointer("pointerMove", x, triggerY);
}

async function expectPosition(x: number) {
  const positioner = await screen.findByTestId("positioner", hidden);
  await fireEvent.layout(positioner, { x: 0, y: 0, width: positionerWidth, height: 20 });
  await waitFor(() => {
    const left = positioner.props.style.left;
    expect(typeof left).toBe("number");
    expect(Math.abs(left + positionerWidth / 2 - x)).toBeLessThanOrEqual(2);
    expect(positioner).toHaveProp("data-open", "");
  });
}

async function expectClosed() {
  await waitFor(() => expect(screen.queryByTestId("positioner", hidden)).toBeNull());
}

describe("<Tooltip.Root />", () => {
  it("tracks the cursor on the first delayed hover when trackCursorAxis is x", async () => {
    await render(<App />);
    await pointer("pointerDown", firstCursor, triggerY);
    await hover(firstCursor);
    await expectPosition(firstCursor);
  });

  it("stops tracking the cursor after trackCursorAxis is disabled while closed", async () => {
    await render(<App />);
    await pointer("pointerDown", firstCursor, triggerY);
    await hover(firstCursor);
    await expectPosition(firstCursor);
    await pointer("pointerLeave");
    await expectClosed();
    await fireEvent.press(screen.getByRole("button", { name: "Disable tracking" }));
    await hover(firstCursor);
    await expectPosition(triggerCenter);
  });

  it("updates the tracked cursor position after closing and reopening", async () => {
    await render(<App />);
    await pointer("pointerDown", firstCursor, triggerY);
    await hover(firstCursor);
    await expectPosition(firstCursor);
    await pointer("pointerLeave");
    await expectClosed();
    await hover(secondCursor);
    await expectPosition(secondCursor);
  });

  describe("cursor anchor after a close", () => {
    it("anchors a reopen without a pointer to the last cursor position", async () => {
      await render(<App controlled />);
      await pointer("pointerDown", firstCursor, triggerY);
      await hover(firstCursor);
      await expectPosition(firstCursor);
      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
      await expectClosed();
      await fireEvent.press(screen.getByRole("button", { name: "Open" }));
      await expectPosition(firstCursor);
    });

    it("keeps following the cursor while a kept-mounted tooltip is closed", async () => {
      await render(<App controlled keepMounted />);
      await pointer("pointerDown", firstCursor, triggerY);
      await hover(firstCursor);
      await expectPosition(firstCursor);
      const positioner = screen.getByTestId("positioner", hidden);
      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(positioner).not.toHaveProp("data-open"));

      await pointer("pointerMove", secondCursor, triggerY);
      expect(positioner).not.toHaveProp("data-open");
      await fireEvent.press(screen.getByRole("button", { name: "Open" }));
      expect(screen.getByTestId("positioner", hidden)).toBe(positioner);
      await expectPosition(secondCursor);
    });
  });
});
