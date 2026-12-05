/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Exercise the shipped private interaction hooks. */
import * as React from "react";
import { findNodeHandle, Pressable, Text, TextInput, View } from "react-native";
import { useClick } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useClick.native.js";
import { useDismiss } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useDismiss.native.js";
import { useListNavigation } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useListNavigation.native.js";
import { gridNavigation } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/gridNavigation.js";
import { nativePopupItemMetadata } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/nativePopupItemMetadata.native.js";
import { host } from "../../../../../../npm/@rnbase-ui/react/dist/native/rn-host.native.js";
import {
  NativeHardwarePopup,
  NativePopupViewFocusContext,
  NativeToastKeyboardHost,
} from "../../../../../../npm/@rnbase-ui/react/dist/native/internals/NativeHardwareKeyScope.native.js";
import { nativeKeyboardEvent } from "../../../../../../npm/@rnbase-ui/react/dist/native/internals/nativeKeyboardEvent.native.js";
import { createPrivateListStore } from "#private-list-store";

const NavigationButton = host("button");
const defaultLabels = ["one", "two", "three"];

export function MouseNavigationFixture({ stockOnly, ...props }) {
  const navigation = <MouseNavigation {...props} />;
  return stockOnly ? (
    navigation
  ) : (
    <NativeToastKeyboardHost toastShortcutsEnabled={false}>{navigation}</NativeToastKeyboardHost>
  );
}

function MouseNavigation({ clipped, onNavigate, onOpening, ...options }) {
  const [store] = React.useState(() => createPrivateListStore(false));
  const [activeIndex, setActiveIndex] = React.useState(null);
  const open = store.useState("open");
  const listRef = React.useRef([]);
  const floating = React.useRef(null);
  const focusPopupView = React.useContext(NativePopupViewFocusContext);
  const click = useClick(store);
  const navigation = useListNavigation(store, {
    ...options,
    activeIndex,
    listRef,
    focusItemFallback: focusPopupView ?? undefined,
    focusOnPointerLeave: () => {
      const popup = floating.current;
      if (popup && !focusPopupView?.(popup)) popup.focus();
    },
    onNavigate(index, event) {
      setActiveIndex(index);
      onNavigate(index, event);
    },
  });
  React.useLayoutEffect(() => {
    if (open) onOpening(store.context.openEvent);
  }, [onOpening, open, store]);

  return (
    <>
      <View
        {...navigation.reference}
        {...click.reference}
        testID="reference"
        focusable
        style={{ position: "absolute", left: 36, top: 26, width: 124, height: 40 }}
      />
      <View
        collapsable={false}
        testID="outside"
        style={{ position: "absolute", left: 260, top: 210, width: 90, height: 40 }}
      />
      {open && (
        <View
          {...navigation.floating}
          ref={floating}
          testID="floating"
          focusable
          style={{
            position: "absolute",
            left: 36,
            top: 100,
            width: 132,
            height: clipped ? 40 : 106,
            overflow: clipped ? "hidden" : "visible",
          }}
        >
          {defaultLabels.map((label, index) => (
            <View
              {...navigation.item}
              key={label}
              testID={`item-${index}`}
              focusable
              ref={(node) => {
                listRef.current[index] = node;
              }}
              accessibilityState={{ selected: activeIndex === index }}
              style={{ position: "absolute", left: 0, top: 28 * index, width: 132, height: 28 }}
            >
              {index === 1 && (
                <View
                  testID="item-child"
                  collapsable={false}
                  style={{ position: "absolute", left: 8, top: 3, width: 68, height: 18 }}
                />
              )}
            </View>
          ))}
        </View>
      )}
    </>
  );
}

export function registerFocusRequest(host, id, onFocusRequest) {
  const original = Object.getOwnPropertyDescriptor(host, "focus");
  const focus = host.focus;
  Object.defineProperty(host, "focus", {
    configurable: true,
    value() {
      focus?.call(host);
      onFocusRequest?.(id);
    },
  });
  return () => {
    if (original) Object.defineProperty(host, "focus", original);
    else delete host.focus;
  };
}

