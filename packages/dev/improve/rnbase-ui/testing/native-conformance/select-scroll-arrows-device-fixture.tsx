import * as React from "react";
import {
  Animated,
  Easing,
  PixelRatio,
  Pressable,
  ScrollView,
  Text,
  View,
  type ViewProps,
} from "react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import { Select } from "@rnbase-ui/react/select";

type Trial = "filter" | "fractional" | "pixels" | "exit";
const countries = [
  { value: "au", label: "Australia" },
  { value: "fr", label: "France" },
  { value: "de", label: "Germany" },
  { value: "jp", label: "Japan" },
];

function log(trial: Trial, event: string, details: object = {}) {
  console.info(
    "[select-arrow-device]" + JSON.stringify({ trial, event, time: performance.now(), ...details }),
  );
}

function Button({ id, action }: { id: string; action: () => void }) {
  return (
    <Pressable accessibilityRole="button" testID={id} onPress={action} style={{ padding: 10 }}>
      <Text>{id}</Text>
    </Pressable>
  );
}

function ScrollArrowTrial({ trial }: { trial: Trial }) {
  const list = React.useRef<ScrollView>(null);
  const opacity = React.useMemo(() => new Animated.Value(1), []);
  const filter = trial === "filter";
  const pixels = trial === "pixels";
  const fractional = trial === "fractional" || pixels;
  const viewport = filter ? 40 : 60;

  function exit(complete: () => void) {
    log(trial, "animation-start");
    const animation = Animated.timing(opacity, {
      toValue: 0,
      duration: 100,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      log(trial, "animation-complete", { finished });
      if (finished) complete();
    });
    return () => animation.stop();
  }

  const downRef = React.useCallback(
    (node: unknown) => log(trial, "down-host", { mounted: !!node }),
    [trial],
  );
  const select = (
    <Select.Root open modal={false}>
      <Select.Trigger testID="trigger">
        <Select.Value placeholder="Open" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={filter}>
          <Select.Popup style={{ width: 220, backgroundColor: "white" }}>
            {filter && (
              <Select.Input testID="filter-input" aria-label="Filter" style={{ height: 40 }} />
            )}
            <Select.ScrollUpArrow
              testID="up"
              keepMounted={fractional}
              style={({ visible }) => {
                log(trial, "up", { visible });
                return {};
              }}
            />
            <Select.List
              testID="list"
              style={{ maxHeight: viewport }}
              render={<ScrollView ref={list} />}
              onContentSizeChange={(_width, height) => log(trial, "content", { height })}
              onLayout={({ nativeEvent }) =>
                log(trial, "layout", { height: nativeEvent.layout.height })
              }
              onScroll={({ nativeEvent }) =>
                log(trial, "scroll", {
                  y: nativeEvent.contentOffset.y,
                  content: nativeEvent.contentSize.height,
                  viewport: nativeEvent.layoutMeasurement.height,
                })
              }
            >
              {filter
                ? countries.map(({ value, label }) => (
                    <Select.Item key={value} value={value} style={{ height: 30 }}>
                      {label}
                    </Select.Item>
                  ))
                : ["One", "Two", "Three"].map((label, index) => (
                    <Select.Item
                      key={label}
                      value={label}
                      style={{
                        height:
                          index === 2
                            ? fractional
                              ? pixels
                                ? 21
                                : 20.6
                              : 40
                            : fractional
                              ? 20
                              : 30,
                      }}
                    >
                      {label}
                    </Select.Item>
                  ))}
            </Select.List>
            <Select.ScrollDownArrow
              testID="down"
              ref={downRef}
              keepMounted={fractional}
              onExit={trial === "exit" ? exit : undefined}
              style={({ visible, transitionStatus }) => {
                log(trial, "down", { visible, transitionStatus });
                return {};
              }}
              render={
                trial === "exit"
                  ? ({ children, style, ...props }: ViewProps) => (
                      <Animated.View {...props} style={[style, { opacity }]}>
                        <Text>{children}</Text>
                      </Animated.View>
                    )
                  : undefined
              }
            />
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );

  return (
    <View style={{ flex: 1, padding: 18, paddingTop: 28 }}>
      <Text>Select arrow device fixture</Text>
      {filter ? <Select.FilterProvider>{select}</Select.FilterProvider> : select}
      {!filter && (
        <View style={{ marginTop: 130 }}>
          <Button
            id="scroll-first"
            action={() =>
              list.current?.scrollTo({
                y: pixels ? 2 / PixelRatio.get() : fractional ? 0.4 : 40,
                animated: false,
              })
            }
          />
          {fractional && (
            <Button
              id="scroll-second"
              action={() =>
                list.current?.scrollTo({ y: pixels ? 1 / PixelRatio.get() : 0.2, animated: false })
              }
            />
          )}
        </View>
      )}
    </View>
  );
}

export default function App() {
  const [trial, setTrial] = React.useState<Trial | null>(null);
  return (
    <PortalHost>
      <View style={{ flex: 1, paddingTop: 70 }}>
        <View style={{ flexDirection: "row" }}>
          {(["filter", "fractional", "pixels", "exit"] as const).map((candidate) => (
            <Button key={candidate} id={candidate} action={() => setTrial(candidate)} />
          ))}
        </View>
        {trial && <ScrollArrowTrial key={trial} trial={trial} />}
      </View>
    </PortalHost>
  );
}
