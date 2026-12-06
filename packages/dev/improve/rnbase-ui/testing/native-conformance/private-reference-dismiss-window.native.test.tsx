import * as React from "react";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import type { DismissDetails } from "#popup-focus-dismiss-fixture";
import type { GestureResponderEvent, ViewProps } from "react-native";
import {
  createPopupWindowHarness,
  projectPopupWindow,
  takePopupFocusCommands,
  type PopupWindowNode,
} from "#popup-window-fabric";

type DismissOptions = Parameters<typeof useDismiss>[1];
type Point = [number, number];
type Box = [number, number, number, number];
type Device = "primary" | "secondary" | "touch";
type Action =
  | { name: "settle" | "key-down" | "key-up" }
  | { name: "view-click" | "accessibility-click" | "focus"; tag: number }
  | { name: "down" | "move" | "up" | "cancel"; point: Point; elapsed: number; device: Device };
type Input = {
  source?: number;
  tool?: number;
  action?: number;
  buttons?: number;
  downTime?: number;
  route?: string;
  tag?: number;
  identity?: number;
};
type NativeEvent = {
  tag: number;
  type: string;
  payload: Record<string, unknown>;
  nonPrimaryMouse?: boolean;
  nonPrimaryPress?: boolean;
  primaryPressRoute?: number;
};
type Frame = {
  focus: number;
  pointerEvents: boolean;
  bounds: Record<number, Box>;
  hit: number;
  hitPath: number[];
  events: NativeEvent[];
  input?: Input;
  observed?: { tag: number; identity: number; shown: boolean } | null;
};
type Change = {
  reason: string;
  next: boolean;
  canceled: boolean;
  handler: string;
  sameEvent: boolean;
};
type PointerIdentity = [number, number, number, number];
const surface = 1;
let bounds: Frame["bounds"] = {};
const fabric = createPopupWindowHarness({
  getBoundingClientRect: ({ tag }) => bounds[tag] ?? [0, 0, 0, 0],
});
const { NativeModules, View, TextInput } = require("react-native") as typeof import("react-native");
let mouseSample:
  | { identity: PointerIdentity; nonPrimary?: boolean; nonPrimaryPress?: boolean; route?: number }
  | undefined;
