/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Exercise shipped private list interaction code. */
import * as React from "react";
import { Text, TextInput, View } from "react-native";
import { useTypeahead } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useTypeahead.native.js";
import { nativePopupItemMetadata } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/nativePopupItemMetadata.native.js";
import { createPrivateListStore } from "#private-list-store";

const defaultLabels = ["one", "two", "three"];

export function TypeaheadFixture({
  open = true,
  labels = defaultLabels,
  onMatch = undefined,
  onTyping = undefined,
  hiddenIndices = undefined,
  hiddenButLaidOut = false,
  floatingFocus = undefined,
}) {
  const [store] = React.useState(() => createPrivateListStore(open));
  const listRef = React.useRef(labels);
  const elementsRef = React.useRef([]);
  const [activeIndex, setActiveIndex] = React.useState(null);
  const typeahead = useTypeahead(store, {
    listRef,
    elementsRef: hiddenIndices ? elementsRef : undefined,
    activeIndex,
    onMatch(index, event) {
      setActiveIndex(index);
      onMatch?.(index, event);
    },
    onTyping,
  });

  React.useLayoutEffect(() => {
    store.set("open", open);
  }, [open, store]);

  return (
    <>
      <View {...typeahead.reference} testID="reference">
        <TextInput testID="input" readOnly />
      </View>
      {open && (
        <View {...typeahead.floating} testID="floating">
          {labels.map((label, index) => {
            const hidden = hiddenIndices?.includes(index) ?? false;
            return (
              <View
                key={label}
                testID={`option-${index}`}
                accessibilityState={{ selected: activeIndex === index }}
                accessibilityElementsHidden={hidden || undefined}
                style={
                  hidden ? (hiddenButLaidOut ? { opacity: 0 } : { display: "none" }) : undefined
                }
                onFocus={floatingFocus}
                ref={(node) => {
                  elementsRef.current[index] = node;
                  if (node) {
                    nativePopupItemMetadata.set(node, { hidden });
                    return () => {
                      elementsRef.current[index] = null;
                      nativePopupItemMetadata.delete(node);
                    };
                  }
                  return undefined;
                }}
              >
                <Text>{label}</Text>
              </View>
            );
          })}
        </View>
      )}
    </>
  );
}
