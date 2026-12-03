import type { JSX } from "react";
import type { ViewProps } from "react-native";

export function TypeaheadFixture(props: {
  open?: boolean;
  labels?: string[];
  hiddenIndices?: number[];
  hiddenButLaidOut?: boolean;
  floatingFocus?: ViewProps["onFocus"];
  onMatch?: (index: number, event: unknown) => void;
  onTyping?: (typing: boolean) => void;
}): JSX.Element;
