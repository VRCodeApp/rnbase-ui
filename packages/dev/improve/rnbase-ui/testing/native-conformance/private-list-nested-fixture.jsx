/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Exercise the shipped private nested interaction hooks. */
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { useClick } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useClick.native.js";
import { useListNavigation } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useListNavigation.native.js";
import { gridNavigation } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/gridNavigation.js";
import { nativePopupItemMetadata } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/nativePopupItemMetadata.native.js";
import { registerFocusRequest } from "#private-list-navigation-fixture";
import { createPrivateListStore } from "#private-list-store";

function NestedEntry({ label, isActive, disabled, onFocusRequest, attach, onPress, onKeyDown }) {
  const ref = React.useCallback(
    (host) => {
      if (!host) return undefined;
      nativePopupItemMetadata.set(host, { disabled, id: label });
      attach(host);
      const restore = registerFocusRequest(host, label, onFocusRequest);
      return () => {
        restore();
        attach(null);
        nativePopupItemMetadata.delete(host);
      };
    },
    [attach, disabled, label, onFocusRequest],
  );
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityState={{ selected: isActive, disabled }}
      ref={ref}
      testID={label}
      onPress={onPress}
      onKeyDown={onKeyDown}
    >
      <Text>{label}</Text>
    </Pressable>
  );
}

function NestedMenu({
  label,
  entries,
  orientation = "vertical",
  grid,
  parentOrientation,
  parentKeyDown,
  attachTrigger,
  triggerActive,
  onFocusRequest,
}) {
  const [store] = React.useState(() => createPrivateListStore(false));
  const [activeIndex, setActiveIndex] = React.useState(null);
  const listRef = React.useRef([]);
  const trigger = React.useRef(null);
  const open = store.useState("open");
  const click = useClick(store);
  const navigation = useListNavigation(store, {
    listRef,
    activeIndex,
    onNavigate: setActiveIndex,
    orientation,
    grid: grid ? gridNavigation : undefined,
    nested: parentOrientation != null,
    parentOrientation,
    nestedReturnFocusRef: trigger,
  });
  const registerTrigger = React.useCallback(
    (host) => {
      trigger.current = host;
      attachTrigger?.(host);
    },
    [attachTrigger],
  );
  const itemRefs = React.useMemo(
    () =>
      entries.map((_, index) => (host) => {
        listRef.current[index] = host;
      }),
    [entries],
  );

  function floatingKeyDown(event) {
    navigation.floating.onKeyDown(event);
    if (!event.propagationStopped) parentKeyDown?.(event);
  }

  return (
    <>
      <NestedEntry
        label={label}
        attach={registerTrigger}
        isActive={triggerActive}
        onFocusRequest={onFocusRequest}
        onKeyDown={(event) => {
          event.currentTarget = trigger.current;
          // Open submenus own key delivery through their popup. Other keys retain the
          // parent item's popup path even when delivered to the submenu trigger.
          if (!open) navigation.trigger.onKeyDown(event);
          if (!event.propagationStopped) parentKeyDown?.(event);
        }}
        onPress={(event) =>
          click.reference.onClick({
            ...event,
            nativeEvent: { ...event.nativeEvent, type: "click" },
            currentTarget: trigger.current,
          })
        }
      />
      {open && (
        <View testID={label + " popup"} accessibilityRole="menu" onKeyDown={floatingKeyDown}>
          {entries.map((entry, index) =>
            "entries" in entry ? (
              <NestedMenu
                key={entry.label}
                {...entry}
                parentOrientation={orientation}
                parentKeyDown={floatingKeyDown}
                attachTrigger={itemRefs[index]}
                triggerActive={index === activeIndex}
                onFocusRequest={onFocusRequest}
              />
            ) : (
              <NestedEntry
                key={entry.label}
                {...entry}
                attach={itemRefs[index]}
                isActive={index === activeIndex}
                onFocusRequest={onFocusRequest}
              />
            ),
          )}
        </View>
      )}
    </>
  );
}

function menuEntries(horizontal) {
  return [
    { label: "Undo" },
    { label: "Redo" },
    { label: "Cut", disabled: true },
    {
      label: "Copy as",
      entries: [
        { label: "Text" },
        { label: "Video" },
        {
          label: "Image",
          orientation: horizontal ? "both" : "horizontal",
          grid: true,
          entries: [".png", ".jpg", ".svg", ".gif"].map((label) => ({ label })),
        },
        { label: "Audio" },
      ],
    },
    { label: "Share", entries: [{ label: "Mail" }, { label: "Instagram" }] },
  ];
}

export function NestedNavigationFixture({ horizontal = false, onFocusRequest }) {
  const entries = React.useMemo(() => menuEntries(horizontal), [horizontal]);
  return (
    <NestedMenu
      label="Edit"
      orientation={horizontal ? "horizontal" : "vertical"}
      entries={entries}
      onFocusRequest={onFocusRequest}
    />
  );
}
