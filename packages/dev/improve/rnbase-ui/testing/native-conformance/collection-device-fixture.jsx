import React, { useEffect, useRef, useState } from "react";
import {
  findNodeHandle,
  NativeModules,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import { useStableCallback } from "@rnbase-ui/utils/useStableCallback";

const items = Array.from({ length: 50 }, (_, index) => `item-${index}`);
const filteringItems = items.map((_, index) =>
  index < 25 ? `alpha-${index}` : `beta-${index - 25}`,
);
const eventIds = new WeakMap();
const android = Platform.OS === "android";
let nextEventId = 0;

function eventId(event) {
  if (event == null) {
    return null;
  }
  if (!eventIds.has(event)) {
    eventIds.set(event, ++nextEventId);
  }
  return eventIds.get(event);
}

function Button({ id, onPress, children }) {
  return (
    <Pressable accessibilityRole="button" testID={id} style={styles.button} onPress={onPress}>
      <Text>{children}</Text>
    </Pressable>
  );
}

function Trace({ data }) {
  return (
    <Text accessible testID="trace" accessibilityLabel={JSON.stringify(data)} style={styles.status}>
      {data.case} · {data.open ? "open" : "closed"} · {data.focused ? "focused" : "unfocused"}
    </Text>
  );
}

function useTrace(scenario, initial) {
  const [data, setData] = useState({ case: scenario, ...initial });
  const record = useStableCallback((type, details, status) => {
    console.log(`[collection-device] ${JSON.stringify({ case: scenario, type, ...details })}`);
    if (status) {
      setData((previous) => ({ ...previous, ...status }));
    }
  });
  return { data, record };
}

function AutocompleteList({ listRef, record }) {
  const filtered = Autocomplete.useFilteredItems();
  useEffect(() => {
    record(
      "matches",
      { count: filtered.length, first: filtered[0] },
      {
        count: filtered.length,
        first: filtered[0],
      },
    );
  }, [filtered.length, filtered[0], record]);

  return (
    <Autocomplete.Portal>
      <Autocomplete.Positioner style={styles.positioner}>
        <Autocomplete.Popup>
          <Autocomplete.List
            testID="suggestions"
            ref={listRef}
            style={styles.list}
            scrollEventThrottle={16}
            keyboardShouldPersistTaps="always"
            onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
              const offset = contentOffset.y;
              record(
                "listScroll",
                { offset, content: contentSize.height, viewport: layoutMeasurement.height },
                { list: offset },
              );
            }}
          >
            {(item) => (
              <Autocomplete.Item key={item} value={item} testID={item} style={styles.row}>
                {item}
              </Autocomplete.Item>
            )}
          </Autocomplete.List>
        </Autocomplete.Popup>
      </Autocomplete.Positioner>
    </Autocomplete.Portal>
  );
}

