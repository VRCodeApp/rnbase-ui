import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { fireEvent, screen } from "@testing-library/react-native";
import { Animated, Easing, StyleSheet, View, type ViewProps } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeClock,
  nativePointer,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

type Host = React.ComponentRef<typeof View>;
type Instant = Menu.Popup.State["instant"];
const hidden = { includeHiddenElements: true };
const commitDelay = 400;
const exitDuration = 250;
const triggers = [
  { id: "trigger-1", label: "Trigger 1", x: 20, payload: 1 },
  { id: "trigger-2", label: "Trigger 2", x: 220, payload: 2 },
] as const;
const getPopup = () => screen.getByTestId("menu-popup", hidden);
const getPositioner = () => screen.getByTestId("menu-positioner", hidden);

function createMotion(initial: number, duration: number) {
  const value = new Animated.Value(initial);
  const started = jest.fn();
  const ended = jest.fn();
  let current = initial;
  let active: { finished: Promise<void> } | undefined;
  const readAnimations = () => (active ? [active] : []);
  const getAnimations = jest.fn(readAnimations);

  function start(from: number, to: number, onComplete?: () => void) {
    started(from, to);
    value.setValue(from);
    current = from;
    const listener = value.addListener(({ value: next }) => {
      current = next;
    });
    let resolve!: () => void;
    let reject!: (error: Error) => void;
    const finished = new Promise<void>((done, fail) => {
      resolve = done;
      reject = fail;
    });
    void finished.catch(() => {});
    const recorded = { finished };
    active = recorded;
    const animation = Animated.timing(value, {
      toValue: to,
      duration,
      easing: (progress) => Easing.linear(progress),
      useNativeDriver: false,
    });
    animation.start(({ finished: success }) => {
      ended(success);
      value.removeListener(listener);
      if (active === recorded) active = undefined;
      if (success) {
        resolve();
        onComplete?.();
      } else {
        reject(new Error("Animated.timing was interrupted"));
      }
    });
    return () => animation.stop();
  }

  function attach(host: Host | null) {
    // The shipped trigger-switch hook reads this discovery surface. Its promise follows RN timing.
    if (host) Object.assign(host, { getAnimations, getRootNode: () => host });
  }
  return {
    value,
    start,
    attach,
    started,
    ended,
    getAnimations,
    readAnimations,
    read: () => current,
  };
}

type Motion = ReturnType<typeof createMotion>;

function MovingPositioner({
  host,
  motion,
  switching,
}: {
  host: ViewProps;
  motion: Motion;
  switching: boolean;
}) {
  const { left, opacity } = StyleSheet.flatten(host.style) ?? {};
  const previousLeft = React.useRef<number>(undefined);
  React.useLayoutEffect(() => {
    if (typeof left !== "number" || opacity === 0) return undefined;
    const previous = previousLeft.current;
    previousLeft.current = left;
    if (switching && previous !== undefined && previous !== left) {
      return motion.start(previous - left, 0);
    }
    return undefined;
  }, [left, opacity, motion, switching]);
  return (
    <Animated.View {...host} style={[host.style, { transform: [{ translateX: motion.value }] }]} />
  );
}

function ExitingPopup({
  host,
  state,
  motion,
  release,
}: {
  host: ViewProps;
  state: Menu.Popup.State;
  motion: Motion;
  release: () => void;
}) {
  const ending = state.transitionStatus === "ending";
  React.useEffect(() => {
    if (ending) return motion.start(1, 0, release);
    return undefined;
  }, [ending, motion, release]);
  return <Animated.View {...host} style={[host.style, { opacity: motion.value }]} />;
}

