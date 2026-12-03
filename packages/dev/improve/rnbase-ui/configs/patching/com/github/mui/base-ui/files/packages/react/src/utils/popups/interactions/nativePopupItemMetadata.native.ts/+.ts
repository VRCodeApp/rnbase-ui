import { createModule } from "#patch";

export default createModule(
  "Associate popup item state with its native view independently of DOM attributes.",
  `import type { InteractionType } from "@base-ui/utils/useEnhancedClickHandler";

interface NativePopupItemMetadata {
  id?: string | undefined;
  disabled?: boolean | undefined;
  hidden?: boolean | undefined;
  row?: object | undefined;
}

export const nativePopupItemMetadata = new WeakMap<Element, NativePopupItemMetadata>();
export const nativePopupItemPressType = new WeakMap<Event, InteractionType>();
`,
);
