import type { JSX } from "react";

export function NestedNavigationFixture(props: {
  horizontal?: boolean;
  onFocusRequest: (host: string) => void;
}): JSX.Element;