async function renderSwitch(mode: "settled" | "deferred") {
  const controlled = mode === "deferred";
  const switchDuration = controlled ? 200 : 120;
  const movement = createMotion(0, switchDuration);
  const exit = createMotion(1, exitDuration);
  const actions = React.createRef<Menu.Root.Actions>();
  const refs = triggers.map(() => React.createRef<Host>());
  const handle = Menu.createHandle<number>();
  const ending: Instant[] = [];
  const pending: Instant[] = [];
  const openedTriggerIds: Array<string | undefined> = [];
  const completion = jest.fn();
  const close = jest.fn<void, [string]>();
  let requestedAt: number | undefined;
  const release = () => actions.current!.unmount();

  function Fixture() {
    const [open, setOpen] = React.useState(false);
    const [triggerId, setTriggerId] = React.useState<string | null>(null);
    const triggerElements = triggers.map(({ id, label, x, payload }, index) => (
      <Menu.Trigger
        key={id}
        ref={refs[index]}
        id={id}
        {...(!controlled && { handle, payload })}
        openOnHover
        delay={0}
        style={{ position: "absolute", left: x, top: 20 }}
      >
        {label}
      </Menu.Trigger>
    ));
    return (
      <View style={{ position: "relative", width: 400, height: 200 }}>
        {!controlled && triggerElements}
        <Menu.Root
          {...(controlled ? { open, triggerId } : { handle })}
          actionsRef={actions}
          onOpenChangeComplete={completion}
          onOpenChange={(next, details) => {
            if (next) {
              const id = triggers.find((_, index) => refs[index]?.current === details.trigger)?.id;
              openedTriggerIds.push(id);
              if (controlled) {
                setTriggerId(id ?? null);
                setOpen(true);
              }
              return;
            }
            close(details.reason);
            requestedAt = Date.now();
            details.preventUnmountOnClose();
            if (controlled) setTimeout(() => setOpen(false), commitDelay);
          }}
        >
          {({ payload }) => (
            <>
              {controlled && triggerElements}
              <Menu.Portal>
                <Menu.Positioner
                  ref={movement.attach}
                  testID="menu-positioner"
                  render={(props) => (
                    <MovingPositioner
                      host={props}
                      motion={movement}
                      switching={controlled ? triggerId === "trigger-2" : payload === 2}
                    />
                  )}
                >
                  <Menu.Popup
                    testID="menu-popup"
                    render={(props, state) => {
                      if (state.transitionStatus === "ending") ending.push(state.instant);
                      else if (requestedAt !== undefined && state.open) pending.push(state.instant);
                      return (
                        <ExitingPopup host={props} state={state} motion={exit} release={release} />
                      );
                    }}
                  >
                    <Menu.Item testID="content">{controlled ? "Item" : String(payload)}</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </>
          )}
        </Menu.Root>
      </View>
    );
  }

  await renderUnderPortalHost(<Fixture />);
  function measureTrigger({ label, x }: (typeof triggers)[number]) {
    const node = screen.getByRole("button", { name: label });
    Object.defineProperty(nativePublicHost(node), "measureInWindow", {
      configurable: true,
      value: (receive: (x: number, y: number, width: number, height: number) => void) =>
        receive(x, 20, 80, 32),
    });
    return node;
  }
  const first = measureTrigger(triggers[0]);
  const second = measureTrigger(triggers[1]);
  await nativePointer(first, "pointerEnter", { clientX: 40, clientY: 35 });
  const popup = getPopup();
  const positioner = getPositioner();
  await fireEvent.layout(positioner, { x: 0, y: 0, width: 80, height: 60 });
  expect(popup).toBeVisible();
  expect(positioner).toHaveStyle({ left: 20 });
  expect(screen.getByTestId("content")).toHaveTextContent(controlled ? "Item" : "1");
  await nativeClock.tickAsync(100);
  expect(completion.mock.calls).toEqual([[true]]);

  await nativePointer(first, "pointerLeave", { relatedTarget: second, clientX: 240, clientY: 35 });
  await nativePointer(second, "pointerEnter", { clientX: 240, clientY: 35 });
  expect(getPopup()).toBe(popup);
  expect(getPositioner()).toBe(positioner);
  expect(positioner).toHaveStyle({ left: 220 });
  expect(popup).toBeVisible();
  expect(screen.getByTestId("content")).toHaveTextContent(controlled ? "Item" : "2");
  expect(openedTriggerIds).toEqual(["trigger-1", "trigger-2"]);
  expect(close).not.toHaveBeenCalled();
  expect(movement.started.mock.calls).toEqual([[-200, 0]]);
  expect(popup).not.toHaveProp("data-instant", "trigger-change");

  return {
    second,
    popup,
    positioner,
    movement,
    exit,
    ending,
    pending,
    completion,
    close,
    requestedAt: () => requestedAt,
  };
}

async function expectAnimatedExit({
  popup,
  exit,
  ending,
  completion,
}: Awaited<ReturnType<typeof renderSwitch>>) {
  expect(popup).toHaveProp("data-ending-style", "");
  expect(ending.length).toBeGreaterThan(0);
  expect(ending).not.toContain("trigger-change");
  expect(popup).not.toHaveProp("data-instant", "trigger-change");
  await nativeClock.tickAsync(96);
  expect(getPopup()).toBe(popup);
  expect(exit.read()).toBeGreaterThan(0);
  expect(exit.read()).toBeLessThan(1);
  expect(exit.ended).not.toHaveBeenCalled();
  expect(completion.mock.calls).toEqual([[true]]);

  await nativeClock.tickAsync(exitDuration);
  expect(exit.ended.mock.calls).toEqual([[true]]);
  expect(exit.read()).toBe(0);
  expect(completion.mock.calls).toEqual([[true], [false]]);
  expect(completion.mock.invocationCallOrder[1]).toBeGreaterThan(
    exit.ended.mock.invocationCallOrder[0]!,
  );
  expect(screen.queryByTestId("menu-popup", hidden)).toBeNull();
}

nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });
afterAll(flushOverlayCloseFocus);

