import { definePatch, requireNode } from "#patch";

export default definePatch({
  native(root) {
    const entry = requireNode(
      root.find({ rule: { pattern: "export { CompositeRoot } from './root/CompositeRoot';" } }),
      "CompositeRoot package export",
    );
    return root.commitEdits([
      entry.replace(`import * as React from "react";
import { CompositeRoot as NativeCompositeRoot } from "./root/CompositeRoot";

export function CompositeRoot<Metadata extends {}, State extends Record<string, any>>(
  props: Parameters<typeof NativeCompositeRoot<Metadata, State>>[0],
) {
  return React.createElement(NativeCompositeRoot<Metadata, State>, {
    ...props,
    nativeRovingTabs: props.nativeRovingTabs ?? true,
  });
}

export namespace CompositeRoot {
  export type Props<Metadata, State extends Record<string, any>> =
    NativeCompositeRoot.Props<Metadata, State>;
  export type State = NativeCompositeRoot.State;
}`),
    ]);
  },
});
