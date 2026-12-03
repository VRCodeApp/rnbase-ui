import * as React from "react";
import { NativeModules, PixelRatio, ScrollView, Text, TextInput, View } from "react-native";
import { Combobox } from "@rnbase-ui/react/combobox";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";

function record(event: string, editor: string, details = {}) {
  console.log("COMBOBOX_RTL " + JSON.stringify({ event, editor, ...details }));
}

function Editor({
  id,
  direction,
  stock = false,
  value = "apple",
}: {
  id: string;
  direction: "rtl" | "ltr";
  stock?: boolean;
  value?: string;
}) {
  const props = {
    testID: id,
    accessibilityLabel: id,
    autoCorrect: false,
    showSoftInputOnFocus: false,
    style: { height: 48, fontSize: 21, color: "black", backgroundColor: "white" },
    onSelectionChange: (event: { nativeEvent: { selection: { start: number; end: number } } }) =>
      record("selection", id, event.nativeEvent.selection),
    onFocus: () => record("focus", id),
    onChangeText: (text: string) => record("text", id, { text }),
  };
  return (
    <View>
      <Text>{id}</Text>
      <DirectionProvider direction={direction}>
        {stock ? (
          <TextInput {...props} defaultValue={value} style={[props.style, { direction }]} />
        ) : (
          <Combobox.Root defaultInputValue={value}>
            <Combobox.Input
              {...props}
              onKeyDown={(event) => record("keyDown", id, { key: event.nativeEvent.key })}
            />
          </Combobox.Root>
        )}
      </DirectionProvider>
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
    <ScrollView style={{ backgroundColor: "white" }} contentContainerStyle={{ padding: 26 }}>
      <Text>Combobox RTL Home and End</Text>
      <Editor id="rtl-combobox" direction="rtl" />
      <Editor id="ltr-combobox" direction="ltr" />
      <Editor id="rtl-stock" direction="rtl" stock />
      <Editor id="rtl-hebrew" direction="rtl" value="תפוח" />
      <Editor id="rtl-stock-hebrew" direction="rtl" value="תפוח" stock />
    </ScrollView>
  );
}
