import { AsyncFruitDialog } from "#combobox-dialog-async-fixture";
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

  return <AsyncFruitDialog loading={loading} refFor={comboboxEditingRef} />;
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
