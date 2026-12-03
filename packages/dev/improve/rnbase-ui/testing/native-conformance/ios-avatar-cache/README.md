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

Use the arm64 simulator headers from `React-Core-prebuilt` and `ReactNativeDependenciesHeaders.xcframework`. The compiler framework directory supplies the matching `React.framework` headers. The runtime framework directory supplies `React.framework`, `ReactNativeDependencies.framework` and `hermesvm.framework`. The replay loads the test bundle through Xcode's simulator XCTest agent. It does not install or launch a product app.

The framework replay applies Fabric's mount operations directly. The packed renderer replay in `testing/native/avatar-ios-decoded-cache.native.test.tsx` instead exercises the public Avatar tree, the real RN view config, the absence of a fallback mount, stock event forwarding and fallback recovery. It supplies the optional synchronous capability at its module boundary. The two results leave the combined, module-enabled app presentation to be observed separately.
