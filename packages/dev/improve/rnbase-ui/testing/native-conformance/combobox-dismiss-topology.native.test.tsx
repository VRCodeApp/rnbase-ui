import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  fireEvent,
  isHiddenFromAccessibility,
  screen,
  waitFor,
} from "@testing-library/react-native";

const { collectionKeyEvent } = require("#collection-fixture");
const { queryNativeRole, renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");

type Host = ReturnType<typeof screen.getByTestId>;

function sibling(node: Host, offset: number) {
  const children = node.parent?.children ?? [];
  return children[children.indexOf(node) + offset];
}

const fruits = ["Apple", "Banana"];

async function verifyDismissButtons(editorOutside: boolean) {
  const onOpenChange = jest.fn();
  const editor = <Combobox.Input testID="input" aria-label="Combobox input" />;
  const { user } = await renderFixture(
    <PortalHost>
      <Button testID="outside">Outside</Button>
      <Combobox.Root items={fruits} defaultOpen={!editorOutside} modal onOpenChange={onOpenChange}>
        {editorOutside ? editor : <Combobox.Trigger>Open</Combobox.Trigger>}
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup testID="popup" aria-label="Demo">
              {!editorOutside && editor}
              <Combobox.List>
                {(item: string) => (
                  <Combobox.Item key={item} value={item}>
                    {item}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </PortalHost>,
  );
  if (editorOutside) await user.press(screen.getByTestId("input"));
  const popup = await screen.findByTestId("popup");
  const input = screen.getByRole("combobox", { name: "Combobox input" });
  const buttons = screen.getAllByRole("button", { name: "Dismiss" });
  expect(buttons).toHaveLength(2);
  const [start, end] = buttons;
  expect(sibling(input, -1) === start).toBe(true);
  expect(sibling(popup, 1) === end).toBe(true);
  expect(start).not.toHaveProp("tabIndex");
  expect(end).not.toHaveProp("tabIndex");
  if (!editorOutside) {
    const outside = screen.getByTestId("outside", { includeHiddenElements: true });
    expect(isHiddenFromAccessibility(outside)).toBe(true);
  }

  const dismiss = editorOutside ? start : end;
  const host = nativePublicHost(dismiss);
  const press = collectionKeyEvent({ target: host, currentTarget: host });
  press.type = press.nativeEvent.type = "press";
  await fireEvent(dismiss, "press", press);

  await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
  expect(onOpenChange.mock.lastCall?.[0]).toBe(false);
  expect(onOpenChange.mock.lastCall?.[1].reason).toBe("close-press");
  expect(onOpenChange.mock.lastCall?.[1].event === press.nativeEvent).toBe(true);
}

describe("<Combobox.Root />", () => {
  it("renders internal dismiss buttons before the input and after the popup", () =>
    verifyDismissButtons(false));

  it("renders an internal dismiss button for the input-outside-popup pattern", () =>
    verifyDismissButtons(true));
});
