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

export function ClientPointFixture(props: {
  axis?: "x" | "y" | "both";
  enabled?: boolean;
  useTriggerProps?: boolean;
  focusOpen?: boolean;
  geometry?: React.RefObject<PointRect>;
  commands: React.Ref<PointCommands>;
}): React.JSX.Element;
