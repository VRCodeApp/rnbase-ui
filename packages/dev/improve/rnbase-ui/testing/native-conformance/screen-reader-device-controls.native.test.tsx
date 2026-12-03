// Install the Android host boundary before loading the public package fixture.
import {
  activateMenuAccessibility,
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  pressMenuKeys,
  renderMenuKeyboard,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import { render, screen, waitFor } from "@testing-library/react-native";
import { Actions, Apples, type ActionsParts } from "#screen-reader-device-fixture";

type Node = ReturnType<typeof screen.getByRole>;
type Activation = "Enter" | "accessibility action";

function observeTrigger(part: string) {
  return {
    "data-test-menu-host": part,
    ref: observeMenuHost(part),
  };
}

function observeInput(part: string) {
  return {
    "data-test-menu-host": part,
    ref: observeMenuHost(part, true),
  };
}

const parts: ActionsParts = {
  positioner: { "data-test-collection-positioner": "" },
  actionsPopup: observeTrigger("actions-popup"),
  foldersPopup: observeTrigger("folders-popup"),
  trigger: observeTrigger("actions-trigger"),
  actionsInput: observeInput("actions-input"),
  foldersInput: observeInput("folders-input"),
  submenuTrigger: observeTrigger("move-to-folder"),
};

const input = (name = "Filter actions") => screen.getByRole("searchbox", { name });
const action = (name: string) => screen.getByRole("menuitem", { name });
const trigger = () => screen.getByRole("button", { name: "Actions" });
const key = (name: string) => pressMenuKeys(`{${name}}`, { requireEditorBinding: true });

function expectActive(editor: Node, item: Node) {
  expect(item.props.nativeID).toBeTruthy();
  expect(editor).toHaveProp("aria-activedescendant", item.props.nativeID);
}

function expectEditor(editor: Node) {
  expectMenuFocus(editor);
  expect(editor.props["aria-activedescendant"]).toBeUndefined();
}

beforeEach(() => jest.spyOn(console, "info").mockImplementation(() => {}));

async function openActions(activation: Activation) {
  await renderMenuKeyboard(render, <Actions parts={parts} />, {
    observeContainment: true,
    deliverFocusTransitions: true,
  });
  if (activation === "Enter") {
    await focusMenuHost(trigger());
    await pressMenuKeys("{Enter}");
  } else {
    await activateMenuAccessibility(trigger());
  }
  await waitMenuFrame();
  expectMenuFocus(input());
  expectActive(input(), action("New file"));
}

describe("screen-reader fixture renderer controls", () => {
  it.each<[Activation, number]>([
    ["Enter", 1],
    ["Enter", 2],
    ["Enter", 3],
    ["accessibility action", 1],
    ["accessibility action", 2],
    ["accessibility action", 3],
  ])("replays the Actions navigation and filtering after %s (%i)", async (activation) => {
    await openActions(activation);

    await key("ArrowUp");
    expectEditor(input());
    await key("ArrowUp");
    expectActive(input(), screen.getByRole("checkbox", { name: "Keep available offline" }));
    await key("ArrowDown");
    expectEditor(input());

    await pressMenuKeys("Save");
    expect(input()).toHaveProp("value", "Save");
    expect(screen.queryByRole("menuitem", { name: "New file" })).toBeNull();
    await key("ArrowDown");
    expectActive(input(), action("Save"));

    await key("Escape");
    await waitFor(() => {
      expect(screen.queryByRole("searchbox", { name: "Filter actions" })).toBeNull();
      expectMenuFocus(trigger());
    });
  });

  it("replays the nested navigation loop and restores the parent editor", async () => {
    await openActions("Enter");
    await pressMenuKeys("Move");
    await key("ArrowDown");
    expectActive(input(), action("Move to folder"));
    await key("ArrowRight");
    await waitMenuFrame();

    const folders = () => input("Filter folders");
    expectMenuFocus(folders());
    expectActive(folders(), action("Desktop"));
    await key("ArrowUp");
    expectEditor(folders());

    await pressMenuKeys("Projects");
    expect(folders()).toHaveProp("value", "Projects");
    await key("ArrowDown");
    expectActive(folders(), action("Projects"));
    await key("Escape");

    await waitFor(() => {
      expect(screen.queryByRole("searchbox", { name: "Filter folders" })).toBeNull();
      expectMenuFocus(input());
    });
  });

  it("exposes the Fuji label and radio role on the selected option", async () => {
    await render(<Apples />);
    expect(screen.getByRole("radio", { name: "Fuji", checked: true })).toHaveProp(
      "testID",
      "fuji-apple",
    );
    expect(screen.getByRole("radio", { name: "Gala", checked: false })).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Granny Smith", checked: false })).toBeOnTheScreen();
  });
});
