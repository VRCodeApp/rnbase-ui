import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Describe native positioning refs and virtual anchors independently of the browser positioner.",
  `import type { ComputePositionReturn } from "@floating-ui/core";
import type { Placement } from "@floating-ui/utils";
import type { ViewStyle } from "react-native";
import type { NativeAnchorTarget } from "../../../internals/useNativeAnchoredLayout.native";

export type { Derivable, Middleware } from "@floating-ui/core";
export type { Dimensions, Padding, Placement, Side } from "@floating-ui/utils";

export type VirtualElement = NativeAnchorTarget;
export type ReferenceType = NativeAnchorTarget;

export interface UseFloatingOptions {
  open?: boolean | undefined;
  placement?: Placement | undefined;
}

export interface UseFloatingReturn extends ComputePositionReturn {
  floatingStyles: ViewStyle;
  isPositioned: boolean;
  update: () => void;
}
`,
);
