import * as React from "react";
import { Keyboard, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Field } from "@rnbase-ui/react/field";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";

const styles = StyleSheet.create({
  screen: { flexGrow: 1, padding: 20, paddingTop: 72, gap: 12 },
  action: { backgroundColor: "#d2ecfd", borderRadius: 6, minHeight: 36, padding: 8 },
  group: { gap: 8 },
  field: { minHeight: 34, borderWidth: 1, borderRadius: 6, padding: 5 },
});

function Command({ children, ...props }) {
  return (
    <Button style={styles.action} {...props}>
      {children}
    </Button>
  );
}

function LabelProbe() {
  const [entry, setEntry] = React.useState("ab");
  const [focusLog, setFocusLog] = React.useState([]);
  function field(key) {
    return (
      <Field.Control
        key={key}
        id={`entry-${key}`}
        testID={`entry-${key}`}
        placeholder={`Entry ${key}`}
        style={styles.field}
        onFocus={() => setFocusLog((previous) => [...previous, key])}
      />
    );
  }
  return (
    <>
      <Text testID="field-focus-log">Field focus {focusLog.join(",") || "none"}</Text>
      <Field.Root>
        {entry.includes("a") && field("a")}
        {entry.includes("b") && field("b")}
        <Field.Label
          nativeLabel={false}
          render={<View style={styles.action} />}
          testID="focus-label"
        >
          Focus selected entry
        </Field.Label>
      </Field.Root>
      <Command
        onPress={() => {
          Keyboard.dismiss();
          setEntry("b");
        }}
        testID="remove-a"
      >
        Remove entry a
      </Command>
    </>
  );
}

function RadioProbe() {
  const [direction, setDirection] = React.useState("ltr");
  const [value, setValue] = React.useState(null);
  const [focusLog, setFocusLog] = React.useState([]);
  const [keys, setKeys] = React.useState([]);
  const refs = React.useRef({});
  const note = (value) => setFocusLog((previous) => [...previous, value]);
  function recordKey(phase, event) {
    const { key, shiftKey } = event.nativeEvent;
    const entry = `${phase}:${key}:${Boolean(shiftKey)}`;
    setKeys((previous) => [...previous, entry]);
  }
  return (
    <DirectionProvider direction={direction}>
      <Text testID="radio-log">
        Radio {direction} choice {value ?? "none"}
      </Text>
      <Text testID="radio-focus-log">Radio focus {focusLog.join(",") || "none"}</Text>
      <Text testID="radio-key-log">Radio keys {keys.join(",") || "none"}</Text>
      <Command
        testID="direction"
        onPress={() => setDirection((previous) => (previous === "ltr" ? "rtl" : "ltr"))}
      >
        Change direction
      </Command>
      <Command testID="focus-first" onPress={() => refs.current.a?.focus()}>
        Focus first radio
      </Command>
      <Command onFocus={() => note("before")} testID="before">
        Before radios
      </Command>
      <RadioGroup
        testID="radio-group"
        style={styles.group}
        onValueChange={(next) => setValue(next)}
      >
        {["a", "b", "c"].map((key) => (
          <Radio.Root
            key={key}
            testID={`radio-${key}`}
            ref={(element) => {
              refs.current[key] = element;
            }}
            value={key}
            style={styles.action}
            onFocus={() => note(key)}
            onKeyDown={(event) => recordKey("down", event)}
            onKeyUp={(event) => recordKey("up", event)}
          >
            {`Choice ${key}`}
          </Radio.Root>
        ))}
      </RadioGroup>
      <Command onFocus={() => note("after")} testID="after">
        After radios
      </Command>
    </DirectionProvider>
  );
}

function MountCheckbox() {
  const ref = React.useRef(null);
  const [requests, setRequests] = React.useState(0);
  const [focuses, setFocuses] = React.useState(0);
  React.useEffect(() => {
    setRequests((previous) => previous + 1);
    ref.current?.focus();
  }, []);
  return (
    <Field.Root
      render={(props, state) => (
        <View {...props}>
          <Text testID="checkbox-log">
            Checkbox requested {requests} delivered {focuses} field {String(state.focused)}
          </Text>
          {props.children}
        </View>
      )}
    >
      <Checkbox.Root
        testID="mount-checkbox"
        ref={ref}
        onFocus={() => setFocuses((previous) => previous + 1)}
        style={styles.action}
      >
        Mount checkbox
      </Checkbox.Root>
    </Field.Root>
  );
}

export default function App() {
  const [probe, setProbe] = React.useState("label");
  React.useEffect(() => {
    console.info("[field-radio-device] fixture mounted");
  }, []);
  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="always">
      <Text testID="field-probe-ready">Field radio native probe</Text>
      <Command testID="show-field" onPress={() => setProbe("label")}>
        Field label probe
      </Command>
      <Command
        testID="show-radio"
        onPress={() => {
          Keyboard.dismiss();
          setProbe("radio");
        }}
      >
        Radio key probe
      </Command>
      <Command
        testID="show-checkbox"
        onPress={() => {
          Keyboard.dismiss();
          setProbe("checkbox");
        }}
      >
        Checkbox focus probe
      </Command>
      {probe === "label" && <LabelProbe />}
      {probe === "radio" && <RadioProbe />}
      {probe === "checkbox" && (
        <React.StrictMode>
          <MountCheckbox />
        </React.StrictMode>
      )}
    </ScrollView>
  );
}
