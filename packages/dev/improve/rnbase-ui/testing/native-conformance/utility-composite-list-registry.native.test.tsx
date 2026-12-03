import * as React from "react";
import { renderToString } from "react-dom/server";
import type { View as NativeView } from "react-native";
import { render } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";
import { CompositeList, useCompositeListItem } from "@rnbase-ui/react/internals/composite";

// Use RN's registered RCTView so the ref and testing-library query identify the same host.
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
const { default: View } = jest.requireActual<{ default: typeof NativeView }>(
  "react-native/Libraries/Components/View/ViewNativeComponent",
);

type Host = React.ComponentRef<typeof View>;

function expectHostOrder(actual: readonly unknown[], ...expected: TestInstance[]) {
  expect(actual.map((host) => expected.find((node) => node === host)?.props.testID)).toEqual(
    expected.map((node) => node.props.testID),
  );
}

function compareHostOrder(node: TestInstance, other: TestInstance) {
  if (node === other) return 0;
  let root = node;
  while (root.parent) root = root.parent;
  const hosts = root.queryAll((host) => host === node || host === other);
  if (hosts.length !== 2) return 1;
  return hosts[0] === node ? 4 : 2;
}

function Item({
  label,
  server = false,
  compareOrder = false,
  onRef,
}: {
  label: string;
  server?: boolean;
  compareOrder?: boolean;
  onRef?: (id: string, node: Host | null) => void;
}) {
  const { ref, index } = useCompositeListItem();
  const observedRef = React.useCallback(
    (node: Host | null) => {
      if (node && compareOrder) {
        // The test renderer has a committed host tree but no Fabric order method.
        // Expose its tree order through the method that the package reads on Fabric.
        const instance = node as unknown as TestInstance;
        Object.defineProperty(instance, "compareDocumentPosition", {
          configurable: true,
          value: (other: TestInstance) => compareHostOrder(instance, other),
        });
      }
      ref(node);
      onRef?.(label, node);
    },
    [compareOrder, label, onRef, ref],
  );
  if (server) {
    return (
      <div
        ref={ref as unknown as React.Ref<HTMLDivElement>}
        data-testid={label}
        data-index={index}
      />
    );
  }
  return <View ref={compareOrder ? observedRef : ref} testID={label} data-index={index} />;
}

