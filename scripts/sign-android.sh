#!/usr/bin/env bash
# Signs what the Android build made and gives the files their release names.
#   scripts/sign-android.sh built out
# built/android.apk, built/android_arm64.apk and built/play-store.aab become out/OpenPlay_<version>_….
# The key comes from ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS and
# ANDROID_KEY_PASSWORD. Without them a throw-away key is made: the APK installs, but the next version
# will not install over it. See docs/BUILDING.md for making a key that stays.
set -euo pipefail
IN=$1 OUT=$2
V=$(node -p "require('./package.json').version")
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
KS=$(mktemp -u).jks
trap 'rm -f "$KS"' EXIT
mkdir -p "$OUT"

if [ -n "${ANDROID_KEYSTORE_BASE64:-}" ]; then
  printf %s "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$KS"
  REAL=1
else
  echo "::warning::No Android signing key in the repository secrets, so this APK is signed with a throw-away key. Updates will not install over it. See docs/BUILDING.md, 'Signing the APK'."
  export ANDROID_KEYSTORE_PASSWORD=openplay ANDROID_KEY_PASSWORD=openplay ANDROID_KEY_ALIAS=openplay
  keytool -genkeypair -keystore "$KS" -alias openplay -keyalg RSA -keysize 2048 -validity 10000 -storepass openplay -keypass openplay -dname "CN=OpenPlay" 2> /dev/null
  REAL=
fi
export ANDROID_KEYSTORE_PASSWORD ANDROID_KEY_PASSWORD

for f in android android_arm64; do
  [ -f "$IN/$f.apk" ] || continue
  "$BT/zipalign" -P 16 -f 4 "$IN/$f.apk" "$IN/$f.aligned"
  "$BT/apksigner" sign --ks "$KS" --ks-key-alias "$ANDROID_KEY_ALIAS" --ks-pass env:ANDROID_KEYSTORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD --out "$OUT/OpenPlay_${V}_$f.apk" "$IN/$f.aligned"
  "$BT/apksigner" verify --print-certs "$OUT/OpenPlay_${V}_$f.apk" | head -2
  rm -f "$IN/$f.aligned" "$OUT/OpenPlay_${V}_$f.apk.idsig"
done
# the bundle for the Play Store is only useful with a real key
if [ -n "$REAL" ] && [ -f "$IN/play-store.aab" ]; then
  cp "$IN/play-store.aab" "$OUT/OpenPlay_${V}_play-store.aab"
  jarsigner -keystore "$KS" -storepass:env ANDROID_KEYSTORE_PASSWORD -keypass:env ANDROID_KEY_PASSWORD "$OUT/OpenPlay_${V}_play-store.aab" "$ANDROID_KEY_ALIAS" > /dev/null
fi
ls -la "$OUT"
