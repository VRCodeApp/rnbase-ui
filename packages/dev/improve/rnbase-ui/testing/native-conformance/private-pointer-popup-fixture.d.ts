import type * as React from "react";

export interface PopupCommands {
  closeFromHover(): void;
}

export function PointerPopupFixture(props: {
  initialOpen?: boolean;
  onOpenChange?: (open: boolean, details: object) => void;
  click?: {
    toggle?: boolean;
    stickIfOpen?: boolean;
    event?: "mousedown" | "mousedown-only";
    touchOpenDelay?: number;
    ignoreMouse?: boolean;
    reason?: string;
  };
  hover?: {
    delay?: number | { open?: number; close?: number };
    restMs?: number;
    reopenWhileEnding?: boolean;
    tooltip?: { closeOnClick?: boolean };
    mouseOnly?: boolean;
    move?: boolean;
  };
  popupHover?: { closeDelay?: number };
  typeable?: boolean;
  directClick?: boolean;
  wrapper?: boolean;
  commands?: React.Ref<PopupCommands>;
  prefix?: string;
}): React.JSX.Element;

export function HoverPopupTreeFixture(props: {
  childOpen: boolean;
  contextless?: boolean;
  onOpenChange?: (open: boolean, details: object) => void;
}): React.JSX.Element;
