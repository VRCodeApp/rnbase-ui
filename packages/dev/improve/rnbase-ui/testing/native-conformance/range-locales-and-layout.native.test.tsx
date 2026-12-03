import * as React from "react";
import type { ViewProps } from "react-native";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen } from "@testing-library/react-native";
import { Meter } from "@rnbase-ui/react/meter";
import { Progress } from "@rnbase-ui/react/progress";

const value = 1234.5;
const format = { maximumFractionDigits: 1 };
const rootProps = { value, max: 2000, format };
const serverText = value.toLocaleString("en-US", format);
const clientText = value.toLocaleString("de-DE", format);

function renderChildren({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

beforeEach(() => {
  const NumberFormat = Intl.NumberFormat;
  jest.spyOn(Intl, "NumberFormat").mockImplementation(function (locales, options) {
    return new NumberFormat(locales ?? "de-DE", options);
  });
});

type Range = typeof Meter | typeof Progress;

async function checkRoot({ Root }: Range, role: "meter" | "progressbar") {
  function renderValueText({ accessibilityValue }: Pick<ViewProps, "accessibilityValue">) {
    return <>{accessibilityValue?.text}</>;
  }
  expect(renderToStaticMarkup(<Root {...rootProps} render={renderValueText} />)).toBe(serverText);
  await render(<Root {...rootProps} />);
  expect(screen.getByRole(role)).toHaveAccessibilityValue({ text: clientText });
}

const placements = [
  { name: "directly inside Root", suspense: false },
  { name: "inside a Suspense boundary", suspense: true },
];

async function checkValue({ Root, Value }: Range, suspense: boolean) {
  const serverValue = <Value render={renderChildren} />;
  const output = renderToStaticMarkup(
    <Root {...rootProps} render={renderChildren}>
      {suspense ? <React.Suspense fallback={null}>{serverValue}</React.Suspense> : serverValue}
    </Root>,
  );
  expect(output).toBe(serverText);

  const nativeValue = <Value testID="value" />;
  await render(
    <Root {...rootProps}>
      {suspense ? <React.Suspense fallback={null}>{nativeValue}</React.Suspense> : nativeValue}
    </Root>,
  );
  expect(screen.getByTestId("value", { includeHiddenElements: true })).toHaveTextContent(
    clientText,
    { exact: true, normalizer: (text) => text },
  );
}

describe("<Meter.Root /> › server-side rendering", () => {
  it("formats with en-US until hydrated, then with the runtime locale", () =>
    checkRoot(Meter, "meter"));
});

describe("<Progress.Root /> › server-side rendering", () => {
  it("formats with en-US until hydrated, then with the runtime locale", () =>
    checkRoot(Progress, "progressbar"));
});

describe("<Meter.Value /> › server-side rendering", () => {
  it.each(placements)(
    "hydrates $name without a mismatch, then uses the runtime locale",
    ({ suspense }) => checkValue(Meter, suspense),
  );
});

describe("<Progress.Value /> › server-side rendering", () => {
  it.each(placements)(
    "hydrates $name without a mismatch, then uses the runtime locale",
    ({ suspense }) => checkValue(Progress, suspense),
  );
});

async function checkIndicator(value: number, width: "0%" | "33%") {
  await render(
    <Meter.Root value={value} style={{ width: 100 }}>
      <Meter.Track>
        <Meter.Indicator testID="indicator" />
      </Meter.Track>
    </Meter.Root>,
  );
  expect(screen.getByTestId("indicator", { includeHiddenElements: true })).toHaveStyle({
    start: 0,
    width,
  });
}

describe("<Meter.Indicator /> › internal styles", () => {
  it("sets positioning styles", () => checkIndicator(33, "33%"));
  it("sets zero width when value is 0", () => checkIndicator(0, "0%"));
});
