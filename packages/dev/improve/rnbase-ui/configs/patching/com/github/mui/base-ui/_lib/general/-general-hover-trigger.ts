import { definePatch, requireNode } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, replace, findKind, importFrom, removeImport, addAfter, pair, callOptions } =
      createOverlaysEdits(root, file);
    const options = callOptions("hoverProps");
    const openBrace = options.children().find((node) => node.is("{"))!;
    addAfter(
      openBrace,
      file.startsWith("tooltip/")
        ? " longPress: true, tooltip: { closeOnClick }, closeOnInitialLeave: true,"
        : " longPress: true, closeOnInitialLeave: true, immediateHandoff: true,",
    );
    if (file.startsWith("tooltip/")) {
      removeImport("@floating-ui/utils/dom");
      removeImport("@base-ui/utils/shadowDom");
      removeImport("../../utils/popups/interactions/hoverIntent");
      replace("const hoverIntent = getHoverIntent(store);", "");
      addAfter(
        importFrom("../../utils/popups/interactions/useHoverTriggerInteraction"),
        "\nimport { nativeHoverCancelPendingOpen, nativeHoverOpenEvents } from '../../utils/popups/interactions/useHoverTriggerInteraction.native';",
      );
      replace(
        "hoverIntent.cancelPendingOpen()",
        "triggerElementRef.current && nativeHoverCancelPendingOpen.get(triggerElementRef.current)?.()",
      );
      const nestedHover = findKind(
        "variable_declarator",
        (node) => node.field("name")?.text() === "handleNestedTriggerHover",
        "nested hover declaration",
      );
      const hoverParameters = requireNode(
        nestedHover.field("value")?.field("parameters"),
        "handleNestedTriggerHover parameters",
      );
      edits.push(hoverParameters.replace("(event: MouseEvent, target: Element | null)"));
      replace("const target = getTargetElement(event);", "");
      replace(
        "store.setOpen(true, createChangeEventDetails(REASONS.triggerHover, event, triggerEl))",
        `nativeHoverOpenEvents.add(event);
          store.setOpen(true, createChangeEventDetails(REASONS.triggerHover, event, triggerEl))`,
      );
      const mouseOver = findKind(
        "method_definition",
        (node) => node.field("name")?.text() === "onMouseOver",
        "nested hover pointer handler",
      );
      edits.push(
        mouseOver.replace(`onPointerOver(event: React.PointerEvent) {
          pointerTypeRef.current = event.nativeEvent.pointerType ?? pointerTypeRef.current;
          handleNestedTriggerHover(event.nativeEvent as unknown as MouseEvent, getTargetElement(event));
        }`),
      );
      const mouseLeave = findKind(
        "method_definition",
        (node) => node.field("name")?.text() === "onMouseLeave",
        "nested hover leave handler",
      );
      edits.push(
        requireNode(mouseLeave.field("name"), "onMouseLeave name").replace("onPointerLeave"),
      );
      for (const node of root.findAll({ rule: { pattern: "event.pointerType" } })) {
        edits.push(node.replace("event.nativeEvent.pointerType"));
      }
      addAfter(
        importFrom("./TooltipTriggerDataAttributes"),
        "\nimport { isNativeEventPrevented } from '../../internals/nativeEventPrevented.native';\nimport { closestNativeTooltipTrigger, containsNativeTooltipTarget as contains, getNativeTooltipTarget as getTargetElement, useNativeTooltipTriggerRegistration } from './nativeTooltipTargets.native';",
      );
      addAfter(importFrom("react"), '\nimport { Platform } from "react-native";');
      const openDelay = findKind(
        "function_declaration",
        (node) => node.field("name")?.text() === "getOpenDelay",
        "tooltip open delay",
      );
      const openDelayBrace = openDelay
        .field("body")!
        .children()
        .find((node) => node.is("{"))!;
      addAfter(
        openDelayBrace,
        `
    if (store.select('transitionStatus') === 'ending' &&
        store.select('lastOpenChangeReason') === REASONS.triggerHover &&
        store.select('isTriggerActive', thisTriggerId)) {
      return 0;
    }`,
      );
      edits.push(
        findKind(
          "function_declaration",
          (node) => node.field("name")?.text() === "getTargetElement",
          "browser target helper",
        ).replace(""),
      );
      replace(
        "closest(target, `[${TOOLTIP_TRIGGER_IDENTIFIER}]`)",
        "closestNativeTooltipTrigger(target)",
      );
      replace(
        "getTargetElement(event.nativeEvent)",
        "getTargetElement(event.target ? event : event.nativeEvent)",
      );
      addAfter(
        one("const disabled = disabledProp || rootDisabled;"),
        "\n  const registerNativeTrigger = useNativeTooltipTriggerRegistration(disabled);",
      );
      edits.push(
        pair("ref", "[forwardedRef, registerTrigger, triggerElementRef]").replace(
          "ref: [forwardedRef, registerTrigger, triggerElementRef, registerNativeTrigger]",
        ),
      );
      replace(
        "useFocus(store, { enabled: !disabled })",
        "useFocus(store, { enabled: !disabled, triggerElementRef, preserveWindowDismissal: true })",
      );
      const focus = findKind(
        "method_definition",
        (node) => node.field("name")?.text() === "onFocus",
        "tooltip focus handler",
      );
      const focusBrace = focus
        .field("body")!
        .children()
        .find((node) => node.is("{"))!;
      addAfter(
        focusBrace,
        `
          if (
            disabled &&
            !rootDisabled &&
            event.target === event.currentTarget &&
            store.select('open') &&
            !store.select('isTriggerActive', thisTriggerId) &&
            !isNativeEventPrevented(event)
          ) {
            store.setOpen(false, createChangeEventDetails(REASONS.triggerFocus, event.nativeEvent));
            return;
          }`,
      );
      edits.push(
        pair("id", "thisTriggerId").replace(
          `id: thisTriggerId,
        ...(Platform.OS === 'android' && disabled && !rootDisabled && !componentProps.render
          ? { 'aria-disabled': true, focusable: true }
          : { disabled }),
        rnbaseHoverableWhenDisabled: !disabled && Boolean(componentProps.render) || undefined,
        delayLongPress: Math.max(450, getOpenDelay())`,
        ),
      );
    } else {
      replace(
        "useFocus(store, { delay: delayWithDefault })",
        "useFocus(store, { delay: delayWithDefault, triggerElementRef, preserveWindowDismissal: true })",
      );
      replace(
        "{ id: thisTriggerId }",
        "{ id: thisTriggerId, role: 'link', focusable: true, delayLongPress: Math.max(450, delayWithDefault) }",
      );
    }
    return root.commitEdits(edits);
  },
});
