import { dirname, resolve } from "node:path";
import { Combobox } from "@rnbase-ui/react/combobox";
import { platform } from "@rnbase-ui/utils/platform";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, Text } from "react-native";
import { nativeClock, nativePublicHost } from "#overlay-fixture";

jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);

const internals = resolve(dirname(require.resolve("@rnbase-ui/react/combobox")), "../../internals");
const { useInitialLiveRegionTextMutation, INITIAL_LIVE_REGION_TEXT_MUTATION_RESET_DELAY } = require(
  resolve(internals, "useInitialLiveRegionTextMutation.js"),
) as {
  useInitialLiveRegionTextMutation(this: void): void;
  INITIAL_LIVE_REGION_TEXT_MUTATION_RESET_DELAY: number;
};
const { useNativeLiveRegionAnnouncement } = require(
  resolve(internals, "useNativeLiveRegionAnnouncement.native.js"),
) as {
  useNativeLiveRegionAnnouncement(this: void, text: string, props: object, present: boolean): void;
};

afterEach(() => jest.restoreAllMocks());

describe("useInitialLiveRegionTextMutation", () => {
  it("does nothing when its ref is not attached", async () => {
    expect(platform.os.android).toBe(true);
    function Unattached() {
      useInitialLiveRegionTextMutation();
      return <Text testID="status">Status</Text>;
    }

    await render(<Unattached />);
    expect(screen.getByTestId("status")).toHaveTextContent(/^Status$/);
  });

  it("marks the text when the element appears after mount", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    function Status({ present }: { present: boolean }) {
      useNativeLiveRegionAnnouncement("Ready", {}, present);
      return present ? <Text testID="status">Ready</Text> : null;
    }

    const { rerender } = await render(<Status present={false} />);
    expect(screen.queryByTestId("status")).toBeNull();
    expect(announce).not.toHaveBeenCalled();

    await rerender(<Status present />);
    expect(screen.getByTestId("status")).toHaveTextContent(/^Ready$/);
    expect(announce.mock.calls).toEqual([["Ready", { queue: true }]]);
  });

  it("skips empty text nodes when finding the announcement text", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await render(
      <Combobox.Status testID="status">
        <Text testID="message">Status</Text>
        <Text testID="empty">{""}</Text>
      </Combobox.Status>,
    );

    const status = screen.getByTestId("status");
    await fireEvent(status, "layout");
    expect(status).toHaveProp("accessibilityLiveRegion", "polite");
    expect(status).toHaveProp("accessibilityLabel", "Status");
    expect(screen.getByTestId("message")).toHaveTextContent(/^Status$/);
    expect(screen.getByTestId("empty")).toHaveTextContent(/^$/);
  });

  describe("with fake timers", () => {
    nativeClock.withFakeTimers();
    it("does not overwrite text that changes before the reset", async () => {
      jest.replaceProperty(Platform, "OS", "android");
      const { rerender } = await render(<Combobox.Status testID="status">Status</Combobox.Status>);
      const status = screen.getByTestId("status");
      const host = nativePublicHost(status);
      expect(status).toHaveTextContent(/^Status$/);
      expect(status).not.toHaveProp("accessibilityLabel");

      // Change the message before Android delivers the initial layout that enables its live label.
      await rerender(<Combobox.Status testID="status">Updated</Combobox.Status>);
      await fireEvent(screen.getByTestId("status"), "layout");
      await nativeClock.tickAsync(INITIAL_LIVE_REGION_TEXT_MUTATION_RESET_DELAY);
      const updated = screen.getByTestId("status");
      expect(nativePublicHost(updated) === host).toBe(true);
      expect(updated).toHaveTextContent(/^Updated$/);
      expect(updated).toHaveProp("accessibilityLabel", "Updated");
    });
  });
});
