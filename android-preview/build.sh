#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_PLATFORM_JAR:?Set ANDROID_PLATFORM_JAR}"
: "${ANDROID_BUILD_TOOLS:?Set ANDROID_BUILD_TOOLS}"
: "${HT_KEYSTORE:?Set HT_KEYSTORE}"
: "${HT_SIGNING_PASSWORD:?Set HT_SIGNING_PASSWORD}"
B="$ANDROID_BUILD_TOOLS"
mkdir -p build/classes build/dex
"$B/aapt2" compile --dir res -o build/res.zip
"$B/aapt2" link -I "$ANDROID_PLATFORM_JAR" --manifest AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 34 --version-code 1 --version-name 0.1.0 -A assets -o build/unsigned.apk build/res.zip
if command -v javac >/dev/null; then
  javac -source 8 -target 8 -bootclasspath "$ANDROID_PLATFORM_JAR:$B/core-lambda-stubs.jar" -d build/classes $(find src -name '*.java')
else
  : "${ECJ_JAR:?Set ECJ_JAR if javac is unavailable}"
  java -jar "$ECJ_JAR" -8 -bootclasspath "$ANDROID_PLATFORM_JAR:$B/core-lambda-stubs.jar" -d build/classes $(find src -name '*.java')
fi
"$B/d8" --lib "$ANDROID_PLATFORM_JAR" --min-api 26 --output build/dex $(find build/classes -name '*.class')
(cd build/dex && zip -q ../unsigned.apk classes.dex)
"$B/zipalign" -f 4 build/unsigned.apk build/aligned.apk
"$B/apksigner" sign --ks "$HT_KEYSTORE" --ks-key-alias preview --ks-pass env:HT_SIGNING_PASSWORD --key-pass env:HT_SIGNING_PASSWORD --out build/houttuynia-preview.apk build/aligned.apk
"$B/apksigner" verify --verbose build/houttuynia-preview.apk