describe("<MenuRoot /> › multiple detached triggers", () => {
  it("does not apply the trigger-change instant to a hover close after switching triggers", async () => {
    const fixture = await renderSwitch("settled");
    const { second, popup, positioner, movement, ending, close } = fixture;
    await nativeClock.tickAsync(64);
    expect(movement.getAnimations).toHaveReturnedWith([expect.any(Object)]);
    expect(movement.read()).toBeGreaterThan(-200);
    expect(movement.read()).toBeLessThan(0);
    expect(movement.ended).not.toHaveBeenCalled();
    expect(popup).not.toHaveProp("data-instant", "trigger-change");
    await nativeClock.tickAsync(120);
    expect(movement.ended.mock.calls).toEqual([[true]]);
    expect(movement.read()).toBe(0);
    expect(positioner).toHaveProp("data-instant", "trigger-change");
    expect(popup).toHaveProp("data-instant", "trigger-change");
    ending.length = 0;

    await nativePointer(second, "pointerLeave", { clientX: 370, clientY: 10 });
    await nativeClock.tickAsync(64);
    expect(close.mock.calls).toEqual([["trigger-hover"]]);
    await expectAnimatedExit(fixture);
  });

  it("does not restore the trigger-change instant when a controlled close commits late", async () => {
    const fixture = await renderSwitch("deferred");
    const { second, popup, movement, exit, pending, close, requestedAt } = fixture;
    await nativePointer(second, "pointerLeave", { clientX: 370, clientY: 10 });
    await nativeClock.tickAsync(64);
    expect(close.mock.calls).toEqual([["trigger-hover"]]);
    expect(movement.getAnimations).toHaveReturnedWith([expect.any(Object)]);
    expect(movement.read()).toBeGreaterThan(-200);
    expect(movement.read()).toBeLessThan(0);
    expect(movement.ended).not.toHaveBeenCalled();
    expect(popup).not.toHaveProp("data-instant", "trigger-change");
    expect(popup).toHaveProp("data-open", "");

    await nativeClock.tickAsync(160);
    expect(movement.ended.mock.calls).toEqual([[true]]);
    expect(pending).toContain("trigger-change");
    expect(popup).toHaveProp("data-instant", "trigger-change");
    expect(popup).toHaveProp("data-open", "");
    expect(exit.started).not.toHaveBeenCalled();

    await nativeClock.tickAsync(commitDelay - (Date.now() - requestedAt()!) - 1);
    expect(popup).toHaveProp("data-open", "");
    await nativeClock.tickAsync(1);
    await expectAnimatedExit(fixture);
  });

  it("does not restore the trigger-change instant after a hover close has started", async () => {
    const fixture = await renderSwitch("settled");
    const { second, popup, positioner, movement, exit, ending, completion, close } = fixture;
    await nativeClock.tickAsync(32);
    const switchAnimations = movement.readAnimations();
    expect(switchAnimations).toHaveLength(1);
    expect(movement.getAnimations).toHaveReturnedWith(switchAnimations);
    expect(movement.read()).toBeGreaterThan(-200);
    expect(movement.read()).toBeLessThan(0);
    expect(movement.ended).not.toHaveBeenCalled();
    ending.length = 0;

    await nativePointer(second, "pointerLeave", { clientX: 370, clientY: 10 });
    await nativeClock.tickAsync(48);
    expect(getPopup()).toBe(popup);
    expect(popup).toHaveProp("data-closed", "");
    expect(popup).toHaveProp("data-ending-style", "");
    expect(popup).not.toHaveProp("data-instant");
    expect(exit.started.mock.calls).toEqual([[1, 0]]);
    expect(movement.ended).not.toHaveBeenCalled();
    expect(movement.read()).toBeLessThan(0);
    expect(close.mock.calls).toEqual([["trigger-hover"]]);

    await nativeClock.tickAsync(48);
    expect(movement.ended.mock.calls).toEqual([[true]]);
    await expect(Promise.all(switchAnimations.map(({ finished }) => finished))).resolves.toEqual([
      undefined,
    ]);
    expect(movement.read()).toBe(0);
    expect(getPositioner()).toBe(positioner);
    expect(positioner).toHaveStyle({ left: 220 });
    expect(getPopup()).toBe(popup);
    expect(popup).toHaveProp("data-closed", "");
    expect(popup).toHaveProp("data-ending-style", "");
    expect(popup).not.toHaveProp("data-instant");
    expect(positioner).not.toHaveProp("data-instant");
    expect(exit.read()).toBeGreaterThan(0);
    expect(exit.read()).toBeLessThan(1);
    expect(exit.ended).not.toHaveBeenCalled();
    expect(completion.mock.calls).toEqual([[true]]);
    expect(close.mock.calls).toEqual([["trigger-hover"]]);

    await expectAnimatedExit(fixture);
    expect(close.mock.calls).toEqual([["trigger-hover"]]);
  });
});
