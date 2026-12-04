import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
export default definePatch({
  native: (root, file) => {
    const { edits, kind, find, replace, importFrom, removeImports, after, prop, removeProperty } =
      createMenusEdits(root, file);
    after(
      importFrom("../../internals/reasons"),
      "\nimport { nativePopupItemMetadata } from '../../utils/popups/interactions/nativePopupItemMetadata.native';\nimport { isNativeMenuKeyboardClick, isNativeMenuTouchPress } from '../utils/useNativeMenuOpenMethod.native';",
    );
    replace(
      "!nextOpen && eventDetails.reason !== REASONS.itemPress && nativeEvent?.type === 'click' && (nativeEvent as PointerEvent).pointerType === 'touch' && !this.context.allowTouchToClose",
      "!nextOpen && eventDetails.reason !== REASONS.itemPress && isNativeMenuTouchPress(nativeEvent) && !this.context.allowTouchToClose",
    );
    removeImports("../../utils/isKeyboardOpen");
    removeProperty(
      kind(
        "import_specifier",
        (node) => node.field("name").text() === "getPressPopupInstantType",
        "press popup instant helper import",
      ),
    );
    after(
      find("let instantType: State<Payload>['instantType'];"),
      "\n    const keyboardPress = isNativeMenuKeyboardClick(reason, nativeEvent);",
    );
    replace(
      "getPressPopupInstantType(nextOpen, reason, nativeEvent)",
      "keyboardPress ? 'click' : !nextOpen && (reason === REASONS.escapeKey || reason == null) ? 'dismiss' : undefined",
    );
    replace(
      "isKeyboardOpen(reason, nativeEvent)",
      "(reason === REASONS.listNavigation || keyboardPress)",
    );
    after(
      kind(
        "property_signature",
        (node) => node.field("name").text() === "listElement",
        "list element state",
      ),
      `;
  listNativeId: string | undefined;
  nativeTriggerLabel: { owner: string | undefined; id: string | undefined } | undefined`,
    );
    after(
      kind(
        "property_signature",
        (node) => node.field("name").text() === "instantType",
        "instant type state",
      ),
      ";\n  nativeEntryPending: boolean",
    );
    after(
      prop("listElement", "null"),
      ", listNativeId: undefined, nativeTriggerLabel: undefined, nativeEntryPending: false",
    );
    after(
      prop("listElement", "(state: State<unknown>) => state.listElement"),
      `,
  activeTriggerLabelId: (state: State<unknown>) => {
    const activeId = popupStoreSelectors.activeTriggerId(state);
    const label = state.nativeTriggerLabel;
    return label?.owner === activeId ? (label?.id ?? activeId) : activeId;
  }`,
    );
    // UIKit exposes virtual menu focus through the selected accessibility trait.
    replace("platform.engine.webkit", "platform.os.ios");
    replace("state.listElement?.id || popupId", "state.listNativeId || popupId");
    after(
      prop("highlightedItemId", "$SELECTOR"),
      ",\n  highlightedItem: (state: State<unknown>) => state.highlightedItem,\n  nativeEntryPending: (state: State<unknown>) => state.nativeEntryPending",
    );
    replace(
      "state.highlightedItem?.id || undefined",
      "state.highlightedItem && nativePopupItemMetadata.get(state.highlightedItem)?.id",
    );
    return root.commitEdits(edits);
  },
});
