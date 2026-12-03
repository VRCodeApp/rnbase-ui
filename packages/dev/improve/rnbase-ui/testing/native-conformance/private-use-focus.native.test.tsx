import { PortalHost } from "@rnbase-ui/react/host";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { act, render, screen } from "@testing-library/react-native";
import { AppState, DeviceEventEmitter, Platform, TextInput } from "react-native";
import { nativeBubble, nativePublicHost } from "#overlay-fixture";

jest.unmock("react-native/Libraries/AppState/AppState");
// Keep the React Native JS subscription and event translation. Supply its OS module in Jest.
jest.mock("react-native/Libraries/AppState/NativeAppState", () => ({
  __esModule: true,
  default: {
    getConstants: () => ({ initialAppState: "active" }),
    getCurrentAppState: (receive: (state: { app_state: string }) => void) =>
      receive({ app_state: "active" }),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));

const tick = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
const popup = () => screen.queryByTestId("popup");

describe("useFocus", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("does not reopen when focus is restored after leaving the tab", async () => {
    for (const platform of ["ios", "android"] as const) {
      const restorePlatform = jest.replaceProperty(Platform, "OS", platform);
      const onFocus = jest.fn();
      const onOpenChange = jest.fn();
      const { unmount } = await render(
        <PortalHost>
          <PreviewCard.Root onOpenChange={onOpenChange}>
            <PreviewCard.Trigger href="#" delay={100} onFocus={onFocus}>
              Reference
            </PreviewCard.Trigger>
            <PreviewCard.Portal>
              <PreviewCard.Positioner>
                <PreviewCard.Popup testID="popup">Content</PreviewCard.Popup>
              </PreviewCard.Positioner>
            </PreviewCard.Portal>
          </PreviewCard.Root>
          <TextInput testID="outside" />
        </PortalHost>,
      );
      const trigger = screen.getByRole("link", { name: "Reference" });
      const host = nativePublicHost(trigger);
      const emitWindow = (active: boolean) =>
        act(() => {
          if (platform === "android") DeviceEventEmitter.emit("appStateFocusChange", active);
          else
            DeviceEventEmitter.emit("appStateDidChange", {
              app_state: active ? "active" : "inactive",
            });
        });
      try {
        await nativeBubble(trigger, "onFocus", { nativeEvent: {}, relatedTarget: null });
        expect(popup()).toBeNull();

        // As in the original, no host blur delivers the normal timeout cancellation.
        await emitWindow(false);
        expect(AppState.currentState).toBe(platform === "android" ? "active" : "inactive");
        await emitWindow(true);
        await nativeBubble(trigger, "onFocus", { nativeEvent: {}, relatedTarget: null });
        await tick(200);

        expect(onFocus).toHaveBeenCalledTimes(2);
        expect(onFocus).toHaveBeenLastCalledWith(expect.objectContaining({ target: host }));
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(popup()).toBeNull();

        const outside = nativePublicHost(screen.getByTestId("outside"));
        await nativeBubble(trigger, "onBlur", { nativeEvent: {}, relatedTarget: outside });
        await nativeBubble(trigger, "onFocus", { nativeEvent: {}, relatedTarget: outside });
        await tick(99);
        expect(popup()).toBeNull();
        await tick(1);
        expect(popup()).toBeOnTheScreen();
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledWith(
          true,
          expect.objectContaining({ reason: "trigger-focus" }),
        );
      } finally {
        await unmount();
        await emitWindow(true);
        restorePlatform.restore();
      }
    }
  });
});
