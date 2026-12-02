import { createModule } from "@-/dev.improve.rnbase-ui.configs/patch";

export default createModule(
  "Associate popup item state with its native view independently of DOM attributes.",
  `interface NativePopupItemMetadata {
  id?: string | undefined;
  disabled?: boolean | undefined;
  hidden?: boolean | undefined;
}

export const nativePopupItemMetadata = new WeakMap<Element, NativePopupItemMetadata>();
`,
);
