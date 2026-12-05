import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { findNodeHandle, Pressable, Text, TextInput, View } from "react-native";
import {
  focusFixtureInput,
  nativeBubble,
  nativeOutsidePress,
  nativePublicHost,
  observeNativeBack,
  renderUnderPortalHost,
} from "#overlay-fixture";
import {
  dismissNativeOutside,
  getNativeDismissalStore,
  NativeOverlayContext,
  normalizeProp,
  useDismiss,
  useFloatingRootStore,
  type DismissOptions,
  type OnChange,
} from "#popup-focus-dismiss-fixture";
import stockKeys from "#popup-stock-ime-keys";

interface LayerProps {
  id?: string;
  defaultOpen?: boolean;
  options?: DismissOptions;
  onChange?: OnChange;
  children?: React.ReactNode;
}

function Layer({ id = "popup", defaultOpen = true, options, onChange, children }: LayerProps) {
  const [open, setOpen] = React.useState(defaultOpen);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      onChange?.(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  const interaction = useDismiss(store, options);
  return (
    <>
      <Pressable testID={id + "-open"} onPress={() => setOpen(true)}>
        <Text>Open {id}</Text>
      </Pressable>
      <View testID={id + "-reference"} {...interaction.reference} />
      {open && (
        <View testID={id} {...interaction.floating}>
          <NativeOverlayContext.Provider value={{ store, insideModal: false }}>
            {children}
          </NativeOverlayContext.Provider>
        </View>
      )}
    </>
  );
}

const opened = (id = "popup") => screen.getByTestId(id);
const closed = (id = "popup") => expect(screen.queryByTestId(id)).toBeNull();

async function key(id = "popup", fields: { key: string; ctrlKey?: boolean } = { key: "Escape" }) {
  return nativeBubble(opened(id), "onKeyDown", { nativeEvent: fields });
}

async function outside() {
  const owner = getNativeDismissalStore();
  if (!owner) throw new Error("No native dismissal owner");
  const event = new Event("click");
  await act(() => dismissNativeOutside(owner, event));
  return event;
}

function nested(outer?: DismissOptions, inner?: DismissOptions, onInnerChange?: OnChange) {
  return (
    <Layer id="outer" options={outer}>
      <Layer id="inner" options={inner} onChange={onInnerChange} />
    </Layer>
  );
}

function expectCloseRequest(change: jest.Mock, reason: string, event?: object) {
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenCalledWith(
    false,
    expect.objectContaining({ reason, ...(event && { event }) }),
  );
}

function PersistentImeDismiss({
  persistentEditor = false,
  onChange,
}: {
  persistentEditor?: boolean;
  onChange: OnChange;
}) {
  const [open, setOpen] = React.useState(true);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      onChange(next, details);
      setOpen(next);
    },
  });
  const interaction = useDismiss(store);
  return (
    <>
      <View {...interaction.reference}>
        {persistentEditor && <TextInput testID="ime-editor" />}
      </View>
      <Pressable onPress={() => setOpen(false)}>
        <Text>Close</Text>
      </Pressable>
      <Pressable onPress={() => setOpen(true)}>
        <Text>Open</Text>
      </Pressable>
      {open && (
        <View testID="popup" {...interaction.floating}>
          {!persistentEditor && <TextInput testID="ime-editor" />}
        </View>
      )}
    </>
  );
}

async function imeEscape(target: ReturnType<typeof opened>, isComposing?: boolean) {
  const nativeEvent = {
    ...(isComposing ? stockKeys.escapeWhileMarked : stockKeys.escapeAfterFinish),
    target: findNodeHandle(nativePublicHost(target)),
    ...(isComposing && { isComposing }),
  };
  const { defaultPrevented } = await nativeBubble(target, "onKeyDown", { nativeEvent });
  return { defaultPrevented, nativeEvent };
}

