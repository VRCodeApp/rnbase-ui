#!/bin/sh
# Link the packaged responder for the retained arm64 Fabric simulator app.
set -eu
if [ "$#" -ne 5 ]; then
  echo "Usage: $0 REACT_PACKAGE REACT_CORE_PREBUILT REACT_NATIVE_DEPENDENCIES APP_FRAMEWORKS OUTPUT_DYLIB" >&2
  exit 2
fi
compiler="$2/React.xcframework/ios-arm64_x86_64-simulator"
xcrun --sdk iphonesimulator clang++ -arch arm64 -mios-simulator-version-min=17.0 \
  -std=c++20 -fobjc-arc -fmodules -Wno-nullability-completeness -dynamiclib \
  -framework UIKit -framework CoreGraphics -framework React -framework ReactNativeDependencies -framework hermesvm \
  -F "$compiler" -F "$4" -I "$2/Headers" -I "$3/Headers" \
  -rpath @executable_path/Frameworks "$1/ios/RnbasePopupEditorEscape.mm" -o "$5"
codesign --force --sign - "$5"
