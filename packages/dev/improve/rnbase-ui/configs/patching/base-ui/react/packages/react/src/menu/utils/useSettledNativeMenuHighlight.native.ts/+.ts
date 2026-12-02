import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Delay highlight notification until registered native menu items have settled.",
  `import * as React from "react";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { REASONS } from "../../internals/reasons";
import type { MenuStore } from "../store/MenuStore.native";

export function useSettledNativeMenuHighlight(
  store: MenuStore<unknown>,
  filtered: boolean,
  flush: () => void,
) {
  const pending = React.useRef<object | null>(null);
  React.useLayoutEffect(
    () => () => {
      pending.current = null;
    },
    [],
  );

  return useStableCallback(() => {
    if (!filtered || store.context.highlightReason !== REASONS.none) {
      pending.current = null;
      flush();
      return;
    }
    if (pending.current) {
      return;
    }

    // The query's active index can commit before filtered-out native refs detach.
    // Publish the item only after the collection has committed both updates.
    const update = {};
    pending.current = update;
    queueMicrotask(() => {
      if (pending.current === update) {
        pending.current = null;
        flush();
      }
    });
  });
}
`,
);