function NavigationItem({
  index,
  label,
  disabled,
  hidden,
  hiddenButLaidOut,
  active,
  row,
  listRef,
  itemProps,
  onFocusRequest,
}) {
  const id = `item-${index}`;
  const register = React.useCallback(
    (host) => {
      if (!host) return undefined;
      listRef.current[index] = host;
      nativePopupItemMetadata.set(host, {
        disabled,
        ...(hiddenButLaidOut && hidden ? { hidden: true } : {}),
        id,
        row,
      });
      const restoreFocus = registerFocusRequest(host, id, onFocusRequest);
      return () => {
        restoreFocus();
        listRef.current[index] = null;
        nativePopupItemMetadata.delete(host);
      };
    },
    [disabled, hidden, hiddenButLaidOut, id, index, listRef, onFocusRequest, row],
  );
  const send = (handler) =>
    handler &&
    ((event) => {
      const host = listRef.current[index];
      // Fabric supplies the committed currentTarget and its nativeEvent getter.
      // The test renderer needs the corresponding host filled in explicitly.
      handler(
        event.currentTarget === host
          ? event
          : { ...event, nativeEvent: event.nativeEvent, target: host, currentTarget: host },
      );
    });
  return (
    <NavigationButton
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      accessibilityElementsHidden={(hiddenButLaidOut && hidden) || undefined}
      nativeID={id}
      testID={id}
      style={hidden ? (hiddenButLaidOut ? { opacity: 0 } : { display: "none" }) : undefined}
      ref={register}
      onFocus={send(itemProps.onFocus)}
      onPointerMove={send(itemProps.onPointerMove)}
      onPointerLeave={send(itemProps.onPointerLeave)}
    >
      <Text>{label}</Text>
    </NavigationButton>
  );
}

function NavigationRow({ start, labels, renderItem }) {
  const row = React.useRef({}).current;
  return <View>{labels.map((label, column) => renderItem(label, start + column, row))}</View>;
}

export function NavigationFixture({
  initiallyOpen = false,
  initialActiveIndex = null,
  labels = defaultLabels,
  totalItems,
  columns,
  renderedColumns,
  mountedItems,
  disableFirstItem,
  disabledLabels,
  hiddenIndices,
  hiddenButLaidOut,
  input,
  inputInPopup,
  selectOnPress,
  onNavigate,
  onFocusRequest,
  pointerLeavesToPopup,
  ...options
}) {
  const [store] = React.useState(() => createPrivateListStore(initiallyOpen));
  const [activeIndex, setActiveIndex] = React.useState(initialActiveIndex);
  const [query, setQuery] = React.useState("");
  const [selectedOnPress, setSelectedOnPress] = React.useState(null);
  const open = store.useState("open");
  const listRef = React.useRef([]);
  const referenceRef = React.useRef(null);
  const floatingRef = React.useRef(null);
  const activationKey = React.useRef(null);
  const click = useClick(store);
  const dismiss = useDismiss(store);
  const navigation = useListNavigation(store, {
    ...options,
    selectedIndex: selectOnPress ? selectedOnPress : options.selectedIndex,
    activeIndex,
    listRef,
    grid: columns == null ? undefined : (...args) => gridNavigation(...args, columns),
    focusOnPointerLeave: pointerLeavesToPopup ? () => floatingRef.current?.focus() : undefined,
    onNavigate(index) {
      setActiveIndex(index);
      onNavigate?.(index);
    },
  });
  React.useLayoutEffect(() => {
    if (totalItems != null) listRef.current.length = totalItems;
  }, [totalItems, open]);

  const registerFloating = React.useCallback(
    (host) => {
      floatingRef.current = host;
      if (!host) return undefined;
      const restoreFocus = registerFocusRequest(host, "floating", onFocusRequest);
      return () => {
        restoreFocus();
        floatingRef.current = null;
      };
    },
    [onFocusRequest],
  );

  const referenceProps = {
    ...navigation.reference,
    onFocus(event) {
      const host = referenceRef.current;
      navigation.reference.onFocus?.({ ...event, target: host, currentTarget: host });
    },
    onKeyDown(event) {
      if (event.nativeEvent.key === "Enter") activationKey.current = event.nativeEvent;
      event.target ??= referenceRef.current;
      event.currentTarget = referenceRef.current;
      navigation.reference.onKeyDown(event);
      dismiss.reference.onKeyDown(event);
    },
    ref: referenceRef,
    testID: "reference",
  };
  const visible = (
    inputInPopup
      ? labels.filter((label) => label.includes(query))
      : input
        ? labels.filter((label) => label.startsWith(query))
        : labels
  ).slice(0, mountedItems);

  function pressReference(event) {
    if (selectOnPress) {
      setSelectedOnPress(1);
      return;
    }
    const nativeEvent = activationKey.current
      ? { ...activationKey.current, type: "keydown" }
      : event.nativeEvent;
    activationKey.current = null;
    click.reference.onClick({ ...event, currentTarget: referenceRef.current, nativeEvent });
  }
  function changeQuery(value) {
    setQuery(value);
    if (value || inputInPopup) setActiveIndex(null);
    if (!inputInPopup) store.set("open", Boolean(value));
  }
  const renderItem = (label, index, row) => (
    <NavigationItem
      key={label}
      label={label}
      index={index}
      disabled={
        (disableFirstItem && index === 0) ||
        disabledLabels?.includes(label) ||
        (typeof options.disabledIndices === "function"
          ? options.disabledIndices(index)
          : options.disabledIndices?.includes(index))
      }
      hidden={hiddenIndices?.includes(index)}
      hiddenButLaidOut={hiddenButLaidOut}
      active={index === activeIndex}
      row={row}
      listRef={listRef}
      itemProps={navigation.item}
      onFocusRequest={onFocusRequest}
    />
  );
  const inputElement = <TextInput {...referenceProps} value={query} onChangeText={changeQuery} />;

  return (
    <>
      {input ? (
        inputElement
      ) : (
        <Pressable
          {...(!inputInPopup && referenceProps)}
          accessibilityRole="button"
          testID={inputInPopup ? "opener" : "reference"}
          onPress={pressReference}
        >
          <Text>Reference</Text>
        </Pressable>
      )}
      {open && (
        <View
          {...navigation.floating}
          ref={registerFloating}
          accessibilityRole="menu"
          testID="floating"
          onKeyDown={(event) => {
            navigation.floating.onKeyDown(event);
            dismiss.floating.onKeyDown(event);
          }}
        >
          {inputInPopup && inputElement}
          {renderedColumns == null
            ? visible.map((label, index) => renderItem(label, index))
            : Array.from({ length: Math.ceil(visible.length / renderedColumns) }, (_, row) => {
                const start = row * renderedColumns;
                return (
                  <NavigationRow
                    key={row}
                    start={start}
                    labels={visible.slice(start, start + renderedColumns)}
                    renderItem={renderItem}
                  />
                );
              })}
        </View>
      )}
      <Text testID="active-index">{activeIndex ?? "none"}</Text>
      {selectOnPress && <Text testID="selected-index">{selectedOnPress ?? "none"}</Text>}
    </>
  );
}

