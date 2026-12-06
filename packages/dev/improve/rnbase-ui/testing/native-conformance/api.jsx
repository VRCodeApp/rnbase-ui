import * as React from "react";
import { appendFileSync } from "node:fs";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import { act, screen } from "@testing-library/react-native";
import { closest } from "@rnbase-ui/utils/shadowDom";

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
const tagByHost = new Map([
  [View, "RN:View"],
  [Pressable, "RN:View"],
  [Text, "RN:Paragraph"],
  [TextInput, "RN:TextInput"],
  [Image, "RN:Image"],
]);

function classTokens(className) {
  // Match token membership rather than substring or whole-attribute equality.
  return (className ?? "").split(/[\t\n\f\r ]+/).filter(Boolean);
}

function expectClassTokens(host, present, absent = []) {
  const tokens = classTokens(host.props.className);
  expect(tokens).toEqual(expect.arrayContaining(present));
  for (const token of absent) expect(tokens).not.toContain(token);
}

function expectFabricClassTokens(host, present, absent) {
  expect(host).not.toBeNull();
  expect(host.nodeType).toBe(1);
  expect(host.isConnected).toBe(true);
  // Keep failures focused on the token without printing the retained Fabric instance.
  for (const token of present) {
    const selfMatch = closest(host, `.${token}`) === host;
    expect({ token, selfMatch }).toEqual({ token, selfMatch: true });
  }
  for (const token of absent) {
    const absentMatch = closest(host, `.${token}`) === null;
    expect({ token, absentMatch }).toEqual({ token, absentMatch: true });
  }
}

function recordClassRoot(type) {
  const path = process.env.RNBASE_CLASS_CENSUS;
  if (path) {
    const test = expect.getState().currentTestName;
    appendFileSync(path, JSON.stringify({ test, type }) + "\n");
  }
}

