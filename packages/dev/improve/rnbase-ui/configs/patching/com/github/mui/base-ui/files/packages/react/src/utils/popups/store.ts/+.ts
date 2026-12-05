import { requireNode, definePatch } from "#patch";

import { createOverlaysEdits } from "#overlays";
export default definePatch({
  native: (root, file) => {
    const { edits, one, replace, findKind, importFrom, addAfter, addParameter, pair } =
      createOverlaysEdits(root, file);
    const popupElement = findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "popupElement",
      "popup element state",
    );
    edits.push(
      popupElement.replace(
        popupElement.text() +
          ";\n  /** Explicit ID registered by the rendered native popup. */\n  renderedPopupId: string | undefined",
      ),
    );
    const initialPopupElement = pair("popupElement", "null");
    edits.push(initialPopupElement.replace("popupElement: null,\n    renderedPopupId: undefined"));
    replace(
      "state.popupElement?.id ?? state.defaultPopupId",
      "state.renderedPopupId ?? state.popupElement?.id ?? state.defaultPopupId",
    );
    // The committed open prop releases the retained native exit after a deferred reopen request.
    replace(
      "!open && (state.preventUnmountingOnClose || preventUnmountOnClose)",
      `open
      ? state.openProp === false && state.preventUnmountingOnClose
      : state.preventUnmountingOnClose || preventUnmountOnClose`,
    );
    addParameter(
      findKind(
        "function_declaration",
        (node) => node.field("name")?.text() === "createPopupOpenState",
        "createPopupOpenState",
      ),
      "registeredTriggerId?: string",
    );
    addParameter(
      requireNode(
        findKind(
          "public_field_definition",
          (node) =>
            node.field("name")?.text() === "setOpen" &&
            node.field("value")?.is("arrow_function") === true,
          "popup store setOpen implementation",
        ).field("value"),
        "value",
      ),
      "registeredTriggerId?: string",
    );
    addAfter(
      one("const details = eventDetails as ChangeEventDetails;"),
      "\n    const requestedTrigger = details.trigger;",
    );
    replace(
      "const triggerId = trigger?.id ?? null;",
      "const triggerId = registeredTriggerId ?? trigger?.id ?? null;",
    );
    replace(
      "createPopupOpenState(this.state, nextOpen, details.trigger, preventUnmountOnClose)",
      `createPopupOpenState(
        this.state,
        nextOpen,
        details.trigger,
        preventUnmountOnClose,
        (details.trigger === requestedTrigger ? registeredTriggerId : undefined) ??
          Array.from(this.context.triggerElements.entries()).find(([, node]) => node === details.trigger)?.[0],
      )`,
    );
    replace(
      "closeTrigger?.isConnected ? closeTrigger : undefined",
      `closeTrigger &&
        (closeTrigger.isConnected ??
          (this.context.triggerElements.hasElement(closeTrigger) ||
            (!this.anchorsToActiveTrigger() && this.state.anchorElement === closeTrigger)))
          ? closeTrigger
          : undefined`,
    );
    replace(
      "if (activeTriggerId == null) { return undefined; }",
      `if (activeTriggerId == null) {
        // A value popup has a single anchor and no DOM id on its native ref.
        return this.anchorsToActiveTrigger() ? undefined : activeTriggerElementSelector(this.state);
      }`,
    );
    addAfter(
      importFrom("./createEventEmitter"),
      "\nimport { isVirtualPointerEvent } from './event';",
    );
    replace(
      "(event as MouseEvent | undefined)?.detail === 0",
      `((((event as MouseEvent | undefined)?.detail === 0) &&
          (!(event as PointerEvent).pointerType || isVirtualPointerEvent(event as PointerEvent))) ||
        (event as KeyboardEvent | undefined)?.key === 'Enter' ||
        (event as KeyboardEvent | undefined)?.key === ' ')`,
    );
    const unmountState = findKind(
      "variable_declarator",
      (node) => node.field("name")?.text() === "unmountState",
      "popup unmount state",
    );
    edits.push(
      requireNode(unmountState.field("value"), "popup unmount state value").replace(`{
      // The Root mirrors mounted in its layout effect. Updating the store here lets native
      // portal listeners detach before a controlled reopen in the same React batch commits.
      preventUnmountingOnClose: false,
    }`),
    );
    return root.commitEdits(edits);
  },
});
