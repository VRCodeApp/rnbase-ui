import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Track filtered native item order independently of registration order.",
  `import * as React from "react";
import { nativeCompositeOrder } from "../../internals/composite/list/compareNativeOrder.native";

export const NativeFilteredMenuOrderContext = React.createContext<React.RefObject<number> | null>(
  null,
);

export function useNativeFilteredMenuItemOrder() {
  const collection = React.useContext(NativeFilteredMenuOrderContext);
  const order = React.useRef<{ collection: React.RefObject<number>; ordinal: number } | null>(null);

  return React.useCallback(
    (item: HTMLElement | null) => {
      if (!item || !collection) {
        return;
      }
      if (order.current?.collection !== collection) {
        order.current = { collection, ordinal: collection.current++ };
      }
      nativeCompositeOrder.set(item, order.current);
    },
    [collection],
  );
}
`,
);
