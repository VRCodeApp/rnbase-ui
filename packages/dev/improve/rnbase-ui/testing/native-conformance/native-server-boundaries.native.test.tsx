import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen } from "@testing-library/react-native";
import { Accordion } from "@rnbase-ui/react/accordion";
import { OTPField } from "@rnbase-ui/react/otp-field";
import { Progress } from "@rnbase-ui/react/progress";

const { useFormatLocale } = jest.requireActual<{
  useFormatLocale: (locale: string | undefined) => Intl.LocalesArgument | undefined;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/utils/useFormatLocale.js");
const { useIsHydrating } = jest.requireActual<{ useIsHydrating: () => boolean }>(
  "../../../../../../npm/@rnbase-ui/react/dist/native/utils/useIsHydrating.js",
);

function renderChildren({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

const localeValue = 1234.5;
const localeFormat = { minimumFractionDigits: 1, maximumFractionDigits: 1 };

function LocaleState({ locale }: { locale: string | undefined }) {
  return String(useFormatLocale(locale));
}

describe("useFormatLocale", () => {
  it.each([
    { name: "en-US until hydrated without a locale", locale: undefined, serverLocale: "en-US" },
    { name: "the passed locale while hydrating", locale: "fr-FR", serverLocale: "fr-FR" },
  ])("returns $name", async ({ locale, serverLocale }) => {
    expect(renderToStaticMarkup(<LocaleState locale={locale} />)).toBe(serverLocale);
    const serverValue = new Intl.NumberFormat(serverLocale, localeFormat).format(localeValue);
    expect(
      renderToStaticMarkup(
        <Progress.Root
          locale={locale}
          value={localeValue}
          max={1500}
          format={localeFormat}
          render={renderChildren}
        >
          <Progress.Value render={renderChildren} />
        </Progress.Root>,
      ),
    ).toBe(serverValue);

    // Fabric can mount this tree on its own surface without hydrating the server output.
    await render(
      <Progress.Root locale={locale} value={localeValue} max={1500} format={localeFormat}>
        <Progress.Value testID="progress-value" />
      </Progress.Root>,
    );
    const clientValue = new Intl.NumberFormat(locale, localeFormat).format(localeValue);
    expect(screen.getByTestId("progress-value", { includeHiddenElements: true })).toHaveTextContent(
      clientValue,
      { normalizer: (text) => text },
    );
    expect(screen.getByRole("progressbar")).toHaveProp(
      "accessibilityValue",
      expect.objectContaining({ text: clientValue }),
    );
  });
});

describe("useIsHydrating", () => {
  it("returns true before hydration for server-rendered markup", () => {
    function HydrationState() {
      return String(useIsHydrating());
    }
    expect(renderToStaticMarkup(<HydrationState />)).toBe("true");
  });
});

describe("<Accordion.Root />", () => {
  describe("ARIA attributes", () => {
    it("preserves generated part associations during hydration", () => {
      // Observe the upstream server-side associations through the native render props.
      let triggerId: unknown;
      let controls: unknown;
      let panelId: unknown;
      let labelledBy: unknown;
      const output = renderToStaticMarkup(
        <Accordion.Root defaultValue={[0]} render={renderChildren}>
          <Accordion.Item value={0} render={renderChildren}>
            <Accordion.Header render={renderChildren}>
              <Accordion.Trigger
                render={(props) => {
                  triggerId = props.nativeID;
                  controls = Reflect.get(props, "aria-controls");
                  return renderChildren(props);
                }}
              >
                Trigger 1
              </Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel
              render={(props) => {
                panelId = props.nativeID;
                labelledBy = props.accessibilityLabelledBy;
                return renderChildren(props);
              }}
            >
              Panel contents 1
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      expect(output).toContain("Trigger 1");
      expect(output).toContain("Panel contents 1");
      expect(triggerId).toEqual(expect.stringMatching(/^base-ui-/));
      expect(panelId).toEqual(expect.stringMatching(/^base-ui-/));
      expect(panelId).not.toBe(triggerId);
      expect(controls).toBe(panelId);
      expect(labelledBy).toEqual([triggerId]);
    });
  });
});

describe("<OTPField.Root />", () => {
  describe("Form", () => {
    describe("server-side rendering", () => {
      it("renders visible inputs with unique IDs", () => {
        // Serialize each native render prop as text without mounting a TextInput host.
        const output = renderToStaticMarkup(
          <OTPField.Root length={6} id="verification-code" render={renderChildren}>
            {Array.from({ length: 6 }, (_, slot) => (
              <OTPField.Input
                key={slot}
                render={({ nativeID }) => (
                  <>
                    {nativeID}
                    {"\n"}
                  </>
                )}
              />
            ))}
          </OTPField.Root>,
        );

        expect(output.split("\n").slice(0, -1)).toEqual([
          "verification-code",
          "verification-code-2",
          "verification-code-3",
          "verification-code-4",
          "verification-code-5",
          "verification-code-6",
        ]);
      });
    });
  });
});

describe("native Progress label registration", () => {
  it("associates the generated label ID after a native mount", async () => {
    let serverRootLabel: unknown;
    let serverLabelId: unknown;
    expect(
      renderToStaticMarkup(
        <Progress.Root
          value={25}
          render={(props) => {
            serverRootLabel = props.accessibilityLabelledBy;
            return renderChildren(props);
          }}
        >
          <Progress.Label
            render={(props) => {
              serverLabelId = props.nativeID;
              return renderChildren(props);
            }}
          >
            Upload
          </Progress.Label>
        </Progress.Root>,
      ),
    ).toBe("Upload");
    expect(serverLabelId).toEqual(expect.stringMatching(/^base-ui-/));
    expect(serverRootLabel).toBeUndefined();

    await render(
      <Progress.Root value={25}>
        <Progress.Label testID="progress-label">Upload</Progress.Label>
      </Progress.Root>,
    );
    const nativeId = screen.getByTestId("progress-label").props.nativeID;
    expect(nativeId).toEqual(expect.stringMatching(/^base-ui-/));
    expect(screen.getByRole("progressbar")).toHaveProp("accessibilityLabelledBy", [nativeId]);
  });
});
