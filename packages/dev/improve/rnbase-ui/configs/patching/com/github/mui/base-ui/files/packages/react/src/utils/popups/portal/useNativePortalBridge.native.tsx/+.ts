import { createModule } from "#patch";

export default createModule(
  "Capture React contexts at the caller and restore them at a native portal destination.",
  `"use client";

import * as React from "react";
import { CheckboxGroupContext } from "../../../checkbox-group/CheckboxGroupContext";
import {
  ComboboxDerivedItemsContext,
  ComboboxHasItemsContext,
  ComboboxInputValueContext,
  ComboboxRootContext,
} from "../../../combobox/root/ComboboxRootContext";
import { FieldItemContext } from "../../../field/item/FieldItemContext";
import { FieldsetRootContext } from "../../../fieldset/root/FieldsetRootContext";
import { CompositeListContext } from "../../../internals/composite/list/CompositeListContext";
import { CompositeRootContext } from "../../../internals/composite/root/CompositeRootContext";
import { DirectionContext } from "../../../internals/direction-context/DirectionContext";
import { FieldRootContext } from "../../../internals/field-root-context/FieldRootContext";
import { FormContext } from "../../../internals/form-context/FormContext";
import { NativeFormContext } from "../../../internals/form-context/NativeFormContext.native";
import { LabelableContext } from "../../../internals/labelable-provider/LabelableContext";
import { RadioGroupContext, RadioPortalContext } from "../../../radio-group/RadioGroupContext.native";
import { SliderRootContext } from "../../../slider/root/SliderRootContext";
import { DialogRootContext } from "../../../dialog/root/DialogRootContext";
import { DialogPortalContext } from "../../../dialog/portal/DialogPortalContext";
import { DrawerRootContext } from "../../../drawer/root/DrawerRootContext";
import { DrawerProviderContext } from "../../../drawer/provider/DrawerProviderContext";
import { PopoverRootContext } from "../../../popover/root/PopoverRootContext";
import { PopoverPortalContext } from "../../../popover/portal/PopoverPortalContext";
import { PreviewCardRootContext } from "../../../preview-card/root/PreviewCardContext";
import { PreviewCardPortalContext } from "../../../preview-card/portal/PreviewCardPortalContext";
import { TooltipRootContext } from "../../../tooltip/root/TooltipRootContext";
import { TooltipPortalContext } from "../../../tooltip/portal/TooltipPortalContext";
import { TooltipProviderContext } from "../../../tooltip/provider/TooltipProviderContext";
import { NativeOverlayFocusContext } from "../focus/NativeOverlayFocusContext.native";
import { PopupTreeContext, PopupTreeNode, usePopupParentNodeId } from "../tree/PopupTree";

const portalContexts = [
  CheckboxGroupContext,
  ComboboxRootContext,
  ComboboxHasItemsContext,
  ComboboxDerivedItemsContext,
  ComboboxInputValueContext,
  DirectionContext,
  FieldItemContext,
  FieldRootContext,
  FieldsetRootContext,
  FormContext,
  NativeFormContext,
  LabelableContext,
  RadioGroupContext,
  SliderRootContext,
  DialogRootContext,
  DialogPortalContext,
  DrawerRootContext,
  DrawerProviderContext,
  PopoverRootContext,
  PopoverPortalContext,
  PreviewCardRootContext,
  PreviewCardPortalContext,
  TooltipRootContext,
  TooltipPortalContext,
  TooltipProviderContext,
  NativeOverlayFocusContext,
  PopupTreeContext,
] as React.Context<unknown>[];

export function useNativePortalBridge() {
  const values = portalContexts.map((context) => React.use(context));
  const group = React.use(RadioGroupContext);
  const inherited = React.use(RadioPortalContext);
  const list = React.use(CompositeListContext);
  const root = React.use(CompositeRootContext);
  const radio = React.useMemo(() => {
    if (!group) return undefined;
    return inherited?.group === group ? inherited : { group, list, root };
  }, [group, inherited, list, root]);
  const parentId = usePopupParentNodeId() ?? undefined;
  return React.useCallback(
    (children: React.ReactNode) => {
      const node = (
        <RadioPortalContext.Provider value={radio}>
          <PopupTreeNode id={parentId}>{children}</PopupTreeNode>
        </RadioPortalContext.Provider>
      );
      return portalContexts.reduceRight<React.ReactNode>(
        (nested, Context, index) => (
          <Context.Provider value={values[index]}>{nested}</Context.Provider>
        ),
        node,
      );
    },
    [parentId, radio, ...values],
  );
}
`,
);
