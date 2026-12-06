import { dirname, resolve } from "node:path";
import { useEffect, useLayoutEffect } from "react";
import { Pressable, Text } from "react-native";

type Observables = {
  activeIndex: number | null;
  selectedIndex: number | null;
  selectedValue: string | string[] | null;
};

const { useComboboxRootContext } = require(
  resolve(
    dirname(require.resolve("@rnbase-ui/react/combobox")),
    "../../combobox/root/ComboboxRootContext.js",
  ),
) as {
  useComboboxRootContext: () => {
    context: {
      events: {
        on(name: "openChange", listener: () => void): void;
        off(name: "openChange", listener: () => void): void;
      };
      setIndices(indices: { activeIndex: null }): void;
      labelsRef: { current: string[] };
      valuesRef: { current: Array<string | undefined> };
    };
    useState: <Key extends keyof Observables>(key: Key) => Observables[Key];
  };
};

export function ComboboxRestorationProbe({
  report,
}: {
  report?: (observables: Observables) => void;
}) {
  const store = useComboboxRootContext();
  const activeIndex = store.useState("activeIndex");
  const selectedIndex = store.useState("selectedIndex");
  const selectedValue = store.useState("selectedValue");
  useLayoutEffect(() => {
    report?.({ activeIndex, selectedIndex, selectedValue });
  }, [activeIndex, selectedIndex, selectedValue, report]);

  return report ? null : (
    <>
      <Text testID="active-index">{String(activeIndex)}</Text>
      <Text testID="selected-index">{String(selectedIndex)}</Text>
      <Text testID="selected-values">{JSON.stringify(selectedValue)}</Text>
    </>
  );
}

export function ClearActiveIndexButton() {
  const store = useComboboxRootContext();
  return (
    <Pressable
      testID="clear-highlight"
      role="button"
      onPress={() => store.context.setIndices({ activeIndex: null })}
    >
      <Text>Clear highlight</Text>
    </Pressable>
  );
}

export function SparseComboboxRegistry({ appleRegistered = false }: { appleRegistered?: boolean }) {
  const store = useComboboxRootContext();
  useLayoutEffect(() => {
    store.context.labelsRef.current[0] = "apple";
    if (appleRegistered) store.context.valuesRef.current[0] = "apple";
    else Reflect.deleteProperty(store.context.valuesRef.current, 0);
    store.context.labelsRef.current[1] = "banana";
    store.context.valuesRef.current[1] = "banana";
  }, [store, appleRegistered]);
  return null;
}

export function ComboboxOpenChangeProbe({ listener }: { listener: () => void }) {
  const {
    context: { events },
  } = useComboboxRootContext();
  useEffect(() => {
    events.on("openChange", listener);
    return () => events.off("openChange", listener);
  }, [events, listener]);
  return null;
}
