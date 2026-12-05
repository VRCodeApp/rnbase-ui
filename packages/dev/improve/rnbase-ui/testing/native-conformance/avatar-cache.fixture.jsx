import * as React from "react";
import {
  Animated,
  Easing,
  Image,
  NativeModules,
  Pressable,
  StyleSheet,
  Text,
  TurboModuleRegistry,
  View,
  useWindowDimensions,
} from "react-native";
import { Avatar } from "@rnbase-ui/react/avatar";

const uri = "http://127.0.0.1:__AVATAR_METRO_PORT__/_rnbase/avatar-cache.png";
const source = { uri };
const cachePolicy = "__AVATAR_CACHE_MODE__";
const avatarSource = cachePolicy === "only-if-cached" ? { uri, cache: cachePolicy } : source;

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 24, paddingTop: 76, gap: 12, backgroundColor: "white" },
  tile: { width: 96, height: 96, backgroundColor: "#f1f5f9" },
  image: { width: 96, height: 96 },
  fallback: { width: 96, height: 96, backgroundColor: "#f43f5e" },
  action: { padding: 10, backgroundColor: "#bfdbfe" },
});

function report(phase, details) {
  console.info("[avatar-cache-device]", JSON.stringify({ phase, ...details }));
}

function Fallback({ elapsed, ...props }) {
  React.useLayoutEffect(() => {
    report("fallback-commit", { ms: elapsed() });
  }, [elapsed]);
  return (
    <View {...props} style={styles.fallback}>
      <Text>Avatar fallback</Text>
    </View>
  );
}

function CacheExitProbe() {
  const [warm, setWarm] = React.useState(null);
  const [mounted, setMounted] = React.useState(false);
  const [removed, setRemoved] = React.useState(false);
  const start = React.useRef(0);
  const opacity = React.useRef(new Animated.Value(1)).current;
  const elapsed = React.useCallback(() => Math.round(performance.now() - start.current), []);

  async function warmLoaded() {
    try {
      const prefetched = await Image.prefetch(uri);
      const cache = await Image.queryCache([uri]);
      const status = cache[uri] ?? "miss";
      report("raw-image-loaded", { cache: status, prefetched, uri });
      setWarm(status);
    } catch (error) {
      report("query-error", { error: String(error) });
    }
  }

  function startExit(complete) {
    report("exit-start", { ms: elapsed() });
    const animation = Animated.timing(opacity, {
      toValue: 0,
      duration: 600,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      report("exit-finish", { finished, ms: elapsed() });
      if (finished) complete();
    });
    return () => animation.stop();
  }

  return (
    <View style={styles.screen}>
      <Text>Avatar cache probe</Text>
      <Image
        testID="cache-warmup-image"
        source={source}
        style={styles.image}
        onLoad={warmLoaded}
        onError={(event) => report("raw-image-error", { error: event.nativeEvent.error })}
      />
      <Text testID="cache-state">Cache {warm ?? "warming"}</Text>
      <Pressable
        style={styles.action}
        testID="mount-warm-avatar"
        disabled={!warm || mounted}
        onPress={() => {
          start.current = performance.now();
          report("probe-start", { cache: warm, cachePolicy });
          setMounted(true);
        }}
      >
        <Text>Mount warm avatar</Text>
      </Pressable>
      <Pressable
        style={styles.action}
        testID="remove-avatar-source"
        disabled={!mounted || removed}
        onPress={() => setRemoved(true)}
      >
        <Text>Remove avatar source</Text>
      </Pressable>
      <View style={styles.tile} testID="avatar-tile">
        {mounted && (
          <Avatar.Root>
            <Avatar.Image
              testID="avatar-image"
              alt="Warm avatar"
              source={removed ? undefined : avatarSource}
              onExit={startExit}
              onLoadingStatusChange={(status) => report("avatar-status", { status, ms: elapsed() })}
              render={({ children: _children, ...props }) => (
                <Animated.Image {...props} style={[styles.image, { opacity }, props.style]} />
              )}
            />
            <Avatar.Fallback
              testID="avatar-fallback"
              render={(props) => <Fallback {...props} elapsed={elapsed} />}
            >
              JD
            </Avatar.Fallback>
          </Avatar.Root>
        )}
      </View>
    </View>
  );
}

