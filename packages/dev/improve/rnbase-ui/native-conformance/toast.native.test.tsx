import * as React from "react";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Toast } from "@rnbase-ui/react/toast";

describe("createToastManager", () => {
  describe("add", () => {
    it("returns a toast id", () => {
      const manager = Toast.createToastManager();
      expect(typeof manager.add({ title: "title" })).toBe("string");
    });
  });
});

describe("useToast", () => {
  describe("add", () => {
    it("keeps multiple providers isolated when one provider updates", async () => {
      function ProviderContents({ label, title }: { label: string; title: string }) {
        const { add, update, toasts } = Toast.useToastManager();
        const id = React.useRef<string | null>(null);
        return (
          <>
            <Toast.Viewport>
              {toasts.map((toast) => (
                <Toast.Root key={toast.id} toast={toast}>
                  <Toast.Title>{toast.title}</Toast.Title>
                </Toast.Root>
              ))}
            </Toast.Viewport>
            <Button
              onPress={() => {
                id.current = add({ title });
              }}
            >
              add {label}
            </Button>
            <Button
              onPress={() => {
                if (id.current) update(id.current, { title: `${title} updated` });
              }}
            >
              update {label}
            </Button>
          </>
        );
      }

      await render(
        <>
          <Toast.Provider>
            <ProviderContents label="first" title="First toast" />
          </Toast.Provider>
          <Toast.Provider>
            <ProviderContents label="second" title="Second toast" />
          </Toast.Provider>
        </>,
      );
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "add first" }));
      await user.press(screen.getByRole("button", { name: "add second" }));
      expect(screen.getByText("First toast")).toBeOnTheScreen();
      expect(screen.getByText("Second toast")).toBeOnTheScreen();

      await user.press(screen.getByRole("button", { name: "update first" }));
      expect(screen.getByText("First toast updated")).toBeOnTheScreen();
      expect(screen.queryByText("Second toast updated")).toBeNull();
      expect(screen.getByText("Second toast")).toBeOnTheScreen();
    });
  });
});
