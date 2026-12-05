import * as React from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  FloatingPortal,
  FloatingPortalLite,
  type HostHandle,
  type PortalContainer,
} from "#private-floating-portal";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { Pressable, View } from "react-native";

type Node = ReturnType<typeof screen.getByTestId>;

function closestDestination(node: Node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (typeof parent.props.testID === "string" && parent.props.testID.startsWith("host")) {
      return parent;
    }
  }
  throw new Error("The portaled node is not inside a destination host");
}

function expectDestination(portal: Node, name: string) {
  expect(portal.props.role ?? portal.props.accessibilityRole).toBe("presentation");
  expect(closestDestination(portal)).toBe(screen.getByTestId(name));
}

function App({ container }: { container?: PortalContainer }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Pressable testID="reference" onPress={() => setOpen(!open)} />
      <FloatingPortal container={container} testID="portal">
        {open && <View testID="floating" />}
      </FloatingPortal>
    </>
  );
}

const show = () => fireEvent.press(screen.getByTestId("reference"));

describe("FloatingPortal", () => {
  it("allows custom containers", async () => {
    function Test() {
      const [handle, setHandle] = React.useState<HostHandle | null>(null);
      return (
        <PortalHost testID="host-default">
          <PortalHost ref={setHandle} testID="host-custom" />
          {handle && <App container={handle} />}
        </PortalHost>
      );
    }
    await render(<Test />);
    await show();
    expectDestination(screen.getByTestId("floating").parent!, "host-custom");
  });

  it("allows refs as containers", async () => {
    const ref = React.createRef<HostHandle>();
    await render(
      <PortalHost testID="host-default">
        <PortalHost ref={ref} testID="host-custom" />
        <App container={ref} />
      </PortalHost>,
    );
    await show();
    expectDestination(screen.getByTestId("floating").parent!, "host-custom");
  });

  it("allows containers to be initially null", async () => {
    function Test() {
      const [handle, setHandle] = React.useState<HostHandle | null>(null);
      const [renderContainer, setRenderContainer] = React.useState(false);
      return (
        <PortalHost testID="host-default">
          <Pressable testID="mount-container" onPress={() => setRenderContainer(true)} />
          {renderContainer && <PortalHost ref={setHandle} testID="host-custom" />}
          <App container={handle} />
        </PortalHost>
      );
    }
    await render(<Test />);
    await show();
    expect(screen.queryByTestId("floating")).toBeNull();
    await fireEvent.press(screen.getByTestId("mount-container"));
    expectDestination(screen.getByTestId("floating").parent!, "host-custom");
  });

  it("reattaches the portal when the container changes", async () => {
    function Test() {
      const custom = React.useRef<HostHandle>(null);
      const [container, setContainer] = React.useState<HostHandle>();
      return (
        <PortalHost testID="host-default">
          <PortalHost ref={custom} testID="host-custom" />
          <App container={container} />
          <Pressable testID="use-element" onPress={() => setContainer(custom.current!)} />
          <Pressable testID="use-undefined" onPress={() => setContainer(undefined)} />
        </PortalHost>
      );
    }
    await render(<Test />);
    await show();
    expectDestination(screen.getByTestId("floating").parent!, "host-default");
    await fireEvent.press(screen.getByTestId("use-element"));
    expectDestination(screen.getByTestId("floating").parent!, "host-custom");
    await fireEvent.press(screen.getByTestId("use-undefined"));
    expectDestination(screen.getByTestId("floating").parent!, "host-default");
    expect(within(screen.getByTestId("host-custom")).queryByTestId("floating")).toBeNull();
  });

  it("forwards HTML props to the portal element", async () => {
    await render(
      <PortalHost testID="host-default">
        <FloatingPortal testID="portal-element" nativeID="closed" style={{ opacity: 0.4 }}>
          <View />
        </FloatingPortal>
      </PortalHost>,
    );
    const portal = screen.getByTestId("portal-element");
    expectDestination(portal, "host-default");
    expect(portal).toHaveProp("nativeID", "closed");
    expect(portal).toHaveStyle({ opacity: 0.4 });
  });

  it("FloatingPortalLite forwards HTML props to the portal element", async () => {
    await render(
      <PortalHost testID="host-default">
        <FloatingPortalLite testID="lite-portal">
          <View />
        </FloatingPortalLite>
      </PortalHost>,
    );
    expectDestination(screen.getByTestId("lite-portal"), "host-default");
  });
});

