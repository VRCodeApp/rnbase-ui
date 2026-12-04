import * as React from "react";
import { TextInput } from "react-native";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Fieldset } from "@rnbase-ui/react/fieldset";
import { Input } from "@rnbase-ui/react/input";

describe("<Fieldset.Root />", () => {
  it("sets the native disabled attribute", async () => {
    function group(disabled: boolean) {
      return (
        <Fieldset.Root testID="group" disabled={disabled}>
          <TextInput testID="raw" />
          <Input testID="member" />
        </Fieldset.Root>
      );
    }
    const { rerender } = await render(group(true));
    const groupHost = screen.getByTestId("group");
    const member = screen.getByTestId("member");
    expect(groupHost).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
    expect(member).toHaveProp("editable", false);
    await rerender(group(false));
    expect(screen.getByTestId("group")).toBe(groupHost);
    expect(groupHost).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ disabled: false }),
    );
    expect(screen.getByTestId("member")).toBe(member);
    expect(member.props.editable).not.toBe(false);
    const raw = screen.getByTestId("raw");
    await userEvent.setup().type(raw, "x");
    expect(raw).toHaveDisplayValue("x");
  });
});

describe("<Fieldset.Legend />", () => {
  it("does not set `aria-labelledby` during SSR when legend is absent", () => {
    const root = jest.fn(({ testID }: { testID?: string }) => <>{testID}</>);
    expect(renderToStaticMarkup(<Fieldset.Root testID="fieldset" render={root} />)).toBe(
      "fieldset",
    );
    expect(root.mock.calls[0][0]).toMatchObject({ role: "group", testID: "fieldset" });
    expect(root.mock.calls[0][0]).not.toHaveProperty("accessibilityLabelledBy", expect.anything());
  });

  it("sets `aria-labelledby` after hydration without a custom legend id", async () => {
    const root = jest.fn(({ children }: { children?: React.ReactNode }) => <>{children}</>);
    const legend = jest.fn(({ children }: { children?: React.ReactNode }) => <>{children}</>);
    expect(
      renderToStaticMarkup(
        <Fieldset.Root testID="fieldset" render={root}>
          <Fieldset.Legend testID="legend" render={legend}>
            Legend
          </Fieldset.Legend>
        </Fieldset.Root>,
      ),
    ).toBe("Legend");
    expect(legend.mock.calls[0][0]).toMatchObject({
      nativeID: expect.stringMatching(/\S/),
      testID: "legend",
    });
    expect(root.mock.calls[0][0]).toMatchObject({ role: "group", testID: "fieldset" });
    expect(root.mock.calls[0][0]).not.toHaveProperty("accessibilityLabelledBy", expect.anything());

    await render(
      <Fieldset.Root testID="fieldset">
        <Fieldset.Legend testID="legend">Legend</Fieldset.Legend>
      </Fieldset.Root>,
    );
    const legendId = screen.getByTestId("legend").props.nativeID;
    expect(legendId).toEqual(expect.stringMatching(/\S/));
    expect(screen.getByTestId("fieldset")).toHaveProp("accessibilityLabelledBy", [legendId]);
  });
});
