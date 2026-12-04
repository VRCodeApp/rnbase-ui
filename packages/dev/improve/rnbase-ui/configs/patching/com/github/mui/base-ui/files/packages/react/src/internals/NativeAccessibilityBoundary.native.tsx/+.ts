import { createModule } from "#patch";

export default createModule(
  "Track accessibility visibility at the mounted native portal destination.",
  `import * as React from "react";

export const NativeAccessibilityHiddenContext = React.createContext(false);

export function NativeAccessibilityBoundary({ hidden, children }: {
  hidden?: boolean | undefined;
  children: React.ReactNode;
}) {
  const ancestorHidden = React.useContext(NativeAccessibilityHiddenContext);
  return (
    <NativeAccessibilityHiddenContext.Provider value={ancestorHidden || hidden === true}>
      {children}
    </NativeAccessibilityHiddenContext.Provider>
  );
}
`,
);
