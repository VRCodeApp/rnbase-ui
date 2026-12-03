import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Input } from "@rnbase-ui/react/input";
import { Popover } from "@rnbase-ui/react/popover";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, TextInput } from "react-native";
import {
  deliverAcceptedNativeFocus,
  flushOverlayCloseFocus,
  focusFixtureInput,
  nativeBubble,
  nativePointer,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

const arrangements = [
  { name: "contained triggers", detached: false, multiple: false },
  { name: "detached triggers", detached: true, multiple: false },
  { name: "multiple detached triggers", detached: true, multiple: true },
] as const;
type Arrangement = (typeof arrangements)[number];
type Placement = "adjacent" | "separated" | "preceding";
type Target = ReturnType<typeof screen.getByTestId>;

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "android");
});
afterAll(flushOverlayCloseFocus);

function Example({
  arrangement,
  placement,
  next,
  empty,
  hover,
  tabIndex,
  insideRef,
  onFocus,
  onOpenChange,
}: {
  arrangement: Arrangement;
  placement: Placement;
  next: boolean;
  empty: boolean;
  hover: boolean;
  tabIndex?: 0 | -1 | undefined;
  insideRef: React.Ref<React.ComponentRef<typeof Input>>;
  onFocus: (id: string, host: unknown) => void;
  onOpenChange: Popover.Root.Props["onOpenChange"];
}) {
  const [handle] = React.useState(() => Popover.createHandle());
  const triggers = (
    <>
      <Popover.Trigger
        handle={arrangement.detached ? handle : undefined}
        testID="trigger"
        openOnHover={hover}
        delay={0}
        tabIndex={tabIndex}
        onFocus={(event) => onFocus("trigger", event.target)}
      >
        Toggle
      </Popover.Trigger>
      {next && <TextInput testID="next" onFocus={(event) => onFocus("next", event.target)} />}
      {arrangement.multiple && (
        <Popover.Trigger handle={handle} testID="trigger-2">
          Toggle another
        </Popover.Trigger>
      )}
    </>
  );
  const portal = (
    <Popover.Portal>
      <Popover.Positioner testID="popup-positioner">
        <Popover.Popup testID="popup" onFocus={(event) => onFocus("popup", event.target)}>
          {empty ? (
            "Content"
          ) : hover ? (
            <Button>Inside</Button>
          ) : (
            <Input
              ref={insideRef}
              testID="inside"
              onFocus={(event) => onFocus("inside", event.target)}
            />
          )}
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
  const precedes = placement === "preceding";
  return (
    <>
      {!empty &&
        (hover ? (
          <Button testID="before" onFocus={(event) => onFocus("before", event.target)}>
            Before
          </Button>
        ) : (
          <TextInput testID="before" onFocus={(event) => onFocus("before", event.target)} />
        ))}
      {arrangement.detached && !precedes && triggers}
      <Popover.Root
        handle={arrangement.detached ? handle : undefined}
        defaultOpen={!empty && !hover}
        onOpenChange={onOpenChange}
      >
        {!arrangement.detached && !precedes && triggers}
        {portal}
        {!arrangement.detached && precedes && triggers}
      </Popover.Root>
      {arrangement.detached && precedes && triggers}
      {!empty &&
        (hover ? (
          <Button testID="after" onFocus={(event) => onFocus("after", event.target)}>
            After
          </Button>
        ) : (
          <TextInput testID="after" onFocus={(event) => onFocus("after", event.target)} />
        ))}
    </>
  );
}

const node = (id: string) => screen.getByTestId(id);

async function openPopover(
  arrangement: Arrangement,
  {
    placement = "adjacent",
    next = false,
    empty = false,
    hover = false,
    tabIndex,
    veto = false,
  }: {
    placement?: Placement;
    next?: boolean;
    empty?: boolean;
    hover?: boolean;
    tabIndex?: 0 | -1;
    veto?: boolean;
  } = {},
) {
  const change = jest.fn<void, [boolean, Popover.Root.ChangeEventDetails]>((open, details) => {
    if (!open && veto) details.cancel();
  });
  const observed = jest.fn();
  const insideRef = React.createRef<React.ComponentRef<typeof Input>>();
  const focusRequests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
  await renderUnderPortalHost(
    <Example
      arrangement={arrangement}
      placement={placement}
      next={next}
      empty={empty}
      hover={hover}
      tabIndex={tabIndex}
      insideRef={insideRef}
      onFocus={observed}
      onOpenChange={change}
    />,
  );
  if (hover) {
    await nativePointer(node("trigger"), "pointerEnter");
    await nativePointer(node("trigger"), "pointerMove");
    expect(change.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [true, "trigger-hover"],
    ]);
  } else if (empty) {
    await userEvent.setup().press(node("trigger"));
  }
  await placeNestedFixturePopover("Toggle", "popup");
  const popup = node("popup");
  const popupHost = nativePublicHost(popup);
  let focused: Target | undefined;
  let blurInput: (() => Promise<void>) | undefined;

  async function focus(id: string) {
    focused = node(id);
    const host = nativePublicHost(focused);
    if (!hover && ["inside", "before", "next", "after"].includes(id)) {
      blurInput = await focusFixtureInput(focused);
      expect(TextInput.State.currentlyFocusedInput() === host).toBe(true);
    }
    observed.mockClear();
    const event = await deliverAcceptedNativeFocus(focused);
    expect(observed.mock.calls.some(([part, target]) => part === id && target === host)).toBe(true);
    return event;
  }

  async function releaseInput() {
    await blurInput?.();
    blurInput = undefined;
  }

  async function tab(shiftKey: boolean) {
    if (!focused) throw new Error("Expected an accepted origin before delivering Tab");
    const origin = focused;
    const event = { key: "Tab", nativeEvent: { key: "Tab", shiftKey } };
    const tabResult = await nativeBubble(origin, "onKeyDown", event);
    expect(tabResult.defaultPrevented).toBe(false);
    expect(node("popup")).toBe(popup);
    await releaseInput();
    const blurEvent = {
      nativeEvent: { type: "blur", target: nativePublicHost(origin)._nativeTag },
    };
    await nativeBubble(origin, "onBlurCapture", blurEvent);
    await nativeBubble(origin, "onBlur", blurEvent);
    // Android may omit relatedTarget and deliver the next focus after a microtask checkpoint.
    expect(node("popup")).toBe(popup);
    expect(change).not.toHaveBeenCalled();
  }

  function stayOpen() {
    expect(node("popup")).toBe(popup);
    expect(node("trigger")).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ expanded: true }),
    );
    expect(change).not.toHaveBeenCalled();
  }

  async function expectOutsideClose(event: object, id: string) {
    expect(change).toHaveBeenCalledTimes(1);
    const [open, details] = change.mock.calls[0]!;
    expect(open).toBe(false);
    expect(details.reason).toBe("focus-out");
    expect(details.event).toBe(event);
    expect(details.isCanceled).toBe(veto);
    if (veto) {
      expect(node("popup")).toBe(popup);
      expect(node("trigger")).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ expanded: true }),
      );
    } else {
      await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
      expect(node("trigger")).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ expanded: false }),
      );
    }
    await flushOverlayCloseFocus();
    expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(node(id))).toBe(true);
    expect(focusRequests).not.toHaveBeenCalled();
    await releaseInput();
  }

  async function expectInitialFocus(part: "inside" | "popup") {
    await waitFor(() => expect(focusRequests).toHaveBeenCalledTimes(1));
    const [target, type] = focusRequests.mock.calls[0]!;
    expect(type).toBe("focus");
    expect(target === (part === "inside" ? insideRef.current : popupHost)).toBe(true);
  }

  change.mockClear();
  return {
    focusRequests,
    focus,
    tab,
    stayOpen,
    expectOutsideClose,
    releaseInput,
    expectInitialFocus,
  };
}

