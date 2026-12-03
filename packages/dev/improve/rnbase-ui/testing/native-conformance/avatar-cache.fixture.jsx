import * as React from "react";
import { Animated, Image, Pressable, StyleSheet, Text, View } from "react-native";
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

export default function App() {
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
