"use client";
import type {
  UseCollapsiblePanelParameters,
  UseCollapsiblePanelReturnValue,
} from "./useCollapsiblePanel.ts";

export type {
  UseCollapsiblePanelParameters,
  UseCollapsiblePanelReturnValue,
} from "./useCollapsiblePanel.ts";

export function useCollapsiblePanel({
  externalRef,
  hiddenUntilFound,
  id,
  keepMounted,
  mounted,
  open,
  transitionStatus,
}: UseCollapsiblePanelParameters): UseCollapsiblePanelReturnValue {
  return {
    height: undefined,
    width: undefined,
    ref: externalRef,
    props: { id, hidden: !open, "aria-hidden": !open || undefined },
    shouldPreventOpenAnimation: false,
    shouldRender: open || mounted || keepMounted || hiddenUntilFound,
    transitionStatus,
  };
}
