import * as React from "react";

export const ScrollAreaViewportContext = React.createContext(false);

export function useScrollAreaViewportContext() {
  if (!React.useContext(ScrollAreaViewportContext)) {
    throw new Error(
      "Base UI: ScrollAreaViewportContext missing. ScrollAreaViewport parts must be placed within <ScrollArea.Viewport>.",
    );
  }
}
