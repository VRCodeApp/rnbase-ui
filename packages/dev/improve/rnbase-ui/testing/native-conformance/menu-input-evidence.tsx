import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Menubar } from "@rnbase-ui/react/menubar";
import { useRef, useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

type Trace = (event: string) => void;
type Variant = "contained" | "detached" | "multiple";
type MenuName = "File" | "Edit";
type Mode = "menubar" | "first disabled" | "bar disabled" | "triggerless" | "context";

function observe(id: string, trace: Trace) {
  const pointer =
    (phase: string): NonNullable<ComponentProps<typeof View>["onPointerUp"]> =>
    ({ nativeEvent: event }) => {
      trace(
        `${id} ${phase} ${event.pointerType} ${event.button} ${event.clientX},${event.clientY}`,
      );
    };
  return {
    onFocus: () => trace(`${id} focus`),
    onBlur: () => trace(`${id} blur`),
    onPointerDown: pointer("down"),
    onPointerUp: pointer("up"),
  };
}

function observeTouch(id: string, trace: Trace) {
  return {
    onTouchStart: () => trace(`${id} touch start`),
    onTouchEnd: () => trace(`${id} touch end`),
  };
}

function MenuContent({ name, trace }: { name: MenuName; trace: Trace }) {
  return (
    <Menu.Portal>
      <Menu.Positioner>
        <Menu.Popup
          testID={`menu-evidence-${name}-popup`}
          style={styles.popup}
          {...observe(name, trace)}
        >
          <Menu.Item {...observe(`${name} action`, trace)}>
            {name === "File" ? "Open file" : "Copy"}
          </Menu.Item>
          {name === "File" && (
            <Menu.SubmenuRoot
              onOpenChange={(open, details) => trace(`Share ${open} ${details.reason}`)}
            >
              <Menu.SubmenuTrigger {...observe("Share trigger", trace)}>Share</Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner side="bottom">
                  <Menu.Popup
                    testID="menu-evidence-share-popup"
                    style={styles.popup}
                    {...observe("Share popup", trace)}
                  >
                    <Menu.Item onClick={() => trace("Mail activated")}>Mail</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
          )}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function MenuBarEvidence({
  mode,
  variant,
  trace,
}: {
  mode: Exclude<Mode, "context" | "triggerless">;
  variant: Variant;
  trace: Trace;
}) {
  const [handle] = useState(() => Menu.createHandle<MenuName>());
  const names = ["File", "Edit"] as const;
  const barProps = { style: styles.row, disabled: mode === "bar disabled" };
  const triggers = (detached: boolean) =>
    names.map((name) => (
      <Menu.Trigger<MenuName>
        key={name}
        handle={detached ? handle : undefined}
        payload={name}
        disabled={name === "File" && mode === "first disabled"}
        testID={`menu-evidence-${name}-trigger`}
        style={styles.button}
        {...observe(`${name} trigger`, trace)}
      >
        {name}
      </Menu.Trigger>
    ));
  const dynamic = (detached: boolean) => (
    <Menu.Root<MenuName>
      handle={detached ? handle : undefined}
      onOpenChange={(open, details) => trace(`Menu ${open} ${details.reason}`)}
    >
      {({ payload }) => (
        <>
          {!detached && triggers(false)}
          {payload && <MenuContent name={payload} trace={trace} />}
        </>
      )}
    </Menu.Root>
  );

  if (variant === "multiple") return <Menubar {...barProps}>{dynamic(false)}</Menubar>;
  if (variant === "detached") {
    return (
      <>
        <Menubar {...barProps}>{triggers(true)}</Menubar>
        {dynamic(true)}
      </>
    );
  }
  return (
    <Menubar {...barProps}>
      {names.map((name) => (
        <Menu.Root
          key={name}
          onOpenChange={(open, details) => trace(`${name} ${open} ${details.reason}`)}
        >
          <Menu.Trigger
            disabled={name === "File" && mode === "first disabled"}
            testID={`menu-evidence-${name}-trigger`}
            style={styles.button}
            {...observe(`${name} trigger`, trace)}
          >
            {name}
          </Menu.Trigger>
          <MenuContent name={name} trace={trace} />
        </Menu.Root>
      ))}
    </Menubar>
  );
}

function ContextMenuEvidence({ trace }: { trace: Trace }) {
  return (
    <ContextMenu.Root onOpenChange={(open, details) => trace(`Context ${open} ${details.reason}`)}>
      <ContextMenu.Trigger
        render={<Pressable />}
        accessibilityRole="button"
        testID="menu-evidence-context-surface"
        style={styles.surface}
        {...observe("Surface", trace)}
        {...observeTouch("Surface", trace)}
      >
        Context surface
      </ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Backdrop
          testID="menu-evidence-context-backdrop"
          style={styles.contextBackdrop}
          {...observe("Context backdrop", trace)}
          {...observeTouch("Context backdrop", trace)}
        />
        <ContextMenu.Positioner style={styles.contextPositioner}>
          <ContextMenu.Popup
            testID="menu-evidence-context-popup"
            style={styles.popup}
            {...observe("Context popup", trace)}
          >
            <ContextMenu.Item
              testID="menu-evidence-context-action"
              onClick={() => trace("Context action activated")}
              {...observe("Context action", trace)}
            >
              Context action
            </ContextMenu.Item>
            <ContextMenu.SubmenuRoot
              onOpenChange={(open, details) => trace(`Context submenu ${open} ${details.reason}`)}
            >
              <ContextMenu.SubmenuTrigger {...observe("Context submenu trigger", trace)}>
                More context actions
              </ContextMenu.SubmenuTrigger>
              <ContextMenu.Portal>
                <ContextMenu.Positioner side="bottom">
                  <ContextMenu.Popup style={styles.popup}>
                    <ContextMenu.Item onClick={() => trace("Deep action activated")}>
                      Deep action
                    </ContextMenu.Item>
                  </ContextMenu.Popup>
                </ContextMenu.Positioner>
              </ContextMenu.Portal>
            </ContextMenu.SubmenuRoot>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

function TriggerlessEvidence({ trace }: { trace: Trace }) {
  const [open, setOpen] = useState(true);
  return (
    <Menubar>
      <Menu.Root
        open={open}
        onOpenChange={(nextOpen, details) => {
          trace(`Triggerless ${nextOpen} ${details.reason}`);
          setOpen(nextOpen);
        }}
      >
        <Menu.Portal keepMounted>
          <Menu.Positioner anchor={{ measureInWindow: (receive) => receive(40, 245, 80, 24) }}>
            <Menu.Popup style={styles.popup} {...observe("Triggerless popup", trace)}>
              <Menu.Item>Triggerless action</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menubar>
  );
}

export default function MenuInputEvidence() {
  const [mode, setMode] = useState<Mode>("menubar");
  const [variant, setVariant] = useState<Variant>("contained");
  const [events, setEvents] = useState<string[]>([]);
  const startTime = useRef(Date.now());
  const trace: Trace = (event) => {
    const elapsed = Date.now() - startTime.current;
    setEvents((previous) => [...previous.slice(-15), `${elapsed}ms ${event}`]);
  };
  const modes: Mode[] = ["menubar", "first disabled", "bar disabled", "triggerless", "context"];
  const variants: Variant[] = ["contained", "detached", "multiple"];

  return (
    <PortalHost style={styles.screen}>
      <View style={styles.row}>
        {modes.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: mode === value }}
            style={styles.button}
            onPress={() => {
              startTime.current = Date.now();
              setEvents([]);
              setMode(value);
            }}
          >
            <Text>{value}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.row}>
        {variants.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: variant === value }}
            style={styles.button}
            onPress={() => {
              startTime.current = Date.now();
              setEvents([]);
              setVariant(value);
            }}
          >
            <Text>{value}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        testID="menu-evidence-before"
        accessibilityLabel="Before menu"
        showSoftInputOnFocus={false}
        style={styles.button}
        {...observe("Before", trace)}
      />
      {mode === "context" ? (
        <ContextMenuEvidence trace={trace} />
      ) : mode === "triggerless" ? (
        <TriggerlessEvidence trace={trace} />
      ) : (
        <MenuBarEvidence key={`${mode}-${variant}`} mode={mode} variant={variant} trace={trace} />
      )}
      <Pressable
        accessibilityRole="button"
        testID="menu-evidence-outside"
        style={styles.button}
        onPress={() => trace("Outside press")}
        {...observe("Outside", trace)}
      >
        <Text>Outside</Text>
      </Pressable>
      {mode === "triggerless" && (
        <TextInput
          testID="menu-evidence-outside-field"
          accessibilityLabel="Outside field"
          showSoftInputOnFocus={false}
          style={styles.button}
          {...observe("Outside field", trace)}
        />
      )}
      <Text testID="menu-evidence-log" selectable>
        {events.join("\n")}
      </Text>
    </PortalHost>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 20, paddingTop: 60 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  button: { padding: 10, backgroundColor: "#e7eff4", marginBottom: 6 },
  surface: { height: 110, padding: 12, backgroundColor: "#e7eff4" },
  contextBackdrop: { zIndex: 1 },
  contextPositioner: { zIndex: 2 },
  popup: { padding: 12, minWidth: 148, backgroundColor: "white" },
});