describe.each([
  { name: "FloatingPortal", Portal: FloatingPortal },
  { name: "FloatingPortalLite", Portal: FloatingPortalLite },
])("$name container resolution", ({ Portal }) => {
  it.each([
    { ancestor: true, strict: false },
    { ancestor: true, strict: true },
    { ancestor: false, strict: false },
    { ancestor: false, strict: true },
  ])(
    "mounts directly inside a ref attached later in the commit (ancestor=$ancestor, strict=$strict)",
    async ({ ancestor, strict }) => {
      const mounts: (HostHandle | null)[] = [];
      const container = React.createRef<HostHandle>();
      const portal = (
        <Portal
          container={container}
          testID="portal"
          ref={(node) => {
            if (node) mounts.push(container.current);
          }}
        >
          <View testID="content" />
        </Portal>
      );
      const content = (
        <PortalHost testID="host-default">
          {ancestor ? (
            <PortalHost ref={container} testID="host-container">
              {portal}
            </PortalHost>
          ) : (
            <>
              {portal}
              <PortalHost ref={container} testID="host-container" />
            </>
          )}
        </PortalHost>
      );
      await render(strict ? <React.StrictMode>{content}</React.StrictMode> : content);
      expectDestination(screen.getByTestId("portal"), "host-container");
      expect(within(screen.getByTestId("portal")).getByTestId("content")).toBeOnTheScreen();
      expect(new Set(mounts)).toEqual(new Set([container.current]));
    },
  );

  it("mounts inside an ancestor ref before the next paint", async () => {
    let showContent = () => {};
    function Test() {
      const [open, setOpen] = React.useState(false);
      const container = React.useRef<HostHandle>(null);
      showContent = () => setOpen(true);
      return open ? (
        <PortalHost ref={container} testID="host-container">
          <Portal container={container} testID="portal">
            <View testID="content" />
          </Portal>
        </PortalHost>
      ) : null;
    }
    await render(<Test />);
    expect(screen.queryByTestId("host-container")).toBeNull();
    await act(showContent);
    expectDestination(screen.getByTestId("portal"), "host-container");
    expect(within(screen.getByTestId("host-container")).getByTestId("content")).toBeOnTheScreen();
  });

  it("mounts children once in a connected container when a later update replaces its ref", async () => {
    const mounts: HostHandle[] = [];
    const container = React.createRef<HostHandle>();
    function Child() {
      React.useLayoutEffect(() => {
        if (!container.current)
          throw new Error("Portaled child mounted while its destination was detached");
        mounts.push(container.current);
      }, []);
      return <View testID="content" />;
    }
    function Test() {
      const [step, setStep] = React.useState(0);
      React.useLayoutEffect(() => {
        if (step < 2) setStep(step + 1);
      }, [step]);
      const id = step < 2 ? "host-first" : "host-second";
      return (
        <>
          <Portal container={container} testID="portal">
            <Child />
          </Portal>
          <PortalHost key={id} ref={container} testID={id} />
        </>
      );
    }
    await render(<Test />);
    expectDestination(screen.getByTestId("portal"), "host-second");
    expect(mounts).toEqual([container.current]);
  });

  it("mounts deeply nested portals inside their ancestor refs", async () => {
    function Nested({ remaining }: { remaining: number }) {
      const container = React.useRef<HostHandle>(null);
      return (
        <PortalHost ref={container} testID={"host-" + remaining}>
          <Portal container={container} testID="nested-portal">
            {remaining > 1 ? <Nested remaining={remaining - 1} /> : <View testID="leaf" />}
          </Portal>
        </PortalHost>
      );
    }
    await render(<Nested remaining={18} />);
    expect(screen.getByTestId("leaf")).toBeOnTheScreen();
    expect(
      screen.getAllByTestId("nested-portal").map((node) => closestDestination(node).props.testID),
    ).toEqual(Array.from({ length: 18 }, (_, index) => "host-" + (18 - index)));
  });

  it("batches sibling portals without adding commits for each container ref", async () => {
    let commits = 0;
    function Item({ index }: { index: number }) {
      const container = React.useRef<HostHandle>(null);
      return (
        <PortalHost ref={container} testID={"host-" + index}>
          <Portal container={container} testID="portal">
            <View testID="content" />
          </Portal>
        </PortalHost>
      );
    }
    function Test({ count }: { count: number }) {
      return (
        <React.Profiler
          id="portals"
          onRender={() => {
            commits += 1;
          }}
        >
          {Array.from({ length: count }, (_, index) => (
            <Item index={index} key={index} />
          ))}
        </React.Profiler>
      );
    }
    const { unmount } = await render(<Test count={1} />);
    expect(within(screen.getByTestId("host-0")).getByTestId("content")).toBeOnTheScreen();
    const single = commits;
    expect(single).toBeGreaterThan(0);
    await unmount();
    commits = 0;
    await render(<Test count={20} />);
    expect(screen.getAllByTestId("content")).toHaveLength(20);
    expect(
      screen.getAllByTestId("content").map((node) => closestDestination(node).props.testID),
    ).toEqual(Array.from({ length: 20 }, (_, index) => "host-" + index));
    expect(commits).toBe(single);
  });

  it.each([{ clear: false }, { clear: true }])(
    "cancels a queued container check when the container prop changes (clear=$clear)",
    async ({ clear }) => {
      function Test() {
        const first = React.useRef<HostHandle>(null);
        const second = React.useRef<HostHandle>(null);
        const [step, setStep] = React.useState(0);
        React.useLayoutEffect(() => {
          if (step < 2) setStep(step + 1);
        }, [step]);
        const destination = clear ? null : second.current;
        return (
          <PortalHost testID="host-default">
            <Portal container={step < 2 ? first : destination} testID="portal">
              <View testID="content" />
            </Portal>
            <PortalHost ref={first} testID="host-first" />
            <PortalHost ref={second} testID="host-second" />
          </PortalHost>
        );
      }
      await render(<Test />);
      expect(within(screen.getByTestId("host-first")).queryByTestId("portal")).toBeNull();
      const portal = screen.queryByTestId("portal");
      if (clear) expect(portal).toBeNull();
      else expectDestination(portal!, "host-second");
    },
  );
});
