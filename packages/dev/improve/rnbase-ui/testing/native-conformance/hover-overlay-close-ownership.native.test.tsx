import * as React from "react";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { render, screen, waitFor } from "@testing-library/react-native";
import type { View } from "react-native";
import { observeNativeBack } from "#overlay-fixture";

describe("<PreviewCard.Root /> › close requests", () => {
  it("reports the active trigger for an Escape close", async () => {
    const back = observeNativeBack();
    const onOpenChange = jest.fn<void, [boolean, PreviewCard.Root.ChangeEventDetails]>();
    const trigger = React.createRef<React.ComponentRef<typeof View>>();
    await render(
      <PreviewCard.Root defaultOpen onOpenChange={onOpenChange}>
        <PreviewCard.Trigger ref={trigger}>Trigger</PreviewCard.Trigger>
        <PreviewCard.Portal>
          <PreviewCard.Positioner>
            <PreviewCard.Popup testID="popup">Content</PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>,
    );
    expect(trigger.current).not.toBeNull();
    expect(screen.getByTestId("popup", { includeHiddenElements: true })).toHaveProp(
      "data-open",
      "",
    );
    expect(await back.request(back.registeredRequest())).toBe(true);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls[0][0]).toBe(false);
    expect(onOpenChange.mock.calls[0][1].reason).toBe("escape-key");
    expect(onOpenChange.mock.calls[0][1].trigger).toBe(trigger.current);
    await waitFor(() =>
      expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull(),
    );
  });
});

describe("<Tooltip.Root /> › close requests", () => {
  it("reports the active trigger for an Escape close", async () => {
    const back = observeNativeBack();
    const onOpenChange = jest.fn<void, [boolean, Tooltip.Root.ChangeEventDetails]>();
    const trigger = React.createRef<React.ComponentRef<typeof View>>();
    await render(
      <Tooltip.Root defaultOpen onOpenChange={onOpenChange}>
        <Tooltip.Trigger ref={trigger}>Trigger</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner>
            <Tooltip.Popup testID="popup">Content</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>,
    );
    expect(trigger.current).not.toBeNull();
    expect(screen.getByTestId("popup", { includeHiddenElements: true })).toHaveProp(
      "data-open",
      "",
    );
    expect(await back.request(back.registeredRequest())).toBe(true);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.calls[0][0]).toBe(false);
    expect(onOpenChange.mock.calls[0][1].reason).toBe("escape-key");
    expect(onOpenChange.mock.calls[0][1].trigger).toBe(trigger.current);
    await waitFor(() =>
      expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull(),
    );
  });
});
