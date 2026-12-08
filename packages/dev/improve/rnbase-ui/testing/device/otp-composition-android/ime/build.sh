#!/bin/sh
set -eu
source_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
output=${1:?Pass a scratch build directory}
mkdir -p "$output/classes"
cd "$output"
sdk=${ANDROID_HOME:?Set ANDROID_HOME to the installed Android SDK}
platform="$sdk/platforms/android-36/android.jar"
tools="$sdk/build-tools/36.0.0"
javac -source 8 -target 8 -classpath "$platform" -d classes "$source_dir/FixtureIme.java"
jar cf classes.jar -C classes .
"$tools/d8" --min-api 31 --lib "$platform" --output . classes.jar
"$tools/aapt2" compile --dir "$source_dir/res" -o res.zip
"$tools/aapt2" link -I "$platform" --manifest "$source_dir/AndroidManifest.xml" -o service.apk res.zip
zip -q -j service.apk classes.dex
"$tools/zipalign" -f 4 service.apk aligned.apk
if [ ! -e fixture.jks ]; then
  keytool -genkeypair -keystore fixture.jks -storepass android -keypass android -alias fixture \
    -keyalg RSA -keysize 2048 -validity 3650 -dname 'CN=RN IME Test'
fi
"$tools/apksigner" sign --ks fixture.jks --ks-pass pass:android --out ime.apk aligned.apk
"$tools/apksigner" verify ime.apk
