import { createModule } from "#patch";

export default createModule(
  "Expose the space available to the nearest anchored native popup.",
  `"use client";
import * as React from "react";

export type NativePopupAvailableSize = Readonly<{ width: number; height: number }>;
export const NativePopupAvailableSizeContext =
  React.createContext<NativePopupAvailableSize | undefined>(undefined);

/** Window space available on the resolved side, in layout points, after measurement. */
export function useNativePopupAvailableSize(): NativePopupAvailableSize | undefined {
  return React.useContext(NativePopupAvailableSizeContext);
}
`,
);
