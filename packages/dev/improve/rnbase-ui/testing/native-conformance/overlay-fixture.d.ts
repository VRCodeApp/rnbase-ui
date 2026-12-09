import type * as React from "react";
import type { render, screen } from "@testing-library/react-native";
import type { AppStateStatus, View } from "react-native";

type Node = ReturnType<typeof screen.getByTestId>;
type DrawerPhase = "down" | "move" | "up" | "cancel";
type Point = { clientX: number; clientY: number };

export function nativePublicHost(node: Node): React.ComponentRef<typeof View> & {
  _nativeTag: number;
};
export function deliverPressEvent<T extends object>(
  target: Node,
  phase: "PointerDown" | "PointerUp" | "PointerCancel" | "Click",
  nativeEvent: T,
): Promise<{ nativeEvent: T; defaultPrevented: boolean }>;
export function nativeBubble(
  target: Node,
  handler: string,
  event: { nativeEvent: object; type?: string; key?: string; relatedTarget?: object | null },
): Promise<{ defaultPrevented: boolean }>;
export function deliverAcceptedNativeFocus(node: Node): Promise<{ type: string; target: number }>;
export function flushOverlayCloseFocus(): Promise<void>;
export function nativeEscape(target: Node, stopPropagation?: () => void): Promise<void>;
export function nativeFocusObserved(target: Node): boolean;
export function focusFixtureInput(target: Node): Promise<() => Promise<void>>;
export function holdNativeHostAnimation(): {
  attach(host: React.ComponentRef<typeof View> | null): void;
  read: jest.Mock;
  finish(): Promise<void>;
};
export function withNativeHostAncestors<T>(target: Node, dispatch: () => Promise<T>): Promise<T>;
export function internalBackdropBeside(target: Node): Node | null;
export function internalBackdropPressTarget(target: Node): Node;
export function measureNestedFixtureAnchor(target: Node): void;
export function measureNativeFixture(
  node: Node,
  readRect: () => { x: number; y: number; width: number; height: number },
): jest.SpyInstance;
export function nativePositionerRect(node: Node): { x: number; y: number };
export function nativeLayout(target: Node, width: number, height: number): Promise<void>;
export function placeNestedFixturePopover(
  label: string,
  popupId: string,
  queries?: Pick<typeof screen, "getByRole" | "getByTestId">,
): Promise<void>;
export function nativePointer(
  target: Node,
  type: "pointerDown" | "pointerUp" | "pointerEnter" | "pointerLeave" | "pointerMove",
  fields?: {
    pointerType?: "mouse" | "touch" | "pen";
    relatedTarget?: Node;
    button?: number;
    buttons?: number;
    pointerId?: number;
    timeStamp?: number;
    clientX?: number;
    clientY?: number;
  },
): Promise<void>;
export function layoutDrawer(popup: Node, viewport?: Node): Promise<void>;
export function nativeDrawerPointer(
  target: Node,
  phase: DrawerPhase,
  fields: Partial<Point> & {
    timeStamp?: number;
    pointerId?: number;
    buttons?: number;
    locationX?: number;
    locationY?: number;
    bubbleTouches?: boolean;
  },
): Promise<void>;
export function nativeDrawerSteps(
  target: Node,
  steps: { type: DrawerPhase; x: number; y: number; time: number }[],
): Promise<void>;
export function nativeOutsidePress(target: Node): Promise<void>;
export function renderUnderPortalHost<Props extends object>(
  element: React.ReactElement<Props>,
): Promise<Awaited<ReturnType<typeof render>> & { setProps(props: Partial<Props>): Promise<void> }>;
export function pointerHover(target: Node, entering: boolean): Promise<void>;
export function toastPointer(
  target: Node,
  phase: "start" | "move" | "end" | "cancel",
  point: Point,
  origin?: Node,
): Promise<void>;
export function observeToastAppState(): (state: AppStateStatus) => Promise<void>;
export const nativeClock: {
  withFakeTimers(options?: Parameters<typeof jest.useFakeTimers>[0]): void;
  tickAsync(milliseconds: number): Promise<void>;
};
export const toastClock: typeof nativeClock;
export function observeNativeBack(): {
  registeredRequest(): () => boolean | null | undefined;
  request(listener: () => boolean | null | undefined): Promise<boolean | null | undefined>;
};
