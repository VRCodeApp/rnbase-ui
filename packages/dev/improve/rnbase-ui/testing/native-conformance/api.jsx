import * as React from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import { screen } from "@testing-library/react-native";

const hostByTag = {
  a: Pressable,
  button: Pressable,
  div: View,
  h2: Text,
  img: Image,
  input: TextInput,
  label: Text,
  p: Text,
  span: Text,
};

const extraProps = { accessibilityLanguage: "fr", accessibilityHint: "Save changes" };
const customStyle = { opacity: 0.375 };

export function describeNativeConformance(element, options) {
  const {
    render,
    refKind,
    renderTag,
    button,
    wrappingAllowed,
    assertDefaultRef,
    observeClassName,
  } = options;

  function withRenderTag(tag, primary) {
    const Host = hostByTag[tag];
    if (!Host) {
      throw new Error(`No native host adapter for upstream <${tag}>`);
    }
    const override = button ? { nativeButton: tag === "button" } : {};

    function Wrapper({ ref, children, recordHost, ...props }) {
      const hostRef = React.useMemo(() => {
        if (!recordHost) return ref;
        return (host) => {
          recordHost(host);
          if (typeof ref === "function") return ref(host);
          if (ref) ref.current = host;
          return undefined;
        };
      }, [ref, recordHost]);
      const nativeChildren =
        Host === Text || Host === TextInput
          ? children
          : React.Children.map(children, (child) =>
              typeof child === "string" || typeof child === "number" ? <Text>{child}</Text> : child,
            );
      const host = (
        <Host {...props} ref={hostRef} testID="wrapped">
          {nativeChildren}
        </Host>
      );
      return wrappingAllowed ? <View testID="base-ui-wrapper">{host}</View> : host;
    }

    function ClassNameProbe({ className, recordClassName, ...props }) {
      recordClassName(className);
      return <Wrapper {...props} />;
    }

    describe("prop forwarding", () => {
      it("forwards custom props to the default element", async () => {
        await render(React.cloneElement(element, { testID: "root", ...extraProps }));
        const root = screen.getByTestId("root", { includeHiddenElements: true });
        expect(root).toHaveProp("accessibilityLanguage", extraProps.accessibilityLanguage);
        expect(root).toHaveProp("accessibilityHint", extraProps.accessibilityHint);
      });

      for (const { variant, custom } of [
        { variant: "with a function", custom: (props) => <Host {...props} testID="custom-root" /> },
        { variant: "using JSX", custom: <Host testID="custom-root" /> },
      ]) {
        it(`forwards custom props to the customized element defined ${variant}`, async () => {
          await render(React.cloneElement(element, { ...override, ...extraProps, render: custom }));
          const root = screen.getByTestId("custom-root", { includeHiddenElements: true });
          expect(root).toHaveProp("accessibilityLanguage", extraProps.accessibilityLanguage);
          expect(root).toHaveProp("accessibilityHint", extraProps.accessibilityHint);
        });
      }

      it("forwards the custom `style` attribute defined on the component", async () => {
        await render(React.cloneElement(element, { testID: "custom-root", style: customStyle }));
        expect(screen.getByTestId("custom-root", { includeHiddenElements: true })).toHaveStyle(
          customStyle,
        );
      });

      it("forwards the custom `style` attribute defined on the render element", async () => {
        await render(
          React.cloneElement(element, {
            ...override,
            render: <Host testID="custom-root" style={customStyle} />,
          }),
        );
        expect(screen.getByTestId("custom-root", { includeHiddenElements: true })).toHaveStyle(
          customStyle,
        );
      });
    });

    if (primary) {
      describe("ref", () => {
        it("attaches the ref", async () => {
          const ref = React.createRef();
          const { unmount } = await render(React.cloneElement(element, { ref }));
          if (assertDefaultRef) {
            assertDefaultRef(ref.current);
          } else {
            expectNativeRef(ref.current, refKind === "HTMLInputElement");
          }
          await unmount();
          expect(ref.current).toBeNull();
        });
      });
    }

    describe("prop: render", () => {
      function checkRenderedRoot() {
        expect(
          screen.queryAllByTestId("base-ui-wrapper", { includeHiddenElements: true }),
        ).toHaveLength(wrappingAllowed ? 1 : 0);
        return screen.getByTestId("wrapped", { includeHiddenElements: true });
      }

      if (observeClassName) {
        async function expectClassNameMerge(className, componentToken) {
          const recordClassName = jest.fn();
          await render(
            React.cloneElement(element, {
              ...override,
              className,
              render: (
                <ClassNameProbe
                  className="render-prop-classname"
                  recordClassName={recordClassName}
                />
              ),
            }),
          );
          checkRenderedRoot();
          const received = recordClassName.mock.lastCall?.[0];
          expect(received).toEqual(expect.any(String));
          expect(received.split(/\s+/)).toEqual(
            expect.arrayContaining([componentToken, "render-prop-classname"]),
          );
        }

        it("should merge the rendering element className with the custom component className", async () => {
          await expectClassNameMerge("component-classname", "component-classname");
        });

        it("should merge the rendering element resolved className with the custom component className", async () => {
          const resolve = jest.fn(() => "conditional-component-classname");
          await expectClassNameMerge(resolve, "conditional-component-classname");
          expect(resolve).toHaveBeenCalledWith(expect.any(Object));
        });
      }

      for (const { variant, custom } of [
        {
          variant: "a function",
          custom: ({ key, ...props }) => (
            <Wrapper key={key} {...props} accessibilityHint="from render" />
          ),
        },
        { variant: "an element", custom: <Wrapper accessibilityHint="from render" /> },
      ]) {
        it(`renders a customized root element with ${variant}`, async () => {
          await render(React.cloneElement(element, { ...override, render: custom }));
          expect(checkRenderedRoot()).toHaveProp("accessibilityHint", "from render");
        });
      }

      it("should pass the ref to the custom component", async () => {
        const ref = React.createRef();
        let forwarded;
        const recordHost = (host) => {
          forwarded = host;
        };
        await render(
          React.cloneElement(element, {
            ...override,
            ref,
            render: ({ key, ...props }) => <Wrapper key={key} {...props} recordHost={recordHost} />,
          }),
        );
        checkRenderedRoot();
        expectNativeRef(ref.current, tag === "input");
        expect(ref.current).toBe(forwarded);
      });

      it("should merge the rendering element ref with the custom component ref", async () => {
        const componentRef = React.createRef();
        const renderRef = React.createRef();
        await render(
          React.cloneElement(element, {
            ...override,
            ref: componentRef,
            render: <Wrapper ref={renderRef} />,
          }),
        );
        checkRenderedRoot();
        expectNativeRef(componentRef.current, tag === "input");
        expect(renderRef.current).toBe(componentRef.current);
      });
    });
    if (primary && observeClassName) {
      describe("prop: className", () => {
        it("should apply the className to the root element when passed as a string", async () => {
          await render(React.cloneElement(element, { className: "test-class", testID: "root" }));
          const root = screen.getByTestId("root", { includeHiddenElements: true });
          expect(root).toHaveProp("className", "test-class");
        });
      });
    }
  }

  withRenderTag(renderTag, true);
  if (button && renderTag === "button") {
    describe("with a non-native button", () => withRenderTag("div", false));
  }
}

function expectNativeRef(current, input) {
  expect(current).not.toBeNull();
  expect(current.measure).toEqual(expect.any(Function));
  if (input) {
    expect(current.isFocused).toEqual(expect.any(Function));
    expect(current.clear).toEqual(expect.any(Function));
  }
}