describe("useDismiss", () => {
  describe("default options", () => {
    it("dismisses with escape key", async () => {
      const change = jest.fn();
      await render(<Layer onChange={change} />);
      await key();
      closed();
      expectCloseRequest(change, "escape-key", { key: "Escape" });
    });

    it("does not dismiss with escape key if IME is active", async () => {
      const change = jest.fn();
      await render(<PersistentImeDismiss onChange={change} />);
      const input = screen.getByTestId("ime-editor");
      const blur = await focusFixtureInput(input);
      try {
        await fireEvent.changeText(input, "あ");
        const composing = await imeEscape(input, true);
        expect(composing.defaultPrevented).toBe(false);
        expect(change).not.toHaveBeenCalled();
        expect(opened()).toBeVisible();
        expect(TextInput.State.currentlyFocusedInput()).toBe(nativePublicHost(input));

        const ordinary = await imeEscape(input);
        expect(ordinary.defaultPrevented).toBe(true);
        closed();
        expectCloseRequest(change, "escape-key", ordinary.nativeEvent);
      } finally {
        await blur();
      }
    });

    it("does not dismiss with escape key while a composition spans a reopen", async () => {
      const change = jest.fn();
      await render(<PersistentImeDismiss persistentEditor onChange={change} />);
      const input = screen.getByTestId("ime-editor");
      const host = nativePublicHost(input);
      const blur = await focusFixtureInput(input);
      try {
        await fireEvent.press(screen.getByText("Close"));
        closed();
        await fireEvent.press(screen.getByText("Open"));
        expect(opened()).toBeVisible();
        expect(nativePublicHost(screen.getByTestId("ime-editor"))).toBe(host);
        expect(TextInput.State.currentlyFocusedInput()).toBe(host);

        const composing = await imeEscape(input, true);
        expect(composing.defaultPrevented).toBe(false);
        expect(opened()).toBeVisible();
        expect(change).not.toHaveBeenCalled();
      } finally {
        await blur();
      }
    });

    it("dismisses with escape key after closing during IME composition", async () => {
      const change = jest.fn();
      await render(<PersistentImeDismiss onChange={change} />);
      const input = screen.getByTestId("ime-editor");
      const host = nativePublicHost(input);
      const blur = await focusFixtureInput(input);
      try {
        await imeEscape(input, true);
        expect(opened()).toBeVisible();
        expect(change).not.toHaveBeenCalled();
        await fireEvent.press(screen.getByText("Close"));
        closed();
        expect(screen.queryByTestId("ime-editor")).toBeNull();
      } finally {
        await blur();
      }

      await fireEvent.press(screen.getByText("Open"));
      expect(opened()).toBeVisible();
      expect(nativePublicHost(screen.getByTestId("ime-editor"))).not.toBe(host);
      const ordinary = await imeEscape(opened(), false);
      expect(ordinary.defaultPrevented).toBe(true);
      closed();
      expectCloseRequest(change, "escape-key", ordinary.nativeEvent);
    });

    it("calls preventDefault on escape key dismiss", async () => {
      const change = jest.fn();
      const ancestor = jest.fn();
      await render(
        <View {...{ onKeyDown: ancestor }}>
          <Layer onChange={change} />
        </View>,
      );
      const event = await key();
      expect(event.defaultPrevented).toBe(true);
      closed();
      expectCloseRequest(change, "escape-key", { key: "Escape" });
      expect(ancestor).not.toHaveBeenCalled();
    });

    it("does not call preventDefault on escape key if close is canceled", async () => {
      const cancel = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>((_, details) =>
        details.cancel(),
      );
      const ancestor = jest.fn();
      await render(
        <View {...{ onKeyDown: ancestor }}>{nested(undefined, { bubbles: true }, cancel)}</View>,
      );
      const delivered = await key("inner");
      expect(delivered.defaultPrevented).toBe(false);
      expectCloseRequest(cancel, "escape-key");
      expect(opened("inner")).toBeVisible();
      expect(opened("outer")).toBeVisible();
      expect(ancestor).not.toHaveBeenCalled();
    });

    it("dismisses with outside pointer press", async () => {
      const change = jest.fn();
      await renderUnderPortalHost(
        <>
          <View testID="outside" />
          <Dialog.Root defaultOpen modal={false} onOpenChange={change}>
            <Dialog.Portal>
              <Dialog.Popup testID="popup">
                <Text>Popup</Text>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </>,
      );
      expect(opened()).toBeVisible();
      await nativeOutsidePress(opened());
      expect(opened()).toBeVisible();
      expect(change).not.toHaveBeenCalled();
      await nativeOutsidePress(screen.getByTestId("outside"));
      closed();
      expectCloseRequest(change, "outside-press");
    });

    it("dismisses with reference press", async () => {
      const change = jest.fn();
      await render(<Layer options={{ referencePress: () => true }} onChange={change} />);
      const reference = screen.getByTestId("popup-reference");
      for (const event of [
        { button: 2, pointerType: "mouse" },
        { button: 0, pointerType: "touch" },
      ]) {
        await nativeBubble(reference, "onPointerDown", { nativeEvent: event });
        expect(opened()).toBeVisible();
        expect(change).not.toHaveBeenCalled();
      }
      const primary = { button: 0, pointerType: "mouse" };
      await nativeBubble(reference, "onPointerDown", { nativeEvent: primary });
      closed();
      expectCloseRequest(change, "trigger-press", primary);

      await nativeBubble(reference, "onClick", { nativeEvent: { type: "click" } });
      expect(change).toHaveBeenCalledTimes(1);
    });

    it("dismisses with native click", async () => {
      const change = jest.fn();
      await render(<Layer options={{ referencePress: () => true }} onChange={change} />);
      const event = { type: "click" };
      await nativeBubble(screen.getByTestId("popup-reference"), "onClick", { nativeEvent: event });
      closed();
      expectCloseRequest(change, "trigger-press", event);
    });

    it("outsidePress function guard", async () => {
      const condition = jest.fn(() => false);
      const change = jest.fn();
      const { rerender } = await render(
        <Layer options={{ outsidePress: condition }} onChange={change} />,
      );
      const guarded = await outside();
      expect(condition).toHaveBeenCalledWith(guarded);
      expect(change).not.toHaveBeenCalled();
      expect(opened()).toBeVisible();
      await rerender(<Layer options={{ outsidePress: true }} onChange={change} />);
      const accepted = await outside();
      expectCloseRequest(change, "outside-press", accepted);
      closed();
    });
  });

  describe("options set to false", () => {
    it("does not dismiss with escape key", async () => {
      const change = jest.fn();
      await render(<Layer options={{ escapeKey: false }} onChange={change} />);
      await key();
      expect(opened()).toBeVisible();
      expect(change).not.toHaveBeenCalled();
      await outside();
      closed();
      expectCloseRequest(change, "outside-press");
    });

    it("does not dismiss with outside press", async () => {
      const change = jest.fn();
      await render(<Layer options={{ outsidePress: false }} onChange={change} />);
      await outside();
      expect(opened()).toBeVisible();
      expect(change).not.toHaveBeenCalled();
      await key();
      closed();
      expectCloseRequest(change, "escape-key");
    });

    it("does not dismiss with reference pointer down", async () => {
      const change = jest.fn();
      await render(<Layer options={{ referencePress: () => false }} onChange={change} />);
      const reference = screen.getByTestId("popup-reference");
      await nativeBubble(reference, "onPointerDown", { nativeEvent: { pointerType: "mouse" } });
      await nativeBubble(reference, "onClick", { nativeEvent: { type: "click" } });
      expect(opened()).toBeVisible();
      expect(change).not.toHaveBeenCalled();
      await key();
      closed();
    });

    it("outsidePress function guard", async () => {
      const condition = jest.fn(() => true);
      const change = jest.fn();
      await render(<Layer options={{ outsidePress: condition }} onChange={change} />);
      const event = await outside();
      expect(condition).toHaveBeenCalledWith(event);
      closed();
      expectCloseRequest(change, "outside-press", event);
    });

    it("does not dismiss when clicking portaled children", async () => {
      const change = jest.fn();
      const pressed = jest.fn();
      await renderUnderPortalHost(
        <>
          <Pressable testID="outside">
            <Text>Outside</Text>
          </Pressable>
          <Dialog.Root defaultOpen modal={false} onOpenChange={change}>
            <Dialog.Portal>
              <Dialog.Popup testID="popup">
                <Pressable testID="child" onPress={pressed}>
                  <Text>Child</Text>
                </Pressable>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </>,
      );
      await nativeOutsidePress(screen.getByTestId("child"));
      expect(pressed).toHaveBeenCalledTimes(1);
      expect(opened()).toBeVisible();
      expect(change).not.toHaveBeenCalled();
      await nativeOutsidePress(screen.getByTestId("outside"));
      closed();
    });
  });

  describe("prop: capture", () => {
    describe("normalizeProp", () => {
      it("undefined", () => {
        expect(normalizeProp()).toEqual({ escapeKey: false, outsidePress: true });
      });

      it("{}", () => {
        expect(normalizeProp({})).toEqual({ escapeKey: false, outsidePress: true });
      });

      it("when true", () => {
        expect(normalizeProp(true)).toEqual({ escapeKey: true, outsidePress: true });
      });

      it("when false", () => {
        expect(normalizeProp(false)).toEqual({ escapeKey: false, outsidePress: false });
      });

      it("{ escapeKey: true }", () => {
        expect(normalizeProp({ escapeKey: true })).toEqual({ escapeKey: true, outsidePress: true });
      });

      it("{ outsidePress: false }", () => {
        expect(normalizeProp({ outsidePress: false })).toEqual({
          escapeKey: false,
          outsidePress: false,
        });
      });
    });
  });

  describe("prop: bubbles", () => {
    describe("normalizeProp", () => {
      it("undefined", () => {
        expect(normalizeProp()).toEqual({ escapeKey: false, outsidePress: true });
      });

      it("when false", () => {
        expect(normalizeProp(false)).toEqual({ escapeKey: false, outsidePress: false });
      });

      it("{}", () => {
        expect(normalizeProp({})).toEqual({ escapeKey: false, outsidePress: true });
      });

      it("{ escapeKey: false }", () => {
        expect(normalizeProp({ escapeKey: false })).toEqual({
          escapeKey: false,
          outsidePress: true,
        });
      });

      it("{ outsidePress: false }", () => {
        expect(normalizeProp({ outsidePress: false })).toEqual({
          escapeKey: false,
          outsidePress: false,
        });
      });
    });

    describe("prop: bubbles.outsidePress", () => {
      it("when true", async () => {
        const requests = jest.fn();
        await render(
          <Layer id="outer" onChange={(open, details) => requests("outer", open, details.reason)}>
            <Layer
              id="inner"
              onChange={(open, details) => requests("inner", open, details.reason)}
            />
          </Layer>,
        );
        expect(opened("outer")).toBeVisible();
        expect(opened("inner")).toBeVisible();
        await outside();
        closed("inner");
        closed("outer");
        expect(requests.mock.calls).toEqual([
          ["inner", false, "outside-press"],
          ["outer", false, "outside-press"],
        ]);
      });

      it("when false", async () => {
        await render(
          nested({ bubbles: { outsidePress: false } }, { bubbles: { outsidePress: false } }),
        );
        await outside();
        closed("inner");
        expect(opened("outer")).toBeVisible();
        await outside();
        closed("outer");
      });

      it("mixed", async () => {
        await render(
          nested({ bubbles: { outsidePress: true } }, { bubbles: { outsidePress: false } }),
        );
        await outside();
        closed("inner");
        expect(opened("outer")).toBeVisible();
        await outside();
        closed("outer");
      });
    });

    describe("prop: bubbles.escapeKey", () => {
      it("when true", async () => {
        await render(nested({ bubbles: true }, { bubbles: true }));
        await key("inner");
        closed("inner");
        closed("outer");
      });

      it("when false", async () => {
        await render(nested({ bubbles: { escapeKey: false } }, { bubbles: { escapeKey: false } }));
        await key("inner");
        closed("inner");
        expect(opened("outer")).toBeVisible();
        await key("outer");
        closed("outer");
      });

      it("mixed", async () => {
        await render(nested({ bubbles: { escapeKey: true } }, { bubbles: { escapeKey: false } }));
        await key("inner");
        closed("inner");
        expect(opened("outer")).toBeVisible();
        await key("outer");
        closed("outer");
      });

      describe("when Escape reaches the document", () => {
        it("closes only the most recently opened layer", async () => {
          const back = observeNativeBack();
          await render(
            <Layer id="outer">
              <Layer id="inner" defaultOpen={false} />
            </Layer>,
          );
          const request = back.registeredRequest();
          await fireEvent.press(screen.getByTestId("inner-open"));
          expect(opened("inner")).toBeVisible();
          expect(await back.request(request)).toBe(true);
          closed("inner");
          expect(opened("outer")).toBeVisible();
          await back.request(request);
          closed("outer");
        });

        it("closes the layers below when the layers above bubble", async () => {
          const back = observeNativeBack();
          await render(
            <Layer id="outer">
              <Layer id="inner" defaultOpen={false} options={{ bubbles: { escapeKey: true } }} />
            </Layer>,
          );
          const request = back.registeredRequest();
          await fireEvent.press(screen.getByTestId("inner-open"));
          expect(opened("inner")).toBeVisible();
          await back.request(request);
          closed("inner");
          closed("outer");
        });

        it("handles the Escape again once the layer above closed", async () => {
          const back = observeNativeBack();
          await render(
            <>
              <Layer id="outer" options={{ outsidePress: false }} />
              <Layer id="inner" defaultOpen={false} />
            </>,
          );
          const request = back.registeredRequest();
          for (let i = 0; i < 2; i += 1) {
            await fireEvent.press(screen.getByTestId("inner-open"));
            expect(opened("inner")).toBeVisible();
            expect(await back.request(request)).toBe(true);
            closed("inner");
            expect(opened("outer")).toBeVisible();
          }
          await back.request(request);
          closed("outer");
        });
      });
    });
  });
});

