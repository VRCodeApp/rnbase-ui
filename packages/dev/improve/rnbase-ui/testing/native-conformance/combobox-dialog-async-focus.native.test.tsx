import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Input } from "@rnbase-ui/react/input";
import { act, screen, waitFor } from "@testing-library/react-native";
import { useEffect, useState } from "react";

const { queryNativeRole, renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  expectComboboxHostFocus,
  flushComboboxFocus,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

function AsyncDialog() {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timeout = setTimeout(() => setLoading(false), 0);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Popup testID="dialog" ref={comboboxEditingRef("dialog", false)}>
          <Form>
            <Field.Root>
              <Field.Label>Name</Field.Label>
              <Input testID="name" disabled={loading} ref={comboboxEditingRef("name", true)} />
            </Field.Root>
            <Field.Root>
              <Field.Label>Fruit</Field.Label>
              <Combobox.Root items={["apple", "banana", "cherry"]} disabled={loading}>
                <Combobox.Input
                  testID="fruit"
                  placeholder="Select fruit..."
                  ref={comboboxEditingRef("fruit", true)}
                />
                <Combobox.Trigger aria-label="Open" />
                <Combobox.Portal>
                  <Combobox.Positioner>
                    <Combobox.Popup>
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
            </Field.Root>
            <Button type="button">Cancel</Button>
            <Button type="submit" disabled={loading}>
              Save
            </Button>
          </Form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function holdAnimationFrames() {
  const callbacks = new Map<number, FrameRequestCallback>();
  let frame = 0;
  const request = jest.spyOn(global, "requestAnimationFrame").mockImplementation((callback) => {
    frame += 1;
    callbacks.set(frame, callback);
    return frame;
  });
  const cancel = jest.spyOn(global, "cancelAnimationFrame").mockImplementation((id) => {
    if (id != null) callbacks.delete(id);
  });
  return {
    async flush() {
      const pending = [...callbacks.values()];
      callbacks.clear();
      expect(pending.length).toBeGreaterThan(0);
      await act(() => {
        pending.forEach((callback) => callback(performance.now()));
      });
      await flushComboboxFocus();
    },
    restore() {
      request.mockRestore();
      cancel.mockRestore();
    },
  };
}

describe("<Combobox.Root />", () => {
  describe("dialog pattern", () => {
    it("does not let pending dialog initial focus steal focus from an async-enabled combobox", async () => {
      const frames = holdAnimationFrames();
      try {
        const { user } = await renderComboboxEditing(renderFixture, <AsyncDialog />);
        const input = screen.getByRole("combobox", { name: "Fruit" });
        await waitFor(() => expect(input).toBeEnabled());
        const host = nativePublicHost(input);
        await user.press(input);
        expectComboboxHostFocus(input, true);
        const list = await queryNativeRole("findByRole", "list");
        expect(list).toBeOnTheScreen();

        await frames.flush();

        expect(nativePublicHost(screen.getByRole("combobox", { name: "Fruit" })) === host).toBe(
          true,
        );
        expectComboboxHostFocus(input, true);
        expectComboboxHostFocus(screen.getByTestId("name"), false);
        expectComboboxHostFocus(screen.getByTestId("dialog"), false);
        expect(list).toBeOnTheScreen();
      } finally {
        frames.restore();
      }
    });
  });
});
