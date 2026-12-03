import { internalBackdropBeside, nativeBubble, nativePublicHost } from "#overlay-fixture";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useMemo } from "react";
import { Dimensions, StyleSheet, View } from "react-native";

type Node = ReturnType<typeof screen.getByTestId>;
type Point = readonly [number, number];
type Rect = readonly [number, number, number, number];
type Mode = "contained triggers" | "detached triggers";
type HoverPointer = "mouse" | "pen";

const hidden = { includeHiddenElements: true };
const parentFrame: Rect = [40, 80, 160, 128];
const submenuFrame: Rect = [200, 112, 104, 75];
const triggerPoint: Point = [78, 128];
const submenuPoint: Point = [216, 129];
const siblingPoint: Point = [84, 158];
const parentSurface: Point = [94, 192];
const outsidePoint: Point = [25, 29];
const noCollision = { side: "none", align: "none" } as const;

function host(id: string) {
  return screen.getByTestId(id, hidden);
}

function anchor(rect: Rect) {
  return {
    measureInWindow(receive: (x: number, y: number, width: number, height: number) => void) {
      receive(...rect);
    },
  };
}

const parentAnchor = anchor([40, 48, 130, 32]);
const submenuAnchor = anchor([40, 112, 160, 32]);

function Scene({
  mode,
  covered = false,
  keepMounted = false,
  onSubmenuChange,
  onSiblingMove,
}: {
  mode: Mode;
  covered?: boolean;
  keepMounted?: boolean;
  onSubmenuChange: Menu.SubmenuRoot.Props["onOpenChange"];
  onSiblingMove: Menu.Item.Props["onPointerMove"];
}) {
  const handle = useMemo(() => Menu.createHandle(), []);
  const detached = mode === "detached triggers";
  const trigger = <Menu.Trigger handle={detached ? handle : undefined}>Toggle</Menu.Trigger>;
  return (
    <PortalHost>
      <View testID="consumer-boundary" pointerEvents={covered ? "none" : "auto"}>
        <View testID="underlay" style={{ width: 112, height: 40 }} />
        <Menu.Root handle={detached ? handle : undefined} defaultOpen>
          {!detached && trigger}
          <Menu.Portal>
            <Menu.Positioner
              testID="parent-positioner"
              side="bottom"
              align="start"
              sideOffset={0}
              anchor={parentAnchor}
              collisionAvoidance={noCollision}
            >
              <Menu.Popup testID="menu">
                <Menu.Item testID="first" style={{ height: 32 }}>
                  Item 1
                </Menu.Item>
                <Menu.SubmenuRoot onOpenChange={onSubmenuChange}>
                  <Menu.SubmenuTrigger
                    delay={0}
                    closeDelay={0}
                    testID="submenu-trigger"
                    style={{ height: 32 }}
                  >
                    Item 2
                  </Menu.SubmenuTrigger>
                  <Menu.Portal keepMounted={keepMounted}>
                    <Menu.Positioner
                      testID="submenu-positioner"
                      side="right"
                      align="start"
                      sideOffset={0}
                      anchor={submenuAnchor}
                      collisionAvoidance={noCollision}
                    >
                      <Menu.Popup testID="submenu">
                        <Menu.Item testID="deep" style={{ height: 32 }}>
                          Item 2.1
                        </Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
                <Menu.Item testID="sibling" onPointerMove={onSiblingMove} style={{ height: 32 }}>
                  Item 3
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        {detached && trigger}
      </View>
    </PortalHost>
  );
}

async function measurePositioner(id: string, [left, top, width, height]: Rect) {
  const target = host(id);
  await fireEvent.layout(target, { x: 0, y: 0, width, height });
  await waitFor(() => expect(target).toHaveStyle({ left, top }));
}

function canHit(node: Node) {
  // View pointerEvents controls the subtree. Accessibility hiding does not decide hit testing.
  for (let view: Node | null = node; view; view = view.parent) {
    const style = StyleSheet.flatten(view.props.style);
    const pointerEvents = view.props.pointerEvents ?? style?.pointerEvents ?? "auto";
    if (
      style?.display === "none" ||
      pointerEvents === "none" ||
      (view === node && pointerEvents === "box-none") ||
      (view !== node && pointerEvents === "box-only")
    ) {
      return false;
    }
  }
  return true;
}

