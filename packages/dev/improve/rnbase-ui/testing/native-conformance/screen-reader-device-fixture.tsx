import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { useEffect, useState, type ComponentProps } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";

function record(type: string, detail: Record<string, unknown>) {
  console.info("RNBASE_SCREEN_READER " + JSON.stringify({ type, ...detail }));
}

function observe(target: string) {
  return {
    testID: target,
    onFocus: () => record("focus", { target }),
    onBlur: () => record("blur", { target }),
    onKeyDown: (event: { nativeEvent: { key: string } }) =>
      record("key", { target, key: event.nativeEvent.key }),
  };
}

function observeMenu(target: string): Pick<Menu.Root.Props, "onOpenChange" | "onItemHighlighted"> {
  return {
    onOpenChange(open, details) {
      record("open", {
        target,
        open,
        reason: details.reason,
        eventType: "type" in details.event ? details.event.type : undefined,
        key: "key" in details.event ? details.event.key : undefined,
        actionName: "actionName" in details.event ? details.event.actionName : undefined,
        pointerType: "pointerType" in details.event ? details.event.pointerType : undefined,
        eventFields: Object.keys(details.event).sort(),
      });
    },
    onItemHighlighted(item, details) {
      record("highlight", { target, label: item ? details.label : null, reason: details.reason });
    },
  };
}

function input(name: string, label: string): Menu.Input.Props {
  return {
    ...observe(name),
    "aria-label": label,
    onChangeText: (value) => record("text", { target: name, value }),
    style: styles.input,
  };
}

const itemStyle = ({ highlighted }: { highlighted: boolean }) => [
  styles.row,
  highlighted && styles.highlight,
];

export interface ActionsParts {
  trigger?: ComponentProps<typeof Menu.Trigger>;
  positioner?: ComponentProps<typeof Menu.Positioner> & { "data-test-collection-positioner"?: "" };
  actionsPopup?: ComponentProps<typeof Menu.Popup>;
  foldersPopup?: ComponentProps<typeof Menu.Popup>;
  actionsInput?: ComponentProps<typeof Menu.Input>;
  foldersInput?: ComponentProps<typeof Menu.Input>;
  submenuTrigger?: ComponentProps<typeof Menu.SubmenuTrigger>;
}

export function Actions({ parts = {} }: { parts?: ActionsParts }) {
  return (
    <Menu.FilterProvider>
      <Menu.Root {...observeMenu("actions")}>
        <Menu.Trigger {...observe("actions-trigger")} {...parts.trigger} style={styles.trigger}>
          Actions
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner {...parts.positioner}>
            <Menu.Popup {...parts.actionsPopup} style={styles.popup}>
              <Menu.Input {...input("actions-input", "Filter actions")} {...parts.actionsInput} />
              <Menu.List>
                <Menu.Item testID="new-file" style={itemStyle}>
                  New file
                </Menu.Item>
                <Menu.Item testID="save" style={itemStyle}>
                  Save
                </Menu.Item>
                <Menu.FilterProvider>
                  <Menu.SubmenuRoot {...observeMenu("folders")}>
                    <Menu.SubmenuTrigger
                      testID="move-to-folder"
                      {...parts.submenuTrigger}
                      style={itemStyle}
                    >
                      Move to folder
                    </Menu.SubmenuTrigger>
                    <Menu.Portal>
                      <Menu.Positioner side="bottom" align="start" {...parts.positioner}>
                        <Menu.Popup {...parts.foldersPopup} style={styles.popup}>
                          <Menu.Input
                            {...input("folders-input", "Filter folders")}
                            {...parts.foldersInput}
                          />
                          <Menu.List>
                            <Menu.Item testID="desktop" style={itemStyle}>
                              Desktop
                            </Menu.Item>
                            <Menu.Item testID="projects" style={itemStyle}>
                              Projects
                            </Menu.Item>
                          </Menu.List>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.FilterProvider>
                <Menu.CheckboxItem testID="offline" style={itemStyle}>
                  Keep available offline
                </Menu.CheckboxItem>
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menu.FilterProvider>
  );
}

export function Apples() {
  return (
    <>
      <Text nativeID="apples-caption">Best apple</Text>
      <RadioGroup
        aria-labelledby="apples-caption"
        defaultValue="fuji-apple"
        onValueChange={(value, details) =>
          record("radio-change", { value, reason: details.reason })
        }
      >
        {[
          ["fuji-apple", "Fuji"],
          ["gala-apple", "Gala"],
          ["granny-smith-apple", "Granny Smith"],
        ].map(([value, name]) => (
          <Radio.Root key={value} value={value} style={styles.row} {...observe(value)}>
            {name}
            <Radio.Indicator>
              <View style={styles.indicator} />
            </Radio.Indicator>
          </Radio.Root>
        ))}
      </RadioGroup>
    </>
  );
}

export default function App() {
  const [showRadio, setShowRadio] = useState(false);
  useEffect(() => {
    const subscription = AccessibilityInfo.addEventListener("screenReaderChanged", (enabled) =>
      record("screen-reader-change", { enabled }),
    );
    void AccessibilityInfo.isScreenReaderEnabled().then(
      (enabled) => record("screen-reader", { enabled }),
      (error: unknown) => record("screen-reader-query-error", { error: String(error) }),
    );
    return () => subscription.remove();
  }, []);

  return (
    <PortalHost>
      <View style={styles.screen}>
        {showRadio ? <Apples /> : <Actions />}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            record("route", { showRadio: !showRadio });
            setShowRadio(!showRadio);
          }}
          style={styles.route}
        >
          <Text>{showRadio ? "Show menu" : "Show apples"}</Text>
        </Pressable>
      </View>
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "flex-start",
    backgroundColor: "white",
    padding: 24,
    paddingTop: 96,
  },
  trigger: { backgroundColor: "#e6edf5", borderRadius: 8, padding: 14 },
  popup: {
    width: 240,
    backgroundColor: "#fff",
    borderColor: "#416185",
    borderWidth: 1,
    padding: 8,
  },
  input: { borderColor: "#416185", borderWidth: 1, padding: 10, minHeight: 44, color: "#12223a" },
  row: { minHeight: 42, padding: 10, flexDirection: "row", alignItems: "center", gap: 8 },
  highlight: { backgroundColor: "#aacaf0" },
  indicator: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#416185" },
  route: { position: "absolute", bottom: 36, left: 24, padding: 14, backgroundColor: "#e6edf5" },
});