async function exitForward(arrangement: Arrangement, placement: Placement) {
  const fixture = await openPopover(arrangement, { placement, next: true });
  await fixture.focus("inside");
  fixture.focusRequests.mockClear();
  await fixture.tab(false);
  await fixture.expectOutsideClose(await fixture.focus("next"), "next");
}

async function returnAndReenter(arrangement: Arrangement, placement: Placement) {
  const separated = placement === "separated";
  const fixture = await openPopover(arrangement, { placement, next: separated });
  if (separated) await fixture.expectInitialFocus("inside");
  await fixture.focus("inside");
  fixture.focusRequests.mockClear();
  await fixture.tab(true);
  await fixture.focus("trigger");
  fixture.stayOpen();
  await fixture.tab(false);
  await fixture.focus("inside");
  fixture.stayOpen();
  expect(fixture.focusRequests).not.toHaveBeenCalled();
  await fixture.releaseInput();
}

describe("<Popover.Root />", () => {
  describe.each(arrangements)("when using $name", (arrangement) => {
    describe("focus management", () => {
      describe("with the popup following immediately the only trigger", () => {
        it("moves focus to the element following the trigger, excluding the popup, when tabbing forward from the open popup", () =>
          exitForward(arrangement, "adjacent"));

        it("moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward", () =>
          returnAndReenter(arrangement, "adjacent"));
      });

      describe("with the popup preceding immediately the only trigger", () => {
        it("moves focus to the element following the trigger, excluding the popup, when tabbing forward from the open popup", () =>
          exitForward(arrangement, "preceding"));

        it("moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward", () =>
          returnAndReenter(arrangement, "preceding"));
      });

      describe("with focusable elements between the trigger and the popup", () => {
        it("moves focus to the element following the trigger when tabbing forward from the open popup", () =>
          exitForward(arrangement, "separated"));

        it("moves focus to the trigger when tabbing backward from the open popup then to the popup when tabbing forward", () =>
          returnAndReenter(arrangement, "separated"));

        it("closes and moves focus before the trigger when tabbing backward from the focused trigger", async () => {
          const fixture = await openPopover(arrangement, { placement: "separated" });
          await fixture.focus("trigger");
          fixture.focusRequests.mockClear();
          await fixture.tab(true);
          await fixture.expectOutsideClose(await fixture.focus("before"), "before");
        });

        it("moves focus to the element preceding the trigger when tabbing backward from the trigger while open", async () => {
          const fixture = await openPopover(arrangement, { placement: "separated", next: true });
          await fixture.expectInitialFocus("inside");
          await fixture.focus("inside");
          fixture.focusRequests.mockClear();
          await fixture.tab(true);
          await fixture.focus("trigger");
          fixture.stayOpen();
          await fixture.tab(true);
          await fixture.expectOutsideClose(await fixture.focus("before"), "before");
        });
      });
    });

    describe("accepted trigger focus", () => {
      it("keeps the popup open when the outside focus dismissal is canceled", async () => {
        const fixture = await openPopover(arrangement, { veto: true });
        await fixture.focus("trigger");
        fixture.focusRequests.mockClear();
        await fixture.tab(true);
        await fixture.expectOutsideClose(await fixture.focus("before"), "before");
      });

      it("does not close when focus moves entirely within the underlay", async () => {
        const fixture = await openPopover(arrangement);
        await fixture.focus("before");
        fixture.focusRequests.mockClear();
        await fixture.tab(false);
        await fixture.focus("after");
        fixture.stayOpen();
        expect(fixture.focusRequests).not.toHaveBeenCalled();
        await fixture.releaseInput();
      });
    });
  });
});

