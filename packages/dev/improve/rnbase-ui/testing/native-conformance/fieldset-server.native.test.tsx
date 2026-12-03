import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen } from "@testing-library/react-native";
import { Fieldset } from "@rnbase-ui/react/fieldset";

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