const presentationMode = "__AVATAR_PRESENTATION_MODE__";
const controls = "__AVATAR_LAYER_CONTROLS__";
const androidControls = controls === "android";
const layerControls = ["enabled", "android"].includes(controls);
const presentationOrigin = "http://127.0.0.1:__AVATAR_PRESENTATION_PORT__";
const sampleId = Date.now();

const frameStyles = StyleSheet.create({
  controls: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  clock: { width: 264, height: 24, backgroundColor: "#000000", overflow: "hidden" },
  tick: { width: 8, height: 24, backgroundColor: "#ffffff" },
  commit: { width: 32, height: 32 },
  loadedDash: { position: "absolute", bottom: 0, width: 32, height: 8, backgroundColor: "#ea580c" },
  fallbackDot: { width: 22, height: 22, alignSelf: "flex-end", backgroundColor: "#facc15" },
  controlTile: { width: 96, height: 96 },
  imageLayer: { position: "absolute", top: 0, left: 0, zIndex: 1 },
});

const colors = {
  waiting: "#f1f5f9",
  live: "#16a34a",
  pulsePink: "#f43f5e",
  pulseBlue: "#2563eb",
  pulseMarker: "#a21caf",
};

function DisplayClock({ hostRef }) {
  const progress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1000,
        easing: (value) => Easing.linear(value),
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    animation.start();
    return () => animation.stop();
  }, [progress]);
  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 256] });
  return (
    <View ref={hostRef} collapsable={false} style={frameStyles.clock}>
      <Animated.View style={[frameStyles.tick, { transform: [{ translateX }] }]} />
    </View>
  );
}

function FallbackChildren({ onCommit }) {
  React.useLayoutEffect(onCommit, [onCommit]);
  return (
    <>
      <View style={frameStyles.fallbackDot} />
      <Text>JD</Text>
    </>
  );
}

