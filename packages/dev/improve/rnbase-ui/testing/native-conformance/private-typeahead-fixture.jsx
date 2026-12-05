/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Exercise shipped private list interaction code. */
import * as React from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useTypeahead } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useTypeahead.native.js";
import { nativePopupItemMetadata } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/nativePopupItemMetadata.native.js";
import { host } from "../../../../../../npm/@rnbase-ui/react/dist/native/rn-host.native.js";
import {
  NativeHardwareInput,
  NativeHardwarePopup,
  nativeHardwareMenuTag,
} from "../../../../../../npm/@rnbase-ui/react/dist/native/internals/NativeHardwareKeyScope.native.js";
import { createPrivateListStore } from "#private-list-store";

const Option = host("div");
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
      {hiddenIndices ? (
        <TextInput {...typeahead.reference} accessibilityRole="combobox" testID="reference" />
      ) : (
        <View {...typeahead.reference} testID="reference">
          <TextInput testID="input" readOnly />
        </View>
      )}
      {open && (
        <View {...typeahead.floating} testID="floating">
          {labels.map((label, index) => {
            const hidden = hiddenIndices?.includes(index) ?? false;
            return (
              <Option
                key={label}
                testID={`option-${index}`}
                accessibilityState={{ selected: activeIndex === index }}
                accessibilityElementsHidden={(hiddenButLaidOut && hidden) || undefined}
                style={
                  hidden ? (hiddenButLaidOut ? { opacity: 0 } : { display: "none" }) : undefined
                }
                onFocus={floatingFocus}
                ref={(node) => {
                  elementsRef.current[index] = node;
                  if (node) {
                    if (hiddenButLaidOut && hidden)
                      nativePopupItemMetadata.set(node, { hidden: true });
                    return () => {
                      elementsRef.current[index] = null;
                      nativePopupItemMetadata.delete(node);
                    };
                  }
                  return undefined;
                }}
              >
                <Text>{label}</Text>
              </Option>
            );
          })}
        </View>
      )}
    </>
  );
}

const typeaheadKeys = ["Typeahead"];

export function WindowTypeaheadFixture({
  directReference,
  viewReference,
  labels = defaultLabels,
  onMatch,
  onTyping,
  onKey,
  editorRef,
}) {
  const [store] = React.useState(() => createPrivateListStore(true));
  const listRef = React.useRef(labels);
  const elementsRef = React.useRef([]);
  const reference = React.useRef(null);
  const [activeIndex, setActiveIndex] = React.useState(null);
  const [targets, setTargets] = React.useState([]);
  const typeahead = useTypeahead(store, {
    listRef,
    elementsRef,
    activeIndex,
    onMatch(index, event) {
      setActiveIndex(index);
      onMatch(index, event);
    },
    onTyping,
  });

  React.useLayoutEffect(() => {
    store.set("mounted", true);
  }, [store]);

  React.useLayoutEffect(() => {
    const elements = viewReference
      ? [reference.current, ...elementsRef.current]
      : elementsRef.current;
    const linked = elements.flatMap((element) => {
      const tag = nativeHardwareMenuTag(element);
      return tag == null ? [] : [{ element, tag, keys: typeaheadKeys }];
    });
    setTargets((previous) =>
      previous.length === linked.length &&
      previous.every(({ element }, i) => element === linked[i].element)
        ? previous
        : linked,
    );
  });

  const anchor = React.useCallback((element) => store.set("anchorElement", element), [store]);
  const floating = React.useCallback((element) => store.set("positionerElement", element), [store]);
  const editor = React.useCallback(
    (element) => {
      editorRef.current = element;
      if (directReference) anchor(element);
    },
    [anchor, directReference, editorRef],
  );
  const referenceProps = {
    ...typeahead.reference,
    onKeyDown(event) {
      onKey("reference", event);
      typeahead.reference?.onKeyDown(event);
    },
  };
  const input = (
    <NativeHardwareInput
      targetRef={editorRef}
      keys={[]}
      textInput={{ value: "", readOnly: true, disabled: false }}
    >
      <TextInput
        {...(directReference ? referenceProps : undefined)}
        testID="editor"
        ref={editor}
        readOnly
        showSoftInputOnFocus={false}
      />
    </NativeHardwareInput>
  );
  return (
    <>
      <NativeHardwarePopup open menuTargets={targets} onKeyDown={() => {}}>
        {viewReference ? (
          <View {...referenceProps} ref={anchor} testID="reference">
            <Pressable
              ref={(element) => {
                reference.current = element;
                editorRef.current = element;
              }}
              testID="editor"
              onPress={() => {}}
            >
              <Text>Reference control</Text>
            </Pressable>
          </View>
        ) : directReference ? (
          input
        ) : (
          <View {...referenceProps} ref={anchor} testID="reference">
            {input}
          </View>
        )}
        <View
          {...typeahead.floating}
          ref={floating}
          testID="floating"
          onKeyDown={(event) => {
            onKey("floating", event);
            typeahead.floating?.onKeyDown(event);
          }}
        >
          {labels.map((label, index) => (
            <Pressable
              key={label}
              testID={`option-${index}`}
              accessibilityState={{ selected: activeIndex === index }}
              ref={(element) => {
                elementsRef.current[index] = element;
              }}
              onPress={() => {}}
            >
              <Text>{label}</Text>
            </Pressable>
          ))}
        </View>
      </NativeHardwarePopup>
      <Pressable testID="outside" onPress={() => {}} onKeyDown={(event) => onKey("outside", event)}>
        <Text>Outside</Text>
      </Pressable>
    </>
  );
}
