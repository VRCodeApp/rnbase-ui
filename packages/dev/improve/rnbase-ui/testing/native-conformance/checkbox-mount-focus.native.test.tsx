import * as React from "react";
import { View } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Field } from "@rnbase-ui/react/field";

describe("<Checkbox.Root />", () => {
  describe("Field", () => {
    describe("[data-focused] without a blur event", () => {
      it("is kept when the checkbox is focused during mount in StrictMode", async () => {
        const delivered = jest.fn();
        const mounted = jest.fn();
        function FocusEventHost({ ref, onFocus, ...props }: React.ComponentProps<typeof View>) {
          const host = React.useRef<React.ComponentRef<typeof View>>(null);
          React.useImperativeHandle(ref, () => host.current!, []);
          React.useLayoutEffect(() => {
            const node = host.current!;
            const previous = Object.getOwnPropertyDescriptor(node, "focus");
            const focus = node.focus;
            Object.defineProperty(node, "focus", {
              configurable: true,
              value: () => {
                focus.call(node);
                // The renderer's native focus command is a spy. Deliver its corresponding host event.
                const event = { nativeEvent: {}, target: node, currentTarget: node } as Parameters<
                  NonNullable<typeof onFocus>
                >[0];
                delivered(event);
                onFocus?.(event);
              },
            });
            return () => {
              if (previous) Object.defineProperty(node, "focus", previous);
              else Reflect.deleteProperty(node, "focus");
            };
          }, [onFocus]);
          return <View {...props} ref={host} />;
        }
        function FocusOnMount() {
          const ref = React.useRef<React.ComponentRef<typeof Checkbox.Root>>(null);
          React.useEffect(() => {
            mounted();
            ref.current?.focus();
          }, []);
          return (
            <Field.Root testID="field">
              <Checkbox.Root ref={ref} render={<FocusEventHost />} />
            </Field.Root>
          );
        }

        await render(
          <React.StrictMode>
            <FocusOnMount />
          </React.StrictMode>,
        );
        expect(mounted).toHaveBeenCalledTimes(2);
        expect(delivered).toHaveBeenCalledTimes(2);
        expect(delivered.mock.calls[0][0].target).toBe(delivered.mock.calls[1][0].target);
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
      });
    });
  });
});
