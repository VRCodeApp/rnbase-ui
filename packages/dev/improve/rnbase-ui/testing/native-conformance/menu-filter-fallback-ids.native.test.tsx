import * as React from "react";
// Install the Android keyboard fixture before the packed Menu reads the native platform.
import {
  expectMenuFocus,
  observeMenuHost,
  pressMenuKeys,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";
import { render, screen, waitFor } from "@testing-library/react-native";
import { renderToStaticMarkup } from "react-dom/server";
import { Menu } from "@rnbase-ui/react/menu";
import { Platform } from "react-native";
import { SafeReact } from "@rnbase-ui/utils/safeReact";

jest.mock("@rnbase-ui/utils/safeReact", () => {
  const actual = jest.requireActual<typeof import("@rnbase-ui/utils/safeReact")>(
    "@rnbase-ui/utils/safeReact",
  );
  return { SafeReact: { ...actual.SafeReact, captureOwnerStack: undefined, useId: undefined } };
});

const observed = (id: string, input = false) => ({
  testID: id,
  "data-test-menu-host": id,
  ref: input ? observeMenuHost(id, true) : observeMenuHost(id),
});

function filteredPopup(id: string, label: string, children: React.ReactNode) {
  return (
    <Menu.Portal keepMounted>
      <Menu.Positioner>
        <Menu.Popup {...observed(id + "-popup")}>
          <Menu.Input aria-label={label} {...observed(id + "-input", true)} />
          <Menu.List testID={id + "-list"}>{children}</Menu.List>
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function filterMenu(children: React.ReactNode) {
  return (
    <Menu.FilterProvider>
      <Menu.Root defaultOpen>
        <Menu.Trigger {...observed("trigger")}>Actions</Menu.Trigger>
        {filteredPopup("parent", "Filter actions", children)}
      </Menu.Root>
    </Menu.FilterProvider>
  );
}

function mount(menu: React.ReactElement) {
  return renderMenuKeyboard(render, menu, {
    observeContainment: true,
    observeOrder: true,
    deliverFocusTransitions: true,
  });
}

describe("<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> with the React 17 id fallback", () => {
  beforeAll(() => {
    expect(Platform.OS).toBe("android");
    expect(SafeReact.useId).toBeUndefined();
    expect(SafeReact.captureOwnerStack).toBeUndefined();
  });

  it("omits partial ids during SSR and wires relationships after hydration", async () => {
    const menu = filterMenu(<Menu.Item {...observed("rename")}>Rename</Menu.Item>);
    const markup = renderToStaticMarkup(menu);
    expect(markup).toContain('testID="rename"');
    expect(markup).not.toMatch(/(?:nativeID|aria-controls)="[^"]*undefined/);
    await mount(menu);
    const trigger = screen.getByRole("button", { name: "Actions" });
    const popup = screen.getByTestId("parent-popup");
    const input = screen.getByRole("searchbox", { name: "Filter actions" });
    const list = screen.getByRole("menu");
    const item = screen.getByRole("menuitem", { name: "Rename" });
    expect(item.props.nativeID).toMatch(/^base-ui-\d+/);
    expect(popup.props.nativeID).toEqual(expect.any(String));
    expect(list.props.nativeID).toEqual(expect.any(String));
    expect(trigger).toHaveProp("aria-controls", popup.props.nativeID);
    expect(input).toHaveProp("aria-controls", list.props.nativeID);
  });

  it("registers a submenu trigger after fallback ids resolve", async () => {
    const menu = filterMenu(
      <Menu.FilterProvider>
        <Menu.SubmenuRoot>
          <Menu.SubmenuTrigger {...observed("more")}>More actions</Menu.SubmenuTrigger>
          {filteredPopup(
            "child",
            "Filter more actions",
            <Menu.Item {...observed("share")}>Share</Menu.Item>,
          )}
        </Menu.SubmenuRoot>
      </Menu.FilterProvider>,
    );
    const markup = renderToStaticMarkup(menu);
    expect(markup).toContain("More actions");
    expect(markup).not.toMatch(/(?:nativeID|aria-controls)="[^"]*undefined/);
    await mount(menu);
    await waitFor(() => expectMenuFocus(screen.getByTestId("parent-input")));
    await pressMenuKeys("[ArrowDown][ArrowRight]");
    const trigger = screen.getByRole("menuitem", { name: "More actions" });
    const popup = await screen.findByRole("dialog", { name: "More actions" });
    await waitFor(() => expectMenuFocus(screen.getByTestId("child-input")));
    expect(trigger.props.nativeID).toMatch(/^base-ui-\d+/);
    expect(popup.props.nativeID).toEqual(expect.any(String));
    expect(trigger).toHaveProp("aria-controls", popup.props.nativeID);
  });
});
