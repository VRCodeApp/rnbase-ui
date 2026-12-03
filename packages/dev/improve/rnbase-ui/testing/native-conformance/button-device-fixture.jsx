import React, { useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { host } from "@rnbase-ui/react/host";

const Span = host("span");
const Link = host("a");
const actions = [
  "save",
  "link",
  "link-veto",
  "veto",
  "base-veto",
  "disabled",
  "disabled-focusable",
  "disable",
];
let nextIdentity = 0;
const identities = new WeakMap();

function trace(type, event) {
  const native = event?.nativeEvent;
  if (native && !identities.has(native)) {
    identities.set(native, ++nextIdentity);
  }
  return {
    type,
    event: native && identities.get(native),
    key: native?.key,
    shift: native?.shiftKey,
    ctrl: native?.ctrlKey,
    bridge: native?.rnbaseButtonKey,
    ownTarget: event && event.target === event.currentTarget,
    target: native?.target,
  };
}

function Scenario({ name }) {
  const [data, setData] = useState({ name, count: 0, focus: false, offset: 0 });
  const [disabled, setDisabled] = useState(name.startsWith("disabled"));
  const custom = name !== "disable";
  const isLink = name.startsWith("link");
  const label = isLink ? "Phone link" : "Save button";
  const RenderHost = isLink ? Link : Span;
  const scroller = useRef(null);
  function record(type, event, updates) {
    console.log(`[button-device] ${JSON.stringify({ name, ...trace(type, event), ...updates })}`);
    if (updates) {
      setData((previous) => ({
        ...previous,
        ...updates,
        count: previous.count + (type === "click" ? 1 : 0),
      }));
    }
  }
  return (
    <>
      <Text testID="button-trace" accessibilityLabel={JSON.stringify({ ...data, disabled })}>
        {name} · {data.count} clicks
      </Text>
      {isLink && (
        <Button
          testID="prime"
          style={styles.route}
          onPress={() => scroller.current.scrollTo({ y: 36, animated: false })}
        >
          Set scroll offset
        </Button>
      )}
      <ScrollView
        ref={scroller}
        style={styles.scroller}
        keyboardShouldPersistTaps="always"
        scrollEventThrottle={16}
        onScroll={(event) => record("scroll", event, { offset: event.nativeEvent.contentOffset.y })}
      >
        <View style={styles.body}>
          <TextInput testID="start" accessibilityLabel="Start focus" style={styles.start} />
          <View onClick={(event) => record("ancestor", event)}>
            <Button
              testID="target"
              accessibilityLabel={label}
              nativeButton={!custom}
              disabled={disabled}
              focusableWhenDisabled={name === "disabled-focusable" || name === "disable"}
              render={
                custom ? (
                  <RenderHost
                    {...(isLink && { href: "tel:2025550100" })}
                    onClick={(event) => record("render", event)}
                    onClickCapture={(event) => record("capture", event)}
                  />
                ) : undefined
              }
              onFocus={(event) => record("focus", event, { focus: true })}
              onBlur={(event) => record("blur", event, { focus: false })}
              onPointerDown={(event) => record("pointerdown", event)}
              onPressIn={(event) => record("pressin", event)}
              onKeyDown={(event) => {
                record("keydown", event);
                if (name === "veto") {
                  event.preventDefault();
                }
                if (name === "base-veto") {
                  event.preventBaseUIHandler();
                }
              }}
              onKeyUp={(event) => record("keyup", event)}
              onClick={(event) => {
                record("click", event, {});
                if (name === "link-veto") {
                  event.preventDefault();
                }
                if (name === "disable") {
                  setDisabled(true);
                }
              }}
              style={styles.button}
            >
              {label}
            </Button>
          </View>
          <TextInput testID="after" accessibilityLabel="After button" style={styles.start} />
        </View>
      </ScrollView>
    </>
  );
}

export default function App() {
  const [scenario, setScenario] = useState({ name: "save", revision: 0 });
  return (
    <View style={styles.screen}>
      <View style={styles.routes}>
        {actions.map((name) => (
          <Button
            key={name}
            testID={`route-${name}`}
            style={styles.route}
            onPress={() => setScenario(({ revision }) => ({ name, revision: revision + 1 }))}
          >
            {name}
          </Button>
        ))}
      </View>
      <Scenario key={scenario.revision} name={scenario.name} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 50, paddingHorizontal: 16, backgroundColor: "#fff" },
  routes: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 },
  route: { backgroundColor: "#dbeafa", padding: 8 },
  scroller: { height: 280, flexGrow: 0, marginTop: 8 },
  body: { minHeight: 620, gap: 6, paddingTop: 48 },
  start: { height: 40, width: 180, borderWidth: 1 },
  button: { width: 180, minHeight: 36, backgroundColor: "#eee", padding: 8 },
});
