import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Adapt portal creation and synchronous callbacks at the React DOM boundary.",
  `import { createElement, Fragment, type ReactNode } from "react";

export function flushSync<T>(callback: () => T): T {
  return callback();
}

export function createPortal(children: ReactNode, _container: unknown, key?: string | null) {
  return createElement(Fragment, { key }, children);
}
`,
);
