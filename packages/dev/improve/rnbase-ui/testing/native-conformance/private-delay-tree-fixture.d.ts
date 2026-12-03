import type * as React from "react";

export type Delay = number | { open?: number; close?: number };

export function FloatingDelayGroup(props: {
  children?: React.ReactNode;
  delay: Delay;
  timeoutMs?: number;
}): React.JSX.Element;
export function GroupedTooltip(props: {
  label: string;
  children: React.JSX.Element;
  onCommit?: (label: string) => void;
}): React.JSX.Element;

interface PopupNode {
  id: string;
  parentId: string | null;
  context: {
    open: boolean;
    elements: { floating: object | null; domReference: object | null };
    rootStore: { context: Record<string, unknown> };
  };
}

export class PopupTreeRegistry {
  addNode(node: PopupNode): void;
  removeNode(node: PopupNode): void;
  getNode(id: string): PopupNode | undefined;
  descendants(id: string, onlyOpen?: boolean): PopupNode[];
  descendantContains(
    id: string,
    target: object,
    includeClosed?: boolean,
    includeTriggers?: boolean,
  ): boolean;
}
