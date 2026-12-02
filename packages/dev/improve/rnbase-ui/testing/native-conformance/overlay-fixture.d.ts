import type * as React from "react";
import type { render, screen } from "@testing-library/react-native";
import type { AppStateStatus, View } from "react-native";

type Node = ReturnType<typeof screen.getByTestId>;
type DrawerPhase = "down" | "move" | "up" | "cancel";
type Point = { clientX: number; clientY: number };

export function nativePublicHost(node: Node): React.ComponentRef<typeof View> & {
  _nativeTag: number;
};
export function nativeBubble(
  target: Node,
  handler: string,
  event: { nativeEvent: object; key?: string },
): Promise<{ defaultPrevented: boolean }>;
export function flushOverlayCloseFocus(): Promise<void>;
export function layoutDrawer(popup: Node, viewport?: Node): Promise<void>;
export function nativeDrawerPointer(
  target: Node,
  phase: DrawerPhase,
  fields: Point & { timeStamp?: number; pointerId?: number; buttons?: number },
): Promise<void>;
export function nativeDrawerSteps(
  target: Node,
  steps: { type: DrawerPhase; x: number; y: number; time: number }[],
): Promise<void>;
export function nativeOutsidePress(target: Node): Promise<void>;
export function renderUnderPortalHost(
  element: React.ReactElement,
): Promise<Awaited<ReturnType<typeof render>>>;
export function pointerHover(target: Node, entering: boolean): Promise<void>;
export function toastPointer(
  target: Node,
  phase: "start" | "move" | "end" | "cancel",
  point: Point,
): Promise<void>;
export function observeToastAppState(): (state: AppStateStatus) => Promise<void>;
export const toastClock: {
  withFakeTimers(): void;
  tickAsync(milliseconds: number): Promise<void>;
};
export function observeNativeBack(): {
  registeredRequest(): () => boolean | null | undefined;
  request(listener: () => boolean | null | undefined): Promise<boolean | null | undefined>;
};