const pressBridge = process.env.RNBASE_PRIVATE_REFERENCE_DISMISS_PRESS_BRIDGE !== "release-only";
function matchesSample(identity: PointerIdentity) {
  return mouseSample && identity.every((part, i) => part === mouseSample?.identity[i]);
}
const isNonPrimaryRelease = jest.fn((...identity: PointerIdentity) =>
  Boolean(matchesSample(identity) && mouseSample?.nonPrimary),
);
Object.defineProperty(NativeModules, "RnbaseMouseModifiers", {
  get: () => ({
    isNonPrimaryRelease,
    ...(pressBridge && {
      isNonPrimaryPress: (...identity: PointerIdentity) =>
        Boolean(matchesSample(identity) && mouseSample?.nonPrimaryPress),
      getPrimaryPressRoute: (...identity: PointerIdentity) =>
        matchesSample(identity) ? (mouseSample?.route ?? 0) : 0,
    }),
  }),
});
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { FloatingPortal } = require("#private-floating-portal");
const {
  useFloatingRootStore,
  useDismiss,
  FloatingFocusManager,
  PopupTree,
  PopupTreeNode,
  usePopupNodeId,
} = require("#popup-focus-dismiss-fixture") as typeof import("#popup-focus-dismiss-fixture");
const { createChangeEventDetails } = jest.requireActual<{
  createChangeEventDetails: (reason: "none") => DismissDetails;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/internals/createBaseUIEventDetails.js");
const exchange = process.env.RNBASE_PRIVATE_REFERENCE_DISMISS_EXCHANGE!;
const pointerEvents = process.env.RNBASE_PRIVATE_REFERENCE_DISMISS_POINTER_EVENTS === "1";
const baseline = process.env.RNBASE_PRIVATE_REFERENCE_DISMISS_BASELINE === "1";
const scenarios = [
  ["dialog-1407", "does not close on a right-button outside press"],
  ["1361", "mouse click whose press started before open does not close"],
  [
    "1376",
    "compatibility events whose pointerdown opened the floating element do not count as a new press",
  ],
  ["1412", "keyboard-generated outside click without a prior press closes"],
  ["1612", "inside click then programmatic outside click closes"],
  ["outside-click-prevented", "preserves a prevented independent outside activation"],
  ["1472", "press seen before a same-batch close and reopen does not leak into the new session"],
  ["1519", "press survives a redundant open dispatch while already open"],
  ["1557", "press survives listener re-attachment while open"],
  ["1571", "pointerdown-only press while open allows the outside click to close"],
  ["finger-drag", "dismisses a drag-enabled popup on a moving finger"],
  ["secondary-drag", "keeps a secondary mouse drag from dismissing a drag-enabled popup"],
  ["1581", "non-primary-button press does not count as an outside press"],
  ["1596", "cancelled press does not count as an outside press"],
  ["803", "when true"],
  ["821", "when false"],
  ["844", "mixed"],
  ["outside-other-tree", "keeps dismissal inside an independent nested popup tree"],
  ["outside-finger", "defers a nested finger press until release"],
  ["outside-intentional", "waits for intentional mouse activation"],
  ["outside-veto", "offers one outside request when the child vetoes dismissal"],
  ["540", "outsidePress not ignored for nested floating elements"],
  ["unmanaged-parent", "preserves nested inline popups without a focus manager"],
  ["hosted-parent", "presses an inline child inside a portaled parent"],
  ["332", "dismisses with outside pointer press"],
  ["415", "outsidePress function guard"],
  ["656", "does not dismiss with outside press"],
  ["704", "outsidePress function guard"],
  ["outside-host", "ignores mouse contact in a sibling PortalHost"],
  ["403", "dismisses with reference press"],
  ["409", "dismisses with native click"],
  ["662", "does not dismiss with reference pointer down"],
  ["668", "does not dismiss when clicking portaled children"],
  ["owned-portal", "keeps an explicitly owned portaled child inside its floating layer"],
  ["nested-portal", "preserves the inline owner through a second storeless portal"],
  ["sibling-portal", "dismisses on a press in an unrelated storeless portal"],
  ["accessibility", "activates the stock reference through its accessibility action"],
  ["late-reference", "accepts a click when reference dismissal was enabled after mouse down"],
  ["secondary", "leaves a secondary mouse press alone"],
  ["prevented-down", "does not bypass a prevented pointer down with its mouse click"],
  ["prevented-click", "honors an independently prevented stock View click"],
  ["veto", "requests a single close when the caller vetoes a mouse contact"],
  ["touch", "activates the reference on a completed finger press"],
  ["canceled", "keeps an aborted press from poisoning an independent click"],
  ["raw-403", "distinguishes stock View pointer delivery from Pressable activation"],
  ["button-secondary", "rejects secondary release on the public Button host"],
  ["button-prevented-down", "preserves a prevented pointer down through Button responder release"],
  ["button-veto", "offers one veto on the public Button host"],
  ["button-prevented-start", "honors a prevented primary press in either Android delivery mode"],
  ["button-disabled", "keeps a disabled reference from dismissing on mouse down"],
  ["button-canceled", "clears aborted Button responder ownership"],
] as const;
const filter = new RegExp(process.env.RNBASE_PRIVATE_REFERENCE_DISMISS_FILTER ?? ".");
const selected = scenarios.filter(([id]) => filter.test(id));
const anchorStyle = { position: "absolute" as const, left: 20, top: 40, width: 140, height: 48 };
const popupStyle = { position: "absolute" as const, left: 20, top: 105, width: 200, height: 48 };
const childStyle = { position: "absolute" as const, left: 20, top: 180, width: 140, height: 48 };
const outsideStyle = { position: "absolute" as const, left: 280, top: 280, width: 96, height: 48 };
const props = ["position", "left", "top", "width", "height"] as const;
const find = (id: string) => fabric.find(surface, id);
const tag = (id: string) => find(id)?.tag;

type NestProps = {
  inner?: boolean;
  modal: boolean | null;
  portal?: boolean;
  nodeId?: string;
  treeOptions?: import("#popup-focus-dismiss-fixture").DismissOptions;
  veto?: boolean;
  onClose: (name: string, reason: string) => void;
  children?: React.ReactNode;
};

function NestedPopup({
  inner = false,
  modal,
  portal,
  nodeId,
  treeOptions,
  veto,
  onClose,
  children,
}: NestProps) {
  const name = inner ? "child" : "popup";
  const [open, setOpen] = React.useState(true);
  const store = useFloatingRootStore({
    open,
    ...(nodeId !== undefined && { nodeId }),
    onOpenChange(next, details) {
      if (!next) onClose(name, details.reason);
      if (veto) details.cancel();
      else setOpen(next);
    },
  });
  const dismiss = useDismiss(store, treeOptions);
  const anchor = React.useCallback(
    (node: React.ComponentRef<typeof View> | null) => store.update({ anchorElement: node }),
    [store],
  );
  const positioner = React.useCallback(
    (node: React.ComponentRef<typeof View> | null) => store.update({ positionerElement: node }),
    [store],
  );
  const body = (
    <View
      {...dismiss.floating}
      testID={name}
      ref={positioner}
      style={
        inner
          ? { ...popupStyle, left: 30, top: 100, width: 110, height: 48 }
          : { ...popupStyle, left: 10, top: 110, width: 330, height: 300 }
      }
    >
      {children}
    </View>
  );
  const managed =
    modal === null ? (
      body
    ) : (
      <FloatingFocusManager store={store} modal={modal}>
        {body}
      </FloatingFocusManager>
    );
  const popup = (
    <>
      <Button
        {...dismiss.reference}
        ref={anchor}
        data-testid={name + "-anchor"}
        style={anchorStyle}
      />
      {open && (portal ? <FloatingPortal store={store}>{managed}</FloatingPortal> : managed)}
    </>
  );
  return nodeId === undefined ? popup : <PopupTreeNode id={nodeId}>{popup}</PopupTreeNode>;
}

function TreePopup(props: NestProps) {
  const nodeId = usePopupNodeId();
  return <NestedPopup {...props} nodeId={nodeId} />;
}

function write(name: string, data: unknown) {
  const path = join(exchange, name + ".json");
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}

async function read<T>(name: string, timeout = 120_000): Promise<T> {
  const path = join(exchange, name + ".json");
  const deadline = Date.now() + timeout;
  while (!existsSync(path) && Date.now() < deadline) await wait(8);
  if (!existsSync(path)) throw new Error("No Android reply for " + name);
  return JSON.parse(readFileSync(path, "utf8")) as T;
}
beforeAll(async () => {
  write("scenarios", { ids: selected.map(([id]) => id) });
  await read("android-ready", 240_000);
}, 250_000);
beforeEach(() =>
  jest.useFakeTimers({ doNotFake: ["Date", "nextTick", "setImmediate", "queueMicrotask"] }),
);
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  bounds = {};
  mouseSample = undefined;
  jest.useRealTimers();
});

