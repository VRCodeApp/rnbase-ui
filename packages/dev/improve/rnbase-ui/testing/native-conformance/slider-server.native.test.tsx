import * as React from "react";
import { StyleSheet, type ViewProps } from "react-native";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen } from "@testing-library/react-native";
import { Slider } from "@rnbase-ui/react/slider";

type Children = { children?: React.ReactNode };

function renderChildren({ children }: Children) {
  return <>{children}</>;
}

function withDifferentRuntimeLocale() {
  const NumberFormat = Intl.NumberFormat;
  jest.spyOn(Intl, "NumberFormat").mockImplementation(function (locales, options) {
    return new NumberFormat(locales ?? "de-DE", options);
  });
}

const value = 1000;
const format = { maximumFractionDigits: 1 };
const localizedProps = { defaultValue: value, max: 2000, format };
const serverText = value.toLocaleString("en-US", format);
const clientText = value.toLocaleString("de-DE", format);

async function checkLocalizedValue(suspense: boolean) {
  withDifferentRuntimeLocale();
  const serverValue = <Slider.Value render={renderChildren} />;
  expect(
    renderToStaticMarkup(
      <Slider.Root {...localizedProps} render={renderChildren}>
        {suspense ? <React.Suspense fallback={null}>{serverValue}</React.Suspense> : serverValue}
      </Slider.Root>,
    ),
  ).toBe(serverText);

  const nativeValue = <Slider.Value testID="output" />;
  await render(
    <Slider.Root {...localizedProps}>
      {suspense ? <React.Suspense fallback={null}>{nativeValue}</React.Suspense> : nativeValue}
    </Slider.Root>,
  );
  expect(screen.getByTestId("output", { includeHiddenElements: true })).toHaveTextContent(
    clientText,
    { exact: true, normalizer: (text) => text },
  );
}

describe("<Slider.Value /> › server-side rendering", () => {
  it("hydrates directly inside Root without a mismatch, then uses the runtime locale", () =>
    checkLocalizedValue(false));
  it("hydrates inside a Suspense boundary without a mismatch, then uses the runtime locale", () =>
    checkLocalizedValue(true));
});

describe("<Slider.Root /> › server-side rendering", () => {
  it("does not link Slider.Label before hydration", async () => {
    const root = jest.fn(renderChildren);
    const label = jest.fn(renderChildren);
    const thumb = jest.fn(renderChildren);

    expect(
      renderToStaticMarkup(
        <Slider.Root defaultValue={30} render={root}>
          <Slider.Label render={label}>Volume</Slider.Label>
          <Slider.Control render={renderChildren}>
            <Slider.Track render={renderChildren}>
              <Slider.Thumb render={thumb} />
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      ),
    ).toBe("Volume");
    expect(root).toHaveBeenCalledWith(
      expect.objectContaining({ nativeID: expect.stringMatching(/\S/), role: "group" }),
      expect.any(Object),
    );
    expect(label).toHaveBeenCalledWith(
      expect.objectContaining({ nativeID: expect.stringMatching(/\S/), children: "Volume" }),
      expect.any(Object),
    );
    expect(root.mock.calls[0][0]).not.toHaveProperty("accessibilityLabelledBy", expect.anything());
    expect(thumb).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibilityRole: "adjustable",
        accessibilityValue: expect.objectContaining({ now: 30 }),
      }),
      expect.any(Object),
    );
    expect(thumb.mock.calls[0][0]).not.toHaveProperty("accessibilityLabelledBy", expect.anything());

    await render(
      <Slider.Root defaultValue={30} testID="root">
        <Slider.Label testID="label">Volume</Slider.Label>
        <Slider.Control>
          <Slider.Track>
            <Slider.Thumb />
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>,
    );
    const nativeLabel = screen.getByTestId("label", { includeHiddenElements: true });
    expect(nativeLabel.props.nativeID).toEqual(expect.stringMatching(/\S/));
    for (const node of [screen.getByTestId("root"), screen.getByRole("adjustable")]) {
      expect(node).toHaveProp("accessibilityLabelledBy", [nativeLabel.props.nativeID]);
    }
  });
});

describe("<Slider.Thumb /> › ARIA attributes", () => {
  it("formats aria-valuetext with en-US until hydrated, then with the runtime locale", async () => {
    withDifferentRuntimeLocale();
    const thumb = jest.fn(({ accessibilityValue }: Pick<ViewProps, "accessibilityValue">) => (
      <>{accessibilityValue?.text}</>
    ));
    const renderThumbOnServer = (locale?: string) =>
      renderToStaticMarkup(
        <Slider.Root {...localizedProps} locale={locale} render={renderChildren}>
          <Slider.Control render={renderChildren}>
            <Slider.Thumb render={thumb} />
          </Slider.Control>
        </Slider.Root>,
      );

    expect(renderThumbOnServer()).toBe(serverText);
    expect(thumb).toHaveBeenCalledWith(
      expect.objectContaining({
        accessibilityRole: "adjustable",
        accessibilityValue: { min: 0, max: 2000, now: value, text: serverText },
      }),
      expect.any(Object),
    );

    expect(renderThumbOnServer("de-DE")).toBe(clientText);

    await render(
      <Slider.Root {...localizedProps}>
        <Slider.Control>
          <Slider.Thumb />
        </Slider.Control>
      </Slider.Root>,
    );
    expect(screen.getByRole("adjustable")).toHaveAccessibilityValue({
      min: 0,
      max: 2000,
      now: value,
      text: clientText,
    });
  });
});

describe("<Slider.Thumb /> › server-side rendering", () => {
  async function checkPositions(defaultValue: number | number[]) {
    const thumbs = Array.isArray(defaultValue) ? defaultValue : [defaultValue];
    const serverThumb = jest.fn(({ style }: Pick<ViewProps, "style">) => (
      <>{String(StyleSheet.flatten(style)?.start)}</>
    ));
    expect(
      renderToStaticMarkup(
        <Slider.Root defaultValue={defaultValue} style={{ width: 100 }} render={renderChildren}>
          <Slider.Value render={() => <></>} />
          <Slider.Control render={renderChildren}>
            <Slider.Track render={renderChildren}>
              <Slider.Indicator render={renderChildren} />
              {thumbs.map((now, index) => (
                <Slider.Thumb
                  key={now}
                  index={thumbs.length > 1 ? index : undefined}
                  render={serverThumb}
                />
              ))}
            </Slider.Track>
          </Slider.Control>
        </Slider.Root>,
      ),
    ).toBe(thumbs.map((now) => `${now}%`).join(""));
    expect(serverThumb.mock.calls.map(([props]) => StyleSheet.flatten(props.style)?.start)).toEqual(
      thumbs.map((now) => `${now}%`),
    );

    await render(
      <Slider.Root defaultValue={defaultValue} style={{ width: 100 }}>
        <Slider.Value />
        <Slider.Control>
          <Slider.Track>
            <Slider.Indicator />
            {thumbs.map((now, index) => (
              <Slider.Thumb
                key={now}
                index={thumbs.length > 1 ? index : undefined}
                testID="thumb"
              />
            ))}
          </Slider.Track>
        </Slider.Control>
      </Slider.Root>,
    );
    const nativeThumbs = screen.getAllByTestId("thumb");
    expect(nativeThumbs).toHaveLength(thumbs.length);
    nativeThumbs.forEach((node, index) => {
      expect(node).toHaveStyle({ start: `${thumbs[index]}%` });
      expect(node).toHaveAccessibilityValue({ now: thumbs[index] });
    });
  }

  it("single thumb", () => checkPositions(30));
  it("multiple thumbs", () => checkPositions([30, 40]));
});
