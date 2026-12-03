# iOS Avatar decoded-cache framework replay

The replay compiles the package's iOS native component into a simulator XCTest logic bundle. It runs against the real React Native 0.88.1 and UIKit frameworks on a booted arm64 simulator. It seeds React Native's decoded cache through a mounted stock `RCTImageComponentView`, `RCTImageManager`, and a real HTTP PNG. The test never inserts an image into the cache directly.

A second mounted image view paints the same cached `UIImage` while its observer response is held pending. The test samples both the transparent and opaque regions and checks the view's native image trait and label. A separate cache-only mount uses a live stock request. The controls verify a decoded miss before warming, size and scale mismatches, one-use claims, a changed URI, a real 404, and eviction of both stock entries and unmounted claims on memory warning. The local server expects one warm-up GET and one failure GET.

```sh
python3 packages/dev/improve/rnbase-ui/testing/native-conformance/ios-avatar-cache/run.py \
  --udid "$BOOTED_SIMULATOR_UDID" --build-dir "$TEST_BUILD_DIR" \
  --react-headers "$REACT_CORE_PREBUILT_HEADERS" \
  --dependencies-headers "$REACT_NATIVE_DEPENDENCIES_HEADERS" \
  --compiler-frameworks "$REACT_FRAMEWORK_PARENT_WITH_HEADERS" \
  --runtime-frameworks "$APP_FRAMEWORKS_DIR"
```

Use the arm64 simulator headers from `React-Core-prebuilt` and `ReactNativeDependenciesHeaders.xcframework`. The compiler framework directory supplies the matching `React.framework` headers. The runtime framework directory supplies `React.framework`, `ReactNativeDependencies.framework` and `hermesvm.framework`. Xcode's simulator XCTest agent loads the standalone test bundle.

The framework replay applies Fabric's mount operations directly. The [renderer counterpart](../avatar-ios-decoded-cache.native.test.tsx) exercises the public Avatar tree, the real RN view config, the absence of a fallback mount, stock event forwarding and fallback recovery. It supplies the optional synchronous capability at its module boundary.

Run that counterpart against the same disposable consumer and archives from the repository root.

```sh
test_root=packages/dev/improve/rnbase-ui/testing/native-conformance
SELECT_PACKAGE_STAGE="$DISPOSABLE_CONSUMER" SELECT_PEER_ROOT="$PWD/npm/@rnbase-ui" \
  SELECT_PACKAGE_RESOLUTION="$TEST_BUILD_DIR/renderer-resolutions.ndjson" \
  node "$test_root/__run.cjs" \
  --testPathPattern='/avatar-ios-decoded-cache\.native\.test\.tsx$' \
  --resolver "$test_root/select-aligned-packed-resolver.cjs"
```

## Packed Fabric surface and display

`run_fabric.py` builds a standalone XCTest from the packed native exports and the Objective-C++ source in the React archive. Prepare a disposable RN 0.88.1 consumer with the React and utils tarballs installed, the standard RN Babel and Metro configuration, and the RN-matched Hermes compiler. The runner compares installed files with both tarballs, then checks the resolved Avatar source-map entries byte-for-byte and records their hashes alongside the native source and podspec hashes.

```sh
test_dir=packages/dev/improve/rnbase-ui/testing/native-conformance/ios-avatar-cache
python3 "$test_dir/run_fabric.py" --hosted \
  --build-dir "$TEST_BUILD_DIR" --consumer "$DISPOSABLE_CONSUMER" \
  --react-archive "$REACT_ARCHIVE" --utils-archive "$UTILS_ARCHIVE" \
  --react-headers "$REACT_CORE_PREBUILT_HEADERS" \
  --dependencies-headers "$REACT_NATIVE_DEPENDENCIES_HEADERS" \
  --compiler-frameworks "$REACT_FRAMEWORK_PARENT_WITH_HEADERS" \
  --runtime-frameworks "$APP_FRAMEWORKS_DIR"

python3 "$test_dir/run_fabric.py" --run-only \
  --build-dir "$TEST_BUILD_DIR" --udid "$BOOTED_SIMULATOR_UDID"

python3 "$test_dir/run_fabric.py" --run-only --hosted \
  --build-dir "$TEST_BUILD_DIR" --udid "$BOOTED_SIMULATOR_UDID" \
  --video "$TEST_BUILD_DIR/display.mp4" > "$TEST_BUILD_DIR/hosted.log" 2>&1

python3 "$test_dir/read_display.py" "$TEST_BUILD_DIR/display.mp4" "$TEST_BUILD_DIR/hosted.log"
```

Build while the simulator is unavailable, then run against an exclusively assigned booted simulator. The logic run uses Xcode's XCTest agent and reads the UIKit layer tree at each real Fabric mounting transaction. The hosted run installs and removes the disposable `com.rnbaseui.avatar-fabric-test-host` XCTest host in the named agent-device session. It opens a scene and mounts the same Fabric surface in its window. The HTTP fixture uses an ephemeral loopback port, and Metro bundles to disk.

Hermes executes the public packed `Avatar.Root`, `Avatar.Image`, and `Avatar.Fallback`. RN's `RCTReactNativeFactory` creates the real `RCTHost` and `RCTSurfacePresenter`. A separate, mounted stock RN `Image` seeds the exact 96-point decoded entry with an HTTP alpha PNG. The test verifies that the stock loader holds the same image object. It then changes the surface props to mount a new Avatar. The native observer records layer pixels, mount and fallback markers, the image view class, and UIKit accessibility state in the same mounting callback.

On the iPhone 17e simulator with iOS 27.2, both the logic and hosted tests passed. The first warm default and cache-only transactions contained the registered candidate view, a white alpha region and blue opaque region, and the 96-point image's label and native image trait. Both were accessible in the view tree and had no mounted fallback. The public load callback arrived in a later transaction. The five HTTP requests comprised the two stock seed requests, the delayed cold and changed-image requests, and a 404. Neither warm Avatar mount added a GET.

The integrated display recording captured the calibration pulse as two pink frames before blue. Both warm cases first appeared with the green mount marker and white/blue pixels. There were zero pink frames in 60 default and 109 cache-only samples. The adjacent recording gaps were 18.33 ms before and 16.67 ms after the first default sample, and 18.33 ms before and 15.00 ms after the first cache-only sample. The 404 fallback reached the display in 13 sampled frames and remained mounted after the error removed the image. [Integrated samples](../../device/avatar-presentation/ios-fabric-display.json)

The cold and source-change controls showed pink and an inaccessible one-point probe in the first Fabric transaction, then the stock image with its label. After a memory warning, the decoded cache lookup missed and the cache-only request used the stock view to load from the retained HTTP cache. The raw-only eviction case also committed pink before stock load. Cold reached the display in one pink sample. The changed-source and raw-only eviction controls first sampled blue after their pink Fabric transactions. The clock and mount markers bound the sampled display observations. UIKit accessibility was observed inside the same windowed Fabric transactions. External accessibility-service delivery and intervening system frames remain outside the measurement.
