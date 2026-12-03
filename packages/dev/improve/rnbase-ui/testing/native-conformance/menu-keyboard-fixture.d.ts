import type { Menu } from "@rnbase-ui/react/menu";
import type { render, screen } from "@testing-library/react-native";
import type { ComponentRef, ReactElement, RefCallback } from "react";

type Node = ReturnType<typeof screen.getByTestId>;

export function observeMenuHost(id: string): RefCallback<ComponentRef<typeof Menu.Trigger>>;
export function focusMenuHost(element: Node): Promise<void>;
export function pressMenuPointer(element: Node, settleFocus?: boolean): Promise<void>;
export function pressMenuKeys(sequence: string): Promise<void>;
export function renderMenuKeyboard(
  renderFixture: typeof render,
  element: ReactElement,
  options?: { observeOrder?: boolean; deliverFocusTransitions?: boolean },
): Promise<Awaited<ReturnType<typeof render>> & { layoutNewPositioners(): Promise<void> }>;
