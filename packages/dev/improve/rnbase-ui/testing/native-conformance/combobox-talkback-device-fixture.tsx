import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";

const trials = [
  { name: "stock-text", initial: "Saffron island baseline", update: "Cedar valley changed" },
  { name: "empty-initial", initial: "Juniper orchard empty" },
  { name: "empty-appears", update: "Cobalt glacier vacant" },
  { name: "empty-custom", initial: "Velvet canyon empty" },
  { name: "status-initial", initial: "Marble lantern ready" },
  { name: "status-appears", update: "Copper harbor searching" },
  { name: "status-custom", initial: "Silver meadow ready" },
  { name: "status-rapid", initial: "Apricot river starting", update: "Indigo summit finished" },
  { name: "status-unmount", initial: "Quartz forest brief" },
  { name: "stock-request", initial: "Topaz thunder control" },
] as const satisfies readonly Trial[];

type Trial = { name: string; initial?: string; update?: string };

function record(event: string, detail: Record<string, unknown> = {}) {
  console.info("RNBASE_COMBOBOX_TALKBACK " + JSON.stringify({ event, ms: Date.now(), ...detail }));
}

function ActiveTrial({ trial }: { trial: Trial }) {
  const { name, initial = "", update } = trial;
  const [step, setStep] = useState(0);
  const host = useRef<unknown>(null);
  const first = useRef<unknown>(null);
  const attachedAt = useRef<number | null>(null);
  const [attached, setAttached] = useState(false);
  const setHost = useCallback(
    (node: ComponentRef<typeof Combobox.Status> | ComponentRef<typeof Text> | null) => {
      host.current = node;
      if (node && first.current === null) {
        first.current = node;
        attachedAt.current = performance.now();
        setAttached(true);
      }
      record("host", { name, attached: node !== null, same: node === first.current });
    },
    [name],
  );

  useEffect(() => {
    if (name === "stock-request") {
      AccessibilityInfo.announceForAccessibility(initial);
    }
  }, [name, initial]);

  useEffect(() => {
    if (!attached) return;
    const change = setTimeout(
      () => setStep(1),
      name === "status-rapid" || name === "status-unmount" ? 85 : 1650,
    );
    const repeat = setTimeout(() => setStep(2), 3450);
    return () => {
      clearTimeout(change);
      clearTimeout(repeat);
    };
  }, [attached, name]);

  const empty = name.startsWith("empty-");
  const custom = name.endsWith("-custom");
  const unmounted = name === "status-unmount" && step > 0;
  const text = step > 0 ? (update ?? initial) : initial;
  useLayoutEffect(() => {
    record("commit", {
      name,
      step,
      text: unmounted ? null : text,
      hostAttached: host.current !== null,
      sameHost: host.current !== null && host.current === first.current,
      elapsedSinceAttach:
        attachedAt.current === null ? null : performance.now() - attachedAt.current,
    });
  }, [name, step, text, unmounted, attached]);

  if (name === "stock-request" || unmounted) return null;
  if (name === "stock-text") {
    return (
      <Text
        ref={setHost}
        testID={name}
        accessibilityLiveRegion="polite"
        onLayout={() => record("layout", { name })}
        style={styles.message}
      >
        {text}
      </Text>
    );
  }

  const Region = empty ? Combobox.Empty : Combobox.Status;
  const items = name === "empty-appears" && step === 0 ? ["a"] : [];
  const regionProps = {
    ref: setHost,
    onLayout: () => record("layout", { name }),
    style: styles.message,
    ...(custom ? { render: <Text testID={name} /> } : { testID: name }),
  };
  return (
    <Combobox.Root
      defaultOpen
      items={empty ? items : undefined}
      onOpenChange={(open, details) => record("open", { name, open, reason: details.reason })}
    >
      <Combobox.Input placeholder="Combobox query" style={styles.editor} />
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={8}>
          <Combobox.Popup style={styles.popup}>
            <Region {...regionProps}>{empty ? (update ?? initial) : text}</Region>
            <Combobox.List>{!empty && <Combobox.Item value="a">a</Combobox.Item>}</Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

export default function App() {
  const [index, setIndex] = useState(-1);

  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => record("reader", { enabled }));
    const listener = AccessibilityInfo.addEventListener("screenReaderChanged", (enabled) =>
      record("reader", { enabled }),
    );
    const announce = AccessibilityInfo.announceForAccessibility;
    AccessibilityInfo.announceForAccessibility = (text) => {
      record("request", { text });
      announce(text);
    };
    return () => {
      listener.remove();
      AccessibilityInfo.announceForAccessibility = announce;
    };
  }, []);

  useEffect(() => {
    if (index < 0 || index >= trials.length) return;
    const next = setTimeout(() => setIndex(index + 1), 5400);
    return () => clearTimeout(next);
  }, [index]);

  const trial = trials[index];
  function start() {
    if (trial) return;
    record("start");
    setTimeout(() => setIndex(0), 1250);
  }

  return (
    <PortalHost>
      <View style={styles.screen}>
        <Pressable
          accessibilityRole="button"
          onPress={start}
          style={styles.control}
          testID="run-trials"
        >
          <Text>Run live region trials</Text>
        </Pressable>
        {trial ? <ActiveTrial key={trial.name} trial={trial} /> : null}
        {index === trials.length && <Text testID="complete">Trials complete</Text>}
      </View>
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 24, paddingTop: 64, backgroundColor: "white" },
  control: { padding: 12, marginBottom: 12, backgroundColor: "#e1ecf8" },
  editor: { borderWidth: 1, borderColor: "#717171", minWidth: 290, padding: 7 },
  popup: { backgroundColor: "#f2f4f5", borderColor: "#717171", borderWidth: 1, minWidth: 290 },
  message: { padding: 8, minHeight: 36, color: "#171717", fontSize: 18 },
});