const verticalKeys = ["ArrowDown", "ArrowUp"];
const horizontalKeys = ["ArrowRight", "ArrowLeft"];
const gridKeys = [...verticalKeys, ...horizontalKeys];

// The same hook and list metadata as the Test Renderer fixture, with the shipped
// popup key transport and unmodified Fabric View refs for imperative focus.
export function WindowNavigationFixture({
  labels = defaultLabels,
  columns,
  disableFirstItem,
  hiddenIndices,
  onNavigate,
  ...options
}) {
  const [store] = React.useState(() => createPrivateListStore(false));
  const open = store.useState("open");
  const [activeIndex, setActiveIndex] = React.useState(null);
  const [targets, setTargets] = React.useState([]);
  const reference = React.useRef(null);
  const floating = React.useRef(null);
  const listRef = React.useRef([]);
  const click = useClick(store);
  const navigation = useListNavigation(store, {
    ...options,
    activeIndex,
    listRef,
    grid: columns == null ? undefined : (...args) => gridNavigation(...args, columns),
    onNavigate(index, event) {
      setActiveIndex(index);
      onNavigate?.(index, event);
    },
  });
  const navigationKeys =
    columns != null || options.orientation === "both"
      ? gridKeys
      : options.orientation === "horizontal"
        ? horizontalKeys
        : verticalKeys;
  const referenceCanNavigate = open || options.openOnArrowKeyDown !== false;
  React.useLayoutEffect(() => {
    setTargets(
      [reference.current, floating.current, ...listRef.current].flatMap((element) =>
        element
          ? [
              {
                element,
                tag: findNodeHandle(element),
                keys: element === reference.current && !referenceCanNavigate ? [] : navigationKeys,
              },
            ]
          : [],
      ),
    );
  }, [open, navigationKeys, referenceCanNavigate]);

  return (
    <NativeHardwarePopup
      open
      menuTargets={targets}
      onKeyDown={(event, tag) => {
        const source = targets.find((target) => target.tag === tag)?.element;
        if (!source) return;
        if (source === reference.current) {
          navigation.reference.onKeyDown(nativeKeyboardEvent(event, event.key, source, source));
        } else {
          navigation.floating.onKeyDown(
            nativeKeyboardEvent(event, event.key, source, floating.current),
          );
        }
      }}
    >
      <View
        ref={reference}
        testID="reference"
        role="button"
        focusable
        onFocus={navigation.reference.onFocus}
        onClick={(event) => {
          const native = event.nativeEvent;
          click.reference.onClick({
            ...event,
            currentTarget: reference.current,
            // A native View click from Enter is emitted on release with an empty payload.
            nativeEvent: native.pointerType ? native : { ...native, key: "Enter", type: "keydown" },
          });
        }}
      />
      {open && (
        <View {...navigation.floating} ref={floating} testID="floating" role="menu">
          {labels.map((label, index) => {
            const focusableDisabled = Boolean(disableFirstItem && index === 0);
            const disabled = focusableDisabled || options.disabledIndices?.includes(index);
            return (
              <NavigationButton
                key={label}
                testID={`item-${index}`}
                role={columns == null ? undefined : "option"}
                accessibilityLabel={label}
                accessibilityState={{ selected: activeIndex === index, disabled }}
                focusable={!disabled || focusableDisabled}
                style={hiddenIndices?.includes(index) ? { display: "none" } : undefined}
                ref={(element) => {
                  listRef.current[index] = element;
                  if (element) nativePopupItemMetadata.set(element, { disabled });
                }}
                onFocus={navigation.item.onFocus}
              />
            );
          })}
        </View>
      )}
    </NativeHardwarePopup>
  );
}

