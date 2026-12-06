import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text, TextInput, View } from "react-native";
import { focusFixtureInput, nativeBubble, nativePublicHost } from "#overlay-fixture";
import type { FocusOption, Host, Interaction, OnChange } from "#popup-focus-dismiss-fixture";
import {
  FloatingFocusManager,
  NativeInitialFocusContext,
  deliverFocus,
  expectRequests,
  holdFrames,
  observeFocusRequests,
  privateNative,
  useDismiss,
  useFloatingRootStore,
  useNativeOverlayFocusOwner,
  useRestoreNativePopupFocusOnRemoval,
} from "#floating-focus-replay-fixture";

const { useClick } = privateNative<{
  useClick: (store: ReturnType<typeof useFloatingRootStore>) => {
    reference?: { onClick?: (event: unknown) => void };
  };
}>("utils/popups/interactions/useClick.native.js");

interface FocusAppProps {
  modal?: boolean;
  init?: Interaction;
  initialFocus?: FocusOption;
  finalFocus?: FocusOption;
  explicitReturnFocus?: boolean;
  unmountManagerWhenClosed?: boolean;
  autoFocus?: boolean;
  children?: React.ReactNode;
  removeEditor?: boolean;
  removeTriggerOnClose?: boolean;
  referenceRef?: React.RefObject<Host | null>;
  restorePopup?: boolean;
  onOpenChange?: OnChange;
  onReferencePress?: (event: object) => void;
}

