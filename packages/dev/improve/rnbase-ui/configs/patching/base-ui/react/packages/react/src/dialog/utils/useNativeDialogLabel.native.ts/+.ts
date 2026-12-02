import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Resolve accessible labels on native Dialog hosts.",
  `import * as React from "react";
import { Platform } from "react-native";
import type { DialogStore } from "../store/DialogStore";

export interface NativeDialogLabel {
  id: string;
  text: string;
}

type LabelProps = {
  children?: React.ReactNode;
  "aria-label"?: string;
  accessibilityLabel?: string;
};

function getLabelText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(getLabelText).join("");
  }
  if (React.isValidElement<LabelProps>(node)) {
    return (
      node.props["aria-label"] ?? node.props.accessibilityLabel ?? getLabelText(node.props.children)
    );
  }
  return "";
}

export function useNativeDialogLabel(
  store: DialogStore<unknown>,
  key: "nativeTitle" | "nativeDescription",
  id: string | undefined,
  element: React.ReactElement,
) {
  const text = Platform.OS === "ios" ? getLabelText(element).trim() : "";
  React.useLayoutEffect(() => {
    if (!id || !text) {
      return undefined;
    }
    const label = { id, text };
    store.set(key, label);
    return () => {
      if (store.state[key] === label) {
        store.set(key, undefined);
      }
    };
  }, [store, key, id, text]);
}
`,
);
