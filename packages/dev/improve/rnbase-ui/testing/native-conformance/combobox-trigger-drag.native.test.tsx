import { Combobox } from "@rnbase-ui/react/combobox";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";

const { queryNativeRole, renderFixture } = require("#fixture");
const { collectionKeyEvent, waitForNativeTimer } = require("#collection-fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  expectComboboxHostFocus,
  flushComboboxFocus,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

type Measure = (x: number, y: number, width: number, height: number) => void;
type OpenChange = NonNullable<Combobox.Root.Props<string>["onOpenChange"]>;
type ValueChange = NonNullable<Combobox.Root.Props<string>["onValueChange"]>;
type InputChange = NonNullable<Combobox.Root.Props<string>["onInputValueChange"]>;
type RootOptions = Pick<
  Combobox.Root.Props<string>,
  "open" | "value" | "onOpenChange" | "onValueChange" | "onInputValueChange" | "onItemHighlighted"
>;
const anchor = { measureInWindow: (receive: Measure) => receive(100, 100, 100, 40) };
const host = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });

function Editor() {
  return <Combobox.Input testID="editor" ref={comboboxEditingRef("editor", true)} />;
}

function DragCombobox({ inside, ...props }: RootOptions & { inside: boolean }) {
  return (
    <Combobox.Root {...props}>
      {!inside && <Editor />}
      <Combobox.Trigger testID="trigger" ref={comboboxEditingRef("trigger", false)}>
        Open
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner anchor={anchor} testID="positioner">
          <Combobox.Popup testID="popup" ref={comboboxEditingRef("popup", false)}>
            {inside && <Editor />}
            <Combobox.List>
              <Combobox.Item value="alpha" testID="alpha" ref={comboboxEditingRef("alpha", false)}>
                Alpha
              </Combobox.Item>
              <Combobox.Item value="beta" testID="beta" ref={comboboxEditingRef("beta", false)}>
                Beta
              </Combobox.Item>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

type PointerFields = {
  pointerType?: "mouse" | "touch";
  pointerId?: number;
  isPrimary?: boolean;
  x?: number;
  y?: number;
};

async function pointer(
  id: string,
  type: "pointerDown" | "pointerMove" | "pointerUp",
  fields: PointerFields = {},
) {
  const target = host(id);
  const node = nativePublicHost(target);
  const {
    x = 150,
    y = id === "trigger" ? 120 : id === "alpha" ? 160 : 192,
    ...pointerFields
  } = fields;
  const event = collectionKeyEvent({
    target: node,
    currentTarget: node,
    pointerType: "mouse",
    pointerId: 1,
    isPrimary: true,
    button: 0,
    buttons: type === "pointerUp" ? 0 : 1,
    screenX: x,
    screenY: y,
    pageX: x,
    pageY: y,
    clientX: x,
    clientY: y,
    ...pointerFields,
  });
  event.type = event.nativeEvent.type = type.toLowerCase();
  if (type === "pointerDown" && target.props.onPointerDownCapture) {
    await fireEvent(target, "pointerDownCapture", event);
  }
  if (!event.propagationStopped) await fireEvent(target, type, event);
  await flushComboboxFocus();
  return event.nativeEvent;
}

async function press(id: string) {
  const target = host(id);
  const node = nativePublicHost(target);
  const y = id === "trigger" ? 120 : id === "alpha" ? 160 : 192;
  const event = collectionKeyEvent({ target: node, currentTarget: node, pageX: 150, pageY: y });
  event.type = event.nativeEvent.type = "press";
  await fireEvent(target, "press", event);
  await flushComboboxFocus();
  return event.nativeEvent;
}

async function openHeld() {
  const start = await pointer("trigger", "pointerDown");
  expect(host("trigger").props.accessibilityState.expanded).toBe(true);
  await fireEvent.layout(host("positioner"), { x: 100, y: 140, width: 100, height: 88 });
  expect(queryNativeRole("getByRole", "list")).toBeOnTheScreen();
  await waitForNativeTimer(20);
  await flushComboboxFocus();
  expectComboboxHostFocus(host("editor"), true);
  return start;
}

async function hover(id: "alpha" | "beta") {
  const event = await pointer(id, "pointerMove");
  await waitFor(() => expect(host(id)).toHaveProp("data-highlighted", ""));
  return event;
}

describe("<Combobox.Trigger />", () => {
  describe("drag selection", () => {
    async function verifyDrag(inside: boolean) {
      const order: string[] = [];
      const onOpenChange = jest.fn<void, Parameters<OpenChange>>((open, details) => {
        order.push(`${open}:${details.reason}`);
      });
      const onValueChange = jest.fn<void, Parameters<ValueChange>>((value, details) => {
        order.push(`${value}:${details.reason}`);
      });
      const onInputValueChange = jest.fn<void, Parameters<InputChange>>((value, details) => {
        order.push(`input ${value}:${details.reason}`);
      });
      const onItemHighlighted = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <DragCombobox
          inside={inside}
          onOpenChange={onOpenChange}
          onValueChange={onValueChange}
          onInputValueChange={onInputValueChange}
          onItemHighlighted={onItemHighlighted}
        />,
      );
      const start = await openHeld();
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press", event: start })],
      ]);
      const move = await hover("beta");
      expect(onItemHighlighted).toHaveBeenLastCalledWith(
        "beta",
        expect.objectContaining({ reason: "pointer", event: move }),
      );
      const release = await pointer("beta", "pointerUp");
      expect(onValueChange.mock.calls).toEqual([
        ["beta", expect.objectContaining({ reason: "item-press", event: release })],
      ]);
      expect(onOpenChange.mock.calls[1]).toEqual([
        false,
        expect.objectContaining({ reason: "item-press", event: release }),
      ]);
      if (inside) {
        expect(order).toEqual([
          "true:trigger-press",
          "input :none",
          "beta:item-press",
          "false:item-press",
        ]);
        expect(onInputValueChange.mock.calls).toEqual([
          ["", expect.objectContaining({ reason: "none" })],
        ]);
      } else {
        expect(order).toEqual([
          "true:trigger-press",
          "beta:item-press",
          "input beta:item-press",
          "false:item-press",
        ]);
        expect(onInputValueChange.mock.calls).toEqual([
          ["beta", expect.objectContaining({ reason: "item-press", event: release })],
        ]);
        expectComboboxHostFocus(host("editor"), true);
      }
      await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
    }

    it("commits selection when the input is outside the popup", async () => {
      await verifyDrag(false);
    });

    it("commits selection when the input is inside the popup and the pointer is released over an item", async () => {
      await verifyDrag(true);
    });

    it("does not double-commit when a non-primary touch lands on another item", async () => {
      const onValueChange = jest.fn();
      const onOpenChange = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <DragCombobox inside onValueChange={onValueChange} onOpenChange={onOpenChange} />,
      );
      await openHeld();
      await hover("alpha");
      await pointer("alpha", "pointerDown", { pointerType: "touch", pointerId: 2 });
      await pointer("beta", "pointerDown", {
        pointerType: "touch",
        pointerId: 3,
        isPrimary: false,
      });
      await pointer("alpha", "pointerUp");
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      const tap = await press("alpha");
      expect(onValueChange.mock.calls).toEqual([
        ["alpha", expect.objectContaining({ reason: "item-press", event: tap })],
      ]);
      expect(onOpenChange.mock.calls[1]).toEqual([
        false,
        expect.objectContaining({ reason: "item-press", event: tap }),
      ]);
    });

    it("commits a later drag-select onto an item whose earlier pointerdown never released", async () => {
      const onValueChange = jest.fn();
      const onOpenChange = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <DragCombobox inside={false} onValueChange={onValueChange} onOpenChange={onOpenChange} />,
      );
      const first = await openHeld();
      const alpha = nativePublicHost(host("alpha"));
      await pointer("alpha", "pointerDown", { pointerType: "touch", pointerId: 2 });
      const escape = await comboboxKeyDown(host("editor"), { key: "Escape" }, true);
      await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
      expect(onValueChange).not.toHaveBeenCalled();
      const reopened = await openHeld();
      expect(nativePublicHost(host("alpha")) === alpha).toBe(true);
      await hover("alpha");
      const release = await pointer("alpha", "pointerUp");
      expect(onValueChange.mock.calls).toEqual([
        ["alpha", expect.objectContaining({ reason: "item-press", event: release })],
      ]);
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press", event: first })],
        [false, expect.objectContaining({ reason: "escape-key", event: escape.nativeEvent })],
        [true, expect.objectContaining({ reason: "trigger-press", event: reopened })],
        [false, expect.objectContaining({ reason: "item-press", event: release })],
      ]);
    });

    it("ignores the release of an item press that Escape closed under the finger", async () => {
      const onValueChange = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <DragCombobox inside={false} onValueChange={onValueChange} />,
      );
      // Drive the responder itself. Fabric delivers the release to the hidden host, which
      // fireEvent would skip.
      const responder = async (type: "onResponderGrant" | "onResponderRelease") => {
        const target = host("alpha");
        const event = collectionKeyEvent({
          pageX: 150,
          pageY: 160,
          locationX: 1,
          locationY: 1,
          timestamp: Date.now(),
          touches: [],
          changedTouches: [],
        });
        event.currentTarget = event.target = nativePublicHost(target);
        event.persist = () => {};
        event.dispatchConfig = { registrationName: type };
        await act(() => target.props[type](event));
        await waitForNativeTimer(200);
        await flushComboboxFocus();
      };
      await openHeld();
      await responder("onResponderGrant");
      await comboboxKeyDown(host("editor"), { key: "Escape" }, true);
      await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
      await responder("onResponderRelease");
      expect(onValueChange).not.toHaveBeenCalled();
      // The next press on the same host selects as usual.
      await openHeld();
      await responder("onResponderGrant");
      await responder("onResponderRelease");
      expect(onValueChange).toHaveBeenCalledTimes(1);
    });

    it("does not commit selection if the pointer never hovers the item", async () => {
      const onValueChange = jest.fn();
      const onOpenChange = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <DragCombobox inside onValueChange={onValueChange} onOpenChange={onOpenChange} />,
      );
      await openHeld();
      expect(host("beta")).not.toHaveProp("data-highlighted");
      await pointer("beta", "pointerUp");
      await press("beta");
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(queryNativeRole("getByRole", "list")).toBeOnTheScreen();

      await pointer("beta", "pointerDown");
      await pointer("beta", "pointerUp");
      const deliberate = await press("beta");
      expect(onValueChange.mock.calls).toEqual([
        ["beta", expect.objectContaining({ reason: "item-press", event: deliberate })],
      ]);
    });

    it("honors controlled open and value vetoes on a native drag", async () => {
      let vetoOpen = true;
      let vetoValue = true;
      const onOpenChange = jest.fn();
      const onValueChange = jest.fn();

      function ControlledCombobox() {
        const [open, setOpen] = useState(false);
        const [value, setValue] = useState<string | null>(null);
        return (
          <DragCombobox
            inside
            open={open}
            value={value}
            onOpenChange={(next, details) => {
              onOpenChange(next, details);
              if (next && vetoOpen) details.cancel();
              if (!details.isCanceled) setOpen(next);
            }}
            onValueChange={(next, details) => {
              onValueChange(next, details);
              if (vetoValue) details.cancel();
              if (!details.isCanceled) setValue(next);
            }}
          />
        );
      }

      await renderComboboxEditing(renderFixture, <ControlledCombobox />);
      const blockedOpen = await pointer("trigger", "pointerDown");
      await pointer("trigger", "pointerUp");
      await press("trigger");
      expect(onOpenChange.mock.calls).toEqual([
        [
          true,
          expect.objectContaining({
            reason: "trigger-press",
            isCanceled: true,
            event: blockedOpen,
          }),
        ],
      ]);
      expect(queryNativeRole("queryByRole", "list")).toBeNull();

      vetoOpen = false;
      await openHeld();
      await hover("beta");
      const blockedValue = await pointer("beta", "pointerUp");
      await press("beta");
      expect(onValueChange.mock.calls).toEqual([
        [
          "beta",
          expect.objectContaining({ reason: "item-press", isCanceled: true, event: blockedValue }),
        ],
      ]);
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(queryNativeRole("getByRole", "list")).toBeOnTheScreen();

      vetoValue = false;
      await pointer("beta", "pointerDown");
      await pointer("beta", "pointerUp");
      const accepted = await press("beta");
      expect(onValueChange).toHaveBeenCalledTimes(2);
      expect(onValueChange).toHaveBeenLastCalledWith(
        "beta",
        expect.objectContaining({
          reason: "item-press",
          isCanceled: false,
          event: accepted,
        }),
      );
      expect(onOpenChange).toHaveBeenCalledTimes(3);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "item-press", event: accepted }),
      );
    });
  });
});