export function SelectionNavigationFixture({ mounted, ...props }) {
  return (
    <NativeToastKeyboardHost toastShortcutsEnabled={false}>
      {mounted && <SelectionNavigation {...props} />}
    </NativeToastKeyboardHost>
  );
}

function SelectionNavigation({ selectedOverride, onNavigate }) {
  const [store] = React.useState(() => createPrivateListStore(true));
  const [activeIndex, setActiveIndex] = React.useState(1);
  const [selection, setSelection] = React.useState(null);
  const [targets, setTargets] = React.useState([]);
  const listRef = React.useRef([]);
  const popup = React.useRef(null);
  const focusPopupView = React.useContext(NativePopupViewFocusContext);
  const selectedIndex = selectedOverride === undefined ? selection : selectedOverride;
  const navigation = useListNavigation(store, {
    listRef,
    activeIndex,
    selectedIndex,
    focusItemOnHover: false,
    focusItemFallback: focusPopupView ?? undefined,
    onNavigate(index, event) {
      setActiveIndex(index);
      onNavigate(index, event);
    },
  });
  const registerPopup = React.useCallback(
    (element) => {
      popup.current = element;
      store.update({ positionerElement: element });
    },
    [store],
  );
  React.useLayoutEffect(() => {
    setTargets(
      listRef.current.flatMap((element) =>
        element ? [{ element, tag: findNodeHandle(element), keys: verticalKeys }] : [],
      ),
    );
  }, []);
  return (
    <NativeHardwarePopup
      open
      menuTargets={targets}
      onKeyDown={(event, tag) => {
        const source = targets.find((target) => target.tag === tag)?.element;
        if (source) {
          navigation.floating.onKeyDown(
            nativeKeyboardEvent(event, event.key, source, popup.current),
          );
        }
      }}
    >
      <View testID="indices" nativeID={JSON.stringify([activeIndex, selectedIndex])}>
        <View testID="reference" role="button" focusable onClick={() => setSelection(1)} />
        <View {...navigation.floating} ref={registerPopup} role="listbox" testID="floating">
          {["Apple", "Blueberry", "Watermelon", "Banana"].map((label, index) => (
            <View
              {...navigation.item}
              key={label}
              testID={`item-${index}`}
              role="option"
              accessibilityLabel={label}
              accessibilityState={{ selected: index === activeIndex && index === selectedIndex }}
              focusable
              ref={(host) => {
                listRef.current[index] = host;
              }}
              onClick={() => setSelection(index)}
            />
          ))}
        </View>
      </View>
    </NativeHardwarePopup>
  );
}
