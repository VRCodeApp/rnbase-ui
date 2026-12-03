import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { Pressable, Text, View } from "react-native";

type NativeView = ComponentRef<typeof View>;
type AnchorProp = Menu.Positioner.Props["anchor"];

const anchorRect = [65, 120, 10, 10] as const;
const triggerRect = [24, 50, 80, 30] as const;

function installMeasurement(host: NativeView, rect: readonly [number, number, number, number]) {
  Object.defineProperty(host, "measureInWindow", {
    configurable: true,
    value(callback: (x: number, y: number, width: number, height: number) => void) {
      callback(...rect);
    },
  });
}

function AnchorMenu({ anchor }: { anchor: AnchorProp }) {
  return (
    <Menu.Portal>
      <Menu.Positioner
        side="bottom"
        align="start"
        anchor={anchor}
        arrowPadding={0}
        testID="positioner"
      >
        <Menu.Popup>
          <Menu.Item>One</Menu.Item>
          <Menu.Item>Two</Menu.Item>
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function ExternalAnchor({ kind }: { kind: "ref" | "element" | "function" }) {
  const ref = useRef<NativeView | null>(null);
  const [element, setElement] = useState<NativeView | null>(null);
  const attach = useCallback(
    (host: NativeView | null) => {
      if (host) installMeasurement(host, anchorRect);
      ref.current = host;
      if (kind !== "ref") setElement(host);
    },
    [kind],
  );
  const resolveAnchor = useCallback(() => element, [element]);
  const anchor = { ref, element, function: resolveAnchor }[kind];

  return (
    <PortalHost>
      <Menu.Root open>
        <AnchorMenu anchor={anchor} />
      </Menu.Root>
      <View ref={attach} />
    </PortalHost>
  );
}

async function layoutPositioner() {
  const positioner = screen.getByTestId("positioner");
  await fireEvent.layout(positioner, { x: 0, y: 0, width: 120, height: 60 });
}

async function expectPosition(left: number, top: number) {
  await waitFor(() => expect(screen.getByTestId("positioner")).toHaveStyle({ left, top }));
}

describe("<Menu.Positioner />", () => {
  describe("prop: anchor", () => {
    async function checkExternalAnchor(kind: "ref" | "element" | "function") {
      await render(<ExternalAnchor kind={kind} />);
      await layoutPositioner();
      await expectPosition(65, 130);
    }

    it("should be placed near the specified element when a ref is passed", async () => {
      await checkExternalAnchor("ref");
    });

    it("should be placed near the specified element when an element is passed", async () => {
      await checkExternalAnchor("element");
    });

    it("should be placed near the specified element when a function returning an element is passed", async () => {
      await checkExternalAnchor("function");
    });

    it("should be placed at the specified position", async () => {
      const point = {
        measureInWindow(callback: (x: number, y: number, width: number, height: number) => void) {
          callback(200, 100, 0, 0);
        },
      };
      await render(
        <PortalHost>
          <Menu.Root open>
            <AnchorMenu anchor={point} />
          </Menu.Root>
        </PortalHost>,
      );
      await layoutPositioner();
      await expectPosition(200, 100);
    });

    it("should react to the anchor changing from a ref to undefined and back", async () => {
      function ChangingAnchor() {
        const anchorRef = useRef<NativeView | null>(null);
        const [explicit, setExplicit] = useState(true);
        const attachAnchor = useCallback((host: NativeView | null) => {
          if (host) installMeasurement(host, anchorRect);
          anchorRef.current = host;
        }, []);
        const attachTrigger = useCallback((host: NativeView | null) => {
          if (host) installMeasurement(host, triggerRect);
        }, []);
        return (
          <PortalHost>
            <Pressable onPress={() => setExplicit(false)} accessibilityRole="button">
              <Text>undefined</Text>
            </Pressable>
            <Pressable onPress={() => setExplicit(true)} accessibilityRole="button">
              <Text>ref</Text>
            </Pressable>
            <Menu.Root open>
              <Menu.Trigger ref={attachTrigger}>Trigger</Menu.Trigger>
              <AnchorMenu anchor={explicit ? anchorRef : undefined} />
            </Menu.Root>
            <View ref={attachAnchor} />
          </PortalHost>
        );
      }

      await render(<ChangingAnchor />);
      await layoutPositioner();
      await expectPosition(65, 130);
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "undefined" }));
      await expectPosition(24, 80);
      await user.press(screen.getByRole("button", { name: "ref" }));
      await expectPosition(65, 130);
    });
  });
});