function containsPoint([x, y]: Point, [left, top, width, height]: Rect) {
  return x >= left && x < left + width && y >= top && y < top + height;
}

function hitBackdrop(point: Point) {
  const positioner = screen.queryByTestId("parent-positioner", hidden);
  const backdrop = positioner && internalBackdropBeside(positioner);
  if (!backdrop) return null;
  const window = Dimensions.get("window");
  if (canHit(backdrop) && containsPoint(point, [0, 0, window.width, window.height])) {
    return backdrop;
  }
  for (const child of backdrop.children) {
    if (typeof child === "string" || !canHit(child)) continue;
    const {
      left,
      top,
      right = 0,
      bottom = 0,
      width,
      height,
    } = StyleSheet.flatten(child.props.style);
    if (
      containsPoint(point, [
        left,
        top,
        width ?? window.width - left - right,
        height ?? window.height - top - bottom,
      ])
    ) {
      return child;
    }
  }
  return null;
}

function hit(point: Point) {
  // The fixture uses two measured, disjoint positioners and fixed-height stock rows.
  const targets = [
    ["deep", [submenuFrame[0], submenuFrame[1], submenuFrame[2], 32]],
    ["submenu", submenuFrame],
    ["sibling", [parentFrame[0], parentFrame[1] + 64, parentFrame[2], 32]],
    ["submenu-trigger", [parentFrame[0], parentFrame[1] + 32, parentFrame[2], 32]],
    ["first", [parentFrame[0], parentFrame[1], parentFrame[2], 32]],
    ["menu", parentFrame],
  ] as const;
  for (const [id, rect] of targets) {
    const candidate = screen.queryByTestId(id, hidden);
    if (candidate && containsPoint(point, rect) && canHit(candidate)) return candidate;
  }
  const backdrop = hitBackdrop(point);
  if (backdrop) return backdrop;
  const underlay = host("underlay");
  return containsPoint(point, [0, 0, 112, 40]) && canHit(underlay) ? underlay : null;
}

function hitName(target: Node | null) {
  return target == null ? undefined : (target.props.testID ?? "modal-backdrop");
}

function hostPath(node: Node | null) {
  const path: Node[] = [];
  for (let view = node; view; view = view.parent) path.push(view);
  return path;
}

async function pointer(
  phase: "Enter" | "Move" | "Leave",
  origin: Point,
  expected: string,
  {
    destination = origin,
    pointerType = "mouse",
  }: { destination?: Point; pointerType?: HoverPointer } = {},
) {
  const target = hit(origin);
  expect(hitName(target)).toBe(expected);
  if (!target) throw new Error("No eligible native host at the supplied point.");
  const [x, y] = destination;
  const nativeEvent = {
    pointerType,
    pointerId: 1,
    button: -1,
    buttons: 0,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
  };
  if (phase === "Move") {
    await nativeBubble(target, "onPointerMove", { nativeEvent });
    return;
  }

  // RN sends enter to newly entered hosts from ancestor to leaf, and leave in reverse.
  const path = hostPath(target);
  const staying = phase === "Leave" ? new Set(hostPath(hit(destination))) : new Set<Node>();
  const edges = phase === "Enter" ? path.reverse() : path;
  await act(() => {
    for (const node of edges) {
      if (staying.has(node)) continue;
      const receive = node.props[`onPointer${phase}`];
      if (typeof receive !== "function") continue;
      const edge = nativePublicHost(node);
      receive({
        target: edge,
        currentTarget: edge,
        nativeEvent: { ...nativeEvent },
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        stopPropagation() {},
      });
    }
  });
}

async function openChild(pointerType: HoverPointer = "mouse") {
  await pointer("Enter", triggerPoint, "submenu-trigger", { pointerType });
  await waitFor(() => expect(host("submenu")).toHaveProp("data-open", ""));
  await measurePositioner("submenu-positioner", submenuFrame);
}

