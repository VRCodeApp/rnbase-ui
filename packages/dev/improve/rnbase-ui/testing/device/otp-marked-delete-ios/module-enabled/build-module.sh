#!/bin/sh
# Compile a packed iOS OTP module for a retained arm64 iOS Simulator debug app.
set -eu
if [ "$#" -lt 4 ] || [ "$#" -gt 5 ]; then
  echo "Usage: $0 EXTRACTED_REACT_PACKAGE MATCHING_PODS_DIR APP_FRAMEWORKS_DIR OUTPUT_DYLIB [MODULE_FILENAME]" >&2
  exit 2
fi
compiler="$2/React-Core-prebuilt/React.xcframework/ios-arm64_x86_64-simulator"
xcrun --sdk iphonesimulator clang++ -arch arm64 -mios-simulator-version-min=17.0 \
  -std=c++20 -fobjc-arc -fmodules -Wno-nullability-completeness -dynamiclib \
  -framework UIKit -framework React -framework ReactNativeDependencies -framework hermesvm \
  -F "$compiler" -F "$3" -I "$2/React-Core-prebuilt/Headers" -I "$2/ReactNativeDependencies/Headers" \
  -rpath @executable_path/Frameworks "$1/ios/${5:-RnbaseOtpMarkedText.mm}" -o "$4"
codesign --force --sign - "$4"
