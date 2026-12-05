/* eslint-disable flatcap/no-workspace-import-bypass, flatcap/no-relative-imports -- Exercise the shipped cursor anchor and its native measurement adapter. */
import * as React from "react";
import { Pressable, View } from "react-native";
import { createChangeEventDetails } from "../../../../../../npm/@rnbase-ui/react/dist/native/internals/createBaseUIEventDetails.js";
import { measureNativeRect } from "../../../../../../npm/@rnbase-ui/react/dist/native/internals/useNativeAnchoredLayout.native.js";
import { useClientPoint } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/interactions/useClientPoint.native.js";
import { FloatingRootStore } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/floating-root/FloatingRootStore.js";
import { PopupTriggerMap } from "../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/popupTriggerMap.js";

const empty = { x: 0, y: 0, width: 0, height: 0 };

export { measureNativeRect as measureClientPointAnchor, useClientPoint as useFixtureClientPoint };

export function createClientPointStore(anchorElement = null, positionerElement = null) {
  const store = new FloatingRootStore({
    open: false,
    anchorElement,
    positionerElement,
    defaultPopupId: undefined,
    triggerElements: new PopupTriggerMap(),
    onOpenChange(value) {
      store.set("open", value);
    },
  });
  return store;
}

export function ClientPointConsumer({ store, enabled = true }) {
  useClientPoint(store, { enabled });
  return null;
}

export function ClientPointFixture({
  axis,
  enabled,
  useTriggerProps,
  focusOpen,
  geometry,
  commands,
}) {
  const [store] = React.useState(createClientPointStore);
  const open = store.useState("open");
  const anchor = React.useRef(null);
  const point = useClientPoint(store, { enabled, axis });
  const register = React.useCallback(
    (host) => {
      anchor.current = host;
      if (host) {
        Object.defineProperty(host, "measureInWindow", {
          configurable: true,
          value(receive) {
            const { x, y, width, height } = geometry?.current ?? empty;
            receive(x, y, width, height);
          },
        });
        store.set("anchorElement", host);
      }
    },
    [geometry, store],
  );
  const registerFloating = React.useCallback(
    (host) => store.set("positionerElement", host),
    [store],
  );
  React.useImperativeHandle(
    commands,
    () => ({
      measure: () => new Promise((resolve) => measureNativeRect(store.select("anchor"), resolve)),
      override: () => store.state.anchorOverride,
      usesHost: () => store.select("anchor") === anchor.current,
    }),
    [store],
  );
  return (
    <View testID="outside">
      <View
        testID="reference"
        ref={register}
        {...(useTriggerProps ? point.trigger : point.reference)}
      />
      {open && <View testID="floating" ref={registerFloating} />}
      <Pressable
        testID="toggle"
        onPress={() => {
          if (focusOpen) {
            store.setOpen(
              true,
              createChangeEventDetails("trigger-focus", { type: "focus" }, anchor.current),
            );
          } else {
            store.set("open", !open);
          }
        }}
      />
    </View>
  );
}
