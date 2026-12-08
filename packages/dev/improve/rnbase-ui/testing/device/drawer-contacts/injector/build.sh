#!/usr/bin/env bash
# Compile Contact.java into a dex that app_process can run.
set -euo pipefail
source_dir=$(cd "$(dirname "$0")" && pwd)
out=${1:?Usage: build.sh OUTPUT_DIRECTORY}
sdk=${ANDROID_HOME:?Set ANDROID_HOME}
tools=$(ls -d "$sdk"/build-tools/* | sort -V | tail -1)
platform="$sdk/platforms/android-36/android.jar"
mkdir -p "$out/classes"
javac --release 11 -classpath "$platform" -d "$out/classes" "$source_dir/Contact.java"
"$tools/d8" --lib "$platform" --output "$out/contact.jar" "$out/classes"/*.class