describe("useDismiss reference and portal in an Android Window", () => {
  it.each(selected)(
    "%s › %s",
    async (id) => {
      let step = 0;
      let enableReference: (() => void) | undefined;
      const portaled =
        id === "668" || id === "owned-portal" || id === "sibling-portal" || id === "nested-portal";
      const outsidePressCase =
        id === "332" || id === "415" || id === "656" || id === "704" || id === "outside-host";
      let outsideChecks = 0;
      const publicButton =
        outsidePressCase ||
        id === "403" ||
        id === "662" ||
        id === "touch" ||
        id.startsWith("button-");
      const gesture = id.startsWith("button-") ? id.slice("button-".length) : id;
      let veto = gesture === "veto" || gesture === "canceled";
      let callerPrevents = gesture.startsWith("prevented-");
      const startsClosed = id === "1361" || id === "1376";
      const invalidPress =
        id === "1581" || id === "1596" || id === "secondary-drag" || id === "finger-drag";
      const independentClick = id === "1412" || id === "1612" || id === "outside-click-prevented";
      let preventOutside = id === "outside-click-prevented";
      const changesOpenSession = id === "1472";
      const repeatsOpen = id === "1519";
      const intentionalMouse =
        startsClosed || changesOpenSession || repeatsOpen || id === "1557" || id === "1571";
      let openFromOwner: () => void;
      let disableEscape: () => void;
      let requestOpen: (next: boolean) => void;
      let referenceChecks = 0;
      let childClicks = 0;
      let handler = "";
      let handledEvent: object | undefined;
      let popupTag: number | undefined;
      const changes: Change[] = [];
      const closeEvents: string[] = [];
      let currentNativeEvent: string | undefined;
      const handlers: { name: string; prevented: boolean; payload: object }[] = [];
      const trace: unknown[] = [];

      function Fixture() {
        const [open, setOpen] = React.useState(!startsClosed);
        const [escapeKey, setEscapeKey] = React.useState(true);
        openFromOwner = () => setOpen(true);
        disableEscape = () => setEscapeKey(false);
        const [enabled, setEnabled] = React.useState(id !== "late-reference");
        enableReference = () => setEnabled(true);
        const store = useFloatingRootStore({
          open,
          onOpenChange(next, details) {
            if ((intentionalMouse || independentClick) && currentNativeEvent)
              closeEvents.push(currentNativeEvent);
            if (veto) details.cancel();
            changes.push({
              reason: details.reason,
              next,
              canceled: details.isCanceled,
              handler,
              sameEvent: details.event === handledEvent,
            });
            if (!details.isCanceled) setOpen(next);
          },
        });
        requestOpen = (next) => store.setOpen(next, createChangeEventDetails("none"));
        let options: DismissOptions;
        if (intentionalMouse || invalidPress || independentClick) {
          options = {
            outsidePressEvent: "intentional",
            escapeKey,
            dismissOnTouchDrag: id === "secondary-drag" || id === "finger-drag",
          };
        } else if (id === "656") {
          options = { outsidePress: false };
        } else if (id === "415" || id === "704") {
          options = {
            outsidePress: () => {
              outsideChecks++;
              return id === "704";
            },
          };
        } else if (!portaled && !outsidePressCase) {
          options = {
            enabled,
            referencePress: () => {
              referenceChecks++;
              return id !== "662";
            },
          };
        }
        const dismiss = useDismiss(store, options);
        const anchor = React.useCallback(
          (node: React.ComponentRef<typeof View> | null) => store.update({ anchorElement: node }),
          [store],
        );
        const popup = React.useCallback(
          (node: React.ComponentRef<typeof View> | null) =>
            store.update({ positionerElement: node }),
          [store],
        );
        const reference = dismiss.reference as ViewProps | undefined;
        function deliver<E extends { nativeEvent: object; defaultPrevented: boolean | undefined }>(
          name: string,
          event: E,
          listener: ((event: E) => void) | undefined,
        ) {
          handler = name;
          handledEvent = event.nativeEvent;
          handlers.push({
            name,
            prevented: event.defaultPrevented === true,
            payload: event.nativeEvent,
          });
          listener?.(event);
          handler = "";
          handledEvent = undefined;
        }
        function handleTouchStart(event: GestureResponderEvent) {
          if (callerPrevents && gesture === "prevented-start") event.preventDefault();
          deliver("touchstart", event, reference?.onTouchStart);
        }
        function handlePointerDown(event: Parameters<NonNullable<ViewProps["onPointerDown"]>>[0]) {
          if (callerPrevents && (gesture === "prevented-down" || gesture === "prevented-start")) {
            event.preventDefault();
          }
          deliver("pointerdown", event, reference?.onPointerDown);
        }
        function handleClick(event: GestureResponderEvent) {
          if (callerPrevents && gesture === "prevented-click") event.preventDefault();
          deliver(
            event.nativeEvent.changedTouches ? "responder" : "click",
            event,
            reference?.onClick,
          );
        }
        const portalButton = portaled && (
          <Button data-testid="portaled-button" style={childStyle} onClick={() => childClicks++} />
        );
        return (
          <View testID="surface">
            <PortalHost>
              {publicButton ? (
                <Button
                  {...dismiss.reference}
                  disabled={gesture === "disabled"}
                  ref={(node) => store.update({ anchorElement: node })}
                  data-testid="reference"
                  style={anchorStyle}
                  onTouchStart={handleTouchStart}
                  onPointerDown={handlePointerDown}
                  onClick={handleClick}
                />
              ) : (
                <View
                  {...reference}
                  ref={anchor}
                  testID="reference"
                  style={anchorStyle}
                  focusable
                  accessible
                  accessibilityRole="button"
                  onTouchStart={handleTouchStart}
                  onPointerDown={handlePointerDown}
                  onClick={handleClick}
                />
              )}
              {open && (
                <View {...dismiss.floating} ref={popup} testID="popup" style={popupStyle}>
                  {portaled ? (
                    <FloatingPortal {...(id === "owned-portal" && { store })}>
                      {id === "nested-portal" ? (
                        <FloatingPortal>{portalButton}</FloatingPortal>
                      ) : (
                        portalButton
                      )}
                    </FloatingPortal>
                  ) : (
                    <TextInput testID="editor" showSoftInputOnFocus={false} />
                  )}
                </View>
              )}
              {id === "1376" && (
                <Button
                  data-testid="opener"
                  style={childStyle}
                  onPointerDown={pointerEvents ? openFromOwner : undefined}
                  onTouchStart={pointerEvents ? undefined : openFromOwner}
                />
              )}
              {independentClick ? (
                <View
                  testID="outside"
                  style={outsideStyle}
                  focusable
                  accessible
                  accessibilityRole="button"
                  onClick={(event) => {
                    if (preventOutside) event.preventDefault();
                    handler = "outside click";
                    handledEvent = event.nativeEvent;
                  }}
                />
              ) : id === "sibling-portal" ? (
                <FloatingPortal>
                  <View testID="outside" style={outsideStyle} />
                </FloatingPortal>
              ) : (
                <View testID="outside" style={outsideStyle} />
              )}
            </PortalHost>
            {id === "outside-host" && (
              <PortalHost style={{ ...outsideStyle, top: 350 }}>
                <View testID="sibling-outside" style={{ ...outsideStyle, top: 0, left: 0 }} />
              </PortalHost>
            )}
          </View>
        );
      }

      async function request(action: Action) {
        const nodes = new Map<number, PopupWindowNode>();
        const tree = projectPopupWindow(find("surface")!, nodes, props);
        const packet = id + "-" + step++;
        write(packet + "-send", {
          action,
          tree,
          observe: popupTag,
          commands: takePopupFocusCommands(fabric),
        });
        const frame = await read<Frame>(packet + "-receive");
        expect(frame.pointerEvents).toBe(pointerEvents);
        bounds = frame.bounds;
        for (const {
          tag,
          type,
          payload,
          nonPrimaryMouse,
          nonPrimaryPress,
          primaryPressRoute,
        } of frame.events) {
          const node = nodes.get(tag);
          if (!node) continue;
          if (
            nonPrimaryMouse !== undefined ||
            nonPrimaryPress !== undefined ||
            primaryPressRoute !== undefined
          ) {
            mouseSample = {
              route: primaryPressRoute,
              nonPrimary: nonPrimaryMouse,
              nonPrimaryPress,
              identity: [
                Number(payload.targetSurface),
                Number(payload.target),
                Number(payload.identifier),
                Number(payload.timestamp),
              ],
            };
          }
          currentNativeEvent = type;
          await fabric.dispatchBatch([{ node, type, payload }]);
          currentNativeEvent = undefined;
          mouseSample = undefined;
        }
        trace.push({
          action,
          frame,
          handlers: [...handlers],
          changes: [...changes],
          referenceChecks,
          childClicks,
          ...((intentionalMouse || independentClick) && { closeEvents: [...closeEvents] }),
          popup: Boolean(find("popup")),
        });
        return frame;
      }

      function center(name: string): Point {
        const [left, top, width, height] = bounds[tag(name)!];
        expect(width * height).toBeGreaterThan(0);
        return [left + width / 2, top + height / 2];
      }

      async function contact(
        name: string,
        device: Device,
        end: "up" | "cancel" = "up",
        point = center(name),
      ) {
        const target = tag(name);
        const down = await request({ name: "down", device, point, elapsed: 0 });
        const afterDown = { open: Boolean(find("popup")), changes: changes.length };
        const up = await request({ name: end, device, point, elapsed: 40 });
        if (gesture === "disabled") {
          expect(down.hitPath).not.toContain(target);
          expect(up.hitPath).not.toContain(target);
        } else {
          expect(down.hit).toBe(target);
          expect(up.hit).toBe(target);
        }
        expect(down.input).toMatchObject({
          action: 0,
          source: device === "touch" ? 4098 : 8194,
          tool: device === "touch" ? 1 : 3,
          buttons: device === "secondary" ? 2 : device === "primary" ? 1 : 0,
        });
        if (name === "reference") {
          expect(down.events).toContainEqual(
            expect.objectContaining({
              type: "topTouchStart",
              primaryPressRoute: device === "primary" ? (pointerEvents ? 2 : 1) : 0,
            }),
          );
        }
        expect(up.input).toMatchObject({
          action: end === "cancel" ? 3 : 1,
          buttons: 0,
          downTime: down.input!.downTime,
        });
        return { down, up, afterDown };
      }

      async function click(name: "view-click" | "accessibility-click" = "view-click") {
        const target = tag("reference")!;
        const clicked = await request({ name, tag: target });
        expect(clicked.hit).toBe(target);
        expect(clicked.input).toMatchObject({
          route: name,
          tag: target,
          identity: expect.any(Number),
        });
        expect(clicked.events).toEqual([
          {
            tag: target,
            type: "topClick",
            payload: expect.not.objectContaining({ pointerType: expect.anything() }),
          },
        ]);
      }

      async function expectClosed() {
        expect(find("popup")).toBeUndefined();
        expect((await request({ name: "settle" })).observed).toBeNull();
      }

      try {
        if (id === "dialog-1407") {
          const onOpenChange = jest.fn();
          await React.act(async () =>
            fabric.renderer.render(
              <View testID="surface">
                <PortalHost>
                  <Button testID="outside" style={outsideStyle}>
                    Outside
                  </Button>
                  <Dialog.Root defaultOpen modal="trap-focus" onOpenChange={onOpenChange}>
                    <Dialog.Portal>
                      <Dialog.Popup testID="popup" style={popupStyle}>
                        Dialog
                      </Dialog.Popup>
                    </Dialog.Portal>
                  </Dialog.Root>
                </PortalHost>
              </View>,
              surface,
              null,
              true,
            ),
          );
          popupTag = tag("popup");
          const initial = await request({ name: "settle" });
          expect(initial.observed).toMatchObject({ tag: popupTag, shown: true });
          expect(find("popup")?.props).toMatchObject({ role: "dialog" });
          const outsideTag = tag("outside");
          const point = center("outside");
          for (const device of ["secondary", "primary"] as const) {
            const down = await request({ name: "down", device, point, elapsed: 0 });
            expect(down.hit).toBe(outsideTag);
            expect(down.hitPath).not.toContain(popupTag);
            expect(down.input).toMatchObject({
              action: 0,
              source: 8194,
              tool: 3,
              buttons: device === "secondary" ? 2 : 1,
            });
            expect(down.events.find(({ type }) => type === "topTouchStart")?.nonPrimaryPress).toBe(
              device === "secondary",
            );
            const pointerDown = down.events.find(({ type }) => type === "topPointerDown");
            if (pointerEvents) {
              expect(pointerDown).toMatchObject({
                tag: outsideTag,
                payload: { button: device === "secondary" ? 2 : 0, pointerType: "mouse" },
              });
            } else {
              expect(pointerDown).toBeUndefined();
            }
            if (device === "secondary") {
              expect(onOpenChange).not.toHaveBeenCalled();
              expect(tag("popup")).toBe(popupTag);
            }
            const up = await request({ name: "up", device, point, elapsed: 40 });
            expect(up.input).toMatchObject({
              action: 1,
              buttons: 0,
              downTime: down.input?.downTime,
            });
            if (device === "secondary") {
              expect(onOpenChange).not.toHaveBeenCalled();
              expect((await request({ name: "settle" })).observed).toEqual(initial.observed);
            }
          }
          expect(onOpenChange).toHaveBeenCalledTimes(1);
          expect(onOpenChange).toHaveBeenCalledWith(
            false,
            expect.objectContaining({ reason: "outside-press" }),
          );
          await expectClosed();
          return;
        }
        if (
          [
            "803",
            "821",
            "844",
            "outside-other-tree",
            "outside-finger",
            "outside-intentional",
            "outside-veto",
          ].includes(id)
        ) {
          const stopsBubbling = id === "821" || id === "844";
          const separateTree = id === "outside-other-tree";
          const single = stopsBubbling || separateTree;
          const vetoed = id === "outside-veto";
          const intentional = id === "outside-intentional";
          const device = id === "outside-finger" ? "touch" : "primary";
          const calls: string[] = [];
          const onClose = (name: string, reason: string) => {
            expect(reason).toBe("outside-press");
            calls.push(name);
            trace.push({ name, reason });
          };
          const childPopup = (
            <TreePopup
              inner
              modal
              treeOptions={
                stopsBubbling
                  ? { bubbles: { outsidePress: false } }
                  : intentional
                    ? { outsidePressEvent: "intentional" }
                    : {}
              }
              veto={vetoed}
              onClose={onClose}
            >
              <Button data-testid="inside" style={{ width: 40, height: 28 }} />
            </TreePopup>
          );
          await React.act(async () =>
            fabric.renderer.render(
              <View testID="surface">
                <PortalHost>
                  <PopupTree>
                    <TreePopup
                      modal
                      treeOptions={stopsBubbling ? { bubbles: { outsidePress: id === "844" } } : {}}
                      onClose={onClose}
                    >
                      {separateTree ? <PopupTree>{childPopup}</PopupTree> : childPopup}
                    </TreePopup>
                  </PopupTree>
                </PortalHost>
              </View>,
              surface,
              null,
              true,
            ),
          );
          popupTag = tag("popup");
          const child = tag("child");
          const initial = await request({ name: "settle" });
          expect(initial.observed).toMatchObject({ tag: popupTag, shown: true });
          expect(initial.bounds[child!]).toBeDefined();
          const point: Point = [360, 480];
          async function press(expectedRequests: string[]) {
            const before = [...calls];
            const beforeChild = tag("child");
            const down = await request({ name: "down", device, point, elapsed: 0 });
            expect(down.hit).toBeGreaterThan(0);
            expect(down.hitPath).not.toContain(popupTag);
            expect(down.hitPath).not.toContain(child);
            expect(down.input).toMatchObject({ action: 0, buttons: device === "touch" ? 0 : 1 });
            if (intentional || device === "touch" || (!pointerEvents && !pressBridge)) {
              expect(calls).toEqual(before);
              expect(tag("child")).toBe(beforeChild);
            } else {
              expect(calls).toEqual(expectedRequests);
              expect(tag("child")).toBe(vetoed ? child : undefined);
              expect(tag("popup")).toBe(
                vetoed || (single && expectedRequests.length === 1) ? popupTag : undefined,
              );
            }
            const up = await request({ name: "up", device, point, elapsed: 40 });
            expect(up.hit).toBe(down.hit);
            expect(up.input).toMatchObject({ action: 1, downTime: down.input!.downTime });
            expect(calls).toEqual(expectedRequests);
          }
          await press(single || vetoed ? ["child"] : ["child", "popup"]);
          if (single) await press(["child", "popup"]);
          const settled = await request({ name: "settle" });
          if (vetoed) {
            expect(settled.observed).toEqual(initial.observed);
            expect(settled.bounds[child!]).toEqual(initial.bounds[child!]);
          } else {
            expect(settled.observed).toBeNull();
            expect(settled.bounds[child!]).toBeUndefined();
          }
          return;
        }
        if (id === "540" || id === "hosted-parent" || id === "unmanaged-parent") {
          const arrangements: [boolean | null, boolean | null][] =
            id === "540"
              ? [
                  [true, true],
                  [true, false],
                  [false, true],
                  [true, null],
                ]
              : [[id === "unmanaged-parent" ? null : false, null]];
          for (const [outerModal, innerModal] of arrangements) {
            const calls: { name: string; reason: string }[] = [];
            const onClose = (name: string, reason: string) => {
              calls.push({ name, reason });
              trace.push({ outerModal, innerModal, name, reason });
            };
            await React.act(async () =>
              fabric.renderer.render(
                <View testID="surface">
                  <PortalHost>
                    <NestedPopup
                      key={String(outerModal) + String(innerModal)}
                      modal={outerModal}
                      portal={id === "hosted-parent"}
                      onClose={onClose}
                    >
                      <NestedPopup inner modal={innerModal} onClose={onClose} />
                    </NestedPopup>
                  </PortalHost>
                </View>,
                surface,
                null,
                true,
              ),
            );
            popupTag = tag("popup");
            const child = tag("child");
            const initial = await request({ name: "settle" });
            expect(initial.observed).toMatchObject({ tag: popupTag, shown: true });
            expect(child).toBeDefined();
            const inner = await contact("child", "primary");
            expect(inner.down.hitPath).toContain(popupTag);
            expect(tag("child")).toBe(child);
            expect(tag("popup")).toBe(popupTag);
            expect(calls).toEqual([]);
            const [x, y, width, height] = bounds[popupTag!];
            await contact("popup", "primary", "up", [x + width - 12, y + height - 12]);
            expect(calls).toEqual([{ name: "child", reason: "outside-press" }]);
            expect(tag("child")).toBeUndefined();
            expect(tag("popup")).toBe(popupTag);
            const settled = await request({ name: "settle" });
            expect(settled.observed).toEqual(initial.observed);
            expect(settled.bounds[child!]).toBeUndefined();
          }
          return;
        }
        await React.act(async () => fabric.renderer.render(<Fixture />, surface, null, true));
        if (independentClick) {
          popupTag = tag("popup");
          const initial = await request({ name: "settle" });
          expect(initial.observed).toMatchObject({ tag: popupTag, shown: true });
          const outside = tag("outside")!;
          let activation: Frame;
          if (id === "1412") {
            const focused = await request({ name: "focus", tag: outside });
            expect(focused.focus).toBe(outside);
            const down = await request({ name: "key-down" });
            expect(down.input).toMatchObject({ source: 257, action: 0 });
            expect(down.events.some(({ type }) => type === "topClick")).toBe(false);
            expect(changes).toEqual([]);
            activation = await request({ name: "key-up" });
            expect(activation.input).toMatchObject({
              source: 257,
              action: 1,
              downTime: down.input!.downTime,
            });
          } else {
            const inside = await contact("editor", "primary");
            expect(inside.down.hitPath).toContain(popupTag);
            expect(inside.up.hitPath).toContain(popupTag);
            expect(inside.up.focus).toBe(tag("editor"));
            expect(inside.up.events.some(({ type }) => type === "topClick")).toBe(pointerEvents);
            expect(changes).toEqual([]);
            expect((await request({ name: "settle" })).observed).toEqual(initial.observed);
            if (preventOutside) {
              await request({ name: "view-click", tag: outside });
              expect(handler).toBe("outside click");
              expect(changes).toEqual([]);
              expect((await request({ name: "settle" })).observed).toEqual(initial.observed);
              preventOutside = false;
            }
            activation = await request({ name: "view-click", tag: outside });
            expect(activation.input).toMatchObject({ route: "view-click", tag: outside });
          }
          expect(activation.events.filter(({ type }) => type === "topClick")).toEqual([
            { tag: outside, type: "topClick", payload: { timeStamp: expect.any(Number) } },
          ]);
          expect(closeEvents).toEqual(["topClick"]);
          expect(changes).toEqual([
            {
              next: false,
              reason: "outside-press",
              canceled: false,
              handler: "outside click",
              sameEvent: true,
            },
          ]);
          await expectClosed();
          return;
        }
        if (invalidPress) {
          popupTag = tag("popup");
          const initial = await request({ name: "settle" });
          expect(initial.observed).toMatchObject({ tag: popupTag, shown: true });
          const outside: Point = [245, 230];
          const secondary = id === "1581" || id === "secondary-drag";
          const drag = id === "secondary-drag" || id === "finger-drag";
          const device = secondary ? "secondary" : "touch";
          const down = await request({ name: "down", device, point: outside, elapsed: 0 });
          expect(down.hitPath).not.toContain(popupTag);
          expect(down.input).toMatchObject({
            action: 0,
            source: secondary ? 8194 : 4098,
            tool: secondary ? 3 : 1,
            buttons: secondary ? 2 : 0,
          });
          expect(changes).toEqual([]);
          expect(down.events.find(({ type }) => type === "topTouchStart")?.nonPrimaryPress).toBe(
            secondary,
          );
          const endPoint: Point = drag ? [315, 230] : outside;
          if (drag) {
            const move = await request({ name: "move", device, point: endPoint, elapsed: 20 });
            expect(move.input).toMatchObject({
              action: 2,
              buttons: secondary ? 2 : 0,
              downTime: down.input!.downTime,
            });
            if (id === "finger-drag") {
              expect(changes).toMatchObject([
                { next: false, reason: "outside-press", canceled: false },
              ]);
              await request({ name: "up", device, point: endPoint, elapsed: 40 });
              expect(changes).toHaveLength(1);
              await expectClosed();
              return;
            }
            expect(changes).toEqual([]);
          }
          const release = await request({
            name: secondary ? "up" : "cancel",
            device,
            point: endPoint,
            elapsed: 40,
          });
          if (secondary) {
            expect(release.events.find(({ type }) => type === "topTouchEnd")?.nonPrimaryMouse).toBe(
              true,
            );
          }
          expect(release.input).toMatchObject({
            action: secondary ? 1 : 3,
            downTime: down.input!.downTime,
          });
          expect(changes).toEqual([]);
          expect((await request({ name: "settle" })).observed).toEqual(initial.observed);
          await request({ name: "down", device: "primary", point: outside, elapsed: 0 });
          expect(changes).toEqual([]);
          await request({ name: "up", device: "primary", point: outside, elapsed: 40 });
          expect(changes).toMatchObject([
            { next: false, reason: "outside-press", canceled: false },
          ]);
          await expectClosed();
          return;
        }
        if (intentionalMouse) {
          const outside: Point = [245, 230];
          popupTag = tag("popup");
          await request({ name: "settle" });
          expect(Boolean(popupTag)).toBe(!startsClosed);
          const startPoint = id === "1376" ? center("opener") : outside;
          const down = await request({
            name: "down",
            device: "primary",
            point: startPoint,
            elapsed: 0,
          });
          expect(down.input).toMatchObject({ source: 8194, tool: 3, action: 0, buttons: 1 });
          expect(
            down.events.find((event) => event.type === "topTouchStart")?.primaryPressRoute,
          ).toBe(pointerEvents ? 2 : 1);
          expect(down.events.some(({ type }) => type === "topPointerDown")).toBe(pointerEvents);
          if (id === "1361") {
            expect(tag("popup")).toBeUndefined();
            await React.act(async () => openFromOwner());
          }
          if (id === "1376") expect(down.hit).toBe(tag("opener"));
          popupTag = tag("popup");
          expect(popupTag).toBeDefined();
          const mounted = await request({ name: "settle" });
          expect(mounted.observed).toMatchObject({ tag: popupTag, shown: true });
          const ownerChanges: Pick<Change, "next" | "reason" | "canceled">[] = [];
          if (changesOpenSession || repeatsOpen) {
            await React.act(async () => {
              if (changesOpenSession) requestOpen(false);
              requestOpen(true);
            });
            if (changesOpenSession)
              ownerChanges.push({ next: false, reason: "none", canceled: false });
            ownerChanges.push({ next: true, reason: "none", canceled: false });
            expect((await request({ name: "settle" })).observed).toEqual(mounted.observed);
          }
          if (id === "1557") {
            await React.act(async () => disableEscape());
            expect((await request({ name: "settle" })).observed).toEqual(mounted.observed);
          }
          expect(changes).toMatchObject(ownerChanges);
          const up = await request({ name: "up", device: "primary", point: outside, elapsed: 40 });
          expect(up.input).toMatchObject({ action: 1, buttons: 0, downTime: down.input!.downTime });
          expect(up.hitPath).not.toContain(popupTag);
          const pointerDown = down.events.find(({ type }) => type === "topPointerDown");
          if (pointerEvents) {
            expect(pointerDown?.payload).toMatchObject({ pointerType: "mouse", button: 0 });
            expect(up.events.find(({ type }) => type === "topClick")?.payload).toMatchObject({
              pointerType: "mouse",
              pointerId: pointerDown!.payload.pointerId,
              button: 0,
            });
          }
          if (startsClosed || changesOpenSession) {
            expect(changes).toMatchObject(ownerChanges);
            expect((await request({ name: "settle" })).observed).toEqual(mounted.observed);
            const fresh = await request({
              name: "down",
              device: "primary",
              point: outside,
              elapsed: 0,
            });
            expect(fresh.hit).toBe(up.hit);
            expect(changes).toMatchObject(ownerChanges);
            await request({ name: "up", device: "primary", point: outside, elapsed: 40 });
          }
          expect(closeEvents).toEqual([pointerEvents ? "topClick" : "topTouchEnd"]);
          expect(changes).toMatchObject([
            ...ownerChanges,
            { next: false, reason: "outside-press", canceled: false },
          ]);
          await expectClosed();
          return;
        }
        popupTag = tag("popup");
        const initial = await request({ name: "settle" });
        expect(initial.observed).toMatchObject({ tag: popupTag, shown: true });
        if (outsidePressCase) {
          if (id === "outside-host") {
            await contact("sibling-outside", "primary");
            expect(changes).toEqual([]);
            expect((await request({ name: "settle" })).observed).toEqual(initial.observed);
          }
          const reference = await contact("reference", "primary");
          expect(changes).toEqual([]);
          // The editor belongs to the inline popup, without a Portal entry.
          const editor = await contact("editor", "primary");
          expect(changes).toEqual([]);
          expect(outsideChecks).toBe(0);
          // The original clicks the document body. Hit empty space in the
          // native underlay shared by the editor and reference.
          const point: Point = [245, 230];
          const down = await request({ name: "down", device: "primary", point, elapsed: 0 });
          const up = await request({ name: "up", device: "primary", point, elapsed: 40 });
          expect(down.input).toMatchObject({ source: 8194, tool: 3, action: 0, buttons: 1 });
          expect(up.input).toMatchObject({ action: 1, buttons: 0, downTime: down.input!.downTime });
          expect(reference.down.hitPath.slice(1)).toContain(down.hit);
          expect(editor.down.hitPath.slice(1)).toContain(down.hit);
          expect(down.hitPath).not.toContain(popupTag);
          expect(down.hit).toBe(up.hit);
          expect(outsideChecks).toBe(id === "415" || id === "704" ? 1 : 0);
          if (id === "415" || id === "656") {
            expect(changes).toEqual([]);
            expect((await request({ name: "settle" })).observed).toEqual(initial.observed);
          } else {
            expect(changes).toHaveLength(1);
            expect(changes[0]).toMatchObject({
              reason: "outside-press",
              next: false,
              canceled: false,
            });
            await expectClosed();
          }
          return;
        }
        if (id === "late-reference") {
          const point = center("reference");
          await request({ name: "down", device: "primary", point, elapsed: 0 });
          expect(changes).toEqual([]);
          await React.act(async () => enableReference!());
          await request({ name: "settle" });
          const up = await request({ name: "up", device: "primary", point, elapsed: 40 });
          if (pointerEvents) {
            expect(up.events).toContainEqual(
              expect.objectContaining({
                type: "topClick",
                tag: tag("reference"),
                payload: expect.objectContaining({ pointerType: "mouse", button: 0 }),
              }),
            );
          } else {
            expect(changes).toEqual([]);
            await click();
          }
          expect(changes).toEqual([
            {
              reason: "trigger-press",
              next: false,
              canceled: false,
              handler: "click",
              sameEvent: true,
            },
          ]);
          await expectClosed();
          return;
        }
        if (id === "409" || id === "accessibility" || id === "prevented-click") {
          await click(id === "accessibility" ? "accessibility-click" : "view-click");
          if (id === "prevented-click") {
            expect(changes).toEqual([]);
            expect(find("popup")).toBeDefined();
            callerPrevents = false;
            await click();
          }
          expect(changes).toEqual([
            {
              reason: "trigger-press",
              next: false,
              canceled: false,
              handler: "click",
              sameEvent: true,
            },
          ]);
          await expectClosed();
          return;
        }
        if (portaled) {
          for (const device of ["primary", "touch"] as const) {
            const child = await contact("portaled-button", device);
            expect(child.afterDown.open).toBe(true);
            expect(child.up.observed).toEqual(initial.observed);
            expect(find("portaled-button")).toBeDefined();
            expect(changes).toEqual([]);
          }
          expect(childClicks).toBeGreaterThanOrEqual(2);
          await contact("outside", id === "sibling-portal" && pointerEvents ? "primary" : "touch");
          expect(changes).toHaveLength(1);
          expect(changes[0].reason).toBe("outside-press");
          await expectClosed();
          return;
        }
        const { down, up, afterDown } = await contact(
          "reference",
          gesture === "secondary" ? "secondary" : id === "touch" ? "touch" : "primary",
          gesture === "canceled" ? "cancel" : "up",
        );
        expect(down.events.some(({ type }) => type === "topPointerDown")).toBe(pointerEvents);
        if (gesture === "secondary") {
          expect(up.events).toContainEqual(
            expect.objectContaining({ type: "topTouchEnd", nonPrimaryMouse: true }),
          );
          if (pointerEvents) {
            expect(up.events).toContainEqual(
              expect.objectContaining({
                type: "topClick",
                payload: expect.objectContaining({ pointerType: "mouse", button: 2 }),
              }),
            );
          }
          if (publicButton) expect(handlers.some(({ name }) => name === "responder")).toBe(true);
        }
        if (gesture === "prevented-down") {
          expect(handlers.some(({ name, prevented }) => name === "pointerdown" && prevented)).toBe(
            pointerEvents,
          );
        }
        const handlesDown = pointerEvents || (pressBridge && !baseline);
        if (gesture === "disabled") {
          expect(afterDown).toEqual({ open: true, changes: 0 });
          expect(changes).toEqual([]);
          expect((await request({ name: "settle" })).observed).toEqual(initial.observed);
        } else if (id === "403" || id === "touch" || (id === "raw-403" && handlesDown)) {
          const downDismisses = id !== "touch" && handlesDown;
          expect(afterDown).toEqual({ open: !downDismisses, changes: downDismisses ? 1 : 0 });
          expect(changes).toEqual([
            {
              reason: "trigger-press",
              next: false,
              canceled: false,
              handler: downDismisses ? (pointerEvents ? "pointerdown" : "touchstart") : "responder",
              sameEvent: true,
            },
          ]);
          await expectClosed();
        } else if (id === "raw-403") {
          expect(afterDown).toEqual({ open: true, changes: 0 });
          expect(up.events.map(({ type }) => type)).toEqual(["topTouchEnd"]);
          expect(changes).toEqual([]);
          await click();
          expect(changes).toHaveLength(1);
          expect(changes[0].handler).toBe("click");
          await expectClosed();
        } else if (id === "662") {
          expect(changes).toEqual([]);
          expect(referenceChecks).toBe(baseline && pointerEvents ? 2 : 1);
          expect(find("popup")).toBeDefined();
          expect((await request({ name: "settle" })).observed).toEqual(initial.observed);
        } else {
          if (!baseline) {
            const expected =
              (gesture === "veto" && (handlesDown || publicButton)) ||
              (gesture === "canceled" && handlesDown) ||
              (gesture === "prevented-down" && !pointerEvents && (pressBridge || publicButton)) ||
              (gesture === "prevented-start" && !handlesDown && publicButton);
            if (gesture === "veto" && handlesDown) {
              expect(afterDown).toEqual({ open: true, changes: 1 });
              expect(changes[0]).toMatchObject({
                handler: pointerEvents ? "pointerdown" : "touchstart",
                canceled: true,
                sameEvent: true,
              });
            }
            expect(changes).toHaveLength(expected ? 1 : 0);
            expect(Boolean(find("popup"))).toBe(!(expected && !veto));
          }
          if (find("popup")) {
            if (id === "button-veto" || id === "button-canceled") {
              const prior = changes.length;
              const next = await contact("reference", "touch");
              expect(next.afterDown).toEqual({ open: true, changes: prior });
              expect(changes).toHaveLength(prior + 1);
              expect(changes.at(-1)).toEqual({
                reason: "trigger-press",
                next: false,
                canceled: true,
                handler: "responder",
                sameEvent: true,
              });
            }
            veto = false;
            callerPrevents = false;
            const count = changes.length;
            await click();
            expect(changes).toHaveLength(count + 1);
            expect(changes.at(-1)).toEqual({
              reason: "trigger-press",
              next: false,
              canceled: false,
              handler: "click",
              sameEvent: true,
            });
            await expectClosed();
          } else {
            await expectClosed();
          }
        }
      } finally {
        write(id + "-trace", trace);
        write(id + "-" + step + "-send", { action: { name: "done" } });
      }
    },
    300_000,
  );
});
