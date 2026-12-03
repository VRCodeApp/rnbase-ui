/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Exercise the shipped private native interaction hooks. */
import * as React from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { createChangeEventDetails } from "../../../../../../npm/@rnbase-ui/react/dist/native/internals/createBaseUIEventDetails.js";
import { useClick } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useClick.native.js";
import { useHoverPopupInteraction } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useHoverPopupInteraction.native.js";
import { useHoverTriggerInteraction } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useHoverTriggerInteraction.native.js";
import {
  PopupTreeContext,
  PopupTreeNode,
  usePopupParentNodeId,
  usePopupTree,
} from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/tree/PopupTree.js";
import { PopupTreeRegistry } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/tree/PopupTreeRegistry.js";
import { createPrivateListStore } from "#private-list-store";

export function PointerPopupFixture({
  initialOpen = false,
  onOpenChange,
  click,
  hover,
  popupHover,
  typeable,
  directClick,
  wrapper,
  commands,
  nodeId,
  prefix = "",
}) {
  const [store] = React.useState(() => createPrivateListStore(initialOpen));
  const tree = usePopupTree();
  const parentNodeId = usePopupParentNodeId();
  const open = store.useState("open");
  const triggerRef = React.useRef(null);
  const clickProps = useClick(store, {
    enabled: click != null,
    ...click,
    triggerElementRef: triggerRef,
  });
  const hoverProps = useHoverTriggerInteraction(store, {
    enabled: hover != null,
    ...hover,
    triggerElementRef: triggerRef,
  });
  const popupProps = useHoverPopupInteraction(store, {
    enabled: popupHover != null,
    ...popupHover,
  });
  store.context.onOpenChange = onOpenChange;
  React.useLayoutEffect(() => {
    store.update({ popupTree: tree, popupNodeId: nodeId, popupParentNodeId: parentNodeId });
  }, [nodeId, parentNodeId, store, tree]);
  React.useImperativeHandle(
    commands,
    () => ({
      closeFromHover() {
        store.set("transitionStatus", "ending");
        store.setOpen(false, createChangeEventDetails("trigger-hover", { type: "pointerleave" }));
      },
    }),
    [store],
  );

  const registerTrigger = React.useCallback(
    (node) => {
      triggerRef.current = node;
      store.update({ activeTriggerElement: node, anchorElement: node });
    },
    [store],
  );
  const registerPopup = React.useCallback((node) => store.set("positionerElement", node), [store]);
  const { onClick: press, ...clickReference } = clickProps.reference ?? {};
  const trigger = directClick ? (
    <View {...clickProps.reference} testID={prefix + "reference"} ref={registerTrigger} />
  ) : typeable ? (
    <TextInput
      {...(!wrapper && hoverProps)}
      {...clickReference}
      testID={prefix + "reference"}
      ref={registerTrigger}
      onPressIn={press}
    />
  ) : (
    <Pressable
      {...(!wrapper && hoverProps)}
      {...clickReference}
      ref={registerTrigger}
      accessibilityRole="button"
      testID={prefix + "reference"}
      onPress={press}
    >
      <Text testID={prefix + "trigger-child"}>Reference</Text>
    </Pressable>
  );
  return (
    <>
      {wrapper ? (
        <View {...hoverProps} testID={prefix + "wrapper"}>
          {trigger}
        </View>
      ) : (
        trigger
      )}
      {open && <View {...popupProps} testID={prefix + "floating"} ref={registerPopup} />}
    </>
  );
}

function Descendant({ open, hasFloating }) {
  const tree = usePopupTree();
  const childRef = React.useRef(null);
  React.useLayoutEffect(() => {
    const node = {
      id: "child",
      parentId: "root",
      context: {
        open,
        elements: { floating: childRef.current, domReference: null },
        rootStore: { context: {} },
      },
    };
    tree.addNode(node);
    return () => tree.removeNode(node);
  }, [open, tree]);
  return hasFloating ? <View ref={childRef} testID="child-floating" /> : null;
}

export function HoverPopupTreeFixture({ childOpen, contextless, onOpenChange }) {
  const [tree] = React.useState(() => new PopupTreeRegistry());
  const popup = (
    <PointerPopupFixture
      nodeId={contextless ? undefined : "root"}
      hover={{ delay: { close: 100 } }}
      popupHover={{ closeDelay: 100 }}
      onOpenChange={onOpenChange}
    />
  );
  return (
    <PopupTreeContext.Provider value={tree}>
      <View testID="outside">
        <Descendant open={childOpen} hasFloating={!contextless} />
        {contextless ? <PopupTreeNode id="root">{popup}</PopupTreeNode> : popup}
      </View>
    </PopupTreeContext.Provider>
  );
}
