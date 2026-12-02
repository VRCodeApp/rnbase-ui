import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { useRender } from "@rnbase-ui/react/use-render";

describe("useRender", () => {
  it("render props does not overwrite className in a render function when unspecified", async () => {
    function TestComponent({
      render: renderProp,
      className,
    }: {
      render: useRender.Parameters<{}, Element, undefined>["render"];
      className?: string;
    }) {
      return useRender({ render: renderProp, props: { className } });
    }

    function Span(props: { className: string }) {
      return <Text testID="span" {...props} />;
    }

    const { root } = await render(
      <TestComponent
        render={(props, state) => (
          <Span {...props} className={`my-span ${props.className ?? ""}`} {...state} />
        )}
      />,
    );

    expect(root).toHaveProp("className", "my-span ");
  });

  it("refs are handled as expected", async () => {
    const first = React.createRef<React.ComponentRef<typeof Text>>();
    const second = React.createRef<React.ComponentRef<typeof Text>>();
    const renderRef = React.createRef<React.ComponentRef<typeof Text>>();
    function Probe() {
      return useRender({
        ref: [first, second],
        render: <Text ref={renderRef} />,
      });
    }
    const { unmount } = await render(<Probe />);
    expect(typeof renderRef.current?.measure).toBe("function");
    expect(first.current).toBe(renderRef.current);
    expect(second.current).toBe(renderRef.current);

    await unmount();
    expect([first.current, second.current, renderRef.current]).toEqual([null, null, null]);
  });

  describe("param: defaultTagName", () => {
    function Probe({
      defaultTagName,
      override,
    }: {
      defaultTagName?: "div" | "span" | "a";
      override?: React.ReactElement;
    }) {
      return useRender({ defaultTagName, render: override });
    }

    it("renders div by default if no defaultTagName and no render params are provided", async () => {
      const { root: view } = await render(<View />);
      const { root } = await render(<Probe />);
      expect(root?.type).toBe(view?.type);
    });

    it("renders the element with the default tag with no render prop", async () => {
      const { root: view } = await render(<View />);
      const { root: text } = await render(<Text />);
      const { container, rerender } = await render(<Probe defaultTagName="div" />);
      expect(container.children[0]).toHaveProperty("type", view?.type);
      await rerender(<Probe defaultTagName="span" />);
      expect(container.children[0]).toHaveProperty("type", text?.type);
    });

    it("is overwritten by the render prop", async () => {
      const { root: text } = await render(<Text />);
      const { container, rerender } = await render(
        <Probe defaultTagName="div" override={<Text />} />,
      );
      expect(container.children[0]).toHaveProperty("type", text?.type);
      await rerender(<Probe defaultTagName="a" override={<Text />} />);
      expect(container.children[0]).toHaveProperty("type", text?.type);
    });
  });

  describe("state to data attributes", () => {
    function Host(props: React.ComponentProps<typeof View> & { className?: string }) {
      return <View {...props} />;
    }

    it("merges state-based data attributes with existing props", async () => {
      function TestComponent() {
        return useRender({
          render: <Host />,
          state: { form: "login" },
          props: { className: "btn-primary", id: "submit-btn", "data-existing": "prop" },
        });
      }

      const { root } = await render(<TestComponent />);
      expect(root).toHaveProp("data-form", "login");
      expect(root).toHaveProp("className", "btn-primary");
      expect(root).toHaveProp("id", "submit-btn");
      expect(root).toHaveProp("data-existing", "prop");
    });

    it("handles empty state", async () => {
      function TestComponent() {
        return useRender({ render: <Host />, state: {}, props: { className: "test-class" } });
      }

      const { root } = await render(<TestComponent />);
      expect(root).toHaveProp("className", "test-class");
      expect(Object.keys(root?.props ?? {}).filter((name) => name.startsWith("data-"))).toEqual([]);
    });

    it("handles undefined state", async () => {
      function TestComponent() {
        return useRender({
          render: <Host />,
          state: undefined,
          props: { className: "test-class", "data-from-props": "value" },
        });
      }

      const { root } = await render(<TestComponent />);
      expect(root).toHaveProp("className", "test-class");
      expect(root).toHaveProp("data-from-props", "value");
    });
  });
});

describe("native render callback props", () => {
  it.each([false, true])(
    "composes the press in a custom wrapper with cancellation=%s",
    async (cancel) => {
      const press = jest.fn();
      const click = jest.fn();
      const wrapperPress = jest.fn();
      function Wrapper({ onPress, ...props }: React.ComponentPropsWithRef<typeof Pressable>) {
        return (
          <Pressable
            {...props}
            onPress={(event) => {
              wrapperPress(event);
              if (cancel) event.preventDefault();
              onPress?.(event);
            }}
          />
        );
      }
      await render(
        <Button onPress={press} onClick={click} render={(props) => <Wrapper {...props} />}>
          <Text>Save</Text>
        </Button>,
      );

      const event = {
        nativeEvent: { pageX: 0, pageY: 0 },
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
      };
      await fireEvent.press(screen.getByRole("button", { name: "Save" }), event);
      expect(wrapperPress).toHaveBeenCalledTimes(1);
      expect(press).toHaveBeenCalledTimes(1);
      const deliveredEvent = wrapperPress.mock.lastCall?.[0];
      expect(press.mock.lastCall?.[0]).toBe(deliveredEvent);
      expect(click).toHaveBeenCalledTimes(cancel ? 0 : 1);
      if (!cancel) expect(click.mock.lastCall?.[0]).toBe(deliveredEvent);
    },
  );
});