function AutocompleteScenario({ scenario }) {
  const inline = scenario === "inline";
  const list = useRef(null);
  const outer = useRef(null);
  const input = useRef(null);
  const inputKeyPress = useRef(null);
  const { data, record } = useTrace(scenario, { open: false, focused: false, list: 0, outer: 0 });

  function primeScroll() {
    record("scrollRefSetup", { outer: 36, list: inline ? null : 40 });
    outer.current.scrollTo({ y: 36, animated: false });
    if (!inline) {
      list.current.scrollTo({ y: 40, animated: false });
    }
  }

  return (
    <>
      <Trace data={data} />
      <View style={styles.buttons}>
        <Button id="prime-scroll" onPress={primeScroll}>
          Set scroll offsets
        </Button>
        {data.open && (
          <Button
            id="measure-list"
            onPress={() => {
              const node = list.current.getNativeScrollRef();
              record("measurement", {
                bundle: NativeModules.SourceCode.getConstants().scriptURL,
                ...data,
                listTag: findNodeHandle(node),
                host: node.tagName,
                connected: node.isConnected,
                scrollTop: node.scrollTop,
                clientHeight: node.clientHeight,
                scrollHeight: node.scrollHeight,
                outerTop: outer.current.getNativeScrollRef().scrollTop,
                editorFocused: input.current.isFocused(),
              });
            }}
          >
            Read list position
          </Button>
        )}
        {inline && !android && (
          <Button
            id="dispatch-down"
            onPress={() => {
              const key = "ArrowDown";
              record("fixtureKey", { key, focused: input.current.isFocused() });
              inputKeyPress.current({
                type: "keypress",
                target: input.current,
                currentTarget: input.current,
                nativeEvent: { key },
                preventDefault() {},
                stopPropagation() {},
              });
            }}
          >
            Dispatch Down to input handler
          </Button>
        )}
      </View>
      <ScrollView
        ref={outer}
        style={styles.outer}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="always"
        scrollEventThrottle={16}
        onScroll={({ nativeEvent }) => {
          const offset = nativeEvent.contentOffset.y;
          record("outerScroll", { offset }, { outer: offset });
        }}
      >
        <PortalHost style={styles.scrollContent}>
          <Autocomplete.Root
            items={inline ? items : filteringItems}
            mode={inline ? "both" : "list"}
            openOnInputClick={!inline}
            onOpenChange={(open, { reason, event }) => {
              record("openChange", { open, reason, event: eventId(event) }, { open });
            }}
            onValueChange={(query, { reason, event }) => {
              record("valueChange", { query, reason, event: eventId(event) }, { query });
            }}
            onItemHighlighted={(item, { reason, index, event }) => {
              record(
                "highlight",
                { item, reason, index, event: eventId(event) },
                { highlight: item },
              );
            }}
          >
            <Autocomplete.Input
              ref={input}
              testID="editor"
              accessibilityLabel="Search"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
              onFocus={() => record("inputFocus", {}, { focused: true })}
              onBlur={() => record("inputBlur", {}, { focused: false })}
              onChange={({ nativeEvent }) =>
                record("nativeChange", { text: nativeEvent.text, event: eventId(nativeEvent) })
              }
              onKeyPress={({ nativeEvent }) => {
                record("inputKeyPress", { key: nativeEvent.key, event: eventId(nativeEvent) });
              }}
              {...(android && {
                onKeyDown({ key, nativeEvent }) {
                  record("inputKeyDown", {
                    key,
                    nativeKey: nativeEvent.key,
                    focusedTag: nativeEvent.focusedTag,
                    editorTag: findNodeHandle(input.current),
                    focused: input.current.isFocused(),
                    event: eventId(nativeEvent),
                  });
                },
              })}
              render={(props) => {
                inputKeyPress.current = props.onKeyPress;
                return <TextInput {...props} />;
              }}
            />
            <AutocompleteList listRef={list} record={record} />
          </Autocomplete.Root>
        </PortalHost>
      </ScrollView>
    </>
  );
}

function ChipOptions({ record }) {
  useEffect(() => {
    record("listMounted", {}, { open: true });
    return () => record("listUnmounted", {}, { open: false });
  }, [record]);
  return (
    <Combobox.List testID="chip-list">
      <Combobox.Item value="a" testID="chip-option-a" style={styles.row}>
        a
      </Combobox.Item>
      <Combobox.Item value="b" testID="chip-option-b" style={styles.row}>
        b
      </Combobox.Item>
    </Combobox.List>
  );
}

