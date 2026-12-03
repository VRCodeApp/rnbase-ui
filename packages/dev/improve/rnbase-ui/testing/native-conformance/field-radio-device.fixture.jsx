import * as React from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { CheckboxGroup } from "@rnbase-ui/react/checkbox-group";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Field } from "@rnbase-ui/react/field";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";

const styles = StyleSheet.create({
  screen: { flexGrow: 1, padding: 20, paddingTop: 48, gap: 8 },
  action: { backgroundColor: "#d2ecfd", borderRadius: 6, minHeight: 36, padding: 8 },
  group: { gap: 6 },
  field: { minHeight: 34, borderWidth: 1, borderRadius: 6, padding: 5 },
});

function Command({ children, ...props }) {
  return (
    <Button style={styles.action} {...props}>
      {children}
    </Button>
  );
}

function Status({ name, data }) {
  const label = JSON.stringify(data);
  React.useEffect(() => {
    console.info(`[field-radio-device] ${name} ${label}`);
  }, [name, label]);
  return (
    <Text testID={`${name}-status`} accessibilityLabel={label}>
      {name}
    </Text>
  );
}

function useEvents() {
  const [events, setEvents] = React.useState([]);
  const record = React.useCallback((event) => setEvents((previous) => [...previous, event]), []);
  return [events, record];
}

function Outside({ onFocus }) {
  return (
    <TextInput
      testID="outside"
      placeholder="Outside"
      showSoftInputOnFocus={false}
      onFocus={onFocus}
      style={styles.field}
    />
  );
}

function MountValidation() {
  const actionsRef = React.useRef(null);
  React.useLayoutEffect(() => {
    actionsRef.current?.validate();
  }, []);
  return (
    <Field.Root actionsRef={actionsRef} validate={() => "Mount-time error"}>
      <Field.Error testID="mount-error" />
    </Field.Root>
  );
}

function ObservedInput({ renderProps }) {
  const { nativeID, accessibilityLabelledBy, testID } = renderProps;
  return (
    <>
      <Status name={testID} data={{ nativeID, labelledBy: accessibilityLabelledBy }} />
      <TextInput {...renderProps} />
    </>
  );
}

function LabelProbe() {
  const [entry, setEntry] = React.useState("ab");
  const [events, record] = useEvents();
  const [explicit, setExplicit] = React.useState(true);
  const validate = (value) => {
    record(`validate:${value}`);
    return `Invalid ${value}`;
  };
  function field(key) {
    return (
      <Field.Control
        key={key}
        id={key === "b" && !explicit ? undefined : `entry-${key}`}
        testID={`entry-${key}`}
        defaultValue={key}
        showSoftInputOnFocus={false}
        style={styles.field}
        onFocus={() => record(`focus:${key}`)}
        onBlur={() => record(`blur:${key}`)}
        render={(props) => <ObservedInput renderProps={props} />}
      />
    );
  }
  return (
    <>
      <MountValidation />
      <Field.Root
        validationMode="onBlur"
        validate={validate}
        render={(props, state) => (
          <View {...props} style={styles.group}>
            <Status name="field" data={{ focused: state.focused, events }} />
            {props.children}
          </View>
        )}
      >
        {entry.includes("a") && field("a")}
        {field("b")}
        <Field.Label
          id="entry-label"
          nativeLabel={false}
          render={<View style={styles.action} />}
          testID="focus-label"
        >
          Focus selected entry
        </Field.Label>
        <Field.Error testID="field-error" />
      </Field.Root>
      <Outside onFocus={() => record("focus:outside")} />
      <Command onPress={() => setEntry("b")} testID="remove-a">
        Remove entry a
      </Command>
      <Command onPress={() => setExplicit(false)} testID="clear-field-id">
        Clear entry b ID
      </Command>
    </>
  );
}

function RadioProbe() {
  const [direction, setDirection] = React.useState("ltr");
  const [value, setValue] = React.useState(null);
  const [events, record] = useEvents();
  const first = React.useRef(null);
  const validate = (next) => {
    record(`validate:${next ?? "none"}`);
    return next == null ? "Choose a radio" : null;
  };
  return (
    <DirectionProvider direction={direction}>
      <Command
        testID="direction"
        onPress={() => setDirection((previous) => (previous === "ltr" ? "rtl" : "ltr"))}
      >
        Change direction
      </Command>
      <Command testID="focus-first" onPress={() => first.current?.focus()}>
        Focus first radio
      </Command>
      <Field.Root
        validationMode="onBlur"
        validate={validate}
        render={(props, state) => (
          <View {...props} style={styles.group}>
            <Status name="radio" data={{ direction, value, focused: state.focused, events }} />
            {props.children}
          </View>
        )}
      >
        <RadioGroup
          testID="radio-group"
          style={styles.group}
          onValueChange={(next, details) => {
            record(`select:${next}:${details.reason}`);
            setValue(next);
          }}
        >
          {["a", "b", "c"].map((key) => (
            <Radio.Root
              key={key}
              value={key}
              testID={`radio-${key}`}
              ref={key === "a" ? first : undefined}
              style={styles.action}
              onFocus={() => record(`focus:${key}`)}
              onBlur={() => record(`blur:${key}`)}
              onKeyDown={(event) => record(`down:${key}:${event.nativeEvent.key}`)}
              onKeyUp={(event) => record(`up:${key}:${event.nativeEvent.key}`)}
            >
              {`Choice ${key}`}
            </Radio.Root>
          ))}
        </RadioGroup>
        <Field.Error testID="radio-error" />
      </Field.Root>
      <Outside onFocus={() => record("focus:outside")} />
    </DirectionProvider>
  );
}

