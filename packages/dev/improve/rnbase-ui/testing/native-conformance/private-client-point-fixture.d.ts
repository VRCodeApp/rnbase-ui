import type * as React from "react";
import type { ViewProps } from "react-native";

export interface PointRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PointCommands {
  measure(): Promise<PointRect | null>;
  override(): unknown;
  usesHost(): boolean;
}

export interface PointReference {
  getBoundingClientRect(): PointRect;
}

export interface ClientPointStore {
  state: { anchorOverride: PointReference | null };
  select(key: "anchor" | "anchorElement" | "positionerElement"): PointReference | null;
  select(key: "open"): boolean;
  useState(key: "open"): boolean;
  set(key: "anchorOverride", value: PointReference | null): void;
  set(key: "anchorElement" | "positionerElement", value: PointReference | null): void;
  set(key: "open", value: boolean): void;
}

export function useFixtureClientPoint(
  store: ClientPointStore,
  options?: { enabled?: boolean; axis?: "x" | "y" | "both" },
): { reference?: Pick<ViewProps, "onPointerMove"> };

export function measureClientPointAnchor(
  anchor: PointReference | null,
  receive: (value: PointRect | null) => void,
): void;

export function createClientPointStore(
  anchorElement?: PointReference | null,
  positionerElement?: PointReference | null,
): ClientPointStore;

export function ClientPointConsumer(props: { store: ClientPointStore; enabled?: boolean }): null;

export function ClientPointFixture(props: {
  axis?: "x" | "y" | "both";
  enabled?: boolean;
  useTriggerProps?: boolean;
  focusOpen?: boolean;
  geometry?: React.RefObject<PointRect>;
  commands: React.Ref<PointCommands>;
}): React.JSX.Element;
