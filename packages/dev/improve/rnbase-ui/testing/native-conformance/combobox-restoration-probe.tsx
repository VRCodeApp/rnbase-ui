import { dirname, resolve } from "node:path";
import { useLayoutEffect } from "react";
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
    context: { setIndices(indices: { activeIndex: null }): void };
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