function ChipScenario({ scenario }) {
  const editor = useRef(null);
  const apple = useRef(null);
  const { data, record } = useTrace(scenario, {
    open: false,
    focused: false,
    chip: false,
    closes: 0,
  });
  const closes = useRef(0);
  const focusableHost = scenario === "focusable-chip";
  const hardwareFocus = scenario === "android-chip";

  return (
    <>
      <Trace data={data} />
      <Button
        id="focus-chip"
        onPress={() => {
          record("chipFocusRequest", {
            editor: editor.current.isFocused(),
            hasRef: Boolean(apple.current),
          });
          apple.current.focus();
        }}
      >
        Request chip ref focus
      </Button>
      <Button
        id="read-focus"
        onPress={() => {
          const reading = {
            editor: editor.current.isFocused(),
            chip: apple.current.isFocused?.() ?? null,
          };
          record("focusReading", reading, { reading });
        }}
      >
        Read host focus
      </Button>
      <PortalHost style={styles.chipHost}>
        <Combobox.Root
          multiple
          defaultOpen
          defaultValue={["apple", "banana"]}
          onOpenChange={(open, { reason, event }) => {
            if (!open) {
              closes.current += 1;
            }
            record(
              "openChange",
              { open, reason, event: eventId(event) },
              { closes: closes.current, reason },
            );
          }}
        >
          <Combobox.Input
            ref={editor}
            testID="editor"
            accessibilityLabel="Search"
            style={styles.input}
            onFocus={({ nativeEvent }) =>
              record("inputFocus", { event: eventId(nativeEvent) }, { focused: true })
            }
            onBlur={({ nativeEvent }) =>
              record("inputBlur", { event: eventId(nativeEvent) }, { focused: false })
            }
          />
          <Combobox.Portal>
            <Combobox.Positioner style={styles.positioner}>
              <Combobox.Popup>
                <ChipOptions record={record} />
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
          <Combobox.Chips style={styles.chips}>
            <Combobox.Chip
              ref={apple}
              testID="chip-apple"
              accessibilityLabel="Apple chip"
              style={styles.chip}
              {...(hardwareFocus && { tabIndex: 0 })}
              render={focusableHost ? <TextInput defaultValue="apple" /> : undefined}
              onFocus={(event) =>
                record(
                  "chipFocus",
                  {
                    event: eventId(event.nativeEvent),
                    ownTarget: event.target === event.currentTarget,
                    ...(hardwareFocus && {
                      nativeTag: event.nativeEvent.target,
                      chipTag: findNodeHandle(apple.current),
                    }),
                  },
                  { chip: true },
                )
              }
            >
              {focusableHost ? undefined : "apple"}
            </Combobox.Chip>
            <Combobox.Chip testID="chip-banana" style={styles.chip}>
              banana
            </Combobox.Chip>
          </Combobox.Chips>
        </Combobox.Root>
      </PortalHost>
    </>
  );
}

export default function App() {
  const [scenario, setScenario] = useState("reset");
  const [revision, setRevision] = useState(0);
  const isChip = scenario.endsWith("chip");
  const Scenario = isChip ? ChipScenario : AutocompleteScenario;
  return (
    <View style={styles.screen}>
      <View style={styles.buttons}>
        {[
          ["reset", "Reset scroll"],
          ["inline", "Inline scroll"],
          ["stock-chip", "Stock chip"],
          ["focusable-chip", "TextInput chip"],
          ...(android ? [["android-chip", "Android chip"]] : []),
        ].map(([id, name]) => (
          <Button
            key={id}
            id={id}
            onPress={() => {
              setScenario(id);
              setRevision((previous) => previous + 1);
            }}
          >
            {name}
          </Button>
        ))}
      </View>
      <Scenario key={revision} scenario={scenario} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 72, paddingHorizontal: 14, backgroundColor: "white" },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
  button: { backgroundColor: "#dbeafa", alignSelf: "flex-start", padding: 8, marginBottom: 4 },
  status: { paddingVertical: 5 },
  outer: { flexGrow: 0, height: 290 },
  scrollContent: { minHeight: 440, paddingTop: 58 },
  positioner: { width: 210 },
  input: { width: 210, height: 40, borderWidth: 1, paddingHorizontal: 8, backgroundColor: "#fff" },
  list: { maxHeight: 100, backgroundColor: "#eee" },
  row: { height: 24, paddingHorizontal: 8 },
  chipHost: { paddingTop: 8 },
  chips: { flexDirection: "row", marginTop: 100, gap: 8 },
  chip: { minWidth: 60, minHeight: 32, backgroundColor: "#eee", padding: 6 },
});
