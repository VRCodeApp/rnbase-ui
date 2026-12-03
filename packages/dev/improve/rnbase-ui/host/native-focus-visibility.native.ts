import { createContext } from "react";

// The native element refs expose hierarchy but do not expose an ancestor's style.
// Carry the display state of hosts whose final native props the adapter resolves.
export const NativeFocusHiddenContext = createContext(false);
