import * as React from "react";
import { AppRegistry, Image, StyleSheet, View } from "react-native";
import { Avatar } from "@rnbase-ui/react/avatar";

// The display recording can distinguish stages by the upper right marker
// even when the decoded pixels are identical between cases.
const phaseColors = {
  pulse: "#c000ff",
  "pulse-end": "#ff8000",
  "warm-default": "#ff0000",
  "warm-cache-only": "#00ffff",
  changed: "#ffff00",
  cold: "#0000ff",
  404: "#00aa00",
  evicted: "#808080",
  "evicted-raw": "#804000",
};

function Marker({ id, color }) {
  return <View testID={id} style={[styles.marker, { backgroundColor: color }]} />;
}

function WarmImage({ source }) {
  const [ready, setReady] = React.useState(false);
  return (
    <>
      <Image
        testID="stock-image"
        source={source}
        style={styles.tile}
        onLoad={() => setReady(true)}
      />
      {ready && <Marker id="stock-loaded" color="#00ff00" />}
    </>
  );
}

function AvatarTile({ phase, source }) {
  const [event, setEvent] = React.useState();
  return (
    <>
      <Avatar.Root style={styles.tile}>
        <Avatar.Image
          testID="avatar-image"
          source={phase === "warm-default" ? undefined : source}
          src={phase === "warm-default" ? source.uri : undefined}
          alt={phase}
          style={styles.tile}
          onLoad={() => setEvent({ phase, type: "load" })}
          onError={() => setEvent({ phase, type: "error" })}
        />
        <Avatar.Fallback testID="avatar-fallback" style={styles.fallback} />
      </Avatar.Root>
      {event?.phase === phase && <Marker id={event.type} color="#000000" />}
    </>
  );
}

function Fixture({ phase, uri, cache }) {
  if (!global.HermesInternal || !global.nativeFabricUIManager || !global.RN$Bridgeless) {
    throw new Error("Expected Hermes and bridgeless Fabric");
  }
  const source = { uri, cache };
  const avatar = phase && !["idle", "ready", "warm", "pulse", "pulse-end"].includes(phase);
  return (
    <View testID={phase} style={styles.surface}>
      {phase === "pulse" && <View style={styles.fallback} />}
      {phase === "pulse-end" && <View style={[styles.tile, styles.blue]} />}
      {phase === "warm" && <WarmImage source={source} />}
      {avatar && <AvatarTile source={source} phase={phase} />}
      {avatar && <Marker id="avatar-mounted" color="#00ff00" />}
      {phaseColors[phase] && (
        <View style={[styles.phaseMarker, { backgroundColor: phaseColors[phase] }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: { width: 112, height: 96, backgroundColor: "#ffffff" },
  tile: { width: 96, height: 96 },
  fallback: { width: 96, height: 96, backgroundColor: "#ff0099" },
  blue: { backgroundColor: "#0044ff" },
  marker: { position: "absolute", left: 96, top: 0, width: 16, height: 96 },
  phaseMarker: { position: "absolute", left: 96, top: 0, width: 16, height: 16 },
});

AppRegistry.registerComponent("AvatarFabricCache", () => Fixture);