function FocusApp({
  modal = true,
  init = "keyboard",
  initialFocus,
  finalFocus,
  explicitReturnFocus,
  unmountManagerWhenClosed,
  autoFocus,
  children,
  removeEditor,
  removeTriggerOnClose,
  referenceRef,
  restorePopup,
  onOpenChange,
  onReferencePress,
}: FocusAppProps) {
  const [open, setOpen] = React.useState(false);
  const [removed, setRemoved] = React.useState(false);
  const [candidates] = React.useState(() => new Set<Host>());
  const editor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      onOpenChange?.(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  useNativeOverlayFocusOwner(store, open);
  const { restoreAfterRemoval } = useRestoreNativePopupFocusOnRemoval(store, false);
  const click = useClick(store);
  const dismiss = useDismiss(store);
  const anchor = React.useCallback(
    (node: Host | null) => {
      if (referenceRef) referenceRef.current = node;
      store.update({ anchorElement: node });
    },
    [store, referenceRef],
  );
  const popup = React.useCallback(
    (node: Host | null) => store.update({ positionerElement: node }),
    [store],
  );
  return (
    <>
      {!(removeTriggerOnClose && removed) && (
        <Pressable
          testID="reference"
          ref={anchor}
          onPress={(event) => {
            onReferencePress?.(event.nativeEvent);
            click.reference?.onClick?.(event);
          }}
        />
      )}
      {removeTriggerOnClose ? (
        <Button testID="fallback">Fallback</Button>
      ) : (
        <>
          <Pressable testID="close" onPress={() => setOpen(false)} />
          <TextInput testID="fallback" />
        </>
      )}
      <Text testID="open-state">{String(open)}</Text>
      <NativeInitialFocusContext.Provider value={candidates}>
        {(!unmountManagerWhenClosed || open) && (
          <FloatingFocusManager
            store={store}
            modal={modal}
            initialFocus={removeEditor ? editor : initialFocus}
            initialFocusCandidates={candidates}
            returnFocus={finalFocus}
            explicitReturnFocus={explicitReturnFocus}
            openInteractionType={init}
          >
            {open && (
              <View
                ref={popup}
                testID="floating"
                {...dismiss.floating}
                {...(restorePopup && { onPointerDown: restoreAfterRemoval })}
              >
                <Button testID="disabled" disabled>
                  Disabled
                </Button>
                {autoFocus && <Input testID="input" autoFocus />}
                {children}
                {removeTriggerOnClose ? (
                  <Button
                    testID="one"
                    onClick={() => {
                      setRemoved(true);
                      setOpen(false);
                    }}
                  >
                    Remove
                  </Button>
                ) : (
                  <>
                    <Button testID="one">close</Button>
                    <Button testID="two">confirm</Button>
                  </>
                )}
                {removeEditor && !removed && (
                  <TextInput ref={editor} testID="editor" onPointerDown={() => setRemoved(true)} />
                )}
              </View>
            )}
          </FloatingFocusManager>
        )}
      </NativeInitialFocusContext.Provider>
    </>
  );
}

const node = (id: string) => screen.getByTestId(id);

async function toggle(event: object = { type: "click", pointerType: "mouse", detail: 1 }) {
  return fireEvent.press(node("reference"), {
    nativeEvent: event,
    currentTarget: nativePublicHost(node("reference")),
  });
}

async function escape(event: object = { type: "keydown", key: "Escape" }) {
  return nativeBubble(node("floating"), "onKeyDown", { key: "Escape", nativeEvent: event });
}

async function focusEditor(id: string) {
  const blur = await focusFixtureInput(node(id));
  await deliverFocus(node(id));
  return blur as () => Promise<void>;
}

describe("FloatingFocusManager", () => {
  describe("JSDOM-only coverage", () => {
    describe("prop: initialFocus", () => {
      it("default behavior focuses first tabbable element", async () => {
        const requests = observeFocusRequests();
        await render(<FocusApp />);
        await toggle();
        expect(node("disabled")).toBeDisabled();
        await waitFor(() => expectRequests(requests, "one"));
      });

      it("default behavior focuses the checked radio in a named group", async () => {
        const requests = observeFocusRequests();
        await render(
          <FocusApp>
            <RadioGroup defaultValue="checked" name="group">
              <Radio.Root value="unchecked" testID="radio-one" />
              <Radio.Root value="checked" testID="radio-two" />
            </RadioGroup>
          </FocusApp>,
        );
        await toggle();
        expect(node("radio-one")).not.toBeChecked();
        expect(node("radio-two")).toBeChecked();
        await waitFor(() => expectRequests(requests, "radio-two"));
      });

      it("respects autoFocus", async () => {
        const requests = observeFocusRequests();
        const frames = holdFrames();
        await render(
          <PortalHost>
            <FocusApp autoFocus />
          </PortalHost>,
        );
        await toggle();

        const input = node("input");
        expect(input).toHaveProp("autoFocus", true);
        const blur = await focusEditor("input");
        await frames.next();

        expect(TextInput.State.currentlyFocusedInput()).toBe(nativePublicHost(input));
        expectRequests(requests);
        await blur();
      });

      it("focuses without a frame delay when a screen reader press opens it", async () => {
        const requests = observeFocusRequests();
        const frames = holdFrames();
        const changed = jest.fn();
        await render(
          <React.StrictMode>
            <PortalHost>
              <Dialog.Root onOpenChange={changed}>
                <Dialog.Trigger testID="reference">Open</Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Popup testID="floating">
                    <Button testID="one">First</Button>
                    <Button testID="two">Second</Button>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </PortalHost>
          </React.StrictMode>,
        );
        const activation = { actionName: "activate" };
        await fireEvent(node("reference"), "accessibilityAction", { nativeEvent: activation });
        expect(node("floating")).toBeVisible();
        expect(changed.mock.calls[0]?.[1].event).toBe(activation);
        expectRequests(requests, "one");
        await frames.next();
        expectRequests(requests, "one");
      });

      it("keeps the frame delay for a real mouse press", async () => {
        const requests = observeFocusRequests();
        const frames = holdFrames();
        const changed = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
        const mouse = { type: "click", pointerType: "mouse", detail: 1, button: 0 };
        const delivered = jest.fn();
        await render(<FocusApp init="mouse" onOpenChange={changed} onReferencePress={delivered} />);
        await toggle(mouse);
        expect(delivered.mock.lastCall?.[0]).toEqual(expect.objectContaining(mouse));
        expect(changed.mock.calls[0]?.[1].event).toBe(delivered.mock.lastCall?.[0]);
        expectRequests(requests);
        expect(frames.pending.size).toBe(1);
        await frames.next();
        expectRequests(requests, "one");
      });
    });

    describe("prop: returnFocus", () => {
      async function checkRemovedReference(modal: boolean) {
        const requests = observeFocusRequests();
        const frames = holdFrames();
        const referenceRef = React.createRef<Host>();
        await render(
          <PortalHost>
            <FocusApp
              modal={modal}
              referenceRef={referenceRef}
              removeTriggerOnClose
              unmountManagerWhenClosed
            />
          </PortalHost>,
        );
        const fallback = nativePublicHost(node("fallback"));
        const reference = nativePublicHost(node("reference"));
        // The renderer mock lacks Fabric's isConnected getter. React clears its ref on detach.
        Object.defineProperty(reference, "isConnected", {
          configurable: true,
          get: () => referenceRef.current === reference,
        });
        expect(referenceRef.current).toBe(reference);
        await toggle();
        await frames.next();
        expectRequests(requests, "one");
        requests.mockClear();
        await fireEvent(node("one"), "click", { nativeEvent: { type: "click" } });
        expect(referenceRef.current).toBeNull();
        expect(screen.queryByTestId("reference")).toBeNull();
        expect(screen.queryByTestId("floating")).toBeNull();
        await frames.next();
        await frames.next();
        expect(requests.mock.calls.some(([target]) => target === reference)).toBe(false);
        expect(nativePublicHost(screen.getByRole("button", { name: "Fallback" }))).toBe(fallback);
      }

      it("preserves tabbable context next to reference element if removed (modal)", () =>
        checkRemovedReference(true));
      it("preserves tabbable context next to reference element if removed (non-modal)", () =>
        checkRemovedReference(false));
    });

    describe("prop: disabled", () => {
      it("uses the latest explicitReturnFocus value without moving focus while open", async () => {
        const requests = observeFocusRequests();
        const frames = holdFrames();
        const { rerender } = await render(
          <FocusApp modal={false} unmountManagerWhenClosed explicitReturnFocus />,
        );
        await toggle();
        await frames.next();
        expectRequests(requests, "one");
        requests.mockClear();
        await rerender(
          <FocusApp modal={false} unmountManagerWhenClosed explicitReturnFocus={false} />,
        );
        expectRequests(requests);
        await fireEvent.press(node("close"));
        await frames.next();
        await frames.next();
        expect(screen.queryByTestId("floating")).toBeNull();
        expectRequests(requests);
      });

      it("preserves keyboard close modality when reopening before focus restoration", async () => {
        const requests = observeFocusRequests();
        const frames = holdFrames();
        const changed = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
        const finalFocus = jest.fn(() => true);
        await render(<FocusApp finalFocus={finalFocus} onOpenChange={changed} />);
        await toggle();
        await frames.next();
        expectRequests(requests, "one");

        requests.mockClear();
        const firstEscape = { type: "keydown", key: "Escape" };
        await escape(firstEscape);
        expect(changed.mock.lastCall?.[1].event).toBe(firstEscape);
        await frames.next();
        expectRequests(requests);
        expect(finalFocus).not.toHaveBeenCalled();
        const [deferred] = frames.pending.keys();
        expect(deferred).toEqual(expect.any(Number));
        await toggle();
        expect(frames.cancel).toHaveBeenCalledWith(deferred);
        await frames.next();
        expect(node("open-state")).toHaveTextContent("true");
        expectRequests(requests, "one");
        expect(finalFocus).not.toHaveBeenCalled();

        requests.mockClear();
        const nextEscape = { type: "keydown", key: "Escape" };
        await escape(nextEscape);
        expect(changed.mock.lastCall?.[1].event).toBe(nextEscape);
        await frames.next();
        expectRequests(requests);
        await frames.next();
        expectRequests(requests, "reference");
        expect(finalFocus.mock.calls).toEqual([["keyboard"]]);
      });
    });
  });

  describe("prop: restoreFocus", () => {
    async function removeFocusedEditor(restorePopup: boolean) {
      const requests = observeFocusRequests();
      const frames = holdFrames();
      await render(
        <PortalHost>
          <FocusApp removeEditor restorePopup={restorePopup} />
        </PortalHost>,
      );
      await toggle();
      await frames.next();
      expectRequests(requests, "editor");
      const blur = await focusEditor("editor");
      requests.mockClear();
      const editor = node("editor");
      const input = nativePublicHost(editor);
      // Fabric supplies connectivity. Let the renderer mock reflect the actual child detach.
      Object.defineProperty(input, "isConnected", {
        configurable: true,
        get: () => screen.queryByTestId("editor") !== null,
      });
      const popup = node("floating");
      const pointer = { type: "pointerdown", pointerType: "mouse" };
      await nativeBubble(editor, "onPointerDown", { nativeEvent: pointer });
      if (restorePopup) expect(frames.pending.size).toBe(1);
      await blur();
      expect(screen.queryByTestId("editor")).toBeNull();
      expect(input.isConnected).toBe(false);
      expectRequests(requests);
      return { popup, requests, frames };
    }

    it("false: does not restore focus to nearest tabbable element if currently focused element is removed", async () => {
      const { requests, frames } = await removeFocusedEditor(false);
      await frames.next();
      expectRequests(requests);
      expect(TextInput.State.currentlyFocusedInput()).toBeNull();
    });

    it("popup: keeps focus that moved elsewhere before the deferred re-focus", async () => {
      const { requests, frames } = await removeFocusedEditor(true);
      const blur = await focusEditor("fallback");
      await frames.next();
      expectRequests(requests);
      expect(TextInput.State.currentlyFocusedInput()).toBe(nativePublicHost(node("fallback")));
      await blur();
    });

    it("popup: re-focuses the popup when focus is still lost on the next frame", async () => {
      const { popup, requests, frames } = await removeFocusedEditor(true);
      expect(TextInput.State.currentlyFocusedInput()).toBeNull();
      await frames.next();
      expectRequests(requests, "floating");
      expect(node("floating")).toBe(popup);
    });
  });
});

describe("native radio initial focus", () => {
  it("keeps a preceding control ahead of the checked radio", async () => {
    const requests = observeFocusRequests();
    await render(
      <FocusApp>
        <RadioGroup defaultValue="checked" name="group">
          <Radio.Root value="unchecked" testID="radio-one" />
          <Button testID="middle">Middle</Button>
          <Radio.Root value="checked" testID="radio-two" />
        </RadioGroup>
      </FocusApp>,
    );
    await toggle();
    await waitFor(() => expectRequests(requests, "middle"));
  });

  it("keeps an eligible radio ahead of the checked selection in another group", async () => {
    const requests = observeFocusRequests();
    await render(
      <FocusApp>
        <RadioGroup defaultValue="disabled" name="first">
          <Radio.Root value="enabled" testID="first-enabled" />
          <Radio.Root value="disabled" disabled testID="first-disabled" />
        </RadioGroup>
        <RadioGroup defaultValue="checked" name="second">
          <Radio.Root value="unchecked" testID="second-unchecked" />
          <Radio.Root value="checked" testID="second-checked" />
        </RadioGroup>
      </FocusApp>,
    );
    await toggle();
    expect(node("first-disabled")).toBeChecked();
    expect(node("first-disabled")).toBeDisabled();
    expect(node("second-checked")).toBeChecked();
    await waitFor(() => expectRequests(requests, "first-enabled"));
  });
});
