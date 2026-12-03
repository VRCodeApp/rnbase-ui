import React, { useRef, useState } from "react";
import { NativeModules, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Field } from "@rnbase-ui/react/field";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { Toast } from "@rnbase-ui/react/toast";

const first = Toast.createToastManager();
const second = Toast.createToastManager();
const origin =
  NativeModules.SourceCode?.getConstants?.().scriptURL?.match(/^https?:\/\/[^/]+/)?.[0];
let sequence = 0;

function record(event, values) {
  const body = JSON.stringify({ sequence: ++sequence, event, ...values });
  console.log("[toast-keyboard-device]", body);
  if (origin) fetch(`${origin}/_rnbase/toast-hover`, { method: "POST", body }).catch(() => {});
}

function Control({ id, children, onPress }) {
  return (
    <Pressable testID={id} accessibilityRole="button" style={styles.control} onPress={onPress}>
      <Text>{children}</Text>
    </Pressable>
  );
}

function Stack({ name, manager, behavior, onEnter }) {
  const { toasts } = Toast.useToastManager();
  const firstRoot = useRef(null);
  return (
    <Toast.Viewport
      testID={`viewport-${name}`}
      accessibilityLabel={`${name} viewport`}
      style={styles.viewport}
      onKeyDown={(event) => {
        record("viewport-key", {
          name,
          key: event.nativeEvent.key,
          shift: event.nativeEvent.shiftKey,
        });
        if (behavior === "veto" && event.nativeEvent.key === "F6") event.preventDefault();
      }}
      onFocus={(event) => {
        if (event.target !== event.currentTarget) return;
        record("viewport-focus", { name });
        onEnter?.();
        if (behavior === "redirect") firstRoot.current?.focus();
        if (behavior === "close-on-entry") manager.close();
      }}
      onBlur={() => record("viewport-blur", { name })}
    >
      {toasts.map((toast, index) => (
        <Toast.Root
          key={toast.id}
          toast={toast}
          ref={index === 0 ? firstRoot : undefined}
          testID={toast.id}
          accessibilityLabel={toast.title}
          style={styles.row}
        >
          <Toast.Title />
          <Toast.Close testID={`close-${toast.id}`}>Dismiss {toast.title}</Toast.Close>
          <Toast.Action testID={`action-${toast.id}`} onClick={() => manager.close(toast.id)}>
            Action {toast.title}
          </Toast.Action>
        </Toast.Root>
      ))}
    </Toast.Viewport>
  );
}

function add(manager, id, title, timeout = 0) {
  manager.add({ id, title, timeout, onClose: () => record("toast-close", { id }) });
}

export default function App() {
  const [behavior, setBehavior] = useState("standard");
  const [editable, setEditable] = useState(true);
  const [radio, setRadio] = useState("a");
  const firstRadio = useRef(null);
  const [showOrigin, setShowOrigin] = useState(true);
  function reset(mode) {
    first.close();
    second.close();
    setBehavior(mode);
    setEditable(true);
    setShowOrigin(true);
    if (mode !== "empty") {
      add(first, "toast-first-1", "First toast", ["timer", "disable"].includes(mode) ? 4000 : 0);
    }
    if (["two", "redirect", "close-on-entry"].includes(mode)) {
      add(second, "toast-second-1", "Second toast");
    }
    record("scenario", { mode });
  }
  return (
    <PortalHost
      style={styles.scene}
      onKeyDown={(event) => {
        record("host-key", {
          key: event.nativeEvent.key,
          scoped: event.nativeEvent.rnbaseToastKey,
        });
      }}
    >
      <View style={styles.controls}>
        {[
          "empty",
          "standard",
          "two",
          "veto",
          "redirect",
          "close-on-entry",
          "limited",
          "timer",
          "disable",
        ].map((mode) => (
          <Control id={`mode-${mode}`} key={mode} onPress={() => reset(mode)}>
            {mode}
          </Control>
        ))}
        <Control id="add-first" onPress={() => add(first, "toast-first-2", "Another toast")}>
          Add first
        </Control>
        <Control id="close-all" onPress={() => first.close()}>
          Close all
        </Control>
        <Control id="remove-origin" onPress={() => setShowOrigin(false)}>
          Remove origin
        </Control>
      </View>
      {showOrigin && (
        <TextInput
          testID="stock-origin"
          accessibilityLabel="Stock origin"
          editable={editable}
          showSoftInputOnFocus={false}
          style={styles.field}
          onFocus={() => record("input-focus", { name: "stock" })}
          onBlur={() => record("input-blur", { name: "stock" })}
          onChangeText={(text) => record("input-edit", { name: "stock", text })}
        />
      )}
      <Field.Root name="control">
        <Field.Control
          testID="field-origin"
          accessibilityLabel="Field origin"
          showSoftInputOnFocus={false}
          style={styles.field}
          onFocus={() => record("input-focus", { name: "field" })}
          onChange={(event) =>
            record("input-edit", { name: "field", text: event.nativeEvent.text })
          }
        />
      </Field.Root>
      <RadioGroup
        value={radio}
        onValueChange={(value) => {
          setRadio(value);
          record("radio", { value });
        }}
        style={styles.controls}
      >
        <Radio.Root
          ref={firstRadio}
          value="a"
          testID="radio-a"
          accessibilityLabel="Radio A"
          style={styles.control}
        />
        <Radio.Root
          value="b"
          testID="radio-b"
          accessibilityLabel="Radio B"
          style={styles.control}
        />
        <Text>Radio {radio}</Text>
      </RadioGroup>
      <Control id="focus-radio" onPress={() => firstRadio.current?.focus()}>
        Focus radio
      </Control>
      <Menu.Root
        onOpenChange={(open, details) => record("menu-open", { open, reason: details.reason })}
      >
        <Menu.Trigger testID="menu-trigger" style={styles.control}>
          Menu trigger
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup style={styles.viewport}>
              <Menu.Item testID="menu-one">Menu one</Menu.Item>
              <Menu.Item testID="menu-two">Menu two</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      <Toast.Provider toastManager={first} timeout={0} limit={behavior === "limited" ? 0 : 4}>
        <Stack
          name="first"
          manager={first}
          behavior={behavior}
          onEnter={behavior === "disable" ? () => setEditable(false) : undefined}
        />
      </Toast.Provider>
      <Toast.Provider toastManager={second} timeout={0}>
        <Stack name="second" manager={second} />
      </Toast.Provider>
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  scene: { paddingHorizontal: 16, paddingTop: 46, gap: 8 },
  controls: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  control: { minWidth: 28, minHeight: 27, backgroundColor: "#dce6f2", padding: 4 },
  field: { minHeight: 42, padding: 6, borderWidth: 1, borderColor: "#445b79" },
  viewport: { minHeight: 30, padding: 4, backgroundColor: "#c9ecdd" },
  row: { minHeight: 45, padding: 4, borderWidth: 1, borderColor: "#466150" },
});
