import { useRenderElement } from "@rnbase-ui/react/internals/useRenderElement";
import { EMPTY_OBJECT } from "@rnbase-ui/utils/empty";
import { render } from "@testing-library/react-native";
import { createElement, forwardRef, type ComponentRef, type ReactElement } from "react";
import { View, type ViewProps } from "react-native";

type State = { active?: boolean };
type ClassName = string | ((state: State) => string | undefined);
type ViewRef = ComponentRef<typeof View>;

const baseProps = { className: "test-component", style: { padding: 10 } };
const renderProps = { className: "render-class", testID: "render-view" };

const TestComponent = forwardRef<
  ViewRef,
  { active?: boolean; className?: ClassName; render?: ReactElement }
>(function TestComponent({ active, ...componentProps }, ref) {
  return useRenderElement("div", componentProps, {
    state: { active },
    ref,
    props: [baseProps],
  });
});

const MinimalComponent = forwardRef<ViewRef, { className?: string }>(
  function MinimalComponent(componentProps, ref) {
    return useRenderElement("div", componentProps, { state: EMPTY_OBJECT, ref });
  },
);

describe("useRenderElement", () => {
  it("accepts className as function", async () => {
    const className = jest.fn(({ active }: State) => (active ? "active-class" : "inactive-class"));
    const view = await render(<TestComponent active className={className} />);

    expect(view.root?.type).toBe("View");
    expect(view.root).toHaveProp("className", "active-class test-component");
    expect(view.root).toHaveStyle({ padding: 10 });

    await view.rerender(<TestComponent active={false} className={className} />);
    expect(view.root).toHaveProp("className", "inactive-class test-component");
    expect(className.mock.calls).toStrictEqual([[{ active: true }], [{ active: false }]]);
  });

  it("accepts className as function that returns undefined", async () => {
    const className = jest.fn(({ active }: State) => (active ? "active-class" : undefined));
    const view = await render(<TestComponent className={className} />);

    expect(view.root).toHaveProp("className", "test-component");
    expect(className.mock.calls).toStrictEqual([[{ active: undefined }]]);
    expect(className.mock.results[0]?.value).toBeUndefined();

    await view.rerender(<TestComponent active className={className} />);
    expect(view.root).toHaveProp("className", "active-class test-component");
    await view.rerender(<TestComponent className={className} />);
    expect(view.root).toHaveProp("className", "test-component");
  });

  describe("prop: render", () => {
    it("merges className from render element and component props", async () => {
      const renderElement = createElement<ViewProps & { className?: string }>(View, renderProps);
      const view = await render(
        <TestComponent active className="component-class" render={renderElement} />,
      );

      expect(view.root?.type).toBe("View");
      expect(view.root).toHaveProp("testID", "render-view");
      expect(view.root?.props.className?.split(" ")).toEqual(
        expect.arrayContaining(["component-class", "render-class", "test-component"]),
      );
      expect(view.root).toHaveStyle({ padding: 10 });
      expect(renderElement.props.className).toBe("render-class");

      await view.rerender(<TestComponent active render={renderElement} />);
      expect(view.root).toHaveProp("className", "render-class test-component");
    });

    it("merges className function with render element", async () => {
      const className = jest.fn(({ active }: State) => (active ? "active-class" : ""));
      const renderElement = createElement<ViewProps & { className?: string }>(View, renderProps);
      const view = await render(
        <TestComponent active className={className} render={renderElement} />,
      );

      expect(view.root?.props.className?.split(" ")).toEqual(
        expect.arrayContaining(["active-class", "render-class", "test-component"]),
      );
      expect(view.root).toHaveProp("testID", "render-view");

      await view.rerender(
        <TestComponent active={false} className={className} render={renderElement} />,
      );
      expect(view.root).toHaveProp("className", "render-class test-component");
      expect(className.mock.calls).toStrictEqual([[{ active: true }], [{ active: false }]]);
      expect(className.mock.results[1]?.value).toBe("");
      expect(renderElement.props.className).toBe("render-class");
    });
  });

  describe("EMPTY_OBJECT mutation safety", () => {
    it("does not throw when className is provided with minimal props", async () => {
      expect(Object.isFrozen(EMPTY_OBJECT)).toBe(true);
      expect(Reflect.ownKeys(EMPTY_OBJECT)).toEqual([]);

      const view = await render(<MinimalComponent className="test-class" />);
      expect(view.root?.type).toBe("View");
      expect(view.root).toHaveProp("className", "test-class");

      await view.rerender(<MinimalComponent />);
      expect(view.root?.type).toBe("View");
      expect(view.root?.props.className).toBeUndefined();
      expect(Reflect.ownKeys(EMPTY_OBJECT)).toEqual([]);
    });
  });
});