describe("<CompositeList />", () => {
  describe("server-side rendering", () => {
    it("hydrates a server-rendered list without a mismatch under Strict Mode", async () => {
      const elementsRef = { current: [] as Array<Host | null> };
      const app = (server: boolean) => (
        <React.StrictMode>
          <CompositeList elementsRef={elementsRef}>
            <Item label="a" server={server} />
            <Item label="b" server={server} />
          </CompositeList>
        </React.StrictMode>
      );

      const markup = renderToString(app(true));
      expect(markup.match(/data-testid="[ab]" data-index="-?\d+"/g)).toEqual([
        'data-testid="a" data-index="-1"',
        'data-testid="b" data-index="-1"',
      ]);
      expect(elementsRef.current).toHaveLength(0);

      const tree = await render(app(false));
      const a = tree.getByTestId("a");
      const b = tree.getByTestId("b");
      expect(a).toHaveProp("data-index", 0);
      expect(b).toHaveProp("data-index", 1);
      expectHostOrder(elementsRef.current, a, b);
    });
  });

  describe("prop: elementsRef", () => {
    it("excludes items detached outside React from the registry", async () => {
      const elementsRef = { current: [] as Array<Host | null> };
      const onMapChange = jest.fn();
      function App({ replace }: { replace: boolean }) {
        return (
          <CompositeList elementsRef={elementsRef} onMapChange={onMapChange}>
            <View>
              <Item label="a" />
              {!replace && <Item label="b" />}
              <Item label="c" />
            </View>
            {replace && <Item label="d" />}
          </CompositeList>
        );
      }

      const tree = await render(<App replace={false} />);
      const a = tree.getByTestId("a");
      const b = tree.getByTestId("b");
      const c = tree.getByTestId("c");
      expectHostOrder(elementsRef.current, a, b, c);
      expectHostOrder([...onMapChange.mock.lastCall![0].keys()], a, b, c);
      onMapChange.mockClear();

      await tree.rerender(<App replace />);
      const d = tree.getByTestId("d");
      expect(tree.queryByTestId("b")).toBeNull();
      expect(tree.getByTestId("a")).toBe(a);
      expect(tree.getByTestId("c")).toBe(c);
      expectHostOrder(elementsRef.current, a, c, d);
      expectHostOrder([...onMapChange.mock.lastCall![0].keys()], a, c, d);
    });

    it("skips detached items while verifying order after a move", async () => {
      const elementsRef = { current: [] as Array<Host | null> };
      function App({ items }: { items: string[] }) {
        return (
          <CompositeList elementsRef={elementsRef}>
            <View>
              {items.map((label) => (
                <Item key={label} label={label} compareOrder />
              ))}
            </View>
          </CompositeList>
        );
      }

      const tree = await render(<App items={["a", "b", "c"]} />);
      const a = tree.getByTestId("a");
      const b = tree.getByTestId("b");
      const c = tree.getByTestId("c");
      expectHostOrder(elementsRef.current, a, b, c);

      await tree.rerender(<App items={["c", "a"]} />);
      expect(tree.queryByTestId("b")).toBeNull();
      expect(tree.getByTestId("c")).toBe(c);
      expect(tree.getByTestId("a")).toBe(a);
      expect(c).toHaveProp("data-index", 0);
      expect(a).toHaveProp("data-index", 1);
      expectHostOrder(elementsRef.current, c, a);
    });

    it("updates indexes when grouped items reorder alongside unrelated mutations", async () => {
      const elementsRef = { current: [] as Array<Host | null> };
      const onRef = jest.fn();
      function App({ reordered }: { reordered: boolean }) {
        const groups = reordered ? ["b", "a"] : ["a", "b"];
        return (
          <CompositeList elementsRef={elementsRef}>
            <View>
              {groups.map((label) => (
                <View key={label}>
                  <Item label={label} compareOrder onRef={onRef} />
                </View>
              ))}
              {reordered && <View testID="badge" />}
            </View>
          </CompositeList>
        );
      }

      const tree = await render(<App reordered={false} />);
      const a = tree.getByTestId("a");
      const b = tree.getByTestId("b");
      expect(a).toHaveProp("data-index", 0);
      expect(b).toHaveProp("data-index", 1);
      expect(onRef.mock.calls.map(([id]) => id)).toEqual(["a", "b"]);
      expectHostOrder(
        onRef.mock.calls.map(([, node]) => node),
        a,
        b,
      );
      onRef.mockClear();

      await tree.rerender(<App reordered />);
      expect(tree.getByTestId("badge")).toBeOnTheScreen();
      expect(b).toHaveProp("data-index", 0);
      expect(a).toHaveProp("data-index", 1);
      expectHostOrder(elementsRef.current, b, a);
      expect(onRef).not.toHaveBeenCalled();
    });

    it("ignores mutations for unrelated leaf nodes", async () => {
      const elementsRef = { current: [] as Array<Host | null> };
      const onMapChange = jest.fn();
      function App({ badge, tail }: { badge: boolean; tail: boolean }) {
        return (
          <CompositeList elementsRef={elementsRef} onMapChange={onMapChange}>
            <View>
              <Item label="a" />
              {badge && <View testID="badge" />}
              {tail && <Item label="b" />}
            </View>
          </CompositeList>
        );
      }

      const tree = await render(<App badge tail />);
      const a = tree.getByTestId("a");
      const b = tree.getByTestId("b");
      expect(b).toHaveProp("data-index", 1);
      expectHostOrder([...onMapChange.mock.lastCall![0].keys()], a, b);
      expect(tree.getByTestId("badge")).toBeOnTheScreen();
      onMapChange.mockClear();

      await tree.rerender(<App badge={false} tail />);
      expect(tree.queryByTestId("badge")).toBeNull();
      expectHostOrder(elementsRef.current, a, b);
      expect(onMapChange).not.toHaveBeenCalled();

      await tree.rerender(<App badge={false} tail={false} />);
      expect(tree.queryByTestId("b")).toBeNull();
      expectHostOrder(elementsRef.current, a);
      expect(onMapChange).toHaveBeenCalledTimes(1);
      expectHostOrder([...onMapChange.mock.lastCall![0].keys()], a);
    });
  });
});
