import * as React from "react";
import { renderToString } from "react-dom/server";
import { render, screen } from "@testing-library/react-native";
import { host } from "@rnbase-ui/react/host";
import { useButton } from "@rnbase-ui/react/internals/use-button";

const NativeSpan = host("span");
const NativeButton = host("button");

function TestButton({
  native,
  disabled,
  observe,
}: {
  native: boolean;
  disabled: boolean;
  observe?: (props: object) => void;
}) {
  const { getButtonProps } = useButton({ native, disabled });
  const props = getButtonProps();
  observe?.(props);
  const Host = native ? NativeButton : NativeSpan;
  return (
    <Host {...props} testID="subject">
      Submit
    </Host>
  );
}

describe("useButton", () => {
  describe("server-side rendering", () => {
    it("should server-side render", async () => {
      const button = <TestButton native={false} disabled />;
      expect(renderToString(button)).toMatch(/<[\w-]+\b[^>]*\brole="button"/);
      await render(button);
      expect(screen.getByRole("button")).toBe(screen.getByTestId("subject"));
    });

    it("adds disabled attribute", async () => {
      const observe = jest.fn();
      const button = <TestButton native disabled observe={observe} />;
      const enabled = <TestButton native disabled={false} observe={observe} />;
      expect(renderToString(button)).toContain('focusable="false"');
      expect(observe).toHaveBeenLastCalledWith(
        expect.objectContaining({ disabled: true, "aria-disabled": true }),
      );
      renderToString(enabled);
      expect(observe).toHaveBeenLastCalledWith(expect.objectContaining({ disabled: false }));
      const tree = await render(button);
      expect(screen.getByRole("button")).toBeDisabled();
      await tree.rerender(enabled);
      expect(screen.getByRole("button")).toBeEnabled();
    });
  });
});
