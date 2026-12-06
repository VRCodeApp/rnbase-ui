# Android NavigationMenu hover handoff

On a Pixel 6 API 36 emulator with React Native 0.88.1 pointer dispatch enabled, the installed Fabric app passed the original hover sequence at line 311. Hovering Product revealed its Developers panel. Hovering Composition opened the submenu. The button-free mouse then crossed the 9.90 dp gap in 24 moves, and Product, Developers and Composition were all visible after the final move. Each opening emitted one `trigger-hover` change. Fabric reported the starting point and every subsequent position across the gap. [Pointer-enabled observations](navigation-hover-android-pointer-observations.json)

Disabling the hover path on trigger leave in one packed React module let the same mouse open both menus, then closed Composition during the crossing. Restoring that module restored the pass on the same installed app. A separate slow run on the matched archive spent 1.1 seconds in the gap while the driver queried Android between moves. It exceeded the menu’s idle delay and closed. The frame-paced replay checks Android’s final cursor position, Fabric’s pointer coordinates, and the visible panels independently.

## Retained app with pointer dispatch disabled

The retained Pixel 6 Android 16 emulator delivered button-free mouse motion to the app window at the Product trigger, the Composition gap and popup, and the sibling Design systems trigger. The stock React Native 0.88.1 Fabric app emitted no JavaScript pointer, hover, or menu value callbacks during those moves. The independent React Native Pressable also emitted no hover callback at its measured center. This is one partial device replay of `test/e2e/index.test.ts:311`. [Observations](navigation-hover-android-observations.json)

On a fresh launch, the mouse button activated the Pressable and opened Product with reason `trigger-press`. On another fresh launch, agent-device touches activated the Pressable, opened Product and Composition, and exposed the Composition popup and its two links in Android's accessibility tree. From that open state, the mouse moved from 2 dp inside the Composition trigger to 8 dp inside the right-side popup at its vertical midpoint. All 24 moves progressed across the measured 9.90 dp gap with the buttons released. Product, Developers, and Composition stayed visible after arrival. Motion onto Design systems produced no branch change. A subsequent touch opened its Sibling panel with reason `trigger-press`. [Screenshot after crossing](navigation-hover-android-gap.png)

The pinned fixture uses the same public NavigationMenu parts, branch hierarchy, default Developers value, 10 dp side offsets, collision padding, and path formulas. The panel and column widths fit the emulator's 411 dp portrait viewport and leave space for the right-side popup. The driver uses the fully visible input control to convert Fabric measurements to screen pixels and checks the visible portion of the trigger. In the retained run it read Android’s cursor after every move. The kernel trace records relative motion and records primary button events during the separate press control. Android InputDispatcher reports `MOUSE` hovering in the app's focused window. The APK's DEX shows that `ReactSurfaceView` creates its pointer dispatcher only when `ReactFeatureFlags.dispatchPointerEvents` is enabled. No DEX instruction writes that field in the retained APK. The runtime observations bound the failure before the JavaScript handlers shared by the raw host and the public menu.

The default emulator boot exposed touchscreen devices and the mouse RPC produced no hover. Forcing both `VirtioMouse` and `VirtioDualModeMouse` produced absolute kernel events without an app-window hover state in Android InputDispatcher. The successful OS route forced only `VirtioMouse` at boot. Its gRPC method produces relative mouse counts on this SDK emulator. The driver calibrates the count-to-pixel gain from InputDispatcher and verifies the actual position with 1.1 px tolerance. The installed APK matched its original digest after the replay. The launcher, app preferences, IME, accessibility settings, and reverse mappings were restored. The emulator returned to its original powered-off state, the device claim cleared, and Metro port 8084 and emulator gRPC port 8556 were released.

## Replay

Use the reserved emulator with the compatible APK already installed. Record the installed APK digest, the two app debug preference XML files, reverse mappings, the IME and accessibility settings, and the device's initial power and foreground state. Boot the retained AVD with the temporary process-scoped `ANDROID_EMULATOR_FEATURES=VirtioMouse` setting and an isolated agent-device daemon. The SDK emulator writes a PID-named gRPC discovery file with the serial port and token. Pass the live record matching the assigned serial directly to the driver so the token stays out of shell history and replay logs.

```sh
fixture="$PWD/packages/dev/improve/rnbase-ui/testing/device/upstream-e2e"
bash "$fixture/stage.sh" "$RUN/app" "$SEED" "$PACKS" "$COMMIT"
cp "$fixture/NavigationHoverAndroidApp.jsx.template" "$RUN/app/App.jsx"
(cd "$RUN/app" && stim start --json > "$RUN/metro.json")

uv venv "$RUN/mouse-env"
uv pip install --python "$RUN/mouse-env/bin/python" grpcio grpcio-tools
mkdir "$RUN/grpc"
proto="$ANDROID_HOME/emulator/lib"
"$RUN/mouse-env/bin/python" -m grpc_tools.protoc -I "$proto" \
  --python_out="$RUN/grpc" --grpc_python_out="$RUN/grpc" "$proto/emulator_controller.proto"

AGENT_DEVICE_STATE_DIR="$RUN/agent-device" ANDROID_EMULATOR_FEATURES=VirtioMouse \
  agent-device boot --platform android --device stim-app --headless --json
PYTHONPATH="$RUN/grpc" "$RUN/mouse-env/bin/python" "$fixture/navigation-hover-android.py" \
  --app "$RUN/app" --metro "$RUN/metro.json" --agent-state "$RUN/agent-device" \
  --serial "$SERIAL" --discovery "$LIVE_DISCOVERY_FILE" --evidence "$RUN/evidence"
```

For kernel evidence, identify the QEMU Virtio Mouse event node with `adb shell getevent -p` on the assigned serial and record `getevent -lt` from that node during the replay. The driver writes the complete agent-device snapshots, dispatch dumps, screenshots, callback histories, mouse samples, and the comparisons between Metro's Android source map, resolution trace, and archive sources. Close the replay's agent-device session, restore the app's debug preferences and Android settings, verify the retained APK and reverse mappings, and stop the isolated agent-device daemon and Stim Metro. Return the retained emulator to its prior power state so the temporary emulator feature setting is gone.

For the pointer-enabled replay, the debug host sets `com.facebook.react.config.ReactFeatureFlags.dispatchPointerEvents = true` before `loadReactNative()` in `MainApplication.onCreate`. Use that host’s application ID with `--bundle-id` and add `--require-hover` to the driver command. This mode uses measured trigger and popup rectangles, calibrates the relative mouse on the trigger, and sends the 24 moves at frame cadence. It checks arrival in the portaled viewport, the menu callbacks and the Android accessibility tree after crossing.
