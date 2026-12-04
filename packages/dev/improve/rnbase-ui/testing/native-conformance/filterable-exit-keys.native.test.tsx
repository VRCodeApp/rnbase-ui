import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle } from "react-native";
import { registerSharedHelper } from "#shared-upstream";
import { nativeBubble, nativePublicHost } from "#overlay-fixture";
import { filterFocusCalls } from "#menu-keyboard-fixture";
import { PortalHost } from "@rnbase-ui/react/host";
import type { ReactNode } from "react";

type Change = (open: boolean, details: { preventUnmountOnClose(): void }) => void;
type Props = { rootProps?: { onOpenChange?: Change } };
for (const [name, component] of Object.entries({ Menu, Select })) {
  let held = false;
  const focus = { focusCalls: filterFocusCalls };
  afterEach(() => {
    held = false;
  });
  registerSharedHelper(
    `src/${name.toLowerCase()}/filter-root/${name}FilterRoot.test.tsx`,
    "filterablePopupConformanceTests",
    {
      [name]: component,
      holdFilterExit: () => {
        held = true;
      },
      wrapList: (children: ReactNode) => <PortalHost>{children}</PortalHost>,
      filterListFocus: focus,
      filterExit(props: Props) {
        return {
          ...props,
          rootProps: {
            ...props.rootProps,
            onOpenChange(open: boolean, details: Parameters<Change>[1]) {
              if (!open && held) details.preventUnmountOnClose();
              props.rootProps?.onOpenChange?.(open, details);
            },
          },
        };
      },
      async pressFilterKeys(sequence: string, target: ReturnType<typeof screen.getByTestId>) {
        const key = /^\[(\w+)\]$/.exec(sequence)?.[1] ?? sequence;
        if (!target) throw new Error("Expected the mounted filter trigger or editor to have focus");
        if (key.length === 1) {
          expect(target.type).toBe("TextInput");
          await fireEvent(target, "change", {
            nativeEvent: {
              target: findNodeHandle(nativePublicHost(target)),
              eventCount: 1,
              text: target.props.value + key,
            },
          });
        } else if (target.type === "TextInput" && key === "Enter") {
          await nativeBubble(target, "onSubmitEditing", {
            nativeEvent: {
              text: target.props.value,
              target: findNodeHandle(nativePublicHost(target)),
            },
          });
        } else {
          await nativeBubble(target, target.type === "TextInput" ? "onKeyPress" : "onKeyDown", {
            key,
            type: "keydown",
            nativeEvent: { key },
          });
        }
      },
    },
    { nativeFile: "filterable-exit-keys.native.test.tsx" },
  );
}

it("opens a prefiltered Select on the last matching option with ArrowUp", async () => {
  await render(
    <PortalHost>
      <Select.FilterProvider defaultValue="al">
        <Select.Root>
          <Select.Trigger testID="trigger">Letters</Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Input aria-label="Filter" />
                <Select.List>
                  <Select.Item value="other">Other</Select.Item>
                  <Select.Item value="alpha">Alpha</Select.Item>
                  <Select.Item value="coral">Coral</Select.Item>
                  <Select.Item value="none">None</Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Select.FilterProvider>
    </PortalHost>,
  );
  const trigger = screen.getByTestId("trigger");
  await fireEvent(trigger, "focus", {
    nativeEvent: { target: findNodeHandle(nativePublicHost(trigger)) },
  });
  await nativeBubble(trigger, "onKeyDown", {
    key: "ArrowUp",
    type: "keydown",
    nativeEvent: { key: "ArrowUp", type: "keydown" },
  });
  const last = await screen.findByRole("option", { name: "Coral" });
  expect(screen.getAllByRole("option")).toHaveLength(2);
  expect(last.props.nativeID).toEqual(expect.any(String));
  await waitFor(() =>
    expect(screen.getByLabelText("Filter")).toHaveProp(
      "aria-activedescendant",
      last.props.nativeID,
    ),
  );
  expect(last).toHaveProp("data-highlighted", "");
});