describe("native dismissal routes", () => {
  it("consumes Android Back when a bubbling root accepts dismissal", async () => {
    const back = observeNativeBack();
    const change = jest.fn();
    await render(<Layer options={{ bubbles: true }} onChange={change} />);
    const request = back.registeredRequest();
    expect(await back.request(request)).toBe(true);
    closed();
    expectCloseRequest(change, "escape-key");
    expect(await back.request(request)).toBe(false);
  });

  it("prevents default for an accepted child Escape even if its parent vetoes", async () => {
    const cancel: OnChange = (_, details) => details.cancel();
    const outerChange = jest.fn(cancel);
    const innerChange = jest.fn();
    await render(
      <Layer id="outer" onChange={outerChange}>
        <Layer id="inner" options={{ bubbles: true }} onChange={innerChange} />
      </Layer>,
    );
    const event = await key("inner");
    expect(event.defaultPrevented).toBe(true);
    expectCloseRequest(innerChange, "escape-key");
    expectCloseRequest(outerChange, "escape-key");
    closed("inner");
    expect(opened("outer")).toBeVisible();
  });

  it("uses the explicit outside press bubble policy of a nested layer", async () => {
    await render(nested({ bubbles: { outsidePress: false } }, { bubbles: { outsidePress: true } }));
    await outside();
    closed("inner");
    closed("outer");
  });

  it("keeps both layers open when the child vetoes a bubbling outside press", async () => {
    const cancel = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>((_, details) =>
      details.cancel(),
    );
    await render(nested(undefined, undefined, cancel));
    const event = await outside();
    expectCloseRequest(cancel, "outside-press", event);
    expect(opened("inner")).toBeVisible();
    expect(opened("outer")).toBeVisible();
  });

  it("honors a public controlled Dialog veto before accepting the next Escape", async () => {
    const changes = jest.fn();
    function App() {
      const [open, setOpen] = React.useState(true);
      const [veto, setVeto] = React.useState(true);
      return (
        <>
          <View testID="outside" />
          <Pressable testID="allow" onPress={() => setVeto(false)}>
            <Text>Allow close</Text>
          </Pressable>
          <Dialog.Root
            open={open}
            modal={false}
            onOpenChange={(next, event) => {
              if (veto) event.cancel();
              changes(next, event.reason, event.isCanceled);
              if (!event.isCanceled) setOpen(next);
            }}
          >
            <Dialog.Portal>
              <Dialog.Popup testID="popup">
                <Text>Popup</Text>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </>
      );
    }
    await renderUnderPortalHost(<App />);
    await nativeOutsidePress(screen.getByTestId("outside"));
    expect(opened()).toBeVisible();
    expect(changes.mock.calls).toEqual([[false, "outside-press", true]]);
    await key();
    expect(opened()).toBeVisible();
    expect(changes.mock.calls).toEqual([
      [false, "outside-press", true],
      [false, "escape-key", true],
    ]);
    await fireEvent.press(screen.getByTestId("allow"));
    await key();
    closed();
    expect(changes.mock.calls).toEqual([
      [false, "outside-press", true],
      [false, "escape-key", true],
      [false, "escape-key", false],
    ]);
  });

  it("ignores a modified Escape and an Escape prevented by a native child", async () => {
    const change = jest.fn();
    const prevent = jest.fn((event) => event.preventDefault());
    await render(
      <Layer onChange={change}>
        <View testID="editor" {...{ onKeyDown: prevent }} />
      </Layer>,
    );
    await key("popup", { key: "Escape", ctrlKey: true });
    await key("editor");
    expect(prevent).toHaveBeenCalledTimes(1);
    expect(opened()).toBeVisible();
    expect(change).not.toHaveBeenCalled();
    await key();
    closed();
    expectCloseRequest(change, "escape-key");
  });
});
