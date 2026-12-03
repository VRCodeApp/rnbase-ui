import { Combobox } from "@rnbase-ui/react/combobox";
import { screen } from "@testing-library/react-native";
import { createRef, type ComponentRef, type ReactNode } from "react";
import { AccessibilityInfo, Platform, Text } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const { nativeClock, nativePublicHost } = require("#overlay-fixture");

function LivePopup({ items, children }: { items?: string[]; children: ReactNode }) {
  return (
    <Combobox.Root items={items} defaultOpen>
      <Combobox.Input />
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            {children}
            <Combobox.List>
              {items === undefined ? <Combobox.Item value="a">a</Combobox.Item> : null}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

function observeAnnouncement() {
  jest.replaceProperty(Platform, "OS", "ios");
  return jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockClear();
}

function expectStatus(id: string, text: string) {
  const visible = screen.getByTestId(id);
  expect(queryNativeRole("getByRole", "status") === visible).toBe(true);
  expect(visible).toHaveTextContent(text ? new RegExp(`^${text}$`) : /^$/);
  expect(visible).toHaveProp("accessibilityLiveRegion", "polite");
  return visible;
}

nativeClock.withFakeTimers();

afterEach(() => jest.restoreAllMocks());

describe("<Combobox.Empty />", () => {
  describe("a11y", () => {
    it("updates the live region immediately when the empty content appears after mount", async () => {
      const announce = observeAnnouncement();
      const { setProps } = await renderFixture(
        <LivePopup items={["a"]}>
          <Combobox.Empty testID="empty">No results</Combobox.Empty>
        </LivePopup>,
      );
      const original = nativePublicHost(expectStatus("empty", ""));
      expect(announce).not.toHaveBeenCalled();

      await setProps({ items: [] });

      expect(nativePublicHost(expectStatus("empty", "No results")) === original).toBe(true);
      expect(announce.mock.calls).toEqual([["No results", { queue: true }]]);
    });

    it("preserves a custom render prop on the visible element", async () => {
      const announce = observeAnnouncement();
      const ref = createRef<ComponentRef<typeof Combobox.Empty>>();
      await renderFixture(
        <LivePopup items={[]}>
          <Combobox.Empty ref={ref} render={<Text testID="custom-empty" />}>
            No results
          </Combobox.Empty>
        </LivePopup>,
      );
      const status = expectStatus("custom-empty", "No results");
      expect(status.type).toBe("Text");
      expect(nativePublicHost(status) === ref.current).toBe(true);
      expect(announce.mock.calls).toEqual([["No results", { queue: true }]]);
    });
  });
});

function StatusPopup({ children }: { children?: ReactNode }) {
  return (
    <LivePopup>
      <Combobox.Status testID="status">{children}</Combobox.Status>
    </LivePopup>
  );
}

describe("<Combobox.Status />", () => {
  describe("a11y", () => {
    it("updates content immediately after the live region has mounted", async () => {
      const announce = observeAnnouncement();
      const { setProps } = await renderFixture(<StatusPopup />);
      const original = nativePublicHost(expectStatus("status", ""));
      expect(announce).not.toHaveBeenCalled();

      await setProps({ children: "Searching…" });

      expect(nativePublicHost(expectStatus("status", "Searching…")) === original).toBe(true);
      expect(announce.mock.calls).toEqual([["Searching…", { queue: true }]]);
    });

    it("preserves a custom render prop on the visible element", async () => {
      const announce = observeAnnouncement();
      const ref = createRef<ComponentRef<typeof Combobox.Status>>();
      await renderFixture(
        <LivePopup>
          <Combobox.Status ref={ref} render={<Text testID="custom-status" />}>
            Searching…
          </Combobox.Status>
        </LivePopup>,
      );
      const status = expectStatus("custom-status", "Searching…");
      expect(status.type).toBe("Text");
      expect(nativePublicHost(status) === ref.current).toBe(true);
      expect(announce.mock.calls).toEqual([["Searching…", { queue: true }]]);
    });
  });
});

it("lets the Android host announce status changes from a stable live region", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockClear();
  const announceQueued = jest
    .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
    .mockClear();
  const { setProps, unmount } = await renderFixture(<StatusPopup>Searching…</StatusPopup>);
  const host = nativePublicHost(expectStatus("status", "Searching…"));

  await setProps({ children: "Found two results" });

  expect(nativePublicHost(expectStatus("status", "Found two results")) === host).toBe(true);
  await unmount();
  expect(announce).not.toHaveBeenCalled();
  expect(announceQueued).not.toHaveBeenCalled();
});
