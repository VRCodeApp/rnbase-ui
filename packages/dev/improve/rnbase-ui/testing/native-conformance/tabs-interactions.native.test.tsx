import * as React from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Tabs } from "@rnbase-ui/react/tabs";

type Host = ReturnType<typeof screen.getByTestId>;

function TwoTabs({
  onValueChange,
  onPointerDown,
  disabledSecond,
  activateOnFocus = true,
  controlled,
}: {
  onValueChange: NonNullable<Tabs.Root.Props["onValueChange"]>;
  onPointerDown?: Tabs.Tab.Props["onPointerDown"];
  disabledSecond?: boolean;
  activateOnFocus?: boolean;
  controlled?: boolean;
}) {
  return (
    <Tabs.Root value={controlled ? 0 : undefined} defaultValue={0} onValueChange={onValueChange}>
      <Tabs.List activateOnFocus={activateOnFocus}>
        <Tabs.Tab value={0}>First</Tabs.Tab>
        <Tabs.Tab value={1} disabled={disabledSecond} onPointerDown={onPointerDown}>
          Second
        </Tabs.Tab>
      </Tabs.List>
    </Tabs.Root>
  );
}

function pointer(host: Host, type: string, button: number) {
  return fireEvent(host, type, { nativeEvent: { button, pointerId: 7, pointerType: "mouse" } });
}

function focus(host: Host) {
  return fireEvent(host, "focus", { nativeEvent: {} });
}

function expectSelected(first: Host, second: Host, selected: "first" | "second") {
  expect(first.props.accessibilityState).toMatchObject({ selected: selected === "first" });
  expect(second.props.accessibilityState).toMatchObject({ selected: selected === "second" });
}

describe("<Tabs.Root />", () => {
  describe("prop: onValueChange", () => {
    it("when `activateOnFocus = true` should call onValueChange on pointerdown", async () => {
      const onValueChange = jest.fn();
      const onPointerDown = jest.fn();
      await render(
        <TwoTabs controlled onValueChange={onValueChange} onPointerDown={onPointerDown} />,
      );
      const [first, second] = screen.getAllByRole("tab");

      await pointer(second, "pointerDown", 0);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(1, expect.objectContaining({ reason: "none" }));
      expect(onPointerDown).toHaveBeenCalledTimes(1);

      await focus(second);
      await pointer(second, "pointerUp", 0);
      await fireEvent.press(second);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expectSelected(first, second, "first");
    });

    it("should not call onValueChange on non-main button clicks", async () => {
      const onValueChange = jest.fn();
      await render(<TwoTabs controlled activateOnFocus={false} onValueChange={onValueChange} />);
      const [first, second] = screen.getAllByRole("tab");

      await fireEvent(second, "press", { nativeEvent: { button: 2 } });

      expect(onValueChange).not.toHaveBeenCalled();
      expectSelected(first, second, "first");
    });
  });
});

describe("<Tabs.Tab />", () => {
  describe("pointer interaction", () => {
    it("does not activate a disabled tab that is pressed and focused", async () => {
      const onValueChange = jest.fn();
      await render(<TwoTabs disabledSecond onValueChange={onValueChange} />);
      const [first, second] = screen.getAllByRole("tab");

      await pointer(second, "pointerDown", 0);
      await pointer(second, "pointerUp", 0);
      await fireEvent.press(second);
      await focus(second);

      expect(second.props.accessibilityState).toMatchObject({ disabled: true });
      expect(second).toHaveProp("data-composite-highlighted", "");
      expect(onValueChange).not.toHaveBeenCalled();
      expectSelected(first, second, "first");
    });

    it("does not activate a tab focused by a held secondary-button press", async () => {
      const onValueChange = jest.fn();
      await render(<TwoTabs onValueChange={onValueChange} />);
      const [first, second] = screen.getAllByRole("tab");

      await pointer(second, "pointerDown", 2);
      await focus(second);

      expect(second).toHaveProp("data-composite-highlighted", "");
      expect(onValueChange).not.toHaveBeenCalled();
      expectSelected(first, second, "first");
    });

    async function refocusAfterSecondaryPress(end: "pointerUp" | "pointerCancel") {
      const onValueChange = jest.fn();
      await render(<TwoTabs onValueChange={onValueChange} />);
      const [first, second] = screen.getAllByRole("tab");
      await pointer(second, "pointerDown", 2);
      await pointer(second, end, 2);
      expect(onValueChange).not.toHaveBeenCalled();
      await focus(first);
      await fireEvent(first, "keyDown", {
        nativeEvent: { key: "ArrowRight" },
        preventDefault: jest.fn(),
        stopPropagation: jest.fn(),
      });
      expect(second).toHaveProp("data-composite-highlighted", "");
      // React Native's Jest host does not emit the focus event for the focus() request.
      await focus(second);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expectSelected(first, second, "second");
    }

    it("activates on focus again once a secondary-button press has ended", async () => {
      await refocusAfterSecondaryPress("pointerUp");
    });

    it("activates on focus again once a secondary-button press is cancelled", async () => {
      await refocusAfterSecondaryPress("pointerCancel");
    });
  });
});

describe("<Tabs.List />", () => {
  it("can be named via `aria-labelledby`", async () => {
    await render(
      <>
        <Text role="heading" nativeID="label-id">
          complex name
        </Text>
        <Tabs.Root defaultValue={0}>
          <Tabs.List aria-labelledby="label-id" testID="tabs">
            <Tabs.Tab value={0}>First</Tabs.Tab>
          </Tabs.List>
        </Tabs.Root>
      </>,
    );

    const label = screen.getByRole("heading", { name: "complex name" });
    const list = screen.getByTestId("tabs");
    expect(list).toHaveProp("role", "tablist");
    expect(list).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
    expect(screen.getByRole("tab", { name: "First" })).toBeVisible();
  });
});

describe("<Tabs.Panel />", () => {
  describe("Suspense integration", () => {
    it("renders a panel that suspends when opened with the boundary outside the root", async () => {
      let complete!: (value: string) => void;
      const promise = new Promise<string>((resolve) => {
        complete = resolve;
      });
      function SuspendingChild() {
        return <Text>{React.use(promise)}</Text>;
      }
      const onValueChange = jest.fn();
      await render(
        <React.Suspense fallback={<Text>Loading…</Text>}>
          <Tabs.Root defaultValue="a" onValueChange={onValueChange}>
            <Tabs.List>
              <Tabs.Tab value="a">Tab A</Tabs.Tab>
              <Tabs.Tab value="b">Tab B</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="a">Panel A</Tabs.Panel>
            <Tabs.Panel value="b">
              <SuspendingChild />
            </Tabs.Panel>
          </Tabs.Root>
        </React.Suspense>,
      );
      await fireEvent.press(screen.getByRole("tab", { name: "Tab B" }));
      expect(await screen.findByText("Loading…")).toBeVisible();
      await act(async () => complete("Panel B"));
      expect(await screen.findByText("Panel B")).toBeVisible();
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith("b", expect.objectContaining({ reason: "none" }));
    });
  });
});