export function describeNativeConformance(element, options) {
  const { render, refKind, renderTag, button, wrappingAllowed, assertDefaultRef, findRenderHost } =
    options;
  const fabric = Boolean(process.env.RNBASE_API_FABRIC);

  async function mountClassFixture(initialProps) {
    let setProps;
    function Fixture() {
      const [props, update] = React.useState(initialProps);
      setProps = update;
      return React.cloneElement(element, props);
    }
    const { unmount } = await render(<Fixture />);
    return { update: (props) => act(() => setProps(props)), unmount };
  }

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

      function checkMountedRefs(refs) {
        const host = findRenderHost("wrapped", wrappingAllowed);
        expect(host?.isConnected).toBe(true);
        expect(host.tagName).toBe(tagByHost.get(Host));
        for (const [recipient, ref] of Object.entries(refs)) {
          expect({ recipient, matchesHost: ref.mock.lastCall?.[0] === host }).toEqual({
            recipient,
            matchesHost: true,
          });
        }
      }

      async function expectClassNameMerge(initialComponentToken, fromState = false) {
        const initialRenderToken = "render-prop-classname";
        const nextComponentToken = "next-component-classname";
        const nextRenderToken = "next-render-prop-classname";
        const probeStyle = { width: 18, height: 8 };
        const tokenStyles = {
          [initialComponentToken]: { width: 64 },
          [nextComponentToken]: { width: 32 },
          [initialRenderToken]: { height: 16 },
          [nextRenderToken]: { height: 12 },
        };

        function StyledWrapper({ className, style, ...props }) {
          return (
            <Wrapper
              {...props}
              className={className}
              style={[style, ...classTokens(className).map((token) => tokenStyles[token])]}
            />
          );
        }

        for (const Target of fabric ? [Host] : [Host, StyledWrapper]) {
          let componentToken = initialComponentToken;
          const resolve = jest.fn(() => componentToken);
          const componentRef = React.createRef();
          const renderRef = React.createRef();
          function propsFor(renderToken, includeRefs = true) {
            return {
              ...override,
              className: fromState ? resolve : componentToken,
              ref: includeRefs ? componentRef : undefined,
              render: <Target ref={includeRefs ? renderRef : undefined} className={renderToken} />,
              "data-testid": "test-component",
              style: probeStyle,
            };
          }
          const { update, unmount } = await mountClassFixture(
            propsFor(initialRenderToken, !fabric),
          );
          const root = () =>
            Target === Host
              ? screen.getByTestId("test-component", { includeHiddenElements: true })
              : checkRenderedRoot();
          // The upstream queries the committed root by test ID without supplying either ref.
          const mountedRef = fabric
            ? findRenderHost("test-component", false)
            : componentRef.current;
          if (fabric) {
            expectFabricClassTokens(mountedRef, [initialComponentToken, initialRenderToken], []);
            await update(propsFor(initialRenderToken));
          }
          function checkTokens(present, absent = []) {
            if (fabric) {
              expect(componentRef.current).toBe(mountedRef);
              expect(renderRef.current).toBe(mountedRef);
              expectFabricClassTokens(mountedRef, present, absent);
              return;
            }
            expectClassTokens(root(), present, absent);
            expect(componentRef.current).not.toBeNull();
            expect(renderRef.current).toBe(componentRef.current);
          }
          checkTokens([initialComponentToken, initialRenderToken]);
          if (fabric) recordClassRoot(mountedRef.tagName);
          if (!fabric)
            expect(root()).toHaveStyle(Target === Host ? probeStyle : { width: 64, height: 16 });
          if (fromState) expect(resolve).toHaveBeenLastCalledWith(expect.any(Object));

          resolve.mockClear();
          componentToken = nextComponentToken;
          await update(propsFor(nextRenderToken));
          checkTokens(
            [nextComponentToken, nextRenderToken],
            [initialComponentToken, initialRenderToken],
          );
          if (!fabric)
            expect(root()).toHaveStyle(Target === Host ? probeStyle : { width: 32, height: 12 });
          if (fromState) expect(resolve).toHaveBeenLastCalledWith(expect.any(Object));

          componentToken = undefined;
          await update(propsFor(nextRenderToken));
          checkTokens([nextRenderToken], [nextComponentToken]);
          if (!fabric)
            expect(root()).toHaveStyle(Target === Host ? probeStyle : { width: 18, height: 12 });

          componentToken = nextComponentToken;
          await update(propsFor(undefined));
          checkTokens([nextComponentToken], [nextRenderToken]);
          if (!fabric)
            expect(root()).toHaveStyle(Target === Host ? probeStyle : { width: 32, height: 8 });

          componentToken = undefined;
          await update(propsFor(undefined));
          checkTokens([], [nextComponentToken, nextRenderToken]);
          if (fabric) expect(closest(mountedRef, "[class]") === mountedRef).toBe(false);
          else expect(root().props.className).toBeUndefined();
          await unmount();
        }
      }

      it("should merge the rendering element className with the custom component className", async () => {
        await expectClassNameMerge("component-classname");
      });

      it("should merge the rendering element resolved className with the custom component className", async () => {
        await expectClassNameMerge("conditional-component-classname", true);
      });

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
        const ref = jest.fn();
        let forwarded;
        const recordHost = (host) => {
          forwarded = host;
        };
        const { unmount } = await render(
          React.cloneElement(element, {
            ...override,
            ref,
            render: ({ key, ...props }) => (
              <Wrapper key={key} {...props} recordHost={fabric ? undefined : recordHost} />
            ),
          }),
        );
        if (fabric) {
          checkMountedRefs({ component: ref });
          await unmount();
          expect(ref).toHaveBeenLastCalledWith(null);
        } else {
          checkRenderedRoot();
          const host = ref.mock.lastCall?.[0];
          expectNativeRef(host, tag === "input");
          expect(host).toBe(forwarded);
        }
      });

      it("should merge the rendering element ref with the custom component ref", async () => {
        const componentRef = jest.fn();
        const renderRef = jest.fn();
        const { unmount } = await render(
          React.cloneElement(element, {
            ...override,
            ref: componentRef,
            render: <Wrapper ref={renderRef} />,
          }),
        );
        if (fabric) {
          checkMountedRefs({ component: componentRef, render: renderRef });
          await unmount();
          expect(componentRef).toHaveBeenLastCalledWith(null);
          expect(renderRef).toHaveBeenLastCalledWith(null);
        } else {
          checkRenderedRoot();
          const host = componentRef.mock.lastCall?.[0];
          expectNativeRef(host, tag === "input");
          expect(renderRef.mock.lastCall?.[0]).toBe(host);
        }
      });
    });
    if (primary) {
      describe("prop: className", () => {
        it("should apply the className to the root element when passed as a string", async () => {
          const ref = React.createRef();
          const props = { className: "test-class", "data-testid": "root", ref };
          const { update, unmount } = await mountClassFixture(
            fabric ? { ...props, ref: undefined } : props,
          );
          const root = () => screen.getByTestId("root", { includeHiddenElements: true });
          const mountedRef = fabric ? findRenderHost("root", false) : ref.current;
          if (fabric) {
            expectFabricClassTokens(mountedRef, ["test-class"], []);
            await update(props);
          }
          function checkTokens(present, absent = []) {
            if (fabric) {
              expect(ref.current).toBe(mountedRef);
              expectFabricClassTokens(mountedRef, present, absent);
              return;
            }
            expectClassTokens(root(), present, absent);
          }
          checkTokens(["test-class"]);
          recordClassRoot(fabric ? mountedRef.tagName : root().type);

          // An exact attribute selector also detects normalization that preserves all tokens.
          const replacement = "not-test-class\tsecond-class";
          await update({ ...props, className: replacement });
          checkTokens(["not-test-class", "second-class"], ["test-class"]);
          if (fabric)
            expect(closest(mountedRef, `[class="${replacement}"]`) === mountedRef).toBe(true);
          else expect(root().props.className).toBe(replacement);

          // A nonbreaking space is part of a class name, even between two ASCII words.
          const joined = "Left\u00a0Right";
          await update({ ...props, className: joined + "\tend" });
          checkTokens([joined, "end"], ["Left", "Right", "not-test-class", "second-class"]);
          if (fabric) {
            const compound = ':is([class~="left\\a0 right" i]):not(.Left)';
            expect(closest(mountedRef, compound) === mountedRef).toBe(true);
            expect(closest(mountedRef, ".Left\\a0 Right") === mountedRef).toBe(true);
          }

          await update({ ...props, className: undefined });
          checkTokens([], [joined, "end"]);
          if (fabric) expect(closest(mountedRef, "[class]") === mountedRef).toBe(false);
          await unmount();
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
  expect(current).toBeDefined();
  expect(current).not.toBeNull();
  expect(current.measure).toEqual(expect.any(Function));
  if (input) {
    expect(current.isFocused).toEqual(expect.any(Function));
    expect(current.clear).toEqual(expect.any(Function));
  }
}
