import type * as React from "react";
import type { CompositeItem } from "@rnbase-ui/react/internals/composite";
import type { screen } from "@testing-library/react-native";
import type { View } from "react-native";

type Node = ReturnType<typeof screen.getByTestId>;
type ItemProps = CompositeItem.Props<Record<string, unknown>, Record<string, never>>;

export function NativeCompositeItem(props: ItemProps & { testID?: string }): React.JSX.Element;
export function nativeCompositeRef(node: Node): React.ComponentRef<typeof View>;
export function hasCompositeFocus(node: Node): boolean;
export function compositeKeyDown(
  node: Node,
  fields: { key: string },
  nativeOnly?: boolean,
): Promise<boolean>;
