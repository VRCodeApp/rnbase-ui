import { rangePatchTargets } from "#ranges";
import { overlayPatchTargets } from "#overlays";
import { menuPatchTargets } from "#menus";
import { comboboxPatchTargets } from "#comboboxes";
import { selectPatchTargets } from "#selects";

export const nativeOverrides = new URL("./@overrides/", import.meta.url);
export const nativePatch = new URL("./patch.ts", import.meta.url);
export const formPatchTargets = [
  "checkbox-group/CheckboxGroup.tsx",
  "field/description/FieldDescription.tsx",
  "field/error/FieldError.tsx",
  "field/root/FieldRoot.tsx",
  "form/Form.tsx",
  "internals/field-register-control/useFieldControlRegistration.ts",
  "internals/labelable-provider/LabelableProvider.tsx",
] as const;
export const collectionPatchTargets = [
  "accordion/panel/AccordionPanel.tsx",
  "collapsible/panel/CollapsiblePanel.tsx",
  "collapsible/root/useCollapsibleRoot.ts",
  "internals/composite/list/CompositeList.tsx",
  "internals/composite/list/CompositeListModel.ts",
  "tabs/root/TabsRoot.tsx",
  "tabs/panel/TabsPanel.tsx",
  "toolbar/button/ToolbarButton.tsx",
  "toolbar/input/ToolbarInput.tsx",
  "toast/action/ToastAction.tsx",
  "toast/close/ToastClose.tsx",
  "toast/provider/ToastProvider.tsx",
  "toast/store.ts",
  "toast/useToastManager.ts",
  "toast/utils/useToastLabelPart.ts",
] as const;
export const nativePatchTargets = [
  "@base-ui-utils/useAnimationFrame.ts",
  "@base-ui-utils/store/useStore.ts",
  ...rangePatchTargets,
  ...overlayPatchTargets,
  ...menuPatchTargets,
  ...comboboxPatchTargets,
  ...selectPatchTargets,
  ...formPatchTargets,
  ...collectionPatchTargets,
] as const;