describe("native Popover with no other focusable host", () => {
  describe.each(arrangements.filter(({ multiple }) => !multiple))("$name", (arrangement) => {
    it.each([
      { origin: "popup", shift: false },
      { origin: "trigger", shift: true },
    ])("leaves Tab unconsumed at $origin without a destination", async ({ origin, shift }) => {
      const fixture = await openPopover(arrangement, { empty: true });
      await fixture.expectInitialFocus("popup");
      await fixture.focus("popup");
      if (origin === "trigger") await fixture.focus("trigger");
      fixture.focusRequests.mockClear();
      await fixture.tab(shift);
      await flushOverlayCloseFocus();
      fixture.stayOpen();
      expect(fixture.focusRequests).not.toHaveBeenCalled();
    });
  });
});

describe("<Popover.Trigger />", () => {
  describe("opened by hover", () => {
    it.each([
      { direction: "forward", destination: "after" },
      { direction: "backward", destination: "before" },
    ])("tabs $direction from the trigger in native order", async ({ direction, destination }) => {
      const fixture = await openPopover(arrangements[0], { hover: true });
      await fixture.focus("trigger");
      expect(fixture.focusRequests).not.toHaveBeenCalled();
      await fixture.tab(direction === "backward");
      await fixture.focus(destination);
      fixture.stayOpen();
      expect(fixture.focusRequests).not.toHaveBeenCalled();
    });

    it.each([
      { tabIndex: 0, result: "onto the trigger", destination: "trigger" },
      { tabIndex: -1, result: "past an untabbable trigger", destination: "after" },
    ] as const)("tabs $result", async ({ tabIndex, destination }) => {
      const fixture = await openPopover(arrangements[0], { hover: true, tabIndex });
      expect(node("trigger")).toHaveProp("focusable", tabIndex === 0);
      await fixture.focus("before");
      await fixture.tab(false);
      await fixture.focus(destination);
      fixture.stayOpen();
      expect(fixture.focusRequests).not.toHaveBeenCalled();
    });
  });
});
