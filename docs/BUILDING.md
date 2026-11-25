# Building OpenPlay

OpenPlay builds into a web app (for development and for phones joining WiFi games), a Linux
package (`.deb`, `.rpm`, `.AppImage`), a Windows installer (`.exe`, `.msi`) and an Android app
(`.apk`). Releases are built by GitHub Actions; this page is for building on your own machine.

## What you need

- **Node.js 20 or newer** and npm
- **Rust** (stable) — <https://rustup.rs>:
  ```
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  ```
- **Linux** (Debian/Ubuntu) system libraries for Tauri:
  ```
  sudo apt update
  sudo apt install -y build-essential curl wget file libwebkit2gtk-4.1-dev libxdo-dev \
    libssl-dev libayatana-appindicator3-dev librsvg2-dev patchelf
  ```
- **Windows:** the Microsoft C++ Build Tools ("Desktop development with C++") and WebView2,
  which Windows 10 and 11 already have.

## Get the code and run it

```
git clone https://github.com/asrivastava-curatorial-ws/openplay.git
cd openplay
npm ci
npm run dev            # the web app at http://localhost:5173 (no WiFi hosting in a browser)
npx tauri dev          # the desktop app, with WiFi hosting
npm test               # all tests
npm run build          # type-check and build the web app into dist/
```

`npm run build` first runs `scripts/prepare-assets.mjs`, which copies the chess engines into
`public/engines/` and builds the English word lists and crossword clues into `public/data/` from
npm packages. These generated files are not kept in git.

## Desktop packages

```
npx tauri build                         # every package type for this system
npx tauri build --bundles deb           # only the .deb
npx tauri build --bundles appimage
```

The results are in `src-tauri/target/release/bundle/`, for example:

```
sudo apt install ./src-tauri/target/release/bundle/deb/OpenPlay_1.0.0_amd64.deb
```

On Windows, `npx tauri build` makes `bundle/nsis/OpenPlay_1.0.0_x64-setup.exe` and
`bundle/msi/OpenPlay_1.0.0_x64_en-US.msi`.

## Android

You need **Java 17**, the **Android SDK** with platform tools and build tools, and the
**Android NDK** — the simplest way is Android Studio's SDK Manager. Then:

```
export JAVA_HOME=/path/to/jdk-17
export ANDROID_HOME=$HOME/Android/Sdk
export NDK_HOME=$ANDROID_HOME/ndk/<version>
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
npx tauri android init      # once: creates src-tauri/gen/android
npx tauri android build --apk
```

The unsigned APK is in
`src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk`.

### Signing the APK

Android only installs signed apps, and updates must be signed with the same key, so make one key
and keep it safe (back it up — a lost key means users must uninstall to update):

```
keytool -genkeypair -v -keystore openplay-release.jks -alias openplay \
  -keyalg RSA -keysize 4096 -validity 10000
```

Sign and check an APK with the Android build tools:

```
BT=$ANDROID_HOME/build-tools/<version>
$BT/zipalign -p -f 4 app-universal-release-unsigned.apk openplay-aligned.apk
$BT/apksigner sign --ks openplay-release.jks --ks-key-alias openplay --out OpenPlay_1.0.0.apk openplay-aligned.apk
$BT/apksigner verify --print-certs OpenPlay_1.0.0.apk
```

For the release workflow, store the key as repository secrets (Settings → Secrets and variables →
Actions):

| secret | value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 openplay-release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `openplay` |
| `ANDROID_KEY_PASSWORD` | the key password |

Without these secrets the workflow signs the APK with a throw-away key so it still installs, but
later updates will not install over it.

## Releases

Pushing a tag that starts with `v` builds everything and attaches it to a GitHub release:

```
git tag v1.0.0
git push origin v1.0.0
```

`.github/workflows/release.yml` builds the Linux packages on Ubuntu, the Windows installers on
Windows and the APK on Ubuntu with the Android SDK, then publishes the release.
`.github/workflows/ci.yml` type-checks, tests and builds the web app on every push and pull request.

## Screenshots

`tests/e2e/run-shots.sh steps.json out/` starts a virtual display and a preview server and drives
the built app with WebKitGTK (`webkit2gtk-driver`, `xvfb` and Python Selenium are needed).
