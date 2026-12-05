import type * as React from "react";
import { isHiddenFromAccessibility, screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle, type KeyDownEvent, TextInput } from "react-native";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Select } from "@rnbase-ui/react/select";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { focusFixtureInput, nativeBubble, nativePublicHost } from "#overlay-fixture";
import { registerSharedHelper } from "#shared-upstream";
import stockKeys from "#popup-stock-ime-keys";

type Fixture = {
  createComponent: (props: {
    root: {
      defaultOpen: boolean;
      onOpenChange(open: boolean, details: { reason: string; event: Event }): void;
    };
    trigger: { "data-testid": string; delay?: number };
    popup: { "data-testid": string };
  }) => React.ReactElement;
  render: (element: React.ReactElement) => Promise<unknown>;
  triggerMouseAction: "click" | "hover";
  alwaysMounted?: boolean | "only-after-open";
  combobox?: boolean;
};

type ImeFields = Pick<KeyDownEvent["nativeEvent"], "isComposing"> & { keyCode?: number };

async function escape(target: ReturnType<typeof screen.getByTestId>, fields?: ImeFields) {
  const nativeEvent = {
    ...(fields ? stockKeys.escapeWhileMarked : stockKeys.escapeAfterFinish),
    target: findNodeHandle(nativePublicHost(target)),
    ...fields,
  };
  const { defaultPrevented } = await nativeBubble(target, "onKeyDown", { nativeEvent });
  return { defaultPrevented, nativeEvent };
}

function registerNative({
  createComponent,
  render,
  triggerMouseAction,
  alwaysMounted,
  combobox,
}: Fixture) {
  describe("Popup conformance", () => {
    describe("IME dismissal", () => {
      it.each([
        {
          title: "preserves the popup for an IME Escape identified by isComposing",
          fields: { isComposing: true },
        },
        {
          title: "preserves the popup for a caller-supplied numeric IME marker",
          fields: { isComposing: false, keyCode: 229 },
        },
      ])("$title", async ({ fields }) => {
        const onOpenChange = jest.fn();
        await render(
          createComponent({
            root: { defaultOpen: true, onOpenChange },
            trigger: {
              "data-testid": "trigger",
              ...(triggerMouseAction === "hover" && { delay: 0 }),
            },
            popup: { "data-testid": "popup" },
          }),
        );
        const popup = await screen.findByTestId("popup");
        const popupHost = nativePublicHost(popup);
        expect(popup).toBeVisible();

        // The renderer delivers the key to a mounted host. Only Combobox's pinned
        // fixture contains an editor, and the RN preset can track its focus.
        const target = combobox ? screen.getByTestId("trigger") : popup;
        const blur = combobox ? await focusFixtureInput(target) : undefined;
        try {
          const composing = await escape(target, fields);
          expect(composing.defaultPrevented).toBe(false);
          expect(nativePublicHost(screen.getByTestId("popup")) === popupHost).toBe(true);
          expect(popup).toBeVisible();
          expect(onOpenChange.mock.calls).toHaveLength(0);
          if (combobox) {
            expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(target)).toBe(true);
          }

          // The next key has no composing marker. No composition-end event is supplied.
          const ordinary = await escape(target);
          expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
            [false, "escape-key"],
          ]);
          expect(onOpenChange.mock.calls[0]?.[1].event === ordinary.nativeEvent).toBe(true);
          await waitFor(() => {
            const closed = screen.queryByTestId("popup", { includeHiddenElements: true });
            if (alwaysMounted) {
              expect(closed !== null && isHiddenFromAccessibility(closed)).toBe(true);
            } else {
              expect(closed === null).toBe(true);
            }
          });
        } finally {
          await blur?.();
        }
      });
    });
  });
}

const families = { AlertDialog, Combobox, Dialog, Menu, Popover, PreviewCard, Select, Tooltip };
for (const [part, components] of Object.entries(families)) {
  const folder = part.replace(/(\p{Ll})(\p{Lu})/gu, "$1-$2").toLowerCase();
  registerSharedHelper(
    `src/${folder}/root/${part}Root.test.tsx`,
    "popupConformanceTests",
    { [part]: components },
    { nativeOnly: true, nativeFile: "shared-popup-ime.native.test.tsx", registerNative },
  );
}