function PresentationProbe() {
  const [mode, setMode] = React.useState("pulse");
  const [cache, setCache] = React.useState(null);
  const [prepared, setPrepared] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const [replaced, setReplaced] = React.useState(false);
  const [status, setStatus] = React.useState("idle");
  const [pulse, setPulse] = React.useState("waiting");
  const [geometry, setGeometry] = React.useState(null);
  const start = React.useRef(0);
  const lifecycle = React.useRef([]);
  const tileRef = React.useRef(null);
  const commitRef = React.useRef(null);
  const clockRef = React.useRef(null);
  const dimensions = useWindowDimensions();
  const elapsed = React.useCallback(() => Math.round(performance.now() - start.current), []);
  const mark = React.useCallback(
    (phase, details = {}) => {
      const entry = { ...details, ms: elapsed() };
      lifecycle.current.push({ phase, ...entry });
      report(phase, entry);
    },
    [elapsed],
  );
  const fallbackCommit = React.useCallback(() => mark("presentation-fallback-commit"), [mark]);
  const requestUri = `${presentationOrigin}/${mode}.png?run=${sampleId}`;
  const activeUri = replaced
    ? `${presentationOrigin}/cold.png?replacement=${sampleId}`
    : requestUri;
  const source = React.useMemo(
    () =>
      mode.endsWith("cached") ? { uri: activeUri, cache: "only-if-cached" } : { uri: activeUri },
    [mode, activeUri],
  );

  function measure() {
    const coordinates = {};
    for (const [name, ref] of [
      ["tile", tileRef],
      ["commit", commitRef],
      ["clock", clockRef],
    ]) {
      ref.current?.measureInWindow((x, y, width, height) => {
        coordinates[name] = { x, y, width, height };
        if (Object.keys(coordinates).length === 3) setGeometry(coordinates);
      });
    }
  }

  React.useEffect(() => {
    if (mode !== "cold" && mode !== "error") return undefined;
    let active = true;
    void Image.queryCache([requestUri]).then(
      (hits) => {
        if (active) setCache(hits[requestUri] ?? "miss");
      },
      (error) => report("presentation-query-error", { error: String(error) }),
    );
    return () => {
      active = false;
    };
  }, [mode, requestUri]);

  async function warm() {
    const prefetched = androidControls ? null : await Image.prefetch(requestUri);
    const hits = await Image.queryCache([requestUri]);
    const result = hits[requestUri] ?? "miss";
    report("presentation-warm", { mode, prefetched, result, uri: requestUri });
    setCache(result);
  }

  React.useLayoutEffect(() => {
    if (pulse !== "pulsePink") return undefined;
    mark("control-pink-commit");
    const frame = requestAnimationFrame(() => {
      setPulse("pulseBlue");
      mark("control-next-animation-frame");
    });
    return () => cancelAnimationFrame(frame);
  }, [mark, pulse]);

  function begin() {
    start.current = performance.now();
    mark("presentation-start", { mode, cache });
    if (mode === "pulse") {
      setPulse("pulsePink");
    } else {
      setMounted(true);
    }
  }

  function choose(next) {
    lifecycle.current = [];
    setMode(next);
    setCache(null);
    setPrepared(false);
    setMounted(false);
    setReplaced(false);
    setStatus("idle");
    setPulse("waiting");
  }

  const control = mode === "pulse";
  const raw = mode.startsWith("raw-");
  const layered = mode.startsWith("raw-layer-");
  const reuse = mode.startsWith("reuse-");
  const shouldWarm = mode !== "pulse" && mode !== "cold" && mode !== "error";
  const marker = control
    ? colors[pulse === "pulsePink" ? "pulseMarker" : pulse]
    : colors[mounted ? "live" : "waiting"];
  return (
    <View style={styles.screen} onLayout={measure}>
      <Text>Avatar presentation probe</Text>
      <View style={frameStyles.controls}>
        {(androidControls
          ? [
              ["pulse", "Single frame"],
              ["cold", "Cold"],
              ["error", "Error"],
              ["default", "Default"],
              ["cached", "Cache only"],
              ["raw-default", "Image default"],
              ["alpha", "Avatar alpha"],
              ["raw-layer-alpha", "Layered alpha"],
            ]
          : [
              ["pulse", "Single frame"],
              ["cold", "Cold"],
              ["default", "Default"],
              ["cached", "Cache only"],
              ["raw-default", "Image default"],
              ["raw-cached", "Image cache only"],
              ["reuse-default", "Remount default"],
              ["reuse-cached", "Remount cache only"],
              ...(layerControls
                ? [
                    ["alpha", "Avatar alpha"],
                    ["raw-layer-default", "Layered Image"],
                    ["raw-layer-alpha", "Layered alpha"],
                  ]
                : []),
            ]
        ).map(([id, text]) => (
          <Pressable
            testID={`case-${id}`}
            key={id}
            style={styles.action}
            onPress={() => choose(id)}
          >
            <Text>{text}</Text>
          </Pressable>
        ))}
      </View>
      <DisplayClock hostRef={clockRef} />
      <View style={frameStyles.row}>
        <View style={styles.tile} ref={tileRef} collapsable={false} testID="presentation-tile">
          {control ? (
            <View style={[frameStyles.controlTile, { backgroundColor: colors[pulse] }]} />
          ) : mounted && raw ? (
            <>
              {layered && status !== "loaded" && (
                <View style={styles.fallback}>
                  <FallbackChildren onCommit={fallbackCommit} />
                </View>
              )}
              <Image
                source={source}
                testID="presentation-native-image"
                style={[styles.image, layered && frameStyles.imageLayer]}
                onLoad={() => {
                  mark("presentation-native-image-load");
                  setStatus("loaded");
                }}
              />
            </>
          ) : mounted ? (
            <Avatar.Root>
              <Avatar.Image
                source={source}
                testID="presentation-image"
                alt="Jane Doe"
                style={styles.image}
                onLoad={
                  layerControls
                    ? ({ nativeEvent }) => mark("presentation-avatar-load", nativeEvent.source)
                    : undefined
                }
                onError={
                  layerControls
                    ? ({ nativeEvent }) =>
                        mark("presentation-avatar-error", { error: nativeEvent.error })
                    : undefined
                }
                onLoadingStatusChange={(next) => {
                  mark("presentation-status", { status: next });
                  setStatus(next);
                }}
              />
              <Avatar.Fallback testID="presentation-fallback" style={styles.fallback}>
                <FallbackChildren onCommit={fallbackCommit} />
              </Avatar.Fallback>
            </Avatar.Root>
          ) : null}
        </View>
        <View
          ref={commitRef}
          collapsable={false}
          style={[frameStyles.commit, { backgroundColor: marker }]}
        >
          {layerControls && status === "loaded" && <View style={frameStyles.loadedDash} />}
        </View>
      </View>
      <Pressable
        testID="start-presentation"
        style={styles.action}
        disabled={control ? pulse !== "waiting" : !cache || mounted || (reuse && !prepared)}
        onPress={begin}
      >
        <Text>Start presentation</Text>
      </Pressable>
      {androidControls && (
        <Pressable
          testID="replace-presentation-source"
          style={styles.action}
          disabled={mode !== "default" || status !== "loaded" || replaced}
          onPress={() => {
            mark("presentation-replacement");
            setReplaced(true);
          }}
        >
          <Text>Replace source</Text>
        </Pressable>
      )}
      <View style={styles.tile}>
        {reuse && cache ? (
          <Avatar.Root key={mode}>
            <Avatar.Image
              source={source}
              testID="presentation-seed"
              style={styles.image}
              onLoadingStatusChange={(next) => {
                if (next === "loaded") {
                  void Image.queryCache([requestUri]).then((hits) => {
                    setPrepared(Boolean(hits[requestUri]));
                  });
                }
              }}
            />
          </Avatar.Root>
        ) : (
          shouldWarm && (
            <Image
              key={mode}
              testID="presentation-warmup"
              source={{ uri: requestUri }}
              style={styles.image}
              onLoad={warm}
              onError={(event) =>
                report("presentation-warm-error", { error: event.nativeEvent.error })
              }
            />
          )
        )}
      </View>
      <Text
        testID="presentation-trace"
        accessibilityLabel={JSON.stringify({
          renderer: global.nativeFabricUIManager ? "Fabric" : "other",
          bundle: NativeModules.SourceCode?.getConstants?.().scriptURL,
          decodedCache: TurboModuleRegistry.get("RnbaseAvatarDecodedCache") !== null,
          mode,
          cache,
          decodedLookup:
            typeof NativeModules.RnbaseAvatarImageCache?.hasDecodedNetworkImage === "function",
          prepared,
          mounted,
          status,
          pulse,
          lifecycle: lifecycle.current,
          geometry,
          window: { width: dimensions.width, height: dimensions.height },
          uri: requestUri,
          activeUri,
        })}
      >
        {mode} {cache ?? "unqueried"} {status} {pulse}
      </Text>
    </View>
  );
}

