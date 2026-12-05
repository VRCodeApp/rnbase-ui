import type * as React from "react";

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
  set(key: "anchorOverride", value: PointReference | null): void;
}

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