function MountCheckbox() {
  const ref = React.useRef(null);
  const [events, record] = useEvents();
  React.useEffect(() => {
    record("request");
    ref.current?.focus();
  }, [record]);
  return (
    <>
      <Field.Root
        render={(props, state) => (
          <View {...props}>
            <Status name="checkbox" data={{ focused: state.focused, events }} />
            {props.children}
          </View>
        )}
      >
        <Checkbox.Root
          testID="mount-checkbox"
          ref={ref}
          style={styles.action}
          onFocus={() => record("focus:checkbox")}
          onBlur={() => record("blur:checkbox")}
        >
          Mount checkbox
        </Checkbox.Root>
      </Field.Root>
      <Outside onFocus={() => record("focus:outside")} />
    </>
  );
}

function IdCheckbox({ label, renderProps }) {
  const { nativeID, accessibilityLabelledBy, "aria-controls": controls, ...props } = renderProps;
  return (
    <>
      <Status
        name={props.testID}
        data={{ nativeID, labelledBy: accessibilityLabelledBy, controls }}
      />
      <Pressable {...props} nativeID={nativeID} accessibilityLabelledBy={accessibilityLabelledBy}>
        <Text>{label}</Text>
      </Pressable>
    </>
  );
}

function ChoiceIds() {
  const [explicit, setExplicit] = React.useState(true);
  const [replacement, replace] = React.useState(false);
  const [nativeButton, setNativeButton] = React.useState(false);
  const [events, record] = useEvents();
  const render = (text) => (props) => <IdCheckbox label={text} renderProps={props} />;
  return (
    <>
      <Status name="ids" data={{ nativeButton, events }} />
      <Field.Root key={String(nativeButton)}>
        <Field.Label
          id="choice-label"
          nativeLabel={false}
          render={<View style={styles.action} />}
          testID="choice-label"
        >
          Choice label
        </Field.Label>
        <Checkbox.Root
          key={String(replacement)}
          nativeButton={nativeButton}
          id={explicit ? "explicit-choice" : undefined}
          testID="id-checkbox"
          style={styles.action}
          onCheckedChange={(checked) => record(`checked:${checked}`)}
          render={render("Choice")}
        />
      </Field.Root>
      <Field.Root key={`group-${nativeButton}`}>
        <CheckboxGroup allValues={["a", "b"]}>
          <Checkbox.Root
            parent
            nativeButton={nativeButton}
            testID="id-parent"
            render={render("Parent")}
          />
          <Field.Item>
            <Field.Label
              id="option-label"
              nativeLabel={false}
              render={<View style={styles.action} />}
              testID="option-label"
            >
              Option label
            </Field.Label>
            <Checkbox.Root
              value="a"
              nativeButton={nativeButton}
              testID="id-child-a"
              render={render("Option a")}
            />
          </Field.Item>
          <Checkbox.Root
            value="b"
            nativeButton={nativeButton}
            testID="id-child-b"
            render={render("Option b")}
          />
        </CheckboxGroup>
      </Field.Root>
      <Command testID="clear-checkbox-id" onPress={() => setExplicit(false)}>
        Clear checkbox ID
      </Command>
      <Command testID="restore-checkbox-id" onPress={() => setExplicit(true)}>
        Restore checkbox ID
      </Command>
      <Command
        testID="replace-checkbox"
        onPress={() => {
          setExplicit(false);
          replace((previous) => !previous);
        }}
      >
        Replace checkbox
      </Command>
      <Command
        testID="native-button"
        onPress={() => {
          setExplicit(true);
          replace(false);
          setNativeButton((previous) => !previous);
        }}
      >
        Switch nativeButton
      </Command>
    </>
  );
}

function Probes() {
  const [probe, setProbe] = React.useState("field");
  React.useEffect(() => {
    console.info("[field-radio-device] fixture mounted");
  }, []);
  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="always">
      <Text testID="field-probe-ready">Field radio native probe</Text>
      {[
        ["field", "Field"],
        ["radio", "Radio"],
        ["checkbox", "Checkbox"],
        ["ids", "IDs"],
      ].map(([id, label]) => (
        <Command key={id} testID={`show-${id}`} onPress={() => setProbe(id)}>
          {label}
        </Command>
      ))}
      {probe === "field" && <LabelProbe />}
      {probe === "radio" && <RadioProbe />}
      {probe === "checkbox" && <MountCheckbox />}
      {probe === "ids" && <ChoiceIds />}
    </ScrollView>
  );
}

export default function App() {
  return (
    <React.StrictMode>
      <Probes />
    </React.StrictMode>
  );
}
