import { definePatch } from "#patch";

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
      addAfter(
        importFrom("./TooltipTriggerDataAttributes"),
        "\nimport { closestNativeTooltipTrigger, containsNativeTooltipTarget as contains, getNativeTooltipTarget as getTargetElement, useNativeTooltipTriggerRegistration } from './nativeTooltipTargets.native';",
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
        "useFocus(store, { enabled: !disabled, triggerElementRef })",
      );
      edits.push(
        pair("id", "thisTriggerId").replace(
          "id: thisTriggerId, disabled, delayLongPress: Math.max(450, getOpenDelay())",
        ),
      );
    } else {
      replace(
        "useFocus(store, { delay: delayWithDefault })",
        "useFocus(store, { delay: delayWithDefault, triggerElementRef })",
      );
      replace(
        "{ id: thisTriggerId }",
        "{ id: thisTriggerId, role: 'link', focusable: true, delayLongPress: Math.max(450, delayWithDefault) }",
      );
    }
    return root.commitEdits(edits);
  },
});