describe("<Menu.Root />", () => {
  describe.each([{ name: "contained triggers" }, { name: "detached triggers" }] as const)(
    "when using $name",
    ({ name }) => {
      describe("prop: openOnHover", () => {
        it("does not clear body pointer-events styles when closing a scoped submenu", async () => {
          const onSubmenuChange = jest.fn();
          const onSiblingMove = jest.fn();
          const view = await render(<Scene mode={name} {...{ onSubmenuChange, onSiblingMove }} />);
          await measurePositioner("parent-positioner", parentFrame);
          expect(canHit(host("underlay"))).toBe(true);
          await openChild();

          await view.rerender(
            <Scene mode={name} covered {...{ onSubmenuChange, onSiblingMove }} />,
          );
          expect(host("consumer-boundary")).toHaveProp("pointerEvents", "none");
          expect(canHit(host("underlay"))).toBe(false);

          // Crossing into the child ends its exclusion phase and makes the sibling a valid target.
          await pointer("Enter", submenuPoint, "deep");
          await pointer("Move", siblingPoint, "sibling");
          await waitFor(() => expect(screen.queryByTestId("submenu") === null).toBe(true));
          expect(onSubmenuChange).toHaveBeenLastCalledWith(
            false,
            expect.objectContaining({ reason: "sibling-open" }),
          );
          expect(onSiblingMove).toHaveBeenCalledTimes(1);
          expect(host("menu")).toHaveProp("data-open", "");
          expect(host("consumer-boundary")).toHaveProp("pointerEvents", "none");
          expect(canHit(host("underlay"))).toBe(false);
        });

        it("scopes submenu safePolygon pointer events to the parent menu with keepMounted portal", async () => {
          const onSubmenuChange = jest.fn();
          const onSiblingMove = jest.fn();
          await render(<Scene mode={name} keepMounted {...{ onSubmenuChange, onSiblingMove }} />);
          await measurePositioner("parent-positioner", parentFrame);
          const child = nativePublicHost(host("submenu-positioner"));
          expect(hitName(hit(submenuPoint))).toBe("modal-backdrop");
          expect(hit(siblingPoint)?.props.testID).toBe("sibling");
          expect(hit(parentSurface)?.props.testID).toBe("menu");
          await openChild();

          expect(host("menu")).toHaveProp("pointerEvents", "box-none");
          expect(hitName(hit(parentSurface))).toBe("modal-backdrop");
          expect(hitName(hit(siblingPoint))).toBe("modal-backdrop");
          expect(hit(triggerPoint)?.props.testID).toBe("submenu-trigger");
          expect(hit(submenuPoint)?.props.testID).toBe("deep");
          expect(canHit(host("underlay"))).toBe(true);
          expect(onSiblingMove).not.toHaveBeenCalled();

          await pointer("Enter", submenuPoint, "deep");
          expect(hit(parentSurface)?.props.testID).toBe("menu");
          expect(hit(siblingPoint)?.props.testID).toBe("sibling");
          await pointer("Move", siblingPoint, "sibling");
          await waitFor(() =>
            expect(host("submenu-positioner")).toHaveProp("pointerEvents", "none"),
          );
          expect(host("submenu")).toHaveProp("data-closed", "");
          expect(hitName(hit(submenuPoint))).toBe("modal-backdrop");
          expect(nativePublicHost(host("submenu-positioner"))).toBe(child);
          expect(onSubmenuChange).toHaveBeenLastCalledWith(
            false,
            expect.objectContaining({ reason: "sibling-open" }),
          );

          await openChild();
          expect(nativePublicHost(host("submenu-positioner"))).toBe(child);
          expect(hitName(hit(siblingPoint))).toBe("modal-backdrop");
          expect(hit(submenuPoint)?.props.testID).toBe("deep");
          expect(onSubmenuChange).toHaveBeenCalledTimes(3);

          await pointer("Leave", triggerPoint, "submenu-trigger", { destination: outsidePoint });
          await pointer("Move", outsidePoint, "modal-backdrop");
          await waitFor(() =>
            expect(host("submenu-positioner")).toHaveProp("pointerEvents", "none"),
          );
          expect(onSubmenuChange).toHaveBeenLastCalledWith(
            false,
            expect.objectContaining({ reason: "trigger-hover" }),
          );
          expect(hit(siblingPoint)?.props.testID).toBe("sibling");
          expect(hitName(hit(submenuPoint))).toBe("modal-backdrop");

          await openChild("pen");
          expect(hitName(hit(siblingPoint))).toBe("modal-backdrop");
          await pointer("Enter", submenuPoint, "deep", { pointerType: "pen" });
          expect(hit(siblingPoint)?.props.testID).toBe("sibling");
        });
      });
    },
  );
});
