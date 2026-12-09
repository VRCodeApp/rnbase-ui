import type { Menu } from "@rnbase-ui/react/menu";
import type { render, screen } from "@testing-library/react-native";
import type { ComponentRef, ReactElement, RefCallback } from "react";
import type { TextInput } from "react-native";

type Node = ReturnType<typeof screen.getByTestId>;
export const mockListTabCommand: jest.Mock;
export function acceptListTabFocus(host: object): void;
export const mockCommitFilterKey: jest.Mock;
export function filterFocusCalls(
  host: ComponentRef<typeof Menu.Trigger>,
): { contexts: unknown[]; invocationCallOrder: number[] } | undefined;
type PointerFields = {
  pointerType?: string;
  width?: number;
  height?: number;
  pressure?: number;
  detail?: number;
  button?: number;
  buttons?: number;
  pageX?: number;
  pageY?: number;
  clientX?: number;
  clientY?: number;
  pointerId?: number;
  fabricPayload?: boolean;
};

export function observeMenuHost(id: string): RefCallback<ComponentRef<typeof Menu.Trigger>>;
export function observeMenuHost(
  id: string,
  input: true,
): RefCallback<ComponentRef<typeof TextInput>>;
export function expectMenuFocus(element: Node, negated?: boolean): void;
export function hasMenuKeyBinding(node: Node, key: string): boolean;
export function pressBoundMenuTab(
  source: Node,
  destination: Node | null,
  anchor: Node,
  backward?: boolean,
): Promise<void>;
export function bindPopupTab(
  popup: Node,
  trigger: Node,
  backwardOnly: boolean,
): (source: Node, shiftKey: boolean) => Promise<KeyboardEvent>;
export function expectNoMenuFocus(): void;
export function isMenuHostHighlighted(element: Node): boolean;
export function deliverCapturedMenuTab(payload: { focusedTag: number; key: string }): Promise<void>;
type MenuTabHost = {
  id: string;
  tag: number;
  accessible?: boolean;
  focusable?: boolean;
  disabled?: boolean;
  display?: string;
};
type MenuTabBinding = { id: number; popupTag: number; triggerTag: number; backwardOnly: boolean };
export function readMenuTabCommit(): {
  hosts: MenuTabHost[];
  popover: Omit<MenuTabBinding, "backwardOnly">[];
  popup: MenuTabBinding[];
  controlled: MenuTabBinding[];
  commands: {
    name: string;
    args: (boolean | number)[];
    commit: { hosts: MenuTabHost[]; excluded: number[] };
  }[];
};
export function dispatchMenuPointerEnter(element: Node): void;
export function hoverMenuPointer(element: Node, fields?: PointerFields): Promise<void>;
export function menuBackdropSurfaces(): Node[];
export function menuCallbackHost(element: Node): ComponentRef<typeof Menu.Trigger>;
export function activateMenuAccessibility(element: Node, settle?: boolean): Promise<void>;
export function activateStockAccessibility(element: Node): Promise<void>;
export function moveMenuPointer(element: Node, fields?: PointerFields): Promise<unknown>;
export function sendMenuPointer(
  element: Node,
  phase: "pointerDown" | "pointerUp" | "pointerCancel" | "pointerEnter" | "pointerLeave",
  fields?: PointerFields,
): Promise<void>;
export function waitMenuFrame(): Promise<void>;
export function focusMenuHost(element: Node): Promise<void>;
export function blurMenuHost(element: Node): Promise<void>;
export function requestMenuHostFocus(element: Node): void;
export function dispatchMenuHostKey(
  element: Node,
  fields: { key: string; shiftKey?: boolean },
  phase: "keyDown" | "keyUp",
): Promise<boolean>;
export function pressMenuPointer(element: Node, settleFocus?: boolean): Promise<void>;
export function releaseMenuTouch(element: Node): Promise<void>;
export function pressMenuPointerType(
  element: Node,
  pointerType: "mouse" | "touch",
  holdMs?: number,
): Promise<void>;
export function activateMenuAccessibility(element: Node, settle?: boolean): Promise<void>;
export function pressMenuKeys(
  sequence: string,
  options?: { requireEditorBinding?: boolean },
): Promise<void>;
export function renderMenuKeyboard(
  renderFixture: typeof render,
  element: ReactElement,
  options?: {
    observeOrder?: boolean;
    observeContainment?: boolean;
    deliverFocusTransitions?: boolean;
    wrapPortalHost?: boolean;
    captureTabCommands?: boolean;
  },
): Promise<Awaited<ReturnType<typeof render>> & { layoutNewPositioners(): Promise<void> }>;
