import { Combobox } from "@rnbase-ui/react/combobox";
import * as React from "react";
import { NativeModules, PixelRatio, StyleSheet, Text, TextInput, View } from "react-native";

const overflowingText = "this is a very long combobox value";

function record(event: string, editor: string, fields = {}) {
  console.info(`COMBOBOX_OVERFLOW ${JSON.stringify({ event, editor, ...fields })}`);
}

function Editor({
  id,
  title,
  width,
  reference,
  stock,
}: {
  id: string;
  title: string;
  width: number;
  reference?: boolean;
  stock?: boolean;
}) {
  const props: React.ComponentProps<typeof TextInput> = {
    testID: id,
    accessibilityLabel: title,
    style: [styles.editor, { width }],
    autoCapitalize: "none",
    showSoftInputOnFocus: false,
    underlineColorAndroid: "transparent",
    cursorColor: "#ff00ff",
    onFocus: () => record("focus", id),
    onBlur: () => record("blur", id),
    onChange: ({ nativeEvent }) => record("text", id, { text: nativeEvent.text }),
    onSelectionChange: ({ nativeEvent }) => record("selection", id, nativeEvent.selection),
    onScroll: ({ nativeEvent }) => record("scroll", id, nativeEvent.contentOffset),
  };
  return (
    <View style={styles.row}>
      <Text>{title}</Text>
      {stock ? (
        <TextInput {...props} />
      ) : (
        <Combobox.Root defaultInputValue={reference ? overflowingText : undefined}>
          <Combobox.Input {...props} readOnly={reference} onKeyDown={() => record("keyDown", id)} />
        </Combobox.Root>
      )}
    </View>
  );
}

export default function App() {
  React.useEffect(() => {
    record("ready", "app", {
      fabric: typeof Reflect.get(globalThis, "nativeFabricUIManager") === "object",
      bundle: NativeModules.SourceCode?.getConstants?.()?.scriptURL,
      density: PixelRatio.get(),
    });
  }, []);
  return (
    <View style={styles.screen}>
      <Text>Combobox hardware Home and End</Text>
      <Editor id="overflow" title="Overflowing Combobox" width={64} />
      <Editor id="home" title="Short Home control" width={144} />
      <Editor id="end" title="Short End control" width={144} />
      <Editor id="stock" title="Overflowing stock TextInput" width={64} stock />
      <Editor id="reference" title="Unclipped text reference" width={380} reference />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 62, paddingHorizontal: 14, backgroundColor: "#fff" },
  row: { marginTop: 12 },
  editor: { height: 38, padding: 0, fontSize: 20, color: "#181818", backgroundColor: "#e8f2ff" },
});
