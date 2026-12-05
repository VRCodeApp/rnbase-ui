import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TextInput, View } from "react-native";
import {
  deliverFocus,
  expectRequests,
  holdFrames,
  observeFocusRequests,
} from "#floating-focus-replay-fixture";
import {
  flushOverlayCloseFocus,
  focusFixtureInput,
  nativeBubble,
  nativePublicHost,
  placeNestedFixturePopover,
} from "#overlay-fixture";

const hidden = { includeHiddenElements: true };
const hideButton = () => screen.getByTestId("hide-button", hidden);

type InitialFocus = "button" | "editor" | false;

function Example({ focus, open }: { focus?: InitialFocus | undefined; open: boolean }) {
  const [concealed, setConcealed] = React.useState(false);
  const popup = React.useRef<React.ComponentRef<typeof Popover.Popup>>(null);
  const button = React.useRef<React.ComponentRef<typeof Button>>(null);
  const editor = React.useRef<React.ComponentRef<typeof Input>>(null);
  const connectPopup = React.useCallback((host: typeof popup.current) => {
    popup.current = host;
    if (!host || typeof Reflect.get(host, "contains") === "function") return;
    // Renderer hosts lack Fabric ancestry. The committed refs are available
    // even when Testing Library has not published this render to screen.
    Object.defineProperty(host, "contains", {
      configurable: true,
      value: (target: unknown) =>
        target === host ||
        (target != null &&
          popup.current === host &&
          (target === button.current || target === editor.current)),
    });
  }, []);
  const connectButton = React.useCallback((host: typeof button.current) => {
    button.current = host;
    if (host) {
      Object.defineProperty(host, "isConnected", {
        configurable: true,
        get: () => button.current === host,
      });
    }
  }, []);
  return (
    <Popover.Root open={open}>
      <Popover.Trigger>Open</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner testID="popup-positioner">
          <Popover.Popup
            ref={connectPopup}
            testID="popup"
            initialFocus={focus === "button" ? button : focus === "editor" ? editor : focus}
          >
            <Button
              ref={connectButton}
              testID="hide-button"
              style={{ display: concealed ? "none" : undefined }}
              onPress={() => setConcealed(true)}
            >
              Hide
            </Button>
            <Input ref={editor} testID="editor" />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

async function openPopover(focus?: InitialFocus) {
  const requests = observeFocusRequests();
  const accepted = jest.fn();
  const fixture = (open: boolean) => (
    <PortalHost onFocusCapture={(event) => accepted(event.target)}>
      <Example focus={focus} open={open} />
    </PortalHost>
  );
  const view = await render(fixture(true));
  const place = () => placeNestedFixturePopover("Open", "popup", view);
  await place();
  return {
    requests,
    accepted,
    popup: nativePublicHost(view.getByTestId("popup")),
    button: nativePublicHost(view.getByTestId("hide-button", hidden)),
    view,
    place,
    rerender: (open = true) => view.rerender(fixture(open)),
  };
}

async function hideFocusedButton(button: ReturnType<typeof nativePublicHost>) {
  const target = hideButton();
  const pointer = { pointerType: "mouse", button: 0 };
  await nativeBubble(target, "onPointerDown", { nativeEvent: pointer });
  await nativeBubble(target, "onPointerUp", { nativeEvent: pointer });
  await fireEvent.press(target);
  const concealed = hideButton();
  expect(nativePublicHost(concealed) === button).toBe(true);
  expect(button.isConnected).toBe(true);
  expect(concealed).toHaveStyle({ display: "none" });
  expect(concealed).not.toBeVisible();
  // Fabric supplies this blur when the visible, focused host stops accepting focus.
  await nativeBubble(concealed, "onBlurCapture", { nativeEvent: {} });
  await nativeBubble(concealed, "onBlur", { nativeEvent: {} });
}

describe("<Popover.Popup />", () => {
  it("focuses the popup when the active element becomes display:none", async () => {
    const { requests, accepted, popup, button } = await openPopover();
    await waitFor(() => expectRequests(requests, "hide-button"));
    await deliverFocus(hideButton());
    expect(accepted.mock.lastCall?.[0] === button).toBe(true);

    requests.mockClear();
    const imperativeFocus = jest.spyOn(popup, "focus");
    const focusCallsBeforeHide = imperativeFocus.mock.contexts.length;
    const frames = holdFrames();
    await hideFocusedButton(button);
    await frames.next();
    expectRequests(requests, "popup");
    const focusCalls = imperativeFocus.mock.contexts.slice(focusCallsBeforeHide);
    expect(focusCalls).toHaveLength(1);
    expect(focusCalls[0] === popup).toBe(true);
    expect(nativePublicHost(screen.getByTestId("popup")) === popup).toBe(true);
    await deliverFocus(screen.getByTestId("popup"));
    expect(accepted.mock.lastCall?.[0] === popup).toBe(true);
  });
});

describe("native Popover hidden focus controls", () => {
  it("honors explicit initial focus suppression on an initially open Popover", async () => {
    const { requests } = await openPopover(false);
    await flushOverlayCloseFocus();
    expectRequests(requests);
  });

  it("preserves the popup focus fallback on a later controlled reopen", async () => {
    const frames = holdFrames();
    const { requests, button, popup, view, place, rerender } = await openPopover();
    // An unrelated render replaces screen while this popup's opening frame is pending.
    await render(<View testID="unrelated-render" />);
    expect(screen.getByTestId("unrelated-render")).toBeVisible();
    expect(screen.queryByTestId("popup", hidden)).toBeNull();
    await frames.next();
    expect(requests.mock.calls).toHaveLength(1);
    expect(requests.mock.lastCall?.[0] === button).toBe(true);
    expect(requests.mock.lastCall?.[1]).toBe("focus");

    await rerender(false);
    await waitFor(() => expect(view.queryByTestId("popup", hidden)).toBeNull());
    expect(button.isConnected).toBe(false);
    await frames.next();
    await frames.next();

    requests.mockClear();
    await rerender(true);
    await place();
    const reopened = nativePublicHost(view.getByTestId("popup"));
    expect(reopened === popup).toBe(false);
    await frames.next();
    expect(requests.mock.calls).toHaveLength(1);
    expect(requests.mock.lastCall?.[0] === reopened).toBe(true);
    expect(requests.mock.lastCall?.[1]).toBe("focus");
  });

  it("recovers the popup only when the mounted button becomes hidden", async () => {
    const { requests, accepted, popup, button, rerender } = await openPopover("button");
    await waitFor(() => expectRequests(requests, "hide-button"));
    await deliverFocus(hideButton());
    requests.mockClear();
    const frames = holdFrames();

    await rerender();
    await rerender();
    await frames.next();
    expectRequests(requests);
    expect(hideButton()).toBeVisible();
    expect(nativePublicHost(hideButton()) === button).toBe(true);
    expect(accepted.mock.lastCall?.[0] === button).toBe(true);

    await hideFocusedButton(button);
    await frames.next();
    expectRequests(requests, "popup");
    await deliverFocus(screen.getByTestId("popup"));
    requests.mockClear();
    await rerender();
    await frames.next();
    expectRequests(requests);
    expect(accepted.mock.lastCall?.[0] === popup).toBe(true);
  });

  it("preserves caller-owned editor focus while the other button hides", async () => {
    const { requests, accepted, rerender } = await openPopover("editor");
    await waitFor(() => expectRequests(requests, "editor"));
    const editor = screen.getByTestId("editor");
    const release = await focusFixtureInput(editor);
    await deliverFocus(editor);
    const host = nativePublicHost(editor);
    requests.mockClear();
    const frames = holdFrames();

    await fireEvent.press(hideButton());
    expect(hideButton()).toHaveStyle({ display: "none" });
    await rerender();
    await frames.next();
    expectRequests(requests);
    expect(TextInput.State.currentlyFocusedInput() === host).toBe(true);
    expect(accepted.mock.lastCall?.[0] === host).toBe(true);
    await release();
  });

  it("cancels recovery when the editor accepts focus before the frame", async () => {
    const { requests, button } = await openPopover("button");
    await waitFor(() => expectRequests(requests, "hide-button"));
    await deliverFocus(hideButton());
    requests.mockClear();
    const frames = holdFrames();
    await hideFocusedButton(button);

    const editor = screen.getByTestId("editor");
    const release = await focusFixtureInput(editor);
    await deliverFocus(editor);
    await frames.next();
    expectRequests(requests);
    expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(editor)).toBe(true);
    await release();
  });
});