const transitions = ["stock", "exit", "replace", "fail", "overlap-control", "blank-control"];
const positionedTile = { ...styles.image, position: "absolute", top: 0, left: 0 };
const transitionFallback = { ...positionedTile, backgroundColor: colors.pulsePink };

function TransitionFallback({ ending, mark, ...props }) {
  const opacity = React.useRef(new Animated.Value(1)).current;
  React.useLayoutEffect(() => {
    if (!ending) return undefined;
    mark("exit-start");
    const animation = Animated.timing(opacity, {
      toValue: 0,
      duration: 2000,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => mark("exit-finish", { finished }));
    return () => animation.stop();
  }, [ending, mark, opacity]);
  return <Animated.View {...props} style={[props.style, { opacity }]} />;
}

function TransitionTrial({ mode, trial }) {
  const [changed, setChanged] = React.useState(false);
  const [status, setStatus] = React.useState("idle");
  const [blank, setBlank] = React.useState(false);
  const [geometry, setGeometry] = React.useState(null);
  const lifecycle = React.useRef([]);
  const start = React.useRef(performance.now());
  const tileRef = React.useRef(null);
  const commitRef = React.useRef(null);
  const clockRef = React.useRef(null);
  const window = useWindowDimensions();
  const replace = mode === "replace" || mode === "fail";
  const mark = React.useCallback((phase, details) => {
    const entry = { phase, ...details, ms: Math.round(performance.now() - start.current) };
    lifecycle.current.push(entry);
    report("avatar-transition", entry);
  }, []);
  const trackFallback = React.useCallback(
    (view) => {
      mark(view ? "fallback-mounted" : "fallback-removed");
    },
    [mark],
  );
  function measure() {
    const coordinates = {};
    for (const [name, ref] of [
      ["tile", tileRef],
      ["commit", commitRef],
      ["clock", clockRef],
    ]) {
      ref.current?.measureInWindow((x, y, width, height) => {
        coordinates[name] = { x, y, width, height };
        if (Object.keys(coordinates).length === 3) setGeometry(coordinates);
      });
    }
  }

  React.useEffect(() => {
    if (mode !== "blank-control" || status !== "loaded") return undefined;
    const timer = setTimeout(() => setBlank(false), 240);
    return () => clearTimeout(timer);
  }, [mode, status]);

  const initialUri = `${presentationOrigin}/initial.png?run=${sampleId}-${trial}-${mode}`;
  const nextUri = `${presentationOrigin}/${replace ? mode : "reveal"}.png?run=${sampleId}-${trial}-${mode}`;
  const src = changed ? nextUri : replace ? initialUri : undefined;
  const marker = changed ? colors.live : colors.waiting;
  const fallbackChildren = (
    <>
      <View style={[frameStyles.fallbackDot, { position: "absolute", top: 0, left: 0 }]} />
      <Text style={{ position: "absolute", bottom: 2, left: 2 }}>JD</Text>
    </>
  );
  return (
    <View style={{ gap: 12 }} onLayout={measure}>
      <DisplayClock hostRef={clockRef} />
      <View style={frameStyles.row}>
        <View style={styles.tile} ref={tileRef} collapsable={false}>
          {mode === "overlap-control" && (
            <TransitionFallback ending={status === "loaded"} mark={mark} style={transitionFallback}>
              {fallbackChildren}
            </TransitionFallback>
          )}
          <Avatar.Root style={positionedTile}>
            <Avatar.Fallback
              ref={trackFallback}
              testID="transition-fallback"
              accessible
              accessibilityLabel="Avatar fallback"
              style={transitionFallback}
              render={
                mode === "exit"
                  ? (props, state) => (
                      <TransitionFallback
                        {...props}
                        ending={
                          state.imageLoadingStatus === "loaded" || "data-ending-style" in props
                        }
                        mark={mark}
                      />
                    )
                  : undefined
              }
            >
              {fallbackChildren}
            </Avatar.Fallback>
            <Avatar.Image
              testID="transition-image"
              alt="Avatar image"
              src={src}
              keepMounted={replace}
              style={[positionedTile, blank && { opacity: 0 }]}
              onLayout={({ nativeEvent }) => mark("image-layout", nativeEvent.layout)}
              onLoad={({ nativeEvent }) => mark("image-load", nativeEvent.source)}
              onError={() => mark("image-error")}
              onLoadingStatusChange={(next) => {
                mark("status", { status: next });
                setStatus(next);
              }}
            />
          </Avatar.Root>
        </View>
        <View
          ref={commitRef}
          collapsable={false}
          style={[frameStyles.commit, { backgroundColor: marker }]}
        />
      </View>
      <Pressable
        testID="change-transition-source"
        style={styles.action}
        disabled={changed || (replace && status !== "loaded")}
        onPress={() => {
          mark("change");
          if (mode === "blank-control") setBlank(true);
          setChanged(true);
        }}
      >
        <Text>Change source</Text>
      </Pressable>
      <Text
        testID="presentation-trace"
        accessibilityLabel={JSON.stringify({
          renderer: global.nativeFabricUIManager ? "Fabric" : "other",
          bundle: NativeModules.SourceCode?.getConstants?.().scriptURL,
          mode,
          trial,
          changed,
          status,
          blank,
          geometry,
          initialUri,
          nextUri,
          lifecycle: lifecycle.current,
          window: { width: window.width, height: window.height },
        })}
      >
        {mode} {status}
      </Text>
    </View>
  );
}

function TransitionsProbe() {
  const [trial, setTrial] = React.useState({ mode: "stock", index: 0 });
  return (
    <View style={styles.screen}>
      <Text>Avatar source transitions</Text>
      <View style={frameStyles.controls}>
        {transitions.map((mode) => (
          <Pressable
            key={mode}
            testID={`case-${mode}`}
            style={styles.action}
            onPress={() => setTrial((previous) => ({ mode, index: previous.index + 1 }))}
          >
            <Text>{mode}</Text>
          </Pressable>
        ))}
      </View>
      <TransitionTrial key={trial.index} mode={trial.mode} trial={trial.index} />
    </View>
  );
}

export default function App() {
  if (presentationMode === "transitions") return <TransitionsProbe />;
  return presentationMode === "frames" ? <PresentationProbe /> : <CacheExitProbe />;
}
