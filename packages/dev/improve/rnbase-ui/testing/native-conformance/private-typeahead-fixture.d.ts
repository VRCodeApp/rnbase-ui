import type { JSX, RefObject } from "react";
import type { KeyDownEvent, ViewProps } from "react-native";

export function TypeaheadFixture(props: {
  open?: boolean;
  labels?: string[];
  hiddenIndices?: number[];
  hiddenButLaidOut?: boolean;
  floatingFocus?: ViewProps["onFocus"];
  onMatch?: (index: number, event: unknown) => void;
  onTyping?: (typing: boolean) => void;
}): JSX.Element;

export function WindowTypeaheadFixture(props: {
  directReference: boolean;
  viewReference: boolean;
  labels?: string[];
  editorRef: RefObject<{ focus(): void } | null>;
  onMatch: (index: number, event: KeyDownEvent) => void;
  onTyping: (typing: boolean) => void;
  onKey: (surface: "reference" | "floating" | "outside", event: KeyDownEvent) => void;
}): JSX.Element;
