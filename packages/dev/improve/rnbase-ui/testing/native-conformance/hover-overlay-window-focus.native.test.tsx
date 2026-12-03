import { PortalHost } from "@rnbase-ui/react/host";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { AppState, Platform, TextInput, type AppStateStatus } from "react-native";
import { nativeBubble, nativeClock, nativeEscape, nativePublicHost } from "#overlay-fixture";

nativeClock.withFakeTimers();

type AppEvent = Parameters<typeof AppState.addEventListener>[0];
type Overlay = "Tooltip" | "PreviewCard";
const currentState = Object.getOwnPropertyDescriptor(AppState, "currentState");

beforeEach(() => {
  Object.defineProperty(AppState, "currentState", { configurable: true, value: "active" });
});
afterEach(() => {
  if (currentState) {
    Object.defineProperty(AppState, "currentState", currentState);
  } else {
    Reflect.deleteProperty(AppState, "currentState");
  }
});

function observeWindow(platform: "ios" | "android") {
  jest.replaceProperty(Platform, "OS", platform);
  const listeners = new Map<AppEvent, Set<(state: AppStateStatus) => void>>();
  const subscribe = jest
    .spyOn(AppState, "addEventListener")
    .mockClear()
    .mockImplementation((event, listener) => {
      const handlers = listeners.get(event) ?? new Set();
      listeners.set(event, handlers);
      handlers.add(listener);
      return { remove: jest.fn(() => handlers.delete(listener)) };
    });
  return {
    subscriptions: subscribe.mock.results,
    emit: (event: AppEvent, state: AppStateStatus = "active") =>
      act(() => {
        for (const listener of listeners.get(event) ?? []) {
          listener(state);
        }
      }),
  };
}

async function renderOverlay(overlay: Overlay) {
  const { Root, Trigger, Portal, Positioner, Popup } =
    overlay === "Tooltip" ? Tooltip : PreviewCard;
  const onFocus = jest.fn();
  const onOpenChange = jest.fn();
  const view = await render(
    <PortalHost>
      <Root onOpenChange={onOpenChange}>
        <Trigger delay={0} onFocus={onFocus} {...(overlay === "PreviewCard" && { href: "#" })}>
          Trigger
        </Trigger>
        <Portal>
          <Positioner>
            <Popup testID="popup">Content</Popup>
          </Positioner>
        </Portal>
      </Root>
      <TextInput testID="outside" />
    </PortalHost>,
  );
  const trigger = screen.getByRole(overlay === "Tooltip" ? "button" : "link", { name: "Trigger" });
  const outside = nativePublicHost(screen.getByTestId("outside"));
  const focus = (relatedTarget?: typeof outside) => {
    const event = { nativeEvent: {}, relatedTarget };
    return nativeBubble(trigger, "onFocus", event);
  };
  const blur = (relatedTarget?: typeof outside) => {
    const event = { nativeEvent: {}, relatedTarget };
    return nativeBubble(trigger, "onBlur", event);
  };
  await focus();
  expect(onFocus).toHaveBeenCalledWith(
    expect.objectContaining({ target: nativePublicHost(trigger) }),
  );
  expect(screen.getByTestId("popup")).toBeOnTheScreen();
  await nativeEscape(trigger);
  await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
  expect(onOpenChange).toHaveBeenLastCalledWith(
    false,
    expect.objectContaining({ reason: "escape-key" }),
  );
  onOpenChange.mockClear();
  return { blur, focus, outside, onFocus, onOpenChange, unmount: view.unmount };
}

async function expectClosedAfterWindowReturn(overlay: Overlay) {
  const window = observeWindow("android");
  const { blur, focus, onFocus, onOpenChange } = await renderOverlay(overlay);
  await blur();
  await window.emit("blur");
  await window.emit("focus");
  await focus();
  await nativeClock.tickAsync(50);
  expect(onFocus).toHaveBeenCalledTimes(2);
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(screen.queryByTestId("popup")).toBeNull();
}

describe("<Tooltip.Trigger />", () => {
  describe("once the tooltip has unmounted", () => {
    it("stays closed when focus returns to the trigger after leaving the window", async () => {
      await expectClosedAfterWindowReturn("Tooltip");
    });
  });
});

describe("<PreviewCard.Trigger />", () => {
  it("stays closed when focus returns to the trigger after leaving the window, once the card has unmounted", async () => {
    await expectClosedAfterWindowReturn("PreviewCard");
  });
});

describe("native hover overlay window focus", () => {
  it.each(["Tooltip", "PreviewCard"] as const)(
    "%s preserves dismissal when iOS app state changes before the host blur",
    async (overlay) => {
      const app = observeWindow("ios");
      const { blur, focus, onOpenChange } = await renderOverlay(overlay);
      await app.emit("change", "inactive");
      await blur();
      await app.emit("change", "active");
      await focus();
      await nativeClock.tickAsync(50);
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByTestId("popup")).toBeNull();
    },
  );

  it.each(["Tooltip", "PreviewCard"] as const)(
    "%s accepts fresh focus after returning without a restored host event",
    async (overlay) => {
      const app = observeWindow("ios");
      const { blur, focus, onOpenChange, unmount } = await renderOverlay(overlay);
      await app.emit("change", "inactive");
      await blur();
      await app.emit("change", "background");
      await app.emit("change", "active");
      await nativeClock.tickAsync(32);
      await focus();
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      await unmount();
      expect(app.subscriptions).toHaveLength(1);
      expect(app.subscriptions[0].value.remove).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["Tooltip", "PreviewCard"] as const)(
    "%s accepts focus from another host and cleans up Android lifecycle listeners",
    async (overlay) => {
      const window = observeWindow("android");
      const { blur, focus, onOpenChange, outside, unmount } = await renderOverlay(overlay);
      await window.emit("blur");
      await blur();
      await window.emit("focus");
      await focus(outside);
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      await unmount();
      expect(window.subscriptions).toHaveLength(3);
      for (const subscription of window.subscriptions) {
        expect(subscription.value.remove).toHaveBeenCalledTimes(1);
      }
    },
  );
});
