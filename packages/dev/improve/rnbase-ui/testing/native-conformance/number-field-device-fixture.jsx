import * as React from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Field } from "@rnbase-ui/react/field";
import { NumberField } from "@rnbase-ui/react/number-field";

const cases = {
  locale: { defaultValue: 1.2, locale: "de-DE" },
  sign: { defaultValue: -5, min: -10, max: 10, locale: "en-US" },
  accounting: {
    min: -10,
    locale: "en-US",
    format: { style: "currency", currency: "USD", currencySign: "accounting" },
  },
  standard: {
    min: -10,
    locale: "en-US",
    format: { style: "currency", currency: "USD", currencySign: "standard" },
  },
  step: { defaultValue: 5, min: -10, max: 20, locale: "en-US", largeStep: 5 },
  focus: { defaultValue: 100, locale: "en-US" },
  paste: { defaultValue: 123, locale: "en-US" },
  pad: { defaultValue: 12, min: 0, locale: "en-US" },
  canceled: { locale: "en-US" },
  wheel: { defaultValue: 4, allowWheelScrub: true, locale: "en-US" },
};

const identity = /* stage identity */ { source: "", archives: [] };

function record(name, type, details) {
  console.info("[number-field-device] " + JSON.stringify({ name, type, ...details }));
}

function Action({ name, title, onPress }) {
  return (
    <Pressable testID={name} accessibilityRole="button" onPress={onPress} style={styles.action}>
      <Text>{title}</Text>
    </Pressable>
  );
}

function NumberFixture({ name }) {
  const input = React.useRef(null);
  const events = React.useRef({
    name,
    text: String(cases[name].defaultValue ?? ""),
    change: 0,
    commit: 0,
  });
  const [, refresh] = React.useReducer((value) => value + 1, 0);

  function update(type, data) {
    Object.assign(events.current, data);
    record(name, type, data);
    refresh();
  }

  function pointer(type, event) {
    const { pointerType, button, buttons, pointerId } = event.nativeEvent;
    update(type, { pointerType, button, buttons, pointerId });
  }

  React.useEffect(() => {
    record(name, "mounted", identity);
  }, [name]);

  const field = (
    <NumberField.Root
      {...cases[name]}
      onValueChange={(value, details) => {
        if (name === "canceled") details.cancel();
        update("value", { value, change: events.current.change + 1, reason: details.reason });
      }}
      onValueCommitted={(value, details) =>
        update("commit", {
          committed: value,
          commit: events.current.commit + 1,
          commitReason: details.reason,
        })
      }
    >
      <NumberField.Input
        ref={input}
        testID="editor"
        accessibilityLabel="Number editor"
        showSoftInputOnFocus={name === "pad"}
        style={styles.editor}
        onFocus={() => {
          update("focus", { focused: true });
          if (name === "focus") input.current?.setSelection?.(0, 3);
        }}
        onBlur={() => update("blur", { focused: false })}
        onChange={(event) =>
          update("text", {
            text: event.nativeEvent.text,
            changeEventKeys: Object.keys(event.nativeEvent).sort(),
          })
        }
        onKeyPress={(event) => update("key", { key: event.nativeEvent.key })}
        onSelectionChange={(event) =>
          update("selection", { selection: event.nativeEvent.selection })
        }
      />
      <View style={styles.row}>
        <NumberField.Increment
          testID="increment"
          style={styles.action}
          onPointerDown={(event) => pointer("increment-down", event)}
          onPointerUp={(event) => pointer("increment-up", event)}
        >
          <Text>Increase</Text>
        </NumberField.Increment>
        <NumberField.Decrement testID="decrement" style={styles.action}>
          <Text>Decrease</Text>
        </NumberField.Decrement>
        <NumberField.ScrubArea testID="scrub" style={styles.action}>
          <Text>Scrub</Text>
          {name === "wheel" && (
            <NumberField.ScrubAreaCursor testID="virtual-cursor">
              <Text>Virtual cursor</Text>
            </NumberField.ScrubAreaCursor>
          )}
        </NumberField.ScrubArea>
        <Action
          name="cursor"
          title="Select range"
          onPress={() => input.current?.setSelection?.(1, 2)}
        />
      </View>
      {name === "paste" && (
        <TextInput
          testID="copy-source"
          accessibilityLabel="Test clipboard source"
          defaultValue="9"
          showSoftInputOnFocus={false}
          style={styles.editor}
        />
      )}
      <Text testID="trace" accessibilityLabel={JSON.stringify(events.current)} numberOfLines={2}>
        {JSON.stringify(events.current)}
      </Text>
    </NumberField.Root>
  );

  if (name === "canceled") {
    return (
      <Field.Root
        validationMode="onChange"
        validate={(value) => {
          update("validate", {
            validated: value,
            validations: (events.current.validations ?? 0) + 1,
          });
          return null;
        }}
      >
        {field}
      </Field.Root>
    );
  }
  return field;
}

export default function App() {
  const [current, setCurrent] = React.useState({ name: "sign", revision: 0 });
  return (
    <ScrollView
      keyboardShouldPersistTaps="always"
      contentContainerStyle={styles.screen}
      scrollEventThrottle={16}
      onScroll={(event) => {
        if (current.name === "wheel")
          record("wheel", "scroll", { y: event.nativeEvent.contentOffset.y });
      }}
    >
      <View style={styles.row}>
        {Object.keys(cases).map((name) => (
          <Action
            key={name}
            name={name}
            title={name}
            onPress={() => setCurrent(({ revision }) => ({ name, revision: revision + 1 }))}
          />
        ))}
      </View>
      <Text testID="identity">{identity.source}</Text>
      <NumberFixture key={current.revision} name={current.name} />
      {current.name === "wheel" && <View style={styles.scrollSpace} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { paddingTop: 36, paddingHorizontal: 12, gap: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  action: { padding: 10, backgroundColor: "#def", borderRadius: 5 },
  editor: { backgroundColor: "#eef", color: "#111", marginVertical: 8, fontSize: 24 },
  scrollSpace: { height: 1200 },
});
